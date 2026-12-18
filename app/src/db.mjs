// Acceso a PostgreSQL mediante psql. Toda falla del motor se traduce a una
// excepción de dominio antes de salir de esta capa: el resto de la aplicación
// nunca recibe texto SQL ni mensajes originales del servidor.
import { spawn } from 'node:child_process';
import { translatePostgresError, isUnavailable } from './pgerrors.mjs';
import { PersistenceError, NotFoundError } from './errors.mjs';

const STATEMENT_TIMEOUT_MS = Number(process.env.PG_STATEMENT_TIMEOUT_MS || 8000);
const SPAWN_TIMEOUT_MS = Number(process.env.PG_CLIENT_TIMEOUT_MS || 12000);

export class Postgres {
  constructor(executable = process.env.PSQL || 'psql') { this.executable = executable; }

  environment() {
    return {
      ...process.env,
      PGHOST: process.env.PGHOST || '127.0.0.1',
      PGPORT: process.env.PGPORT || '55433',
      PGUSER: process.env.PGUSER || 'stockflow',
      PGDATABASE: process.env.PGDATABASE || 'stockflow',
      PGCONNECT_TIMEOUT: process.env.PGCONNECT_TIMEOUT || '3',
      PGCLIENTENCODING: 'UTF8',
      PGOPTIONS: `-c statement_timeout=${STATEMENT_TIMEOUT_MS}`
    };
  }

  // Ejecución de bajo nivel. Devuelve salida, error y código sin interpretarlos.
  exec(sql, variables = {}) {
    return new Promise((resolve, reject) => {
      const args = ['-X', '-q', '-A', '-t', '-v', 'VERBOSITY=verbose'];
      for (const [key, value] of Object.entries(variables)) args.push('-v', `${key}=${String(value)}`);
      let child;
      try {
        child = spawn(this.executable, args, { env: this.environment(), timeout: SPAWN_TIMEOUT_MS });
      } catch (error) {
        return reject(new PersistenceError(503, 'DATABASE_UNAVAILABLE',
          'La base de datos no está disponible temporalmente.',
          { internal: { reason: 'spawn', raw: String(error.message).slice(0, 300) }, cause: error, retryable: true }));
      }
      child.stdout.setEncoding('utf8');
      child.stderr.setEncoding('utf8');
      let stdout = '', stderr = '';
      child.stdout.on('data', (chunk) => { stdout += chunk; });
      child.stderr.on('data', (chunk) => { stderr += chunk; });
      child.on('error', (error) => reject(new PersistenceError(503, 'DATABASE_UNAVAILABLE',
        'No fue posible contactar con el motor de base de datos.',
        { internal: { reason: 'cliente psql', raw: String(error.message).slice(0, 300) }, cause: error, retryable: true })));
      child.on('close', (code) => resolve({ stdout: stdout.trim(), stderr: stderr.trim(), code }));
      child.stdin.end(sql + '\n');
    });
  }

  async query(sql, variables = {}) {
    const result = await this.exec('\\set ON_ERROR_STOP on\n' + sql, variables);
    if (result.code !== 0) throw translatePostgresError(result.stderr || 'PostgreSQL rechazó la consulta');
    return result.stdout;
  }

  async json(sql, variables) {
    // json_agg puede devolver un documento repartido en varias líneas.
    const text = await this.query(sql, variables);
    try {
      return JSON.parse(text.trim() || 'null');
    } catch (error) {
      throw new PersistenceError(500, 'DATABASE_ERROR',
        'La respuesta de la base de datos no pudo interpretarse.',
        { internal: { raw: text.slice(0, 300) }, cause: error });
    }
  }

  async health() {
    const result = await this.exec('SELECT 1;');
    if (result.code !== 0) {
      if (isUnavailable(result.stderr)) {
        throw new PersistenceError(503, 'DATABASE_UNAVAILABLE',
          'La base de datos no está disponible temporalmente.',
          { internal: { raw: result.stderr.slice(0, 300) }, retryable: true });
      }
      throw translatePostgresError(result.stderr);
    }
    return true;
  }
}

// psql puede devolver el documento JSON repartido en varias líneas; en un
// ROLLBACK la última línea es el marcador de la transacción.
function parseLastDocument(stdout) {
  const text = stdout.trim();
  try { return JSON.parse(text); } catch { /* se intenta con la ultima linea */ }
  const lines = text.split(String.fromCharCode(10));
  return JSON.parse(lines[lines.length - 1].trim());
}

export class ProductRepository {
  constructor(db) { this.db = db; }
  list() {
    return this.db.json("SELECT coalesce(json_agg(p ORDER BY product_id),'[]') FROM products p;");
  }
  find(id) {
    return this.db.json("SELECT coalesce(row_to_json(p),'null') FROM products p WHERE product_id=:'id'::int;", { id });
  }
  create(name, sku) {
    return this.db.json("WITH p AS (INSERT INTO products(product_name,sku) VALUES(:'name',:'sku') RETURNING *), i AS (INSERT INTO inventory(product_id,warehouse_id,quantity_in_stock) SELECT p.product_id,w.warehouse_id,0 FROM p CROSS JOIN warehouses w) SELECT row_to_json(p) FROM p;", { name, sku });
  }
  async update(id, name, sku) {
    const product = await this.db.json("WITH p AS (UPDATE products SET product_name=:'name',sku=:'sku' WHERE product_id=:'id'::int AND is_active RETURNING *) SELECT coalesce(row_to_json(p),'null') FROM p;", { id, name, sku });
    if (!product) throw new NotFoundError(`No existe un producto activo con identificador ${id}.`, { internal: { id } });
    return product;
  }
  async remove(id) {
    const product = await this.db.json("WITH p AS (UPDATE products SET is_active=false WHERE product_id=:'id'::int RETURNING *) SELECT coalesce(row_to_json(p),'null') FROM p;", { id });
    if (!product) throw new NotFoundError(`No existe un producto con identificador ${id}.`, { internal: { id } });
    return product;
  }
}

export class InventoryRepository {
  constructor(db) { this.db = db; }
  snapshot() {
    return this.db.json("SELECT json_build_object('products',(SELECT coalesce(json_agg(p ORDER BY product_id),'[]') FROM products p),'warehouses',(SELECT json_agg(w ORDER BY warehouse_id) FROM warehouses w),'inventory',(SELECT json_agg(i ORDER BY product_id,warehouse_id) FROM inventory i),'orders',(SELECT coalesce(json_agg(o ORDER BY order_id DESC),'[]') FROM orders o));");
  }
  // Transacción explícita: psql conserva una sola sesión entre BEGIN y COMMIT.
  async move({ product, source, destination, quantity, actor, fail = false }) {
    const sql = "\\set ON_ERROR_STOP off\n\\set VERBOSITY verbose\nBEGIN;\n" +
      "SELECT move_stock(:'product'::int,:'source'::int,:'destination'::int,:'quantity'::int,:'actor',:'fail'::boolean);\n" +
      "\\if :ERROR\nROLLBACK;\nSELECT json_build_object('transaction','ROLLBACK');\n\\else\nCOMMIT;\n\\endif";
    const result = await this.exec(sql, { product, source, destination, quantity, actor, fail: fail === true });
    let parsed;
    try {
      parsed = parseLastDocument(result.stdout);
    } catch (error) {
      if (isUnavailable(result.stderr)) {
        throw new PersistenceError(503, 'DATABASE_UNAVAILABLE',
          'La base de datos no está disponible temporalmente; la operación no se registró.',
          { internal: { raw: result.stderr.slice(0, 300) }, transaction: 'ABORTADA', retryable: true });
      }
      throw translatePostgresError(result.stderr || 'Respuesta inesperada del motor', { transaction: 'ROLLBACK' });
    }
    if (parsed?.transaction === 'ROLLBACK') {
      throw translatePostgresError(result.stderr, { transaction: 'ROLLBACK' });
    }
    return { ...parsed, transaction: 'COMMIT' };
  }
  exec(sql, variables) { return this.db.exec(sql, variables); }
}

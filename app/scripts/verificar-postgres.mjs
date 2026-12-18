// Las cuatro pruebas obligatorias de PostgreSQL y consistencia transaccional.
// Cada prueba consulta el estado real de las tablas antes y después.
import { writeFileSync, mkdirSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const BASE = process.env.BASE_URL || `http://127.0.0.1:${process.env.PORT || 4300}`;
const OPERADOR = 'lab-operador-token';
const PSQL = process.env.PSQL || 'psql';
const PG_CTL = process.env.PG_CTL || PSQL.replace(/psql\.exe$/i, 'pg_ctl.exe');
const DATA_DIR = process.env.PGDATA_LAB || fileURLToPath(new URL('../../pgdata-lab', import.meta.url));
const LOG_FILE = process.env.PGLOG_LAB || fileURLToPath(new URL('../../postgres-lab.log', import.meta.url));

// pg_ctl necesita su propio directorio bin al inicio del PATH para que el
// postmaster encuentre sus bibliotecas al reiniciarse.
const PG_BIN = PG_CTL.replace(/[\/]pg_ctl\.exe$/i, '');
const PG_ENV = { ...process.env, PATH: `${PG_BIN};${process.env.PATH || ''}` };

const pruebas = [];
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

function sql(query) {
  return execFileSync(PSQL, ['-X', '-q', '-A', '-t', '-v', 'ON_ERROR_STOP=1', '-c', query], {
    env: { ...process.env, PGCLIENTENCODING: 'UTF8' }, encoding: 'utf8'
  }).trim();
}

async function call(method, path, body) {
  const response = await fetch(BASE + path, {
    method,
    headers: { 'content-type': 'application/json', authorization: `Bearer ${OPERADOR}` },
    ...(body !== undefined ? { body: JSON.stringify(body) } : {})
  });
  let payload; const raw = await response.text();
  try { payload = JSON.parse(raw); } catch { payload = { raw }; }
  return { status: response.status, body: payload };
}

function registrar(prueba) {
  pruebas.push(prueba);
  console.log(`${prueba.ok ? 'OK ' : 'FALLA'} ${prueba.nombre} → ${prueba.resumen}`);
}

const CONSULTA_INVENTARIO = "SELECT product_id||':'||warehouse_id||'='||quantity_in_stock FROM inventory ORDER BY product_id,warehouse_id;";

// 1. Violación real de una restricción PostgreSQL (UNIQUE products_sku_key).
async function prueba1() {
  const antes = sql("SELECT count(*) FROM products WHERE sku='SF-001';");
  const respuesta = await call('POST', '/api/products', { name: 'Laptop duplicada', sku: 'SF-001' });
  const despues = sql("SELECT count(*) FROM products WHERE sku='SF-001';");
  registrar({
    nombre: '1. Violación real de restricción UNIQUE',
    origen: 'PostgreSQL · SQLSTATE 23505 sobre products_sku_key',
    mecanismo: 'translatePostgresError() convierte el SQLSTATE en ConflictError y el manejador central responde 409',
    estadoAntes: `filas con sku SF-001 = ${antes}`,
    estadoDespues: `filas con sku SF-001 = ${despues}`,
    respuesta,
    ok: respuesta.status === 409 && respuesta.body.code === 'DUPLICATE_RESOURCE' && antes === despues,
    resumen: `HTTP ${respuesta.status} ${respuesta.body.code}; la tabla no cambió (${antes} → ${despues})`
  });
}

// 2. Excepción durante la transacción después de modificar datos → ROLLBACK.
async function prueba2() {
  const antes = sql(CONSULTA_INVENTARIO);
  const pedidosAntes = sql('SELECT count(*) FROM orders;');
  const respuesta = await call('POST', '/api/move', { product: 1, source: 1, destination: 3, quantity: 2, actor: 'Prueba ROLLBACK', fail: true });
  const despues = sql(CONSULTA_INVENTARIO);
  const pedidosDespues = sql('SELECT count(*) FROM orders;');
  registrar({
    nombre: '2. Excepción a mitad de transacción con ROLLBACK',
    origen: 'move_stock() inserta el pedido y descuenta stock, luego levanta la excepción simulada (SQLSTATE P0001)',
    mecanismo: 'La transacción explícita revierte con ROLLBACK y la excepción se traduce a 409 TRANSACTION_ROLLBACK',
    estadoAntes: `${antes.split('\n').join(' ')} · pedidos=${pedidosAntes}`,
    estadoDespues: `${despues.split('\n').join(' ')} · pedidos=${pedidosDespues}`,
    respuesta,
    ok: respuesta.status === 409 && antes === despues && pedidosAntes === pedidosDespues && respuesta.body.transaction === 'ROLLBACK',
    resumen: `HTTP ${respuesta.status} ${respuesta.body.code}; inventario y pedidos idénticos tras el ROLLBACK`
  });
}

// 3. Solicitudes concurrentes conservando las reglas de negocio.
async function prueba3() {
  sql("UPDATE inventory SET quantity_in_stock=1 WHERE product_id=2 AND warehouse_id=1;");
  const antes = sql("SELECT quantity_in_stock FROM inventory WHERE product_id=2 AND warehouse_id=1;");
  const intentos = await Promise.all(Array.from({ length: 5 }, () =>
    call('POST', '/api/move', { product: 2, source: 1, destination: 3, quantity: 1, actor: 'Prueba concurrencia' })));
  const confirmados = intentos.filter((r) => r.status === 200).length;
  const rechazados = intentos.filter((r) => r.status === 409).length;
  const despues = sql("SELECT quantity_in_stock FROM inventory WHERE product_id=2 AND warehouse_id=1;");
  const negativos = sql('SELECT count(*) FROM inventory WHERE quantity_in_stock < 0;');
  registrar({
    nombre: '3. Solicitudes concurrentes y reglas de negocio',
    origen: 'Cinco movimientos simultáneos sobre la única unidad disponible',
    mecanismo: 'Transacciones serializadas por PostgreSQL más la validación de stock dentro de move_stock()',
    estadoAntes: `stock producto 2 bodega 1 = ${antes}`,
    estadoDespues: `stock producto 2 bodega 1 = ${despues} · filas negativas = ${negativos}`,
    respuesta: { confirmados, rechazados, estados: intentos.map((r) => r.status) },
    ok: confirmados === 1 && rechazados === 4 && despues === '0' && negativos === '0',
    resumen: `${confirmados} confirmado y ${rechazados} rechazados; stock final ${despues} sin valores negativos`
  });
}

// 4. Indisponibilidad temporal de PostgreSQL y recuperación.
async function prueba4() {
  // Dentro de Docker Compose la instancia no se controla con pg_ctl sino
  // deteniendo el contenedor db desde el equipo anfitrion. En ese caso esta
  // prueba se omite aqui y se ejecuta desde el anfitrion (ver README).
  if (String(process.env.PRUEBA4 || '').toLowerCase() === 'omitir') {
    console.log('OMITIDA  4. Indisponibilidad de PostgreSQL -> se controla desde el anfitrion con: docker compose stop db / start db');
    return;
  }
  const operativoAntes = await call('GET', '/api/health');
  // stdio 'ignore': en Windows el servidor hereda las tuberías de pg_ctl y la
  // llamada no retornaría nunca si se capturara su salida.
  execFileSync(PG_CTL, ['-D', DATA_DIR, '-m', 'fast', '-w', 'stop'], { stdio: 'ignore', env: PG_ENV });
  await sleep(1500);
  const caido = await call('GET', '/api/state');
  const saludCaida = await call('GET', '/api/health');
  execFileSync(PG_CTL, ['-D', DATA_DIR, '-l', LOG_FILE, 'start'], { stdio: 'ignore', env: PG_ENV });
  await sleep(3000);
  let recuperado = await call('GET', '/api/health');
  for (let i = 0; i < 5 && recuperado.status !== 200; i += 1) { await sleep(1500); recuperado = await call('GET', '/api/health'); }
  const lectura = await call('GET', '/api/state');
  registrar({
    nombre: '4. Indisponibilidad temporal de PostgreSQL y recuperación',
    origen: 'Detención controlada de la instancia aislada del laboratorio (puerto 55433)',
    mecanismo: 'La capa de acceso detecta la clase 08/57 y levanta PersistenceError 503 DATABASE_UNAVAILABLE; al restablecerse el motor la API vuelve a responder 200',
    estadoAntes: `salud inicial HTTP ${operativoAntes.status}`,
    estadoDespues: `salud recuperada HTTP ${recuperado.status} · lectura de estado HTTP ${lectura.status}`,
    respuesta: { durante: caido, salud: saludCaida, recuperado, lectura },
    ok: caido.status === 503 && caido.body.code === 'DATABASE_UNAVAILABLE' && recuperado.status === 200 && lectura.status === 200,
    resumen: `HTTP ${caido.status} ${caido.body.code} con la base detenida y HTTP ${recuperado.status} tras reiniciarla`
  });
}

async function main() {
  // Se deja vencer la ventana del limitador de escrituras para que estas
  // pruebas no hereden el presupuesto consumido por la verificación HTTP.
  await sleep(Number(process.env.RATE_LIMIT_WINDOW_MS || 10000) + 1000);
  await prueba1();
  await prueba2();
  await prueba3();
  await prueba4();
  mkdirSync(new URL('../../resultados/', import.meta.url), { recursive: true });
  const salida = { ejecutadoEn: new Date().toISOString(), total: pruebas.length, aprobadas: pruebas.filter((p) => p.ok).length, pruebas };
  writeFileSync(new URL('../../resultados/postgres-transacciones.json', import.meta.url), JSON.stringify(salida, null, 2));
  console.log(`\nPruebas PostgreSQL: ${salida.total} · correctas: ${salida.aprobadas}`);
  if (salida.aprobadas !== salida.total) process.exitCode = 1;
}

main().catch((error) => { console.error(error); process.exitCode = 1; });

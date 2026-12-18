// Traducción de errores de PostgreSQL a excepciones de la capa de servicios.
// psql se ejecuta con VERBOSITY verbose, por lo que el mensaje de error
// comienza con el SQLSTATE: "ERROR:  23505: duplicate key value ...".
import { ConflictError, PersistenceError, ValidationError } from './errors.mjs';

export function extractSqlstate(text) {
  const match = /(?:^|\n)\s*(?:ERROR|FATAL|PANIC):\s{2}([0-9A-Z]{5}):/m.exec(String(text || ''));
  return match ? match[1] : null;
}

// Reglas de negocio señaladas con RAISE EXCEPTION dentro de move_stock (SQLSTATE P0001).
const BUSINESS_RULES = [
  { pattern: /stock insuficiente/i, code: 'STOCK_CONFLICT', message: 'La bodega de origen no tiene unidades suficientes para el traslado.' },
  { pattern: /producto inexistente o inactivo/i, code: 'PRODUCT_NOT_AVAILABLE', message: 'El producto no existe o se encuentra inactivo.' },
  { pattern: /destino inexistente/i, code: 'DESTINATION_NOT_AVAILABLE', message: 'La bodega de destino no tiene registro de inventario para el producto.' },
  { pattern: /cantidad o destino inv[áa]lido/i, code: 'INVALID_MOVEMENT', message: 'La cantidad o la bodega de destino no son válidas.' },
  { pattern: /fallo simulado/i, code: 'TRANSACTION_ROLLBACK', message: 'La operación falló después de modificar datos; se revirtió la transacción completa.' }
];

const CONSTRAINT_MESSAGES = {
  products_sku_key: 'Ya existe un producto registrado con ese SKU.',
  inventory_product_id_warehouse_id_key: 'Ya existe un registro de inventario para ese producto y bodega.'
};

function constraintName(text) {
  const match = /constraint\s+"([^"]+)"/i.exec(text) || /restricci[óo]n «([^»]+)»/i.exec(text);
  return match ? match[1] : null;
}

// Devuelve siempre una excepción de dominio; nunca propaga el texto SQL original.
function classifyPostgresError(rawMessage, { transaction = null } = {}) {
  const text = String(rawMessage || '');
  const sqlstate = extractSqlstate(text);
  const internal = { sqlstate, raw: text.slice(0, 900) };
  const options = { sqlstate, internal, transaction, cause: new Error('psql') };

  if (sqlstate === '23505') {
    const name = constraintName(text);
    return new ConflictError(CONSTRAINT_MESSAGES[name] || 'El registro entra en conflicto con otro ya existente.',
      { ...options, code: 'DUPLICATE_RESOURCE' });
  }
  if (sqlstate === '23503') {
    return new ConflictError('La operación referencia un registro que no existe.',
      { ...options, code: 'FOREIGN_KEY_CONFLICT' });
  }
  if (sqlstate === '23514' || sqlstate === '23502') {
    return new ValidationError('Los datos enviados no cumplen las restricciones del modelo.',
      { ...options, code: 'CONSTRAINT_VIOLATION' });
  }
  if (sqlstate === '40001' || sqlstate === '40P01') {
    return new ConflictError('La operación concurrente fue rechazada para conservar la consistencia; puede reintentarse.',
      { ...options, code: 'CONCURRENCY_CONFLICT', retryable: true });
  }
  if (sqlstate === 'P0001') {
    const rule = BUSINESS_RULES.find((item) => item.pattern.test(text));
    if (rule) return new ConflictError(rule.message, { ...options, code: rule.code });
    return new ConflictError('La operación entra en conflicto con el estado actual.',
      { ...options, code: 'BUSINESS_CONFLICT' });
  }
  if (sqlstate === '22P02' || sqlstate === '22003') {
    return new ValidationError('Alguno de los valores enviados tiene un tipo o rango inválido.',
      { ...options, code: 'INVALID_VALUE' });
  }
  if (sqlstate === '42501') {
    return new PersistenceError(403, 'DATABASE_FORBIDDEN',
      'La operación no está permitida sobre el recurso solicitado.', options);
  }
  if (isUnavailable(text, sqlstate)) {
    return new PersistenceError(503, 'DATABASE_UNAVAILABLE',
      'La base de datos no está disponible temporalmente; reintente en unos segundos.',
      { ...options, retryable: true });
  }
  return new PersistenceError(500, 'DATABASE_ERROR',
    'No fue posible completar la operación de persistencia.', options);
}

export function isUnavailable(text, sqlstate = extractSqlstate(text)) {
  if (['08000', '08003', '08006', '08001', '08004', '57P01', '57P02', '57P03', '53300'].includes(sqlstate)) return true;
  // Incluye los fallos de red y de resolucion de nombres: con la base en otro
  // contenedor, detenerla produce un error de DNS, no un rechazo de conexion.
  return /no se pudo conectar|could not connect|connection refused|conexi[óo]n .*(rechaza|cerrada)|cerr\w* la conexi|closed the connection|server closed the connection|terminating connection|is not running|no acepta conexiones|could not translate host name|no se pudo traducir el nombre|name or service not known|no such host|temporary failure in name resolution|fallo temporal en la resoluci[óo]n|network is unreachable|red es inalcanzable|no route to host|host is unreachable|connection timed out|tiempo de conexi[óo]n agotado|timeout expired|se agot[óo] el tiempo de espera de la conexi[óo]n/i.test(String(text));
}

// Toda excepción traducida conserva el SQLSTATE para los registros técnicos;
// nunca se incluye en la respuesta entregada al cliente.
export function translatePostgresError(rawMessage, options = {}) {
  const error = classifyPostgresError(rawMessage, options);
  if (!error.sqlstate) error.sqlstate = extractSqlstate(String(rawMessage || ''));
  return error;
}

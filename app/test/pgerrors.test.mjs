import test from 'node:test';
import assert from 'node:assert/strict';
import { translatePostgresError, extractSqlstate, isUnavailable } from '../src/pgerrors.mjs';

const salida = (sqlstate, mensaje) => `ERROR:  ${sqlstate}: ${mensaje}\nCONTEXT:  función PL/pgSQL move_stock(integer,...) en la línea 12`;

test('Se extrae el SQLSTATE informado por psql en modo verbose', () => {
  assert.equal(extractSqlstate(salida('23505', 'llave duplicada viola restricción de unicidad «products_sku_key»')), '23505');
  assert.equal(extractSqlstate('sin SQLSTATE'), null);
});

test('Cada SQLSTATE se traduce al código HTTP que corresponde', () => {
  const casos = [
    ['23505', 'llave duplicada viola restricción de unicidad «products_sku_key»', 409, 'DUPLICATE_RESOURCE'],
    ['23503', 'viola la llave foránea «inventory_product_id_fkey»', 409, 'FOREIGN_KEY_CONFLICT'],
    ['23514', 'viola la restricción «check» «inventory_quantity_in_stock_check»', 400, 'CONSTRAINT_VIOLATION'],
    ['23502', 'el valor null para la columna «sku» viola la restricción not null', 400, 'CONSTRAINT_VIOLATION'],
    ['40001', 'no se pudo serializar el acceso debido a una actualización concurrente', 409, 'CONCURRENCY_CONFLICT'],
    ['40P01', 'se ha detectado un deadlock', 409, 'CONCURRENCY_CONFLICT'],
    ['22P02', 'sintaxis de entrada no válida para tipo boolean: «undefined»', 400, 'INVALID_VALUE'],
    ['42501', 'permiso denegado a la tabla products', 403, 'DATABASE_FORBIDDEN'],
    ['57P01', 'terminando la conexión debido a una orden del administrador', 503, 'DATABASE_UNAVAILABLE'],
    ['XX000', 'error interno del motor', 500, 'DATABASE_ERROR']
  ];
  for (const [sqlstate, mensaje, status, code] of casos) {
    const error = translatePostgresError(salida(sqlstate, mensaje));
    assert.equal(error.statusCode, status, `${sqlstate} debía producir ${status}`);
    assert.equal(error.code, code);
    assert.ok(!/ERROR:|CONTEXT:|PL\/pgSQL/.test(error.message), 'el mensaje al cliente no repite la salida del motor');
  }
});

test('Las reglas de negocio de move_stock conservan su significado', () => {
  const reglas = [
    ['Stock insuficiente', 'STOCK_CONFLICT'],
    ['Producto inexistente o inactivo', 'PRODUCT_NOT_AVAILABLE'],
    ['Destino inexistente', 'DESTINATION_NOT_AVAILABLE'],
    ['Cantidad o destino inválido', 'INVALID_MOVEMENT'],
    ['Fallo simulado después de registrar y actualizar inventario', 'TRANSACTION_ROLLBACK']
  ];
  for (const [mensaje, code] of reglas) {
    const error = translatePostgresError(salida('P0001', mensaje), { transaction: 'ROLLBACK' });
    assert.equal(error.statusCode, 409);
    assert.equal(error.code, code);
    assert.equal(error.transaction, 'ROLLBACK');
  }
});

test('Los fallos de conexión se reconocen como indisponibilidad', () => {
  assert.equal(isUnavailable('psql: error: no se pudo conectar con el servidor: Connection refused'), true);
  assert.equal(isUnavailable('el servidor ha cerrado la conexión inesperadamente'), true);
  assert.equal(isUnavailable('', '08006'), true);
  assert.equal(isUnavailable('llave duplicada', '23505'), false);
});

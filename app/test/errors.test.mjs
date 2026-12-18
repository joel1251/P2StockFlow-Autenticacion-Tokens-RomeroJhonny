import test from 'node:test';
import assert from 'node:assert/strict';
import {
  AppError, ValidationError, AuthenticationError, AuthorizationError, NotFoundError,
  ConflictError, RateLimitError, PersistenceError, ExternalDependencyError,
  errorResponse, errorTelemetry, sanitizeMessage
} from '../src/errors.mjs';

test('Cada excepción del dominio declara su código HTTP y su código máquina', () => {
  const casos = [
    [new ValidationError('datos inválidos'), 400, 'VALIDATION_ERROR'],
    [new AuthenticationError(), 401, 'UNAUTHENTICATED'],
    [new AuthorizationError(), 403, 'FORBIDDEN'],
    [new NotFoundError(), 404, 'NOT_FOUND'],
    [new ConflictError('conflicto'), 409, 'BUSINESS_CONFLICT'],
    [new RateLimitError(), 429, 'RATE_LIMIT_EXCEEDED'],
    [new PersistenceError(503, 'DATABASE_UNAVAILABLE', 'sin base'), 503, 'DATABASE_UNAVAILABLE'],
    [new ExternalDependencyError(504, 'DEPENDENCY_TIMEOUT', 'sin respuesta'), 504, 'DEPENDENCY_TIMEOUT']
  ];
  for (const [error, status, code] of casos) {
    assert.ok(error instanceof AppError);
    assert.equal(error.statusCode, status);
    assert.equal(error.code, code);
  }
});

test('AppError conserva status, código, mensaje, requestId y transacción', () => {
  const error = new ConflictError('Stock insuficiente para completar el movimiento.', { transaction: 'ROLLBACK', code: 'STOCK_CONFLICT' });
  const body = errorResponse(error, 'solicitud-1');
  assert.equal(body.status, 409);
  assert.equal(body.code, 'STOCK_CONFLICT');
  assert.equal(body.message, 'Stock insuficiente para completar el movimiento.');
  assert.equal(body.requestId, 'solicitud-1');
  assert.equal(body.transaction, 'ROLLBACK');
});

test('Una excepción inesperada produce HTTP 500 sin exponer información interna', () => {
  const body = errorResponse(new TypeError('registro.reduceByWarehouse is not a function'), 'solicitud-2');
  assert.equal(body.status, 500);
  assert.equal(body.code, 'INTERNAL_ERROR');
  assert.equal(body.message, 'Ocurrió un error inesperado al procesar la solicitud.');
  assert.equal(body.details, undefined);
  assert.ok(!JSON.stringify(body).includes('reduceByWarehouse'));
});

test('El cuerpo entregado al cliente nunca contiene SQL, rutas, trazas ni credenciales', () => {
  const peligrosos = [
    'SELECT * FROM products WHERE sku = \'SF-001\'',
    'postgresql://stockflow:clave@127.0.0.1:55433/stockflow',
    'password=REDACTION_FIXTURE_ONLY_NOT_A_PASSWORD',
    'C:\\Users\\JR\\proyecto\\src\\db.mjs',
    'at move (file:///app/src/db.mjs:118:11)'
  ];
  for (const mensaje of peligrosos) {
    assert.equal(sanitizeMessage(mensaje), 'Ocurrió un error inesperado al procesar la solicitud.');
    const body = errorResponse(new ConflictError(mensaje), 'solicitud-3');
    assert.ok(!/select|postgresql:\/\/|password|\\Users\\|file:\/\//i.test(JSON.stringify(body)));
  }
});

test('El detalle técnico viaja solo en la telemetría interna', () => {
  const error = new PersistenceError(500, 'DATABASE_ERROR', 'Error al guardar la información.', {
    sqlstate: '23505', internal: { constraint: 'products_sku_key' }
  });
  const body = errorResponse(error, 'solicitud-4');
  assert.equal(body.sqlstate, undefined);
  const telemetria = errorTelemetry(error);
  assert.equal(telemetria.sqlstate, '23505');
  assert.equal(telemetria.internal.constraint, 'products_sku_key');
  assert.equal(telemetria.expected, true);
});

test('El límite de solicitudes informa el tiempo de espera sugerido', () => {
  const body = errorResponse(new RateLimitError(undefined, { retryAfterSeconds: 7 }), 'solicitud-5');
  assert.equal(body.status, 429);
  assert.equal(body.retryAfterSeconds, 7);
});

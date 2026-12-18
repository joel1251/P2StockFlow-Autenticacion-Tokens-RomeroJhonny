import test from 'node:test';
import assert from 'node:assert/strict';
import { RateLimiter } from '../src/ratelimit.mjs';
import { RateLimitError } from '../src/errors.mjs';

test('La ventana deslizante acepta el límite y rechaza la solicitud siguiente', () => {
  const limitador = new RateLimiter({ limit: 3, windowMs: 1000, name: 'prueba' });
  for (let i = 0; i < 3; i += 1) limitador.check('cliente', 1000 + i);
  assert.throws(() => limitador.check('cliente', 1003), (error) => {
    assert.ok(error instanceof RateLimitError);
    assert.equal(error.statusCode, 429);
    assert.ok(error.retryAfterSeconds >= 1);
    return true;
  });
});

test('Cada cliente tiene su propio presupuesto de solicitudes', () => {
  const limitador = new RateLimiter({ limit: 1, windowMs: 1000, name: 'prueba' });
  limitador.check('cliente-a', 1000);
  limitador.check('cliente-b', 1000);
  assert.throws(() => limitador.check('cliente-a', 1001));
});

test('Al vencer la ventana el cliente vuelve a ser aceptado', () => {
  const limitador = new RateLimiter({ limit: 2, windowMs: 1000, name: 'prueba' });
  limitador.check('cliente', 1000);
  limitador.check('cliente', 1200);
  assert.throws(() => limitador.check('cliente', 1300));
  assert.ok(limitador.check('cliente', 2300));
});

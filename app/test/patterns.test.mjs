import test from 'node:test';
import assert from 'node:assert/strict';
import { EventBus, AuditObserver, NotificationObserver, CircuitBreaker, TransportAdapter, MovementProxy } from '../src/patterns.mjs';
import { ValidationError, ConflictError, ExternalDependencyError } from '../src/errors.mjs';

test('Proxy rechaza datos inválidos antes de llegar al servicio real', async () => {
  let invocado = false;
  const proxy = new MovementProxy({ execute: async () => { invocado = true; } });
  await assert.rejects(() => proxy.move({ product: 'uno', source: 1, destination: 1, quantity: -2, actor: 'x' }), (error) => {
    assert.ok(error instanceof ValidationError);
    assert.equal(error.statusCode, 400);
    assert.ok(error.details.errores.length >= 3);
    return true;
  });
  assert.equal(invocado, false);
});

test('Proxy impide mover inventario entre la misma bodega', async () => {
  const proxy = new MovementProxy({ execute: async () => ({}) });
  await assert.rejects(() => proxy.move({ product: 1, source: 2, destination: 2, quantity: 1, actor: 'Operador' }), (error) => {
    assert.equal(error.statusCode, 409);
    assert.equal(error.code, 'SAME_WAREHOUSE');
    return true;
  });
});

test('Dos observadores intercambiables reciben el evento del movimiento', () => {
  const recibidos = [];
  const bus = new EventBus()
    .subscribe(new AuditObserver((tipo, evento) => recibidos.push([tipo, evento.quantity])))
    .subscribe(new NotificationObserver((tipo, evento) => recibidos.push([tipo, evento.quantity])));
  bus.publish({ quantity: 1 });
  bus.publish({ quantity: 7 });
  assert.deepEqual(recibidos, [['AUDIT', 1], ['AUDIT', 7], ['NOTIFY', 7]]);
});

test('Circuit Breaker rechaza sin llamar tras alcanzar el umbral y recupera con una sola prueba', async () => {
  const breaker = new CircuitBreaker({ limit: 3, timeout: 40 });
  let llamadas = 0;
  const fallo = () => { llamadas += 1; return Promise.reject(new ExternalDependencyError(503, 'DEPENDENCY_UNAVAILABLE', 'sin servicio')); };
  for (let i = 0; i < 3; i += 1) await assert.rejects(() => breaker.execute(fallo));
  assert.equal(breaker.state, 'OPEN');
  await assert.rejects(() => breaker.execute(fallo), (error) => {
    assert.equal(error.code, 'CIRCUIT_OPEN');
    assert.equal(error.statusCode, 503);
    return true;
  });
  assert.equal(llamadas, 3, 'con el circuito abierto no se invoca la dependencia');
  await new Promise((resolve) => setTimeout(resolve, 60));
  assert.equal(await breaker.execute(async () => 'listo'), 'listo');
  assert.equal(breaker.state, 'CLOSED');
});

test('Circuit Breaker vuelve a OPEN si la prueba en HALF-OPEN falla', async () => {
  const breaker = new CircuitBreaker({ limit: 1, timeout: 30 });
  await assert.rejects(() => breaker.execute(() => Promise.reject(new Error('caida'))));
  assert.equal(breaker.state, 'OPEN');
  await new Promise((resolve) => setTimeout(resolve, 45));
  await assert.rejects(() => breaker.execute(() => Promise.reject(new Error('sigue caida'))));
  assert.equal(breaker.state, 'OPEN');
});

function adaptadorConRespuesta(status, cuerpo, tipo = 'application/json') {
  const adapter = new TransportAdapter('http://127.0.0.1:1', 50);
  globalThis.fetch = async () => new Response(cuerpo, { status, headers: { 'content-type': tipo } });
  return adapter;
}

test('Adapter traduce la respuesta válida del proveedor', async (t) => {
  const original = globalThis.fetch;
  t.after(() => { globalThis.fetch = original; });
  const adapter = adaptadorConRespuesta(200, JSON.stringify({ resultCode: 'ACCEPTED', ticket: 'T-1' }));
  const resultado = await adapter.authorize({ product: 1, source: 1, destination: 2, quantity: 1 });
  assert.equal(resultado.ticket, 'T-1');
});

test('Adapter responde 502 cuando el proveedor devuelve un formato ilegible', async (t) => {
  const original = globalThis.fetch;
  t.after(() => { globalThis.fetch = original; });
  const adapter = adaptadorConRespuesta(200, '<html>mantenimiento</html>', 'text/html');
  await assert.rejects(() => adapter.authorize({}), (error) => {
    assert.equal(error.statusCode, 502);
    assert.equal(error.code, 'BAD_DEPENDENCY_RESPONSE');
    return true;
  });
});

test('Adapter responde 503 cuando el proveedor informa indisponibilidad', async (t) => {
  const original = globalThis.fetch;
  t.after(() => { globalThis.fetch = original; });
  const adapter = adaptadorConRespuesta(503, JSON.stringify({ code: 'TRANSPORT_DOWN' }));
  await assert.rejects(() => adapter.authorize({}), (error) => {
    assert.equal(error.statusCode, 503);
    assert.equal(error.code, 'DEPENDENCY_UNAVAILABLE');
    return true;
  });
});

test('Adapter responde 504 cuando se agota el tiempo de espera', async (t) => {
  const original = globalThis.fetch;
  t.after(() => { globalThis.fetch = original; });
  const adapter = new TransportAdapter('http://127.0.0.1:1', 30);
  globalThis.fetch = async () => { const error = new Error('tiempo agotado'); error.name = 'TimeoutError'; throw error; };
  await assert.rejects(() => adapter.authorize({}), (error) => {
    assert.equal(error.statusCode, 504);
    assert.equal(error.code, 'DEPENDENCY_TIMEOUT');
    return true;
  });
});

test('Adapter informa el rechazo comercial como conflicto de negocio', async (t) => {
  const original = globalThis.fetch;
  t.after(() => { globalThis.fetch = original; });
  const adapter = adaptadorConRespuesta(200, JSON.stringify({ resultCode: 'REJECTED' }));
  await assert.rejects(() => adapter.authorize({}), (error) => {
    assert.ok(error instanceof ConflictError);
    assert.equal(error.code, 'TRANSPORT_REJECTED');
    return true;
  });
});

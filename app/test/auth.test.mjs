import test from 'node:test';
import assert from 'node:assert/strict';
import { authenticate, authorize } from '../src/auth.mjs';
import { AuthenticationError, AuthorizationError } from '../src/errors.mjs';

const solicitud = (authorization) => ({ headers: authorization === undefined ? {} : { authorization } });

test('Sin cabecera Authorization la solicitud no se autentica', () => {
  assert.throws(() => authenticate(solicitud()), (error) => {
    assert.ok(error instanceof AuthenticationError);
    assert.equal(error.statusCode, 401);
    return true;
  });
});

test('Un esquema distinto de Bearer se rechaza con 401', () => {
  assert.throws(() => authenticate(solicitud('Basic dXN1YXJpbzpjbGF2ZQ==')), (error) => {
    assert.equal(error.statusCode, 401);
    return true;
  });
});

test('Un token desconocido se rechaza con 401 sin revelar los tokens válidos', () => {
  assert.throws(() => authenticate(solicitud('Bearer token-inexistente')), (error) => {
    assert.equal(error.statusCode, 401);
    assert.ok(!/lab-operador-token/.test(error.message));
    return true;
  });
});

test('Los tokens de prueba entregan la identidad y el rol esperados', () => {
  assert.equal(authenticate(solicitud('Bearer lab-operador-token')).role, 'operador');
  assert.equal(authenticate(solicitud('Bearer lab-consulta-token')).role, 'consulta');
});

test('El rol consulta puede leer pero no mover inventario', () => {
  const consulta = authenticate(solicitud('Bearer lab-consulta-token'));
  assert.equal(authorize(consulta, 'inventario:leer'), consulta);
  assert.throws(() => authorize(consulta, 'inventario:mover'), (error) => {
    assert.ok(error instanceof AuthorizationError);
    assert.equal(error.statusCode, 403);
    return true;
  });
});

test('El rol operador conserva los permisos de escritura', () => {
  const operador = authenticate(solicitud('Bearer lab-operador-token'));
  for (const permiso of ['inventario:leer', 'inventario:mover', 'productos:escribir']) {
    assert.equal(authorize(operador, permiso), operador);
  }
});

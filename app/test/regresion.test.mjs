// Pruebas de regresion de los dos hallazgos corregidos:
//  1. /api/events era accesible por el rol consulta y devolvia detalle tecnico.
//  2. un cuerpo JSON malformado con una contrasena dejaba el valor sin enmascarar.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { authorize } from '../src/auth.mjs';
import { eventoPublico, CAMPOS_PUBLICOS } from '../src/diagnostico.mjs';
import { redact, redactText } from '../src/logger.mjs';
import { isUnavailable, translatePostgresError } from '../src/pgerrors.mjs';
import { ValidationError } from '../src/errors.mjs';
import { errorTelemetry } from '../src/errors.mjs';

const operador = { subject: 'Operador de pruebas', role: 'operador' };
const consulta = { subject: 'Auditor de pruebas', role: 'consulta' };

test('regresion 1a: el rol consulta no puede acceder al diagnostico', () => {
  assert.throws(() => authorize(consulta, 'diagnostico:leer'), (error) => {
    assert.equal(error.statusCode, 403);
    assert.equal(error.code, 'FORBIDDEN');
    return true;
  });
});

test('regresion 1b: el rol operador conserva el acceso al diagnostico', () => {
  assert.equal(authorize(operador, 'diagnostico:leer'), operador);
});

test('regresion 1c: el evento publicado no expone trazas ni datos internos', () => {
  const registro = {
    '@timestamp': '2026-11-29T00:00:00.000Z', level: 'ERROR', event: 'solicitud.fallida',
    requestId: 'abc', statusCode: 409, code: 'DUPLICATE_RESOURCE', durationMs: 12,
    internal: { sku: 'SKU-1', raw: 'ERROR: 23505 duplicate key' },
    technicalMessage: 'duplicate key value violates unique constraint',
    causeMessage: 'detalle del motor', stack: 'Error: x\n    at y', sqlstate: '23505',
    subject: 'Operador de pruebas'
  };
  const publicado = eventoPublico(registro);
  for (const prohibido of ['internal', 'technicalMessage', 'causeMessage', 'stack', 'sqlstate', 'subject']) {
    assert.equal(prohibido in publicado, false, `no debe publicarse ${prohibido}`);
  }
  assert.equal(publicado.requestId, 'abc');
  assert.equal(publicado.statusCode, 409);
  for (const campo of Object.keys(publicado)) assert.ok(CAMPOS_PUBLICOS.includes(campo));
});

test('regresion 2a: un cuerpo JSON malformado con contrasena se registra enmascarado', () => {
  const cuerpoInvalido = '{"nombre":"Teclado","password":"s3cr3t0-lab"';
  const error = new ValidationError('El cuerpo de la solicitud no es un JSON válido.',
    { code: 'MALFORMED_JSON', internal: { sample: cuerpoInvalido } });
  const registrado = JSON.stringify(redact(errorTelemetry(error)));
  assert.equal(registrado.includes('s3cr3t0-lab'), false);
  assert.ok(registrado.includes('***'));
});

test('regresion 2b: tokens, cabeceras y cadenas de conexion quedan enmascarados', () => {
  const redactionUrl = new URL('postgresql://127.0.0.1:55434/redaction_fixture');
  redactionUrl.username = 'fixture_user';
  redactionUrl.password = 'REDACTION_ONLY_TEST_VALUE';
  const casos = [
    ['Authorization: Bearer lab-operador-token', 'lab-operador-token'],
    ['authorization=lab-consulta-token', 'lab-consulta-token'],
    ['{"token": "eyJhbGciOi.abc"}', 'eyJhbGciOi.abc'],
    ['apikey=ABC-123;otro=1', 'ABC-123'],
    [redactionUrl.href, redactionUrl.password],
    ['{"contraseña":"clave-lab"', 'clave-lab']
  ];
  for (const [texto, secreto] of casos) {
    const salida = redactText(texto);
    assert.equal(salida.includes(secreto), false, `quedo expuesto: ${texto}`);
    assert.ok(salida.includes('***'), `sin mascara: ${texto}`);
  }
});

test('regresion 2c: el enmascarado tambien se aplica a cadenas anidadas', () => {
  const salida = redact({ internal: { sample: '{"password":"hola123"' }, lista: ['token=abc.def'] });
  assert.equal(JSON.stringify(salida).includes('hola123'), false);
  assert.equal(JSON.stringify(salida).includes('abc.def'), false);
});

test('regresion 2d: comillas sin cerrar no dejan la credencial en claro', () => {
  const casos = [
    ['{"password":"s3cr3t0-sin-cerrar', 's3cr3t0-sin-cerrar'],
    ['{"clave": "mi clave con espacios y s3cr3t0', 's3cr3t0'],
    ["{'token': 'abc123-roto", 'abc123-roto'],
    ['{"apikey":"AK-99887766', 'AK-99887766'],
    ['Authorization: Bearer eyJhbGciOi', 'eyJhbGciOi'],
    ['{"secreto":"S-1\n"otro":2', 'S-1']
  ];
  for (const [texto, secreto] of casos) {
    const salida = redactText(texto);
    assert.equal(salida.includes(secreto), false, `quedo expuesto: ${texto}`);
    assert.ok(salida.includes('***'), `sin mascara: ${texto}`);
  }
});

test('regresion 2e: el anidamiento profundo no se registra en bruto', () => {
  let hondo = { password: 's3cr3t0-nivel10', texto: 'token=T-9999', lista: ['Bearer BT-777'] };
  for (let i = 0; i < 9; i += 1) hondo = { nivel: hondo };
  const salida = JSON.stringify(redact({ internal: hondo }));
  for (const secreto of ['s3cr3t0-nivel10', 'T-9999', 'BT-777']) {
    assert.equal(salida.includes(secreto), false, `quedo expuesto a 10 niveles: ${secreto}`);
  }
  assert.ok(salida.includes('***'));
});

test('regresion 3a: los fallos de red y de DNS se clasifican como 503, no 500', () => {
  const textos = [
    'psql: error: could not translate host name "db" to address: Name or service not known',
    'psql: error: connection to server failed: Network is unreachable',
    'psql: error: connection to server at "db" failed: No route to host',
    'psql: error: connection to server at "db" (172.18.0.2), port 5432 failed: Connection timed out',
    'psql: error: could not connect to server: Connection refused'
  ];
  for (const texto of textos) {
    assert.equal(isUnavailable(texto), true, `no se detecto como indisponible: ${texto}`);
    const error = translatePostgresError(texto);
    assert.equal(error.statusCode, 503, `codigo incorrecto para: ${texto}`);
    assert.equal(error.code, 'DATABASE_UNAVAILABLE');
  }
});

test('regresion 3b: un error real del motor sigue siendo 500 y no 503', () => {
  const error = translatePostgresError('ERROR:  XX000: internal error in btree');
  assert.equal(error.statusCode, 500);
});

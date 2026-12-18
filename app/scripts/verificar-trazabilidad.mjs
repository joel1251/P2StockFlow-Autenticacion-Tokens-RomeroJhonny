// Verifica el contrato uniforme de respuesta, la protección de información
// sensible y la trazabilidad por requestId entre la API y los registros.
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const BASE = process.env.BASE_URL || `http://127.0.0.1:${process.env.PORT || 4300}`;
const OPERADOR = 'lab-operador-token';
const LOG = process.env.LOG_FILE || fileURLToPath(new URL('../logs/stockflow.ndjson', import.meta.url));
const comprobaciones = [];
const PROHIBIDO = /select |insert into|update .* set|postgres(ql)?:\/\/|password|contrase|pgpassword|sqlstate|lab_[0-9a-f]{8}|[A-Za-z]:\\\\Users|file:\/\/|at [A-Za-z]+ \(|pg_hba|ERROR:  |CONTEXT:/i;

function afirmar(nombre, condicion, detalle) {
  comprobaciones.push({ nombre, ok: Boolean(condicion), detalle });
  console.log(`${condicion ? 'OK ' : 'FALLA'} ${nombre}${detalle ? ` → ${detalle}` : ''}`);
}

async function call(method, path, { body, token = OPERADOR, requestId } = {}) {
  const response = await fetch(BASE + path, {
    method,
    headers: {
      'content-type': 'application/json',
      ...(token ? { authorization: `Bearer ${token}` } : {}),
      ...(requestId ? { 'x-request-id': requestId } : {})
    },
    ...(body !== undefined ? { body: JSON.stringify(body) } : {})
  });
  const raw = await response.text();
  let payload; try { payload = JSON.parse(raw); } catch { payload = { raw }; }
  return { status: response.status, header: response.headers.get('x-request-id'), raw, body: payload };
}

async function main() {
  const escenarios = [
    ['Validación', await call('POST', '/api/move', { body: { product: 'uno', source: 1, destination: 1, quantity: -1, actor: 'x' } })],
    ['Autenticación', await call('GET', '/api/state', { token: null })],
    ['Autorización', await call('POST', '/api/move', { token: 'lab-consulta-token', body: { product: 1, source: 1, destination: 2, quantity: 1 } })],
    ['Recurso inexistente', await call('GET', '/api/products/987654')],
    ['Conflicto de negocio', await call('POST', '/api/move', { body: { product: 2, source: 2, destination: 1, quantity: 9 } })],
    ['Restricción de PostgreSQL', await call('POST', '/api/products', { body: { name: 'Duplicado', sku: 'SF-001' } })],
    ['Error inesperado', await call('POST', '/api/lab/unexpected')],
    ['JSON malformado', await (async () => {
      const response = await fetch(`${BASE}/api/products`, {
        method: 'POST', headers: { 'content-type': 'application/json', authorization: `Bearer ${OPERADOR}` }, body: '{"name":'
      });
      const raw = await response.text();
      return { status: response.status, header: response.headers.get('x-request-id'), raw, body: JSON.parse(raw) };
    })()]
  ];

  // 1. Contrato uniforme de respuesta.
  for (const [nombre, respuesta] of escenarios) {
    const b = respuesta.body;
    const campos = typeof b.status === 'number' && typeof b.code === 'string' && typeof b.message === 'string' && typeof b.requestId === 'string';
    afirmar(`Contrato uniforme · ${nombre}`, campos && b.status === respuesta.status,
      `status=${b.status} code=${b.code} coincide con HTTP ${respuesta.status}`);
  }

  // 2. Ninguna respuesta divulga información interna.
  for (const [nombre, respuesta] of escenarios) {
    afirmar(`Sin información sensible · ${nombre}`, !PROHIBIDO.test(respuesta.raw),
      `${respuesta.raw.length} caracteres revisados`);
  }

  // 3. La cabecera X-Request-Id acompaña a cada respuesta y coincide con el cuerpo.
  for (const [nombre, respuesta] of escenarios) {
    afirmar(`Cabecera X-Request-Id · ${nombre}`, respuesta.header && respuesta.header === respuesta.body.requestId,
      respuesta.header || 'ausente');
  }

  // 4. El identificador entregado por el cliente se propaga.
  const propio = `postman-${Date.now()}`;
  const propagado = await call('GET', '/api/products/987654', { requestId: propio });
  afirmar('El requestId enviado por el cliente se conserva', propagado.body.requestId === propio, propio);

  // 5. Cada requestId localiza el fallo en los registros técnicos.
  const lineas = readFileSync(LOG, 'utf8').trim().split('\n').map((linea) => {
    try { return JSON.parse(linea); } catch { return null; }
  }).filter(Boolean);
  const trazas = [];
  for (const [nombre, respuesta] of [...escenarios, ['Propagación', propagado]]) {
    const registros = lineas.filter((r) => r.requestId === respuesta.body.requestId);
    const fallo = registros.find((r) => r.event === 'solicitud.fallida');
    afirmar(`Trazabilidad en registros · ${nombre}`,
      registros.length >= 2 && fallo && fallo.statusCode === respuesta.status,
      `${registros.length} registros · ${fallo ? `${fallo.level} ${fallo.code} ${fallo.statusCode}` : 'sin registro de fallo'}`);
    if (fallo) trazas.push({ escenario: nombre, requestId: respuesta.body.requestId, statusCode: fallo.statusCode, code: fallo.code, errorName: fallo.errorName, durationMs: fallo.durationMs });
  }

  // 6. El detalle técnico existe en el registro aunque no esté en la respuesta.
  const restriccion = escenarios.find(([nombre]) => nombre === 'Restricción de PostgreSQL')[1];
  const registroSql = lineas.find((r) => r.requestId === restriccion.body.requestId && r.event === 'solicitud.fallida');
  afirmar('El SQLSTATE queda en el registro interno y no en la respuesta',
    registroSql?.sqlstate === '23505' && !/23505/.test(restriccion.raw),
    `sqlstate registrado = ${registroSql?.sqlstate}`);

  // 7. Los registros no contienen credenciales en claro.
  const credenciales = lineas.filter((r) => /lab_[0-9a-f]{8}|"password"|"authorization"/i.test(JSON.stringify(r)));
  afirmar('Los registros no contienen credenciales en claro', credenciales.length === 0, `${lineas.length} registros revisados`);

  mkdirSync(new URL('../../resultados/', import.meta.url), { recursive: true });
  const salida = {
    ejecutadoEn: new Date().toISOString(), total: comprobaciones.length,
    aprobadas: comprobaciones.filter((c) => c.ok).length, comprobaciones, trazas
  };
  writeFileSync(new URL('../../resultados/trazabilidad.json', import.meta.url), JSON.stringify(salida, null, 2));
  console.log(`\nComprobaciones: ${salida.total} · correctas: ${salida.aprobadas}`);
  if (salida.aprobadas !== salida.total) process.exitCode = 1;
}

main().catch((error) => { console.error(error); process.exitCode = 1; });

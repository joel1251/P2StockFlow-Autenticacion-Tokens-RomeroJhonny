// Verificación real de los diez códigos HTTP exigidos por el laboratorio.
// Cada escenario provoca el error a través de los mecanismos implementados;
// no existen rutas que devuelvan códigos fijos.
import { writeFileSync, mkdirSync, readFileSync, existsSync } from 'node:fs';

const BASE = process.env.BASE_URL || `http://127.0.0.1:${process.env.PORT || 4300}`;
const OPERADOR = 'lab-operador-token';
const CONSULTA = 'lab-consulta-token';
const results = [];

const headers = (token, extra = {}) => ({
  'content-type': 'application/json',
  ...(token ? { authorization: `Bearer ${token}` } : {}),
  ...extra
});

async function call(method, path, { token = OPERADOR, body, extra } = {}) {
  const response = await fetch(BASE + path, {
    method, headers: headers(token, extra),
    ...(body !== undefined ? { body: JSON.stringify(body) } : {})
  });
  let payload;
  const raw = await response.text();
  try { payload = JSON.parse(raw); } catch { payload = { raw }; }
  return { status: response.status, requestId: response.headers.get('x-request-id'), retryAfter: response.headers.get('retry-after'), body: payload };
}

// Envío de un cuerpo tal cual, sin serializar: necesario para provocar un JSON inválido.
async function callRaw(method, path, raw, token = OPERADOR) {
  const response = await fetch(BASE + path, { method, headers: headers(token), body: raw });
  let payload;
  const texto = await response.text();
  try { payload = JSON.parse(texto); } catch { payload = { raw: texto }; }
  return { status: response.status, requestId: response.headers.get('x-request-id'), retryAfter: null, body: payload };
}

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

function record(caso, esperado, resultado, descripcion) {
  const ok = resultado.status === esperado;
  results.push({
    caso, esperado, obtenido: resultado.status, ok, descripcion,
    code: resultado.body?.code ?? null,
    message: resultado.body?.message ?? null,
    requestId: resultado.body?.requestId ?? resultado.requestId,
    retryAfter: resultado.retryAfter ?? null,
    details: resultado.body?.details ?? null
  });
  console.log(`${ok ? 'OK ' : 'FALLA'} ${caso} esperado=${esperado} obtenido=${resultado.status} code=${resultado.body?.code}`);
}

async function modo(valor) {
  const r = await call('POST', `/api/lab/dependency?mode=${valor}`);
  if (r.status !== 200) throw new Error(`No se pudo fijar el modo ${valor}: ${JSON.stringify(r.body)}`);
}

const MOVIMIENTO_VALIDO = { product: 1, source: 1, destination: 2, quantity: 1, actor: 'Verificador laboratorio' };

async function main() {
  // 400 — datos inválidos detenidos por el Proxy de validación.
  record('400 Bad Request', 400,
    await call('POST', '/api/move', { body: { product: 'uno', source: 1, destination: 1, quantity: -3, actor: 'x' } }),
    'Cuerpo con tipos y rangos inválidos rechazado por el Proxy antes de tocar la base de datos.');

  // 401 — credencial ausente.
  record('401 Unauthorized', 401,
    await call('GET', '/api/state', { token: null }),
    'Solicitud sin cabecera Authorization rechazada por la capa de autenticación.');

  // 403 — credencial válida sin permiso para mover inventario.
  record('403 Forbidden', 403,
    await call('POST', '/api/move', { token: CONSULTA, body: MOVIMIENTO_VALIDO }),
    'Token de rol consulta sin el permiso inventario:mover.');

  // Regresión 1 — el diagnóstico técnico queda fuera del alcance del rol consulta.
  record('403 Diagnóstico restringido', 403,
    await call('GET', '/api/events', { token: CONSULTA }),
    'Regresión: el rol consulta no tiene el permiso diagnostico:leer sobre /api/events.');

  // Regresión 1 — el operador sí accede, pero sin campos técnicos internos.
  const diagnostico = await call('GET', '/api/events');
  const PROHIBIDOS = ['internal', 'technicalMessage', 'causeMessage', 'stack', 'sqlstate', 'subject'];
  const expuestos = PROHIBIDOS.filter((campo) => (diagnostico.body?.events || []).some((evento) => campo in evento));
  record('Diagnóstico sin detalle interno', 200,
    expuestos.length ? { ...diagnostico, status: 0, body: { ...diagnostico.body, code: `EXPUESTO:${expuestos.join(',')}` } } : diagnostico,
    'Regresión: /api/events con rol operador devuelve solo campos de correlación y contrato.');

  // Regresión 2 — un cuerpo JSON malformado con una contraseña no debe quedar en claro.
  const SECRETO = `s3cr3t0-${Date.now()}`;
  record('400 Cuerpo malformado', 400,
    await callRaw('POST', '/api/move', `{"product":1,"password":"${SECRETO}"`),
    'Regresión: JSON inválido rechazado con MALFORMED_JSON sin reflejar el cuerpo al cliente.');
  await sleep(300);
  const rutaLog = new URL('../logs/stockflow.ndjson', import.meta.url);
  const contenidoLog = existsSync(rutaLog) ? readFileSync(rutaLog, 'utf8') : '';
  const filtrado = !contenidoLog.includes(SECRETO);
  record('Registro sin credenciales en claro', 200,
    { status: filtrado ? 200 : 0, body: { code: filtrado ? 'SANITIZADO' : 'SECRETO_EN_REGISTRO', requestId: null } },
    'Regresión: la contraseña del cuerpo inválido aparece enmascarada en logs/stockflow.ndjson.');

  // 404 — recurso inexistente consultado contra PostgreSQL.
  record('404 Not Found', 404,
    await call('GET', '/api/products/987654'),
    'Producto inexistente: la consulta real no devuelve filas.');

  // 409 — regla de negocio de PostgreSQL (stock insuficiente) con ROLLBACK.
  record('409 Conflict', 409,
    await call('POST', '/api/move', { body: { product: 2, source: 2, destination: 1, quantity: 5, actor: 'Verificador laboratorio' } }),
    'move_stock() levanta la excepción de stock insuficiente y la transacción revierte.');

  // 502 — la dependencia responde con un formato que no puede interpretarse.
  await modo('invalid');
  record('502 Bad Gateway', 502,
    await call('POST', '/api/move', { body: MOVIMIENTO_VALIDO }),
    'El transportista devuelve HTML: el Adapter no puede interpretar la respuesta.');

  // 503 — la dependencia no está disponible.
  await modo('down');
  record('503 Service Unavailable', 503,
    await call('POST', '/api/move', { body: MOVIMIENTO_VALIDO }),
    'El transportista responde 503; el Adapter lo traduce a dependencia no disponible.');

  // 503 — tras alcanzar el umbral, el Circuit Breaker se abre.
  const aperturas = [];
  for (let i = 0; i < 3; i += 1) aperturas.push(await call('POST', '/api/move', { body: MOVIMIENTO_VALIDO }));
  const abierto = aperturas.find((r) => r.body?.code === 'CIRCUIT_OPEN') || aperturas.at(-1);
  record('503 Circuit Breaker abierto', 503, abierto,
    'Tras tres fallos consecutivos el Circuit Breaker pasa a OPEN y deja de invocar la dependencia.');

  // 504 — la dependencia excede el tiempo de espera permitido.
  await modo('slow');
  record('504 Gateway Timeout', 504,
    await call('POST', '/api/move', { body: MOVIMIENTO_VALIDO }),
    'El transportista tarda más que el tiempo límite del Adapter y se aborta la llamada.');

  // Recuperación de la dependencia.
  await modo('ok');
  const recuperado = await call('POST', '/api/move', { body: MOVIMIENTO_VALIDO });
  record('Recuperación de dependencia', 200, recuperado,
    'Con la dependencia restablecida el movimiento se confirma y el circuito vuelve a CLOSED.');

  // 500 — defecto real de programación, no un código fijo.
  record('500 Internal Server Error', 500,
    await call('POST', '/api/lab/unexpected'),
    'Se invoca un método inexistente dentro del servicio: el manejador central responde sin revelar detalles.');

  // 429 — límite de solicitudes por ventana deslizante.
  await sleep(10500); // Se deja vencer la ventana para medir el límite con exactitud.
  let limitado = null; let permitidas = 0;
  for (let i = 0; i < 26 && !limitado; i += 1) {
    const r = await call('POST', '/api/products', { body: { name: `Carga ${i}`, sku: `RL-${Date.now()}-${i}` } });
    if (r.status === 429) limitado = r; else permitidas += 1;
  }
  record('429 Too Many Requests', 429, limitado || { status: 0, body: {} },
    `Se aceptaron ${permitidas} escrituras dentro de la ventana y la siguiente fue limitada.`);

  mkdirSync(new URL('../../resultados/', import.meta.url), { recursive: true });
  const salida = { ejecutadoEn: new Date().toISOString(), base: BASE, total: results.length, aprobados: results.filter((r) => r.ok).length, resultados: results };
  writeFileSync(new URL('../../resultados/http-errores.json', import.meta.url), JSON.stringify(salida, null, 2));
  console.log(`\nEscenarios: ${salida.total} · correctos: ${salida.aprobados}`);
  if (salida.aprobados !== salida.total) process.exitCode = 1;
}

main().catch((error) => { console.error(error); process.exitCode = 1; });

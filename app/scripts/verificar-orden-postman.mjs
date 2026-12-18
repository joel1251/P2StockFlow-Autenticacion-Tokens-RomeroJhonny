// Comprueba que la coleccion Postman puede ejecutarse de arriba hacia abajo sin
// interferencias entre escenarios. Recorre los elementos en el orden guardado,
// envia cada solicitud y compara el codigo obtenido con el que declara su propio
// guion de pruebas (const esperado = N). No sustituye al Collection Runner: solo
// valida el orden y el aislamiento de los escenarios.
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';

const coleccion = JSON.parse(readFileSync(new URL('../postman/StockFlow-Errores.postman_collection.json', import.meta.url), 'utf8'));
const entorno = JSON.parse(readFileSync(new URL('../postman/StockFlow-laboratorio.postman_environment.json', import.meta.url), 'utf8'));
const vars = Object.fromEntries((entorno.values || []).map((v) => [v.key, v.value]));
vars.baseUrl = process.env.BASE_URL || vars.baseUrl;

const resolver = (texto) => String(texto || '').replace(/\{\{(\w+)\}\}/g, (_, clave) => vars[clave] ?? '');
const esperadoDe = (item) => {
  for (const evento of item.event || []) {
    for (const linea of evento.script?.exec || []) {
      const m = /const esperado = (\d+)/.exec(linea);
      if (m) return Number(m[1]);
    }
  }
  return null;
};
const tienePrevio = (item) => (item.event || []).some((e) => e.listen === 'prerequest');

async function enviar(item) {
  const peticion = item.request;
  const cabeceras = {};
  for (const h of peticion.header || []) cabeceras[h.key] = resolver(h.value);
  const respuesta = await fetch(resolver(peticion.url.raw), {
    method: peticion.method,
    headers: cabeceras,
    ...(peticion.body?.raw ? { body: peticion.body.raw } : {})
  });
  let cuerpo = null;
  const texto = await respuesta.text();
  try { cuerpo = JSON.parse(texto); } catch { cuerpo = { raw: texto }; }
  return { status: respuesta.status, cuerpo };
}

const resultados = [];
for (const item of coleccion.item) {
  const esperado = esperadoDe(item);
  if (tienePrevio(item)) {
    // Emula el guion previo del escenario del Circuit Breaker: dos fallos mas.
    for (let i = 0; i < 2; i += 1) await enviar(item);
  }
  let intento = await enviar(item);
  if (esperado === 429 && intento.status !== 429) {
    // El escenario 429 necesita varias escrituras para agotar la ventana.
    for (let i = 0; i < 25 && intento.status !== 429; i += 1) {
      item.request.body.raw = item.request.body.raw.replace(/"sku":\s*"[^"]*"/, `"sku": "ORD-${Date.now()}-${i}"`);
      intento = await enviar(item);
    }
  }
  const ok = esperado === null ? intento.status < 400 : intento.status === esperado;
  resultados.push({ item: item.name, esperado, obtenido: intento.status, code: intento.cuerpo?.code ?? null, ok });
  console.log(`${ok ? 'OK ' : 'FALLA'} ${item.name} esperado=${esperado ?? '<200>'} obtenido=${intento.status} code=${intento.cuerpo?.code ?? '-'}`);
}

mkdirSync(new URL('../../resultados/', import.meta.url), { recursive: true });
const aprobados = resultados.filter((r) => r.ok).length;
writeFileSync(new URL('../../resultados/postman-orden.json', import.meta.url),
  JSON.stringify({ ejecutadoEn: new Date().toISOString(), total: resultados.length, aprobados, resultados }, null, 2));
console.log(`\nElementos: ${resultados.length} · correctos: ${aprobados}`);
if (aprobados !== resultados.length) process.exitCode = 1;

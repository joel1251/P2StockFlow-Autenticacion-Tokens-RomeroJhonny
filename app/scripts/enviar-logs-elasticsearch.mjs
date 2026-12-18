// Carga en Elasticsearch los registros reales generados por StockFlow.
// No se fabrican documentos: se envía tal cual el archivo logs/stockflow.ndjson.
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const ES = process.env.ELASTIC_URL || 'http://127.0.0.1:9200';
const INDICE = process.env.ELASTIC_INDEX || 'stockflow-lab';
const ARCHIVO = process.env.LOG_FILE || fileURLToPath(new URL('../logs/stockflow.ndjson', import.meta.url));

const registros = readFileSync(ARCHIVO, 'utf8').split('\n')
  .map((linea) => linea.trim()).filter(Boolean)
  .map((linea) => { try { return JSON.parse(linea); } catch { return null; } })
  .filter(Boolean);

if (!registros.length) {
  console.error(`No hay registros en ${ARCHIVO}. Ejecute primero las pruebas del laboratorio.`);
  process.exit(1);
}

// Plantilla mínima para que Discover reconozca la marca de tiempo y los códigos.
const mapeo = {
  mappings: {
    properties: {
      '@timestamp': { type: 'date' },
      level: { type: 'keyword' }, service: { type: 'keyword' }, environment: { type: 'keyword' },
      event: { type: 'keyword' }, code: { type: 'keyword' }, errorName: { type: 'keyword' },
      errorType: { type: 'keyword' }, dependency: { type: 'keyword' }, sqlstate: { type: 'keyword' },
      requestId: { type: 'keyword' }, method: { type: 'keyword' }, route: { type: 'keyword' },
      subject: { type: 'keyword' }, circuit: { type: 'keyword' }, transaction: { type: 'keyword' },
      statusCode: { type: 'integer' }, durationMs: { type: 'float' },
      message: { type: 'text' }, technicalMessage: { type: 'text' }, stack: { type: 'text' }
    }
  }
};

async function main() {
  const salud = await fetch(`${ES}/_cluster/health`).catch(() => null);
  if (!salud || !salud.ok) {
    console.error(`Elasticsearch no responde en ${ES}. Levante observabilidad/kibana-elastic con docker compose up -d.`);
    process.exit(1);
  }
  await fetch(`${ES}/${INDICE}`, { method: 'DELETE' }).catch(() => null);
  const creado = await fetch(`${ES}/${INDICE}`, {
    method: 'PUT', headers: { 'content-type': 'application/json' }, body: JSON.stringify(mapeo)
  });
  if (!creado.ok) {
    console.error(`No se pudo crear el índice ${INDICE}: ${await creado.text()}`);
    process.exit(1);
  }

  let enviados = 0;
  for (let i = 0; i < registros.length; i += 500) {
    const lote = registros.slice(i, i + 500);
    const cuerpo = lote.map((registro) => `${JSON.stringify({ index: { _index: INDICE } })}\n${JSON.stringify(registro)}`).join('\n') + '\n';
    const respuesta = await fetch(`${ES}/_bulk`, {
      method: 'POST', headers: { 'content-type': 'application/x-ndjson' }, body: cuerpo
    });
    const resultado = await respuesta.json();
    if (resultado.errors) {
      const primero = resultado.items.find((item) => item.index?.error);
      console.error('Elasticsearch rechazó documentos:', JSON.stringify(primero?.index?.error));
      process.exit(1);
    }
    enviados += lote.length;
  }
  await fetch(`${ES}/${INDICE}/_refresh`, { method: 'POST' });
  const conteo = await (await fetch(`${ES}/${INDICE}/_count`)).json();
  console.log(JSON.stringify({ indice: INDICE, archivo: ARCHIVO, enviados, documentosEnElIndice: conteo.count }, null, 2));
}

main().catch((error) => { console.error(error); process.exitCode = 1; });

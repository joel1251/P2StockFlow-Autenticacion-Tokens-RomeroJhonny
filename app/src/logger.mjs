// Registro estructurado en formato NDJSON.
// Destinos: consola, archivo (logs/stockflow.ndjson) y, opcionalmente,
// exportación OTLP/HTTP hacia Grafana Loki. El archivo es la fuente que
// consume el cargador de Elasticsearch/Kibana.
import { createWriteStream, mkdirSync } from 'node:fs';
import { dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const SERVICE = process.env.SERVICE_NAME || 'stockflow-lab';
const ENVIRONMENT = process.env.APP_ENV || 'laboratorio';
const OTLP_URL = process.env.OTLP_LOGS_URL || '';
const LOG_FILE = process.env.LOG_FILE ||
  fileURLToPath(new URL('../logs/stockflow.ndjson', import.meta.url));

const SEVERITY = { DEBUG: 5, INFO: 9, WARN: 13, ERROR: 17 };

// Claves cuyo valor nunca se escribe en los registros.
const REDACT = /^(password|contrasena|contraseña|authorization|token|apikey|api_key|pgpassword|secret)$/i;
const MASK = '***';

export function redact(value, depth = 0) {
  if (value === null || value === undefined) return value;
  // Mas alla del nivel maximo no se recorre la estructura, pero tampoco se
  // registra en bruto: se serializa y se enmascara como texto libre.
  if (depth > 6) {
    if (typeof value === 'string') return redactText(value);
    if (typeof value === 'object') {
      try {
        return redactText(JSON.stringify(value));
      } catch {
        return '[estructura no serializable]';
      }
    }
    return value;
  }
  if (Array.isArray(value)) return value.slice(0, 50).map((item) => redact(item, depth + 1));
  if (typeof value === 'object') {
    const output = {};
    for (const [key, item] of Object.entries(value)) {
      output[key] = REDACT.test(key) ? MASK : redact(item, depth + 1);
    }
    return output;
  }
  if (typeof value === 'string') return redactText(value);
  return value;
}

// Enmascara credenciales que viajan dentro de un texto: fragmentos de cuerpos
// de solicitud, cadenas de conexión o cabeceras copiadas en un mensaje de error.
// Se aplica a todo valor de texto registrado, incluso si el cuerpo era inválido.
const PATRONES_TEXTO = [
  // "password": "valor" / password=valor / token: valor, con o sin comillas.
  /(["']?)(password|passwd|pass|contrasena|contraseña|clave|secret|secreto|token|apikey|api[_-]?key|pgpassword|authorization)(["']?\s*[:=]\s*)("[^"]*"|'[^']*'|"[^"\n]*|'[^'\n]*|[^\s,;}&]+)/gi,
  // Credenciales embebidas en una cadena de conexión.
  /(postgres(?:ql)?:\/\/[^:\s]+:)[^@\s]+/gi,
  // Esquemas de autorización.
  /(bearer|basic)\s+[\w.\-+=\/]+/gi
];

export function redactText(value) {
  let texto = String(value);
  // El orden importa: primero los esquemas de autorización, para que el valor
  // del token no sobreviva al enmascarado de la clave que lo precede.
  texto = texto.replace(PATRONES_TEXTO[2], (coincidencia, esquema) => `${esquema} ${MASK}`);
  texto = texto.replace(PATRONES_TEXTO[1], `$1${MASK}`);
  texto = texto.replace(PATRONES_TEXTO[0], (coincidencia, abre, clave, medio) => `${abre}${clave}${medio}"${MASK}"`);
  return texto.slice(0, 1000);
}

let stream = null;
function fileStream() {
  if (stream) return stream;
  try {
    mkdirSync(dirname(LOG_FILE), { recursive: true });
    stream = createWriteStream(LOG_FILE, { flags: 'a' });
    stream.on('error', () => { stream = null; });
  } catch {
    stream = null; // La aplicación sigue operando aunque no pueda escribir el archivo.
  }
  return stream;
}

const asAttribute = (key, value) => ({
  key,
  value: typeof value === 'number' && Number.isFinite(value)
    ? { intValue: String(Math.round(value)) }
    : { stringValue: String(value) }
});

async function exportOtlp(record) {
  if (!OTLP_URL) return;
  const attributes = Object.entries(record)
    .filter(([key, value]) => !['@timestamp', 'level', 'event', 'service'].includes(key) &&
      value !== null && value !== undefined && typeof value !== 'object')
    .map(([key, value]) => asAttribute(key, value));
  const payload = {
    resourceLogs: [{
      resource: { attributes: [
        asAttribute('service.name', SERVICE),
        asAttribute('deployment.environment.name', ENVIRONMENT)
      ] },
      scopeLogs: [{
        scope: { name: 'stockflow-gestion-errores' },
        logRecords: [{
          timeUnixNano: String(BigInt(Date.parse(record['@timestamp'])) * 1000000n),
          severityNumber: SEVERITY[record.level] || 9,
          severityText: record.level,
          body: { stringValue: record.event },
          attributes
        }]
      }]
    }]
  };
  try {
    const response = await fetch(OTLP_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
      signal: AbortSignal.timeout(1800)
    });
    if (!response.ok) console.warn(`[OTLP] Respuesta ${response.status} del recolector.`);
  } catch {
    console.warn('[OTLP] No se pudo enviar el registro; la aplicación continúa.');
  }
}

export const memoryEvents = [];

export function log(level, event, data = {}) {
  const record = {
    '@timestamp': new Date().toISOString(),
    level,
    service: SERVICE,
    environment: ENVIRONMENT,
    event,
    ...redact(data)
  };
  const line = JSON.stringify(record);
  console.log(line);
  fileStream()?.write(line + '\n');
  memoryEvents.push(record);
  if (memoryEvents.length > 300) memoryEvents.shift();
  void exportOtlp(record);
  return record;
}

export const logInfo = (event, data) => log('INFO', event, data);
export const logWarn = (event, data) => log('WARN', event, data);
export const logError = (event, data) => log('ERROR', event, data);
export const logFile = () => LOG_FILE;

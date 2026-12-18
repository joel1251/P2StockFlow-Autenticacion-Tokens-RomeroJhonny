// Servicio de transporte simulado (dependencia externa de StockFlow).
// Los modos de falla están DESACTIVADOS por defecto y sólo pueden activarse
// cuando LAB_FAULTS=on, es decir, en el entorno local de pruebas.
import { createServer } from 'node:http';
import { randomUUID } from 'node:crypto';

const PORT = Number(process.env.TRANSPORT_PORT || 4301);
const FAULTS_ENABLED = String(process.env.LAB_FAULTS || 'off').toLowerCase() === 'on';

// 'ok' | 'down' (503) | 'invalid' (respuesta ilegible) | 'slow' (expira el tiempo)
let mode = 'ok';
const MODES = ['ok', 'down', 'invalid', 'slow'];

function send(res, status, body, type = 'application/json') {
  res.writeHead(status, { 'content-type': type });
  res.end(typeof body === 'string' ? body : JSON.stringify(body));
}

const server = createServer(async (req, res) => {
  const url = new URL(req.url, 'http://127.0.0.1');

  if (req.method === 'GET' && url.pathname === '/status') {
    return send(res, 200, { mode, faultsEnabled: FAULTS_ENABLED });
  }

  if (req.method === 'POST' && url.pathname === '/mode') {
    if (!FAULTS_ENABLED) {
      return send(res, 403, { status: 403, code: 'FAULTS_DISABLED', message: 'Las simulaciones de falla están desactivadas en este entorno.' });
    }
    const requested = url.searchParams.get('value') || 'ok';
    if (!MODES.includes(requested)) {
      return send(res, 400, { status: 400, code: 'INVALID_MODE', message: `Modo no soportado. Use uno de: ${MODES.join(', ')}.` });
    }
    mode = requested;
    return send(res, 200, { mode });
  }

  // Compatibilidad con el taller anterior.
  if (req.method === 'POST' && url.pathname === '/fail') {
    if (!FAULTS_ENABLED) return send(res, 403, { status: 403, code: 'FAULTS_DISABLED', message: 'Las simulaciones de falla están desactivadas en este entorno.' });
    mode = 'down';
    return send(res, 200, { mode });
  }
  if (req.method === 'POST' && url.pathname === '/recover') {
    mode = 'ok';
    return send(res, 200, { mode });
  }

  if (req.method === 'POST' && url.pathname === '/dispatch') {
    if (mode === 'down') {
      return send(res, 503, { status: 503, code: 'TRANSPORT_DOWN', message: 'Transportista sin disponibilidad.' });
    }
    if (mode === 'invalid') {
      return send(res, 200, '<html>mantenimiento del portal del transportista</html>', 'text/html');
    }
    if (mode === 'slow') {
      await new Promise((resolve) => setTimeout(resolve, Number(process.env.TRANSPORT_SLOW_MS || 6000)));
    }
    return send(res, 200, { resultCode: 'ACCEPTED', ticket: randomUUID() });
  }

  return send(res, 404, { status: 404, code: 'NOT_FOUND', message: 'Recurso no encontrado en el servicio de transporte.' });
});

server.listen(PORT, process.env.BIND_HOST || '127.0.0.1', () => {
  console.log(JSON.stringify({ at: new Date().toISOString(), service: 'transporte-simulado', port: PORT, faultsEnabled: FAULTS_ENABLED }));
});

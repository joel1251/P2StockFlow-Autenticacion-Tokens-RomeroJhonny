// Punto de entrada de StockFlow. Contiene el manejador centralizado de
// excepciones: ninguna ruta construye por su cuenta una respuesta de error.
import { createServer } from 'node:http';
import { pathToFileURL } from 'node:url';
import { randomUUID } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { Postgres, ProductRepository, InventoryRepository } from './db.mjs';
import { EventBus, AuditObserver, NotificationObserver, CircuitBreaker, TransportAdapter, MovementProxy } from './patterns.mjs';
import { MovementService } from './service.mjs';
import { authenticate, authorize } from './auth.mjs';
import { eventoPublico } from './diagnostico.mjs';
import { writeLimiter, readLimiter } from './ratelimit.mjs';
import {
  AppError, ValidationError, NotFoundError, ConflictError, isAppError,
  errorResponse, errorTelemetry
} from './errors.mjs';
import { log, logInfo, logError, logWarn, memoryEvents, logFile } from './logger.mjs';

const PORT = Number(process.env.PORT || 4300);
const LAB_FAULTS = String(process.env.LAB_FAULTS || 'off').toLowerCase() === 'on';
const MAX_BODY_BYTES = Number(process.env.MAX_BODY_BYTES || 16 * 1024);

const db = new Postgres();
const products = new ProductRepository(db);
const inventory = new InventoryRepository(db);
const breaker = new CircuitBreaker({ limit: 3, timeout: Number(process.env.CIRCUIT_TIMEOUT_MS || 5000) });
const transport = new TransportAdapter();
const bus = new EventBus()
  .subscribe(new AuditObserver((type, event) => logInfo('observador.auditoria', { observer: type, ...event })))
  .subscribe(new NotificationObserver((type, event) => logInfo('observador.notificacion', { observer: type, ...event })));
const service = new MovementService({ repository: inventory, bus, breaker, transport });
const proxy = new MovementProxy(service);

function readBody(req) {
  return new Promise((resolve, reject) => {
    let size = 0; const chunks = [];
    req.on('data', (chunk) => {
      size += chunk.length;
      if (size > MAX_BODY_BYTES) {
        reject(new ValidationError('El cuerpo de la solicitud excede el tamaño permitido.',
          { code: 'PAYLOAD_TOO_LARGE', details: { maximoBytes: MAX_BODY_BYTES } }));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => resolve(Buffer.concat(chunks).toString('utf8')));
    req.on('error', reject);
  });
}

async function jsonBody(req) {
  const raw = await readBody(req);
  if (!raw.trim()) {
    throw new ValidationError('Se esperaba un cuerpo JSON en la solicitud.', { code: 'EMPTY_BODY' });
  }
  let parsed;
  try {
    parsed = JSON.parse(raw);
  } catch (error) {
    throw new ValidationError('El cuerpo de la solicitud no es un JSON válido.',
      { code: 'MALFORMED_JSON', cause: error, internal: { sample: raw.slice(0, 120) } });
  }
  if (parsed === null || typeof parsed !== 'object' || Array.isArray(parsed)) {
    throw new ValidationError('El cuerpo de la solicitud debe ser un objeto JSON.', { code: 'INVALID_BODY' });
  }
  return parsed;
}

function clientKey(req, identity) {
  return identity?.subject ? `subject:${identity.subject}` : `ip:${req.socket.remoteAddress || 'desconocida'}`;
}

function validateProductPayload(body) {
  const errors = [];
  const name = typeof body.name === 'string' ? body.name.trim() : '';
  const sku = typeof body.sku === 'string' ? body.sku.trim().toUpperCase() : '';
  if (name.length < 3 || name.length > 80) errors.push({ campo: 'name', motivo: 'Debe tener entre 3 y 80 caracteres.' });
  if (!/^[A-Z0-9-]{3,50}$/.test(sku)) errors.push({ campo: 'sku', motivo: 'Debe tener entre 3 y 50 caracteres alfanuméricos o guiones.' });
  if (errors.length) throw new ValidationError('Los datos del producto son inválidos.', { details: { errores: errors } });
  return { name, sku };
}

function parseId(value) {
  if (!/^\d{1,9}$/.test(String(value))) {
    throw new ValidationError('El identificador del producto debe ser un entero positivo.',
      { code: 'INVALID_IDENTIFIER', details: { campo: 'product_id' } });
  }
  return Number(value);
}

function requireLab() {
  if (!LAB_FAULTS) {
    throw new AppError(403, 'FAULTS_DISABLED',
      'Las simulaciones controladas de fallos están desactivadas en este entorno.',
      { type: 'autorizacion' });
  }
}

async function route(req, res, context) {
  const { url, requestId } = context;
  const path = url.pathname;

  if (req.method === 'GET' && (path === '/' || path === '/index.html')) {
    const html = await readFile(new URL('../public/index.html', import.meta.url));
    res.writeHead(200, { 'content-type': 'text/html; charset=utf-8', 'x-request-id': requestId });
    return res.end(html);
  }

  if (req.method === 'GET' && path === '/api/health') {
    await db.health();
    return { status: 'ok', circuit: breaker.snapshot() };
  }

  // Desde aquí toda ruta exige credenciales.
  const identity = authenticate(req);
  context.identity = identity;

  if (req.method === 'GET') readLimiter.check(clientKey(req, identity));
  else writeLimiter.check(clientKey(req, identity));

  if (req.method === 'GET' && path === '/api/state') {
    authorize(identity, 'inventario:leer');
    return { ...(await inventory.snapshot()), circuit: breaker.snapshot() };
  }

  if (req.method === 'GET' && path === '/api/events') {
    // Diagnostico: solo el rol operador. El rol consulta no tiene este permiso.
    authorize(identity, 'diagnostico:leer');
    return { events: memoryEvents.slice(-50).map(eventoPublico), logFile: 'logs/stockflow.ndjson' };
  }

  if (req.method === 'POST' && path === '/api/move') {
    authorize(identity, 'inventario:mover');
    const body = await jsonBody(req);
    if (body.fail === true) requireLab();
    return proxy.move({ ...body, actor: identity.subject });
  }

  if (req.method === 'GET' && path === '/api/products') {
    authorize(identity, 'inventario:leer');
    return { products: await products.list() };
  }

  if (req.method === 'GET' && path.startsWith('/api/products/')) {
    authorize(identity, 'inventario:leer');
    const id = parseId(path.slice('/api/products/'.length));
    const product = await products.find(id);
    if (!product) throw new NotFoundError(`No existe un producto con identificador ${id}.`, { internal: { id } });
    return { product };
  }

  if (req.method === 'POST' && path === '/api/products') {
    authorize(identity, 'productos:escribir');
    const { name, sku } = validateProductPayload(await jsonBody(req));
    return { product: await products.create(name, sku) };
  }

  if (req.method === 'PUT' && path.startsWith('/api/products/')) {
    authorize(identity, 'productos:escribir');
    const id = parseId(path.slice('/api/products/'.length));
    const { name, sku } = validateProductPayload(await jsonBody(req));
    return { product: await products.update(id, name, sku) };
  }

  if (req.method === 'DELETE' && path.startsWith('/api/products/')) {
    authorize(identity, 'productos:escribir');
    const id = parseId(path.slice('/api/products/'.length));
    return { product: await products.remove(id) };
  }

  if (req.method === 'GET' && path === '/api/external') {
    authorize(identity, 'inventario:leer');
    const result = await breaker.execute(() => transport.authorize({ product: 0, source: 0, destination: 0, quantity: 0 }));
    return { transport: result, circuit: breaker.snapshot() };
  }

  // Control del entorno local de pruebas (sólo con LAB_FAULTS=on).
  if (req.method === 'POST' && path === '/api/lab/dependency') {
    authorize(identity, 'dependencias:administrar');
    requireLab();
    const value = url.searchParams.get('mode') || 'ok';
    const response = await fetch(`${transport.baseUrl}/mode?value=${encodeURIComponent(value)}`, { method: 'POST' });
    const payload = await response.json();
    if (!response.ok) throw new ConflictError('El servicio de transporte rechazó el cambio de modo.', { details: payload });
    breaker.failures = 0; breaker.state = 'CLOSED';
    logWarn('laboratorio.dependencia', { mode: payload.mode });
    return { dependency: payload, circuit: breaker.snapshot() };
  }

  if (req.method === 'POST' && path === '/api/lab/unexpected') {
    authorize(identity, 'dependencias:administrar');
    requireLab();
    // Defecto real de programación: se invoca un método inexistente. El
    // manejador centralizado debe convertirlo en 500 sin revelar detalles.
    const registro = await inventory.snapshot();
    return registro.inventory.reduceByWarehouse();
  }

  throw new NotFoundError('La ruta solicitada no existe en la API de StockFlow.',
    { code: 'ROUTE_NOT_FOUND', details: { metodo: req.method, ruta: path } });
}

export async function handleRequest(req, res) {
  const started = Date.now();
  const inbound = req.headers['x-request-id'];
  const requestId = typeof inbound === 'string' && /^[\w-]{8,64}$/.test(inbound) ? inbound : randomUUID();
  const url = new URL(req.url, `http://${req.headers.host || '127.0.0.1'}`);
  const context = { url, requestId, identity: null };
  res.setHeader('x-request-id', requestId);

  logInfo('solicitud.recibida', { requestId, method: req.method, route: url.pathname });

  try {
    const payload = await route(req, res, context);
    if (res.writableEnded) return;
    res.writeHead(200, { 'content-type': 'application/json; charset=utf-8' });
    res.end(JSON.stringify({ requestId, ...payload }));
    logInfo('solicitud.completada', {
      requestId, method: req.method, route: url.pathname, statusCode: 200,
      durationMs: Date.now() - started, subject: context.identity?.subject || null
    });
  } catch (error) {
    // Manejador centralizado: único lugar donde un error se convierte en respuesta.
    const known = isAppError(error);
    const body = errorResponse(error, requestId, { circuit: breaker.snapshot() });
    const headers = { 'content-type': 'application/json; charset=utf-8' };
    if (body.retryAfterSeconds) headers['retry-after'] = String(body.retryAfterSeconds);
    if (!res.writableEnded) {
      res.writeHead(body.status, headers);
      res.end(JSON.stringify(body));
    }
    log(known && body.status < 500 ? 'WARN' : 'ERROR', 'solicitud.fallida', {
      requestId, method: req.method, route: url.pathname, statusCode: body.status,
      code: body.code, durationMs: Date.now() - started,
      subject: context.identity?.subject || null, circuit: breaker.state,
      ...errorTelemetry(error)
    });
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  createServer(handleRequest).listen(PORT, '127.0.0.1', () => {
    logInfo('servidor.iniciado', { port: PORT, labFaults: LAB_FAULTS, logFile: logFile() });
  });
}

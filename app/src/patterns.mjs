// Patrones de diseño reutilizados del taller anterior, ampliados con el
// tratamiento diferenciado de errores de dependencias externas.
import { AppError, ValidationError, ConflictError, ExternalDependencyError, ERROR_TYPES } from './errors.mjs';
import { logInfo, logWarn } from './logger.mjs';

// ---------- Observer ----------
export class EventBus {
  constructor() { this.observers = []; }
  subscribe(observer) { this.observers.push(observer); return this; }
  publish(event) { for (const observer of this.observers) observer.notify(event); }
}

export class AuditObserver {
  constructor(sink) { this.sink = sink; }
  notify(event) { this.sink('AUDIT', event); }
}

export class NotificationObserver {
  constructor(sink) { this.sink = sink; }
  notify(event) { if (event.quantity >= 5) this.sink('NOTIFY', event); }
}

// ---------- Circuit Breaker ----------
export class CircuitBreaker {
  constructor({ limit = 3, timeout = 5000, name = 'transporte' } = {}) {
    this.limit = limit; this.timeout = timeout; this.name = name;
    this.failures = 0; this.state = 'CLOSED'; this.openedAt = 0; this.probing = false;
  }

  snapshot() { return { name: this.name, state: this.state, failures: this.failures, limit: this.limit }; }

  transition(state, reason) {
    if (this.state === state) return;
    this.state = state;
    logWarn('circuito.transicion', { circuit: this.name, state, reason, failures: this.failures });
  }

  async execute(fn) {
    if (this.state === 'OPEN') {
      if (Date.now() - this.openedAt < this.timeout) {
        throw new ExternalDependencyError(503, 'CIRCUIT_OPEN',
          'El servicio de transporte está fuera de servicio momentáneamente. Intente más tarde.',
          { dependency: this.name, retryable: true, details: { circuito: 'OPEN' } });
      }
      this.transition('HALF_OPEN', 'tiempo de espera cumplido');
    }
    if (this.state === 'HALF_OPEN') {
      if (this.probing) {
        throw new ExternalDependencyError(503, 'CIRCUIT_PROBE_IN_PROGRESS',
          'Se está verificando la recuperación del servicio de transporte. Intente en unos segundos.',
          { dependency: this.name, retryable: true, details: { circuito: 'HALF_OPEN' } });
      }
      this.probing = true;
    }
    try {
      const result = await fn();
      this.failures = 0; this.probing = false;
      this.transition('CLOSED', 'operación exitosa');
      return result;
    } catch (error) {
      this.probing = false;
      this.failures += 1;
      if (this.failures >= this.limit) {
        this.openedAt = Date.now();
        this.transition('OPEN', `se alcanzó el umbral de ${this.limit} fallos`);
      }
      throw error;
    }
  }
}

// ---------- Adapter ----------
// Traduce el protocolo del transportista a errores de dominio: 502 cuando la
// respuesta es inválida, 503 cuando no está disponible, 504 cuando expira.
export class TransportAdapter {
  constructor(baseUrl = process.env.TRANSPORT_URL || 'http://127.0.0.1:4301', timeoutMs = Number(process.env.TRANSPORT_TIMEOUT_MS || 2000)) {
    this.baseUrl = baseUrl; this.timeoutMs = timeoutMs;
  }

  async authorize(order) {
    const started = Date.now();
    let response;
    try {
      response = await fetch(`${this.baseUrl}/dispatch`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(order),
        signal: AbortSignal.timeout(this.timeoutMs)
      });
    } catch (error) {
      const expired = error?.name === 'TimeoutError' || error?.name === 'AbortError';
      if (expired) {
        throw new ExternalDependencyError(504, 'DEPENDENCY_TIMEOUT',
          'El servicio de transporte no respondió dentro del tiempo permitido.',
          { dependency: 'transporte', retryable: true, details: { tiempoLimiteMs: this.timeoutMs }, cause: error, internal: { durationMs: Date.now() - started } });
      }
      throw new ExternalDependencyError(503, 'DEPENDENCY_UNAVAILABLE',
        'El servicio de transporte no está disponible en este momento.',
        { dependency: 'transporte', retryable: true, cause: error, internal: { reason: error?.message } });
    }

    if (response.status >= 500) {
      throw new ExternalDependencyError(503, 'DEPENDENCY_UNAVAILABLE',
        'El servicio de transporte rechazó la solicitud por indisponibilidad.',
        { dependency: 'transporte', retryable: true, internal: { upstreamStatus: response.status } });
    }

    let payload;
    const raw = await response.text();
    try {
      payload = JSON.parse(raw);
    } catch (error) {
      throw new ExternalDependencyError(502, 'BAD_DEPENDENCY_RESPONSE',
        'La respuesta del servicio de transporte no pudo interpretarse.',
        { dependency: 'transporte', cause: error, internal: { upstreamStatus: response.status, sample: raw.slice(0, 120) } });
    }

    if (!response.ok || typeof payload?.resultCode !== 'string') {
      throw new ExternalDependencyError(502, 'BAD_DEPENDENCY_RESPONSE',
        'El servicio de transporte devolvió una respuesta con formato inesperado.',
        { dependency: 'transporte', internal: { upstreamStatus: response.status, keys: Object.keys(payload || {}) } });
    }
    if (payload.resultCode !== 'ACCEPTED') {
      throw new ConflictError('El transportista rechazó el despacho solicitado.',
        { code: 'TRANSPORT_REJECTED', details: { resultado: payload.resultCode } });
    }
    logInfo('dependencia.respuesta', { dependency: 'transporte', durationMs: Date.now() - started, ticket: payload.ticket });
    return { ticket: payload.ticket ?? null, durationMs: Date.now() - started };
  }
}

// ---------- Proxy ----------
// Primera barrera de validación: nada llega al servicio ni a la base de datos
// sin tipo y rango correctos.
export class MovementProxy {
  constructor(service) { this.service = service; }

  static validate(request) {
    const errors = [];
    const actor = typeof request.actor === 'string' ? request.actor.trim() : '';
    if (actor.length < 3 || actor.length > 60) errors.push({ campo: 'actor', motivo: 'Debe tener entre 3 y 60 caracteres.' });
    for (const field of ['product', 'source', 'destination', 'quantity']) {
      const value = request[field];
      if (!Number.isInteger(value) || value <= 0) errors.push({ campo: field, motivo: 'Debe ser un entero positivo.' });
    }
    if (Number.isInteger(request.quantity) && request.quantity > 1000) {
      errors.push({ campo: 'quantity', motivo: 'No puede superar 1000 unidades por movimiento.' });
    }
    if (request.fail !== undefined && typeof request.fail !== 'boolean') {
      errors.push({ campo: 'fail', motivo: 'Debe ser un valor booleano.' });
    }
    if (errors.length) {
      throw new ValidationError('La solicitud de movimiento contiene datos inválidos.', { details: { errores: errors } });
    }
    if (request.source === request.destination) {
      throw new ConflictError('El origen y el destino del movimiento no pueden coincidir.', { code: 'SAME_WAREHOUSE' });
    }
    return { ...request, actor };
  }

  async move(request) {
    const clean = MovementProxy.validate(request);
    return this.service.execute(clean);
  }
}

export { AppError, ERROR_TYPES };

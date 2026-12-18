// Jerarquía de excepciones de la capa de servicios de StockFlow.
// Cada excepción transporta un código HTTP, un código máquina estable y un
// mensaje apto para el cliente. Los detalles técnicos viajan en `internal`
// y nunca se serializan en la respuesta HTTP.

export const ERROR_TYPES = {
  VALIDATION: 'validacion',
  AUTHENTICATION: 'autenticacion',
  AUTHORIZATION: 'autorizacion',
  NOT_FOUND: 'recurso',
  BUSINESS: 'negocio',
  RATE_LIMIT: 'limitacion',
  PERSISTENCE: 'persistencia',
  DEPENDENCY: 'dependencia',
  UNEXPECTED: 'inesperado'
};

export class AppError extends Error {
  constructor(statusCode, code, message, options = {}) {
    super(message, options.cause ? { cause: options.cause } : undefined);
    this.name = new.target.name;
    this.statusCode = statusCode;
    this.code = code;
    this.type = options.type || ERROR_TYPES.UNEXPECTED;
    this.details = options.details || null;      // Información segura para el cliente.
    this.internal = options.internal || null;    // Solo para los registros técnicos.
    this.transaction = options.transaction || null;
    this.retryable = options.retryable === true;
    this.expected = true;                        // Error conocido y clasificado.
  }
}

export class ValidationError extends AppError {
  constructor(message, options = {}) {
    super(400, options.code || 'VALIDATION_ERROR', message,
      { ...options, type: ERROR_TYPES.VALIDATION });
  }
}
export class AuthenticationError extends AppError {
  constructor(message = 'Credenciales ausentes o inválidas.', options = {}) {
    super(401, options.code || 'UNAUTHENTICATED', message, { ...options, type: ERROR_TYPES.AUTHENTICATION });
  }
}
export class AuthorizationError extends AppError {
  constructor(message = 'La credencial no tiene permisos para la operación.', options = {}) {
    super(403, options.code || 'FORBIDDEN', message, { ...options, type: ERROR_TYPES.AUTHORIZATION });
  }
}
export class NotFoundError extends AppError {
  constructor(message = 'El recurso solicitado no existe.', options = {}) {
    super(404, options.code || 'NOT_FOUND', message, { ...options, type: ERROR_TYPES.NOT_FOUND });
  }
}
export class ConflictError extends AppError {
  constructor(message, options = {}) {
    super(409, options.code || 'BUSINESS_CONFLICT', message, { ...options, type: ERROR_TYPES.BUSINESS });
  }
}
export class RateLimitError extends AppError {
  constructor(message = 'Se superó el límite de solicitudes permitido.', options = {}) {
    super(429, options.code || 'RATE_LIMIT_EXCEEDED', message,
      { ...options, type: ERROR_TYPES.RATE_LIMIT, retryable: true });
    this.retryAfterSeconds = options.retryAfterSeconds || 1;
  }
}
export class PersistenceError extends AppError {
  // Errores originados en PostgreSQL que no son conflictos de negocio.
  constructor(statusCode, code, message, options = {}) {
    super(statusCode, code, message, { ...options, type: ERROR_TYPES.PERSISTENCE });
    this.sqlstate = options.sqlstate || null;
  }
}
export class ExternalDependencyError extends AppError {
  // 502 respuesta inválida · 503 indisponible · 504 tiempo de espera agotado.
  constructor(statusCode, code, message, options = {}) {
    super(statusCode, code, message, { ...options, type: ERROR_TYPES.DEPENDENCY, retryable: true });
    this.dependency = options.dependency || 'desconocida';
  }
}

export const isAppError = (error) => error instanceof AppError;

// Mensajes genéricos para los fallos no clasificados: evitan divulgar detalles internos.
const SAFE_FALLBACK = {
  status: 500,
  code: 'INTERNAL_ERROR',
  message: 'Ocurrió un error inesperado al procesar la solicitud.'
};

// Patrones que nunca deben aparecer en el cuerpo entregado al cliente.
const SENSITIVE = [
  /\b(select|insert|update|delete|from|where|join)\b/i,
  /postgres(ql)?:\/\//i, /password|contrase[ñn]a|secret|token|api[_-]?key/i,
  /[A-Za-z]:\\|\/(usr|home|var|app)\//, /\bat\s+\w+\s+\(/
];

export function sanitizeMessage(message) {
  const text = String(message ?? '');
  if (!text) return SAFE_FALLBACK.message;
  return SENSITIVE.some((pattern) => pattern.test(text)) ? SAFE_FALLBACK.message : text;
}

// Manejador central: traduce cualquier excepción al contrato uniforme de la API.
export function errorResponse(error, requestId, extra = {}) {
  const known = isAppError(error);
  const status = known ? error.statusCode : SAFE_FALLBACK.status;
  const code = known ? error.code : SAFE_FALLBACK.code;
  const message = known ? sanitizeMessage(error.message) : SAFE_FALLBACK.message;
  const body = { status, code, message, requestId };
  if (known && error.details) body.details = error.details;
  if (known && error.transaction) body.transaction = error.transaction;
  if (extra.circuit) body.circuit = extra.circuit;
  if (known && error.retryAfterSeconds) body.retryAfterSeconds = error.retryAfterSeconds;
  body.error = message; // Compatibilidad con la interfaz web existente.
  return body;
}

// Detalle técnico destinado exclusivamente a los registros internos.
export function errorTelemetry(error) {
  const known = isAppError(error);
  return {
    errorName: error?.name || 'Error',
    errorType: known ? error.type : ERROR_TYPES.UNEXPECTED,
    expected: known,
    sqlstate: error?.sqlstate || null,
    dependency: error?.dependency || null,
    internal: known ? error.internal : null,
    technicalMessage: String(error?.message ?? '').slice(0, 600),
    causeMessage: error?.cause ? String(error.cause.message ?? error.cause).slice(0, 300) : null,
    stack: String(error?.stack ?? '').split('\n').slice(0, 6).join(' | ')
  };
}

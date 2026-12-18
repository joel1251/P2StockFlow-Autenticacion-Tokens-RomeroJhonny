// Proyeccion segura de un registro de diagnostico. El endpoint /api/events solo
// devuelve campos de correlacion y contrato: nunca trazas, mensajes tecnicos
// del motor, datos internos ni codigos SQLSTATE.
export const CAMPOS_PUBLICOS = ['@timestamp', 'level', 'event', 'requestId', 'method', 'route', 'statusCode', 'code', 'durationMs', 'errorType', 'expected', 'circuit'];

export function eventoPublico(registro) {
  const salida = {};
  if (!registro || typeof registro !== 'object') return salida;
  for (const campo of CAMPOS_PUBLICOS) {
    if (registro[campo] !== undefined) salida[campo] = registro[campo];
  }
  return salida;
}

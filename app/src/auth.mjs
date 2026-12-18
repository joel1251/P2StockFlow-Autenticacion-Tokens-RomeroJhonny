// Autenticación por token portador y autorización por rol.
// Las credenciales son exclusivamente de prueba para el entorno local.
import { timingSafeEqual } from 'node:crypto';
import { AuthenticationError, AuthorizationError } from './errors.mjs';
import { trustedIdentities } from './identity-context.mjs';

const DEFAULT_TOKENS = [
  'lab-operador-token:operador:Jhonny Romero',
  'lab-consulta-token:consulta:Auditor de pruebas'
];

function parseTokens(raw) {
  const map = new Map();
  for (const entry of String(raw).split(',').map((s) => s.trim()).filter(Boolean)) {
    const [token, role, ...name] = entry.split(':');
    if (token && role) map.set(token, { role, name: name.join(':') || role });
  }
  return map;
}

const TOKENS = parseTokens(process.env.API_TOKENS || DEFAULT_TOKENS.join(','));

// Permisos por rol. `consulta` solo lee; `operador` opera el inventario.
const PERMISSIONS = {
  operador: ['inventario:leer', 'inventario:mover', 'productos:escribir', 'dependencias:administrar', 'diagnostico:leer'],
  consulta: ['inventario:leer']
};

function equal(a, b) {
  const left = Buffer.from(String(a));
  const right = Buffer.from(String(b));
  return left.length === right.length && timingSafeEqual(left, right);
}

export function authenticate(req) {
  if (trustedIdentities.has(req)) return trustedIdentities.get(req);
  const header = req.headers['authorization'];
  if (!header || typeof header !== 'string') {
    throw new AuthenticationError('Se requiere una credencial válida en la cabecera Authorization.',
      { internal: { reason: 'cabecera ausente' } });
  }
  const match = /^Bearer\s+(.+)$/i.exec(header.trim());
  if (!match) {
    throw new AuthenticationError('El esquema de autenticación debe ser Bearer.',
      { internal: { reason: 'esquema inválido' } });
  }
  const candidate = match[1].trim();
  for (const [token, identity] of TOKENS) {
    if (equal(token, candidate)) return { ...identity, subject: identity.name };
  }
  throw new AuthenticationError('La credencial proporcionada no es válida.',
    { internal: { reason: 'token desconocido' } });
}

export function authorize(identity, permission) {
  const granted = PERMISSIONS[identity?.role] || [];
  if (!granted.includes(permission)) {
    throw new AuthorizationError('La credencial no tiene permisos suficientes para esta operación.',
      { internal: { role: identity?.role, permission } });
  }
  return identity;
}

export const knownRoles = () => Object.keys(PERMISSIONS);

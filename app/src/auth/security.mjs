import { randomBytes, createHash, timingSafeEqual } from 'node:crypto';

export const randomText = () => randomBytes(32).toString('base64url');
export const challenge = value => createHash('sha256').update(value).digest('base64url');
export function safeEqual(a, b) {
  if (typeof a !== 'string' || typeof b !== 'string') return false;
  const left = Buffer.from(a), right = Buffer.from(b);
  return left.length === right.length && timingSafeEqual(left, right);
}
export const saveSession = req => new Promise((resolve, reject) => req.session.save(error => error ? reject(error) : resolve()));
export const regenerateSession = req => new Promise((resolve, reject) => req.session.regenerate(error => error ? reject(error) : resolve()));
export const destroySession = req => new Promise((resolve, reject) => req.session.destroy(error => error ? reject(error) : resolve()));
export function httpError(status, message) { return Object.assign(new Error(message), { status, publicMessage: message }); }

export function csrf(req, res, next) {
  if (!safeEqual(req.headers['x-csrf-token'], req.session.csrf)) return next(httpError(403, 'CSRF verification failed.'));
  next();
}

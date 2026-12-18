// Limitación de solicitudes por credencial y origen (ventana deslizante simple).
import { RateLimitError } from './errors.mjs';

export class RateLimiter {
  constructor({ limit, windowMs, name }) {
    Object.assign(this, { limit, windowMs, name });
    this.hits = new Map();
  }
  check(key, now = Date.now()) {
    const recent = (this.hits.get(key) || []).filter((time) => now - time < this.windowMs);
    if (recent.length >= this.limit) {
      const retryAfterSeconds = Math.max(1, Math.ceil((this.windowMs - (now - recent[0])) / 1000));
      this.hits.set(key, recent);
      throw new RateLimitError(
        `Se superó el límite de ${this.limit} solicitudes por ${this.windowMs / 1000} s para esta operación.`,
        { retryAfterSeconds, internal: { limiter: this.name, key, observed: recent.length } });
    }
    recent.push(now);
    this.hits.set(key, recent);
    // Limpieza acotada para que el mapa no crezca indefinidamente.
    if (this.hits.size > 500) {
      for (const [stored, times] of this.hits) {
        if (!times.some((time) => now - time < this.windowMs)) this.hits.delete(stored);
      }
    }
    return this.limit - recent.length;
  }
  reset() { this.hits.clear(); }
}

export const writeLimiter = new RateLimiter({
  name: 'escritura',
  limit: Number(process.env.RATE_LIMIT_WRITE || 10),
  windowMs: Number(process.env.RATE_LIMIT_WINDOW_MS || 10000)
});
export const readLimiter = new RateLimiter({
  name: 'lectura',
  limit: Number(process.env.RATE_LIMIT_READ || 120),
  windowMs: Number(process.env.RATE_LIMIT_WINDOW_MS || 10000)
});

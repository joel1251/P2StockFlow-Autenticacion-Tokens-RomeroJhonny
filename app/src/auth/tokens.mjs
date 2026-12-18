import { SignJWT, jwtVerify, createRemoteJWKSet, decodeProtectedHeader } from 'jose';
import { randomUUID } from 'node:crypto';
import { roleFor } from './config.mjs';

export function tokenService(config, store, { auth0Key } = {}) {
  const key = new TextEncoder().encode(config.jwtSecret);
  const revokedSubjects = new Map();
  const remoteKey = auth0Key || (config.auth0Domain ? createRemoteJWKSet(new URL(`https://${config.auth0Domain}/.well-known/jwks.json`), { timeoutDuration: 5000 }) : null);
  const session = id => new Promise((resolve, reject) => store.get(id, (error, value) => error ? reject(error) : resolve(value)));
  const subjectOf = user => user.provider === 'auth0' ? user.id : `${user.provider}:${user.id}`;
  async function issue(user, sid) {
    const subject = subjectOf(user);
    return new SignJWT({ sid, role: roleFor(config, subject), provider: user.provider })
      .setProtectedHeader({ alg: 'HS256', typ: 'JWT' }).setSubject(subject).setIssuer(config.issuer)
      .setAudience(config.audience).setIssuedAt().setExpirationTime('5m').setJti(randomUUID()).sign(key);
  }
  async function verifyLocal(token) {
    const { payload } = await jwtVerify(token, key, { algorithms: ['HS256'], issuer: config.issuer, audience: config.audience,
      requiredClaims: ['sub', 'iss', 'aud', 'iat', 'exp', 'sid', 'jti'], maxTokenAge: '5m', typ: 'JWT' });
    if (typeof payload.sid !== 'string' || typeof payload.sub !== 'string') throw new Error('Invalid identity claims.');
    const saved = await session(payload.sid);
    if (!saved?.user || subjectOf(saved.user) !== payload.sub || new Date(saved.cookie.expires).getTime() <= Date.now()) throw new Error('Session expired or revoked.');
    return { subject: payload.sub, role: roleFor(config, payload.sub), name: saved.user.name, provider: payload.provider };
  }
  async function verifyAuth0(token) {
    if (!remoteKey || !config.auth0Audience) throw new Error('Auth0 API is not configured.');
    const { payload } = await jwtVerify(token, remoteKey, { algorithms: ['RS256'], issuer: `https://${config.auth0Domain}/`,
      audience: config.auth0Audience, requiredClaims: ['sub', 'iss', 'aud', 'iat', 'exp'] });
    if (typeof payload.sub !== 'string' || !Number.isSafeInteger(payload.iat) || payload.iat > Math.floor(Date.now() / 1000)) throw new Error('Invalid Auth0 claims.');
    if (payload.iat <= (revokedSubjects.get(payload.sub) ?? -1)) throw new Error('This application session was logged out.');
    return { subject: payload.sub, role: roleFor(config, payload.sub), name: payload.sub, provider: 'auth0' };
  }
  return { issue, verifyLocal, verifyAuth0, revokeAuth0: subject => revokedSubjects.set(subject, Math.floor(Date.now() / 1000)),
    async verify(token) {
      // Each trust domain has its own key, algorithm, issuer and audience constraints.
      const { alg } = decodeProtectedHeader(token);
      if (alg === 'HS256') return verifyLocal(token);
      if (alg === 'RS256') return verifyAuth0(token);
      throw new Error('Unsupported access-token algorithm.');
    } };
}

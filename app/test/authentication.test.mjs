import { test } from 'node:test';
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { SignJWT, decodeJwt, generateKeyPair } from 'jose';
import { createApplication } from '../src/auth-server.mjs';
import { configuration } from '../src/auth/config.mjs';
import { challenge } from '../src/auth/security.mjs';
import { trustedIdentities } from '../src/identity-context.mjs';
import { authorize } from '../src/auth.mjs';

// Provider responses and resource data in this file are controlled test doubles.
// No test result here represents a successful login against a live provider.
async function fixture(t, { operator = true, profileNonce, github = false } = {}) {
  const pair = await generateKeyPair('RS256');
  const config = configuration({ SESSION_SECRET: 's'.repeat(64), JWT_SECRET: 'j'.repeat(64),
    GOOGLE_CLIENT_ID: 'test-google-client', GOOGLE_CLIENT_SECRET: 'test-google-secret',
    GITHUB_CLIENT_ID: 'test-github-client', GITHUB_CLIENT_SECRET: 'test-github-secret',
    AUTH0_DOMAIN: 'unit-test.invalid', AUTH0_AUDIENCE: 'https://test-api',
    OPERATOR_IDS: operator ? 'google:123,github:456,auth0|789' : '' });
  let nonce, verifier;
  const calls = [];
  const app = createApplication(config, {
    tokenOptions: { auth0Key: pair.publicKey },
    providerOptions: {
      googleFactory: () => ({
        async getToken(options) { verifier = options.codeVerifier; return { tokens: { id_token: 'test-id-token' } }; },
        async verifyIdToken(options) {
          assert.equal(options.audience, 'test-google-client');
          return { getPayload: () => ({ sub: '123', name: 'Test User', email: 'user@example.test', email_verified: true,
            picture: 'https://example.test/photo.png', nonce: profileNonce ?? nonce }) };
        }
      }),
      fetcher: async (url, options) => {
        calls.push({ url, options });
        if (url.includes('/access_token')) return Response.json({ access_token: 'test-provider-token', token_type: 'bearer' });
        if (url.endsWith('/user/emails')) return Response.json([{ email: 'git@example.test', primary: true, verified: true }]);
        return Response.json({ id: 456, login: 'test-git', name: 'Git Test', avatar_url: 'https://example.test/git.png' });
      }
    },
    businessHandler: (req, res) => {
      const identity = trustedIdentities.get(req);
      try {
        authorize(identity, req.url === '/api/events' ? 'diagnostico:leer' : 'inventario:leer');
        res.json({ subject: identity.subject, role: identity.role, resource: req.url });
      } catch (error) { res.status(error.statusCode).json({ error: 'Forbidden' }); }
    }
  });
  const server = app.listen(0, '127.0.0.1');
  await once(server, 'listening');
  const base = `http://127.0.0.1:${server.address().port}`;
  t.after(async () => { app.locals.close(); server.closeAllConnections(); await new Promise(resolve => server.close(resolve)); });
  let cookie = '';
  async function request(path, options = {}) {
    const response = await fetch(base + path, { redirect: 'manual', ...options, headers: { cookie, ...options.headers } });
    const setCookie = response.headers.getSetCookie().find(value => value.startsWith('stockflow.sid='));
    if (setCookie) cookie = setCookie.split(';')[0];
    return response;
  }
  async function begin(provider = github ? 'github' : 'google') {
    const response = await request(`/auth/${provider}/login`);
    assert.equal(response.status, 302);
    const location = new URL(response.headers.get('location'));
    nonce = location.searchParams.get('nonce');
    return location;
  }
  async function login() {
    const provider = github ? 'github' : 'google';
    const location = await begin(provider);
    const anonymousCookie = cookie;
    const callback = await request(`/auth/${provider}/callback?code=test-code&state=${location.searchParams.get('state')}`);
    assert.equal(callback.status, 302);
    assert.notEqual(cookie, anonymousCookie);
    if (!github) assert.equal(challenge(verifier), location.searchParams.get('code_challenge'));
    const me = await (await request('/api/me')).json();
    const issued = await request('/api/token', { method: 'POST', headers: { 'x-csrf-token': me.csrf, 'content-type': 'application/json' }, body: '{}' });
    assert.equal(issued.status, 200);
    return { me, token: (await issued.json()).access_token };
  }
  return { app, config, pair, request, begin, login, calls };
}

test('Anonymous requests and legacy static credentials cannot access either protected resource', async t => {
  const f = await fixture(t);
  for (const path of ['/api/state', '/api/events']) {
    assert.equal((await f.request(path)).status, 401);
    assert.equal((await f.request(path, { headers: { authorization: 'Bearer lab-operador-token' } })).status, 401);
    assert.equal((await f.request(path, { headers: { 'x-stockflow-role': 'operador', 'x-stockflow-user': 'admin' } })).status, 401);
  }
});

test('Google callback validates nonce and PKCE, rotates the session and issues a five-minute JWT', async t => {
  const f = await fixture(t);
  const { me, token } = await f.login();
  assert.equal(me.user.provider, 'google');
  assert.equal(me.user.name, 'Test User');
  const claims = decodeJwt(token);
  assert.equal(claims.sub, 'google:123');
  assert.equal(claims.iss, 'stockflow-local');
  assert.equal(claims.aud, 'stockflow-api');
  assert.equal(claims.exp - claims.iat, 300);
  for (const path of ['/api/state', '/api/events']) assert.equal((await f.request(path, { headers: { authorization: `Bearer ${token}` } })).status, 200);
});

test('A read-only identity receives HTTP 200 for inventory and HTTP 403 for diagnostics', async t => {
  const f = await fixture(t, { operator: false });
  const { token } = await f.login();
  const options = { headers: { authorization: `Bearer ${token}` } };
  assert.equal((await f.request('/api/state', options)).status, 200);
  assert.equal((await f.request('/api/events', options)).status, 403);
});

test('JWT payload tampering, expiration, wrong issuer, wrong audience and unapproved algorithms produce HTTP 401', async t => {
  const f = await fixture(t);
  const { token } = await f.login();
  const claims = decodeJwt(token);
  const key = new TextEncoder().encode(f.config.jwtSecret);
  const now = Math.floor(Date.now() / 1000);
  const mutations = [
    token.split('.').map((part, index) => index === 1 ? Buffer.from(JSON.stringify({ ...claims, sub: 'google:attacker' })).toString('base64url') : part).join('.'),
    await new SignJWT({ ...claims, iat: now - 600, exp: now - 300 }).setProtectedHeader({ alg: 'HS256', typ: 'JWT' }).sign(key),
    await new SignJWT({ ...claims, iss: 'wrong-issuer' }).setProtectedHeader({ alg: 'HS256', typ: 'JWT' }).sign(key),
    await new SignJWT({ ...claims, aud: 'wrong-audience' }).setProtectedHeader({ alg: 'HS256', typ: 'JWT' }).sign(key),
    await new SignJWT(claims).setProtectedHeader({ alg: 'HS384', typ: 'JWT' }).sign(key)
  ];
  for (const value of mutations) assert.equal((await f.request('/api/state', { headers: { authorization: `Bearer ${value}` } })).status, 401);
});

test('Missing CSRF cannot issue tokens or log out; logout revokes an already issued local JWT', async t => {
  const f = await fixture(t);
  const { me, token } = await f.login();
  assert.equal((await f.request('/api/token', { method: 'POST' })).status, 403);
  assert.equal((await f.request('/auth/logout', { method: 'POST' })).status, 403);
  assert.equal((await f.request('/auth/logout', { method: 'POST', headers: { 'x-csrf-token': me.csrf } })).status, 302);
  assert.equal((await f.request('/api/state', { headers: { authorization: `Bearer ${token}` } })).status, 401);
  const anonymous = await (await f.request('/api/me')).json();
  assert.equal(anonymous.authenticated, false);
  assert.equal((await f.request('/api/token', { method: 'POST', headers: { 'x-csrf-token': anonymous.csrf } })).status, 401);
});

test('OAuth state mismatch and callback replay are rejected', async t => {
  const f = await fixture(t);
  const url = await f.begin();
  assert.equal((await f.request('/auth/google/callback?code=test-code&state=wrong-state')).status, 400);
  assert.equal((await f.request(`/auth/google/callback?code=test-code&state=${url.searchParams.get('state')}`)).status, 400);
  await f.login();
  assert.equal((await f.request('/auth/google/callback?code=test-code&state=used-state')).status, 400);
});

test('A Google ID token with an incorrect nonce cannot create a session', async t => {
  const f = await fixture(t, { profileNonce: 'wrong-nonce' });
  const url = await f.begin();
  assert.equal((await f.request(`/auth/google/callback?code=test-code&state=${url.searchParams.get('state')}`)).status, 401);
  assert.equal((await (await f.request('/api/me')).json()).authenticated, false);
});

test('GitHub exchanges the code with PKCE and uses its access token only for provider API calls', async t => {
  const f = await fixture(t, { github: true });
  const { me, token } = await f.login();
  assert.equal(me.user.provider, 'github');
  assert.equal(me.user.email, 'git@example.test');
  assert.ok(JSON.parse(f.calls[0].options.body).code_verifier);
  assert.equal(f.calls[1].options.headers.authorization, 'Bearer test-provider-token');
  assert.equal(JSON.stringify(me).includes('test-provider-token'), false);
  assert.equal(decodeJwt(token).sub, 'github:456');
});

test('Auth0 trust checks accept signed RS256 access tokens and reject wrong audience, expiration and logout cutoff (test key)', async t => {
  const f = await fixture(t);
  const now = Math.floor(Date.now() / 1000);
  const claims = { sub: 'auth0|789', iss: 'https://unit-test.invalid/', aud: 'https://test-api', iat: now, exp: now + 300 };
  const sign = payload => new SignJWT(payload).setProtectedHeader({ alg: 'RS256' }).sign(f.pair.privateKey);
  const valid = await sign(claims);
  assert.equal((await f.request('/api/state', { headers: { authorization: `Bearer ${valid}` } })).status, 200);
  for (const payload of [{ ...claims, aud: 'other' }, { ...claims, exp: now - 1 }, { ...claims, iss: 'https://other.invalid/' }]) {
    assert.equal((await f.request('/api/state', { headers: { authorization: `Bearer ${await sign(payload)}` } })).status, 401);
  }
  f.app.locals.tokens.revokeAuth0(claims.sub);
  assert.equal((await f.request('/api/state', { headers: { authorization: `Bearer ${valid}` } })).status, 401);
});

test('Public health and static UI do not expose credentials and apply browser security headers', async t => {
  const f = await fixture(t);
  const response = await f.request('/');
  assert.equal(response.status, 200);
  assert.match(response.headers.get('content-security-policy'), /script-src 'self'/);
  const html = await response.text();
  assert.equal(html.includes('<script>'), false);
  assert.equal(html.includes('lab-operador-token'), false);
  const health = await (await f.request('/health')).json();
  assert.equal(JSON.stringify(health).includes('test-google-secret'), false);
});

test('The configured Auth0 SDK mounts successfully without granting anonymous inventory access', async t => {
  const config = configuration({ SESSION_SECRET: 's'.repeat(64), JWT_SECRET: 'j'.repeat(64),
    AUTH0_DOMAIN: 'unit-test.invalid', AUTH0_CLIENT_ID: 'test-client', AUTH0_CLIENT_SECRET: 'test-client-secret',
    AUTH0_SECRET: 'a'.repeat(64), AUTH0_AUDIENCE: 'https://test-api' });
  const app = createApplication(config);
  const server = app.listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(async () => { app.locals.close(); server.closeAllConnections(); await new Promise(resolve => server.close(resolve)); });
  const base = `http://127.0.0.1:${server.address().port}`;
  assert.equal((await fetch(base + '/health')).status, 200);
  assert.equal((await fetch(base + '/api/auth0/state')).status, 401);
  assert.equal((await fetch(base + '/api/state')).status, 401);
});

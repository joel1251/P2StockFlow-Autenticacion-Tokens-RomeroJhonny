import express from 'express';
import session from 'express-session';
import helmet from 'helmet';
import oidc from 'express-openid-connect';
import { randomUUID } from 'node:crypto';
import { pathToFileURL, fileURLToPath } from 'node:url';
import { configuration, featuresFor, roleFor } from './auth/config.mjs';
import { csrf, randomText, saveSession, regenerateSession, destroySession, httpError } from './auth/security.mjs';
import { mountProviders } from './auth/providers.mjs';
import { tokenService } from './auth/tokens.mjs';
import { trustedIdentities } from './identity-context.mjs';
import { handleRequest } from './server.mjs';
import { logInfo, logWarn } from './logger.mjs';

export function createApplication(config, { store = new session.MemoryStore(), businessHandler = handleRequest,
  providerOptions, tokenOptions } = {}) {
  const app = express();
  const features = featuresFor(config);
  const tokens = tokenService(config, store, tokenOptions);
  app.disable('x-powered-by');
  app.use(helmet({ contentSecurityPolicy: { directives: {
    'script-src': ["'self'"], 'style-src': ["'self'"], 'img-src': ["'self'", 'https:'],
    'form-action': ["'self'", ...(features.auth0 ? [`https://${config.auth0Domain}`] : [])],
    'upgrade-insecure-requests': config.production ? [] : null
  } } }));
  app.use((req, res, next) => {
    const started = Date.now();
    res.setHeader('Cache-Control', 'no-store');
    res.setHeader('x-request-id', randomUUID());
    const path = req.path;
    res.once('finish', () => logInfo('authentication.http', {
      requestId: res.getHeader('x-request-id'), method: req.method, route: path,
      statusCode: res.statusCode, durationMs: Date.now() - started,
      subject: trustedIdentities.get(req)?.subject || null
    }));
    next();
  });
  app.use(session({ name: 'stockflow.sid', secret: config.sessionSecret, store, resave: false, saveUninitialized: false,
    cookie: { httpOnly: true, secure: config.production, sameSite: 'lax', maxAge: 3_600_000 } }));
  // Bound the request budget without retaining raw tokens, cookies or query strings.
  const budgets = new Map();
  const timer = setInterval(() => budgets.clear(), 60_000).unref();
  app.locals.close = () => clearInterval(timer);
  app.locals.tokens = tokens;
  app.use((req, res, next) => {
    const key = req.ip;
    const count = (budgets.get(key) || 0) + 1;
    budgets.set(key, count);
    if (count > 180) return res.status(429).json({ error: 'Request budget exceeded. Retry in one minute.' });
    next();
  });
  if (features.auth0) {
    app.use(oidc.auth({ issuerBaseURL: `https://${config.auth0Domain}`, baseURL: config.baseURL,
      clientID: config.auth0Id, clientSecret: config.auth0Secret, secret: config.auth0SessionSecret,
      authRequired: false, auth0Logout: true,
      authorizationParams: { response_type: 'code', scope: 'openid profile email', audience: config.auth0Audience },
      routes: { login: false, logout: false, callback: '/auth/auth0/callback' },
      session: { name: 'stockflow_auth0', cookie: { secure: config.production, sameSite: 'Lax' } },
      transactionCookie: { name: 'stockflow_auth0_transaction' }
    }));
  }
  app.get('/auth/auth0/login', async (req, res) => {
    if (!features.auth0) throw httpError(503, 'Auth0 is not configured.');
    await regenerateSession(req);
    await saveSession(req);
    await res.oidc.login({ returnTo: '/' });
  });
  app.use(async (req, res, next) => {
    if (req.oidc?.isAuthenticated() && (!req.session.user || req.session.user.provider === 'auth0')) {
      const profile = req.oidc.user;
      if (!req.session.user) await regenerateSession(req);
      req.session.user = { provider: 'auth0', id: profile.sub, name: profile.name || profile.sub,
        email: profile.email || '', picture: profile.picture || '' };
    }
    req.session.csrf ||= randomText();
    next();
  });
  mountProviders(app, config, providerOptions);
  app.get('/api/me', async (req, res) => {
    await saveSession(req);
    const user = req.session.user;
    const subject = user ? (user.provider === 'auth0' ? user.id : `${user.provider}:${user.id}`) : null;
    res.json({ authenticated: Boolean(user), user: user || null, role: subject ? roleFor(config, subject) : null,
      csrf: req.session.csrf, providers: features });
  });
  app.get('/health', (req, res) => res.json({ status: 'ok', application: 'StockFlow', providers: features }));
  app.post('/api/token', express.json({ limit: '2kb' }), csrf, async (req, res) => {
    if (!req.session.user) throw httpError(401, 'Sign in before requesting a local API token.');
    await saveSession(req);
    res.json({ access_token: await tokens.issue(req.session.user, req.sessionID), token_type: 'Bearer', expires_in: 300 });
  });
  app.post('/auth/logout', express.urlencoded({ extended: false, limit: '2kb' }), express.json({ limit: '2kb' }),
    (req, res, next) => { req.headers['x-csrf-token'] ||= req.body?.csrf; csrf(req, res, next); }, async (req, res) => {
      if (req.session.user?.provider === 'auth0') tokens.revokeAuth0(req.session.user.id);
      if (req.oidc?.isAuthenticated()) tokens.revokeAuth0(req.oidc.user.sub);
      await destroySession(req);
      res.clearCookie('stockflow.sid', { httpOnly: true, secure: config.production, sameSite: 'lax' });
      if (req.oidc?.isAuthenticated()) return res.oidc.logout({ returnTo: config.baseURL });
      res.redirect('/');
    });
  // Auth0 access tokens remain server-side during this interactive API demonstration.
  app.get('/api/auth0/state', async (req, res) => {
    if (!req.oidc?.isAuthenticated() || !req.oidc.accessToken?.access_token) throw httpError(401, 'An Auth0 login with the API audience is required.');
    let identity;
    try { identity = await tokens.verifyAuth0(req.oidc.accessToken.access_token); }
    catch { throw httpError(401, 'The Auth0 API access token is invalid or expired.'); }
    trustedIdentities.set(req, identity);
    req.url = '/api/state';
    return businessHandler(req, res);
  });
  app.use('/api', async (req, res) => {
    const match = /^Bearer ([A-Za-z0-9_.-]+)$/.exec(req.headers.authorization || '');
    if (!match || match[1].length > 16_384) throw httpError(401, 'A valid Bearer access token is required.');
    let identity;
    try { identity = await tokens.verify(match[1]); }
    catch { throw httpError(401, 'The access token is invalid, expired or revoked.'); }
    trustedIdentities.set(req, identity);
    // Express strips the mount prefix; the preserved HTTP handler expects the full URL.
    req.url = req.originalUrl;
    return businessHandler(req, res);
  });
  app.use(express.static(fileURLToPath(new URL('../public/', import.meta.url))));
  app.use((req, res) => res.status(404).json({ error: 'Resource not found.' }));
  app.use((error, req, res, next) => {
    if (res.headersSent) return next(error);
    const status = [400, 401, 403, 413, 503].includes(error.status) ? error.status : 500;
    logWarn('authentication.rejected', { requestId: res.getHeader('x-request-id'), statusCode: status,
      errorName: error.name, errorCode: /^[A-Z0-9_]+$/.test(error.code || '') ? error.code : null });
    if (status === 401) res.setHeader('WWW-Authenticate', 'Bearer');
    res.status(status).json({ status, error: error.publicMessage || (status === 413 ? 'Request body is too large.' : 'Authentication request failed.'),
      requestId: res.getHeader('x-request-id') });
  });
  return app;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const config = configuration();
  const app = createApplication(config);
  app.listen(config.port, config.host, () => console.log(`StockFlow: ${config.baseURL}`));
}

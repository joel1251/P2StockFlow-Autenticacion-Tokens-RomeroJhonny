import { OAuth2Client } from 'google-auth-library';
import { challenge, randomText, safeEqual, regenerateSession, saveSession, httpError } from './security.mjs';
import { featuresFor } from './config.mjs';

export function mountProviders(app, config, { fetcher = fetch, googleFactory = (...args) => new OAuth2Client(...args) } = {}) {
  const features = featuresFor(config);
  for (const provider of ['google', 'github']) {
    const redirect = `${config.baseURL}/auth/${provider}/callback`;
    app.get(`/auth/${provider}/login`, async (req, res) => {
      if (!features[provider]) throw httpError(503, 'This provider is not configured.');
      // A fresh state, verifier and nonce are bound to this browser session.
      const transaction = { state: randomText(), verifier: randomText(), nonce: randomText(), started: Date.now() };
      req.session.oauth = { provider, ...transaction };
      await saveSession(req);
      const url = new URL(provider === 'google' ? 'https://accounts.google.com/o/oauth2/v2/auth' : 'https://github.com/login/oauth/authorize');
      const params = { client_id: config[`${provider}Id`], redirect_uri: redirect, response_type: 'code',
        scope: provider === 'google' ? 'openid email profile' : 'read:user user:email', state: transaction.state,
        code_challenge: challenge(transaction.verifier), code_challenge_method: 'S256' };
      if (provider === 'google') params.nonce = transaction.nonce;
      url.search = new URLSearchParams(params).toString();
      res.redirect(url.href);
    });

    app.get(`/auth/${provider}/callback`, async (req, res) => {
      const transaction = req.session.oauth;
      delete req.session.oauth;
      await saveSession(req);
      if (!transaction || transaction.provider !== provider || !safeEqual(transaction.state, req.query.state)
        || Date.now() - transaction.started > 600_000 || typeof req.query.code !== 'string' || req.query.code.length > 2048) {
        throw httpError(400, 'Invalid or expired OAuth transaction. Start sign-in again.');
      }
      let user;
      if (provider === 'google') {
        const client = googleFactory(config.googleId, config.googleSecret, redirect);
        const { tokens } = await client.getToken({ code: req.query.code, redirect_uri: redirect, codeVerifier: transaction.verifier });
        const ticket = await client.verifyIdToken({ idToken: tokens.id_token, audience: config.googleId });
        const profile = ticket.getPayload();
        if (!profile?.sub || !profile.email_verified || !safeEqual(profile.nonce, transaction.nonce)) throw httpError(401, 'Invalid Google identity.');
        user = { provider, id: profile.sub, name: profile.name || profile.email, email: profile.email, picture: profile.picture || '' };
      } else {
        const response = await fetcher('https://github.com/login/oauth/access_token', {
          method: 'POST', headers: { accept: 'application/json', 'content-type': 'application/json' }, signal: AbortSignal.timeout(10_000),
          body: JSON.stringify({ client_id: config.githubId, client_secret: config.githubSecret, code: req.query.code,
            redirect_uri: redirect, code_verifier: transaction.verifier })
        });
        const token = await response.json();
        if (!response.ok || typeof token.access_token !== 'string' || token.token_type?.toLowerCase() !== 'bearer') throw httpError(401, 'GitHub authorization failed.');
        const headers = { authorization: `Bearer ${token.access_token}`, accept: 'application/vnd.github+json', 'user-agent': 'StockFlow' };
        const profileResponse = await fetcher('https://api.github.com/user', { headers, signal: AbortSignal.timeout(10_000) });
        const profile = await profileResponse.json();
        if (!profileResponse.ok || !Number.isSafeInteger(profile.id)) throw httpError(401, 'GitHub profile verification failed.');
        let email = profile.email || '';
        if (!email) {
          const emailsResponse = await fetcher('https://api.github.com/user/emails', { headers, signal: AbortSignal.timeout(10_000) });
          if (emailsResponse.ok) email = (await emailsResponse.json()).find(item => item.primary && item.verified)?.email || '';
        }
        user = { provider, id: String(profile.id), name: profile.name || profile.login, email, picture: profile.avatar_url || '' };
      }
      // Session rotation prevents an anonymous session identifier surviving login.
      await regenerateSession(req);
      req.session.user = user;
      req.session.csrf = randomText();
      await saveSession(req);
      res.redirect('/');
    });
  }
}

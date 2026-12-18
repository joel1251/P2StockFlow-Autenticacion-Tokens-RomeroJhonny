import 'dotenv/config';

export function configuration(env = process.env) {
  const config = {
    port: Number(env.PORT || 3000),
    host: env.BIND_HOST || '127.0.0.1',
    baseURL: env.BASE_URL || 'http://localhost:3000',
    production: env.NODE_ENV === 'production',
    sessionSecret: env.SESSION_SECRET || '',
    jwtSecret: env.JWT_SECRET || '',
    issuer: env.JWT_ISSUER || 'stockflow-local',
    audience: env.JWT_AUDIENCE || 'stockflow-api',
    operators: (env.OPERATOR_IDS || '').split(',').map(value => value.trim()).filter(Boolean),
    googleId: env.GOOGLE_CLIENT_ID || '', googleSecret: env.GOOGLE_CLIENT_SECRET || '',
    githubId: env.GITHUB_CLIENT_ID || '', githubSecret: env.GITHUB_CLIENT_SECRET || '',
    auth0Domain: (env.AUTH0_DOMAIN || '').replace(/^https:\/\//, '').replace(/\/$/, ''),
    auth0Id: env.AUTH0_CLIENT_ID || '', auth0Secret: env.AUTH0_CLIENT_SECRET || '',
    auth0SessionSecret: env.AUTH0_SECRET || '', auth0Audience: env.AUTH0_AUDIENCE || ''
  };
  for (const key of ['sessionSecret', 'jwtSecret']) {
    if (Buffer.byteLength(config[key]) < 32) throw new Error(`${key} must contain at least 32 bytes in the private .env file.`);
  }
  const origin = new URL(config.baseURL);
  if (config.production && origin.protocol !== 'https:') throw new Error('Production BASE_URL requires HTTPS.');
  if (config.sessionSecret === config.jwtSecret) throw new Error('Session and JWT secrets must differ.');
  return config;
}

export const roleFor = (config, subject) => config.operators.includes(subject) ? 'operador' : 'consulta';
export const featuresFor = config => ({
  google: Boolean(config.googleId && config.googleSecret),
  github: Boolean(config.githubId && config.githubSecret),
  auth0: Boolean(config.auth0Domain && config.auth0Id && config.auth0Secret && config.auth0SessionSecret && config.auth0Audience)
});

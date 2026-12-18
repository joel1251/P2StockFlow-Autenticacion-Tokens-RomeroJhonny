import 'dotenv/config';
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { spawn, spawnSync } from 'node:child_process';
import { writeFile, mkdir } from 'node:fs/promises';
import session from 'express-session';
import { SignJWT, decodeJwt } from 'jose';
import { configuration } from '../src/auth/config.mjs';

// Integration changes are restricted to the dedicated authentication database.
const integrationDatabase = process.env.PGDATABASE;
assert.match(integrationDatabase || '', /^(stockflow_auth|stockflow_auth_repro_[a-z0-9]+)$/);
assert.equal(process.env.PGPORT, '55434');
assert.equal(process.env.PGHOST, '127.0.0.1');
process.env.LAB_FAULTS = 'on';
process.env.TRANSPORT_PORT = '4312';
process.env.TRANSPORT_URL = 'http://127.0.0.1:4312';
const { fileURLToPath } = await import('node:url');
process.env.LOG_FILE = fileURLToPath(new URL('../../evidence/integration.ndjson', import.meta.url));
const { createApplication } = await import('../src/auth-server.mjs');
const { Postgres } = await import('../src/db.mjs');
const db = new Postgres();
const evidence = new URL('../../evidence/', import.meta.url);
await mkdir(evidence, { recursive: true });
const results = [];
const snapshot = () => db.json(`SELECT json_build_object(
  'products',(SELECT json_agg(p ORDER BY product_id) FROM products p),
  'warehouses',(SELECT json_agg(w ORDER BY warehouse_id) FROM warehouses w),
  'inventory',(SELECT json_agg(i ORDER BY inventory_id) FROM inventory i),
  'orders',(SELECT json_agg(o ORDER BY order_id) FROM orders o));`);
const before = await snapshot();
await writeFile(new URL('integration-before.json', evidence), JSON.stringify(before, null, 2));
const external = spawn(process.execPath, ['src/external.mjs'], { env: process.env, stdio: 'ignore', windowsHide: true });
let server, app, failure;
async function check(name, fn) {
  try { const actual = await fn(); results.push({ name, pass: true, actual }); console.log(`PASS ${name}: ${JSON.stringify(actual)}`); }
  catch (error) { results.push({ name, pass: false, error: error.message }); throw error; }
}
try {
  let ready = false;
  for (let attempt = 0; attempt < 40; attempt++) {
    try { ready = (await fetch(`${process.env.TRANSPORT_URL}/status`)).ok; } catch { /* Wait for the isolated dependency process. */ }
    if (ready) break;
    await new Promise(resolve => setTimeout(resolve, 100));
  }
  assert.equal(ready, true);
  const config = configuration({ ...process.env, OPERATOR_IDS: 'google:integration-operator',
    SESSION_SECRET: 'integration-session-'.repeat(4), JWT_SECRET: 'integration-jwt-'.repeat(4),
    AUTH0_DOMAIN: '', AUTH0_CLIENT_ID: '', AUTH0_CLIENT_SECRET: '' });
  const store = new session.MemoryStore();
  app = createApplication(config, { store });
  server = app.listen(0, '127.0.0.1');
  await once(server, 'listening');
  const base = `http://127.0.0.1:${server.address().port}`;
  async function account(id) {
    const response = await fetch(base + '/api/me');
    const cookie = response.headers.getSetCookie().find(value => value.startsWith('stockflow.sid=')).split(';')[0];
    const me = await response.json();
    const all = await new Promise((resolve, reject) => store.all((err, values) => err ? reject(err) : resolve(values)));
    const sid = Object.keys(all).find(key => all[key].csrf === me.csrf);
    const saved = all[sid];
    // Seed a verified identity in the test store; no test login route is exposed.
    saved.user = { provider: 'google', id, name: 'Integration test identity' };
    await new Promise((resolve, reject) => store.set(sid, saved, error => error ? reject(error) : resolve()));
    return { token: await app.locals.tokens.issue(saved.user, sid), cookie, csrf: me.csrf };
  }
  const operator = await account('integration-operator');
  const reader = await account('integration-reader');
  async function call(path, { identity = operator, method = 'GET', body, token = identity?.token } = {}) {
    const response = await fetch(base + path, { method, headers: { ...(token ? { authorization: `Bearer ${token}` } : {}), 'content-type': 'application/json' },
      ...(body !== undefined ? { body: JSON.stringify(body) } : {}) });
    return { status: response.status, body: await response.json() };
  }
  await check('preserved personalized database', async () => {
    assert.equal(before.products.length, 7); assert.equal(before.warehouses.length, 3); assert.equal(before.inventory.length, 18); assert.equal(before.orders.length, 5);
    assert.equal(before.inventory.reduce((sum, row) => sum + row.quantity_in_stock, 0), 25);
    return { products: 7, warehouses: 3, inventory: 18, orders: 5, units: 25 };
  });
  await check('unauthenticated and static-token requests rejected', async () => {
    for (const path of ['/api/state', '/api/events']) {
      assert.equal((await call(path, { identity: null })).status, 401);
      assert.equal((await call(path, { token: 'lab-operador-token' })).status, 401);
    } return { status: 401 };
  });
  await check('valid signed local token accesses two real resources', async () => {
    const inventory = await call('/api/state'); const events = await call('/api/events');
    assert.equal(inventory.status, 200); assert.equal(inventory.body.products.length, 7); assert.equal(events.status, 200);
    assert.equal((await call('/api/health')).status, 200); return { inventory: inventory.status, diagnostics: events.status, database: 'PostgreSQL 18' };
  });
  await check('insufficient privileges enforced by preserved backend', async () => {
    assert.equal((await call('/api/state', { identity: reader })).status, 200);
    assert.equal((await call('/api/events', { identity: reader })).status, 403);
    assert.equal((await call('/api/products', { identity: reader, method: 'POST', body: { name: 'Denied', sku: 'DENIED-TEST' } })).status, 403);
    return { read: 200, diagnostics: 403, write: 403 };
  });
  await check('tampered and expired access tokens rejected', async () => {
    const claims = decodeJwt(operator.token), now = Math.floor(Date.now() / 1000);
    const expired = await new SignJWT({ ...claims, iat: now - 600, exp: now - 1 }).setProtectedHeader({ alg: 'HS256', typ: 'JWT' }).sign(new TextEncoder().encode(config.jwtSecret));
    const parts = operator.token.split('.'); parts[1] = Buffer.from(JSON.stringify({ ...claims, role: 'attacker' })).toString('base64url');
    assert.equal((await call('/api/state', { token: parts.join('.') })).status, 401);
    assert.equal((await call('/api/state', { token: expired })).status, 401);
    return { modified: 401, expired: 401 };
  });
  let productId;
  await check('PostgreSQL product create, update and soft deletion retained', async () => {
    const created = await call('/api/products', { method: 'POST', body: { name: 'Authentication integration product', sku: 'AUTH-INTEGRATION' } });
    assert.equal(created.status, 200); productId = created.body.product.product_id;
    const updated = await call(`/api/products/${productId}`, { method: 'PUT', body: { name: 'Updated integration product', sku: 'AUTH-INTEGRATION' } });
    assert.equal(updated.status, 200); assert.equal(updated.body.product.product_name, 'Updated integration product');
    const deleted = await call(`/api/products/${productId}`, { method: 'DELETE' });
    assert.equal(deleted.status, 200); assert.equal(deleted.body.product.is_active, false);
    return { create: created.status, update: updated.status, softDelete: deleted.status };
  });
  await check('validation, missing resource and real unique constraint preserved', async () => {
    const invalid = await call('/api/products', { method: 'POST', body: { name: '', sku: '' } });
    const missing = await call('/api/products/999999');
    const duplicate = await call('/api/products', { method: 'POST', body: { name: 'Duplicate laptop', sku: 'SF-001' } });
    assert.equal(invalid.status, 400); assert.equal(missing.status, 404); assert.equal(duplicate.status, 409);
    return { invalid: invalid.status, missing: missing.status, duplicate: duplicate.status };
  });
  const source = before.inventory.find(row => row.product_id === 1 && row.quantity_in_stock >= 2);
  const destination = before.inventory.find(row => row.product_id === 1 && row.warehouse_id !== source.warehouse_id);
  const movement = { product: 1, source: source.warehouse_id, destination: destination.warehouse_id, quantity: 1, actor: 'spoofed actor' };
  await check('real transfer commits with the verified actor', async () => {
    const response = await call('/api/move', { method: 'POST', body: movement });
    assert.equal(response.status, 200); assert.equal(response.body.actor, 'google:integration-operator');
    const current = await snapshot(); assert.equal(current.orders.length, before.orders.length + 1);
    assert.equal(current.inventory.reduce((sum, row) => sum + row.quantity_in_stock, 0), 25);
    return { status: response.status, ordersAdded: 1, unitsConserved: 25, actorVerified: true };
  });
  await check('real PostgreSQL rollback leaves rows unchanged', async () => {
    const previous = await snapshot(); const response = await call('/api/move', { method: 'POST', body: { ...movement, fail: true } });
    assert.equal(response.status, 409); assert.deepEqual(await snapshot(), previous);
    return { status: response.status, inventoryAndOrdersUnchanged: true };
  });
  await check('concurrent transactions preserve total stock', async () => {
    const responses = await Promise.all([call('/api/move', { method: 'POST', body: movement }), call('/api/move', { method: 'POST', body: movement })]);
    assert.ok(responses.every(response => [200, 409].includes(response.status)));
    const current = await snapshot(); assert.equal(current.inventory.reduce((sum, row) => sum + row.quantity_in_stock, 0), 25);
    assert.ok(current.inventory.every(row => row.quantity_in_stock >= 0));
    return { statuses: responses.map(response => response.status), unitsConserved: 25, nonnegativeStock: true };
  });
  await check('external failure opens the circuit and recovery restores service', async () => {
    // The previous writes intentionally exhaust the real sliding-window limiter.
    let limited;
    for (let attempt = 0; attempt < 12; attempt++) {
      limited = await call('/api/products', { method: 'POST', body: {} });
      if (limited.status === 429) break;
    }
    assert.equal(limited.status, 429);
    results.push({ name: 'real write limiter returns HTTP 429', pass: true, actual: { status: 429 } });
    await new Promise(resolve => setTimeout(resolve, 10_100));
    assert.equal((await call('/api/lab/dependency?mode=invalid', { method: 'POST' })).status, 200);
    assert.equal((await call('/api/external')).status, 502);
    assert.equal((await call('/api/lab/dependency?mode=slow', { method: 'POST' })).status, 200);
    assert.equal((await call('/api/external')).status, 504);
    assert.equal((await call('/api/lab/unexpected', { method: 'POST' })).status, 500);
    results.push({ name: 'malformed dependency, timeout and unexpected exception remain classified', pass: true,
      actual: { malformed: 502, timeout: 504, unexpected: 500 } });
    assert.equal((await call('/api/lab/dependency?mode=down', { method: 'POST' })).status, 200);
    for (let i = 0; i < 3; i++) assert.equal((await call('/api/external')).status, 503);
    const open = await call('/api/external'); assert.equal(open.status, 503); assert.equal(open.body.code, 'CIRCUIT_OPEN');
    assert.equal((await call('/api/lab/dependency?mode=ok', { method: 'POST' })).status, 200);
    assert.equal((await call('/api/external')).status, 200);
    return { open: 503, recovered: 200 };
  });
  await check('logout invalidates an existing signed token', async () => {
    const response = await fetch(base + '/auth/logout', { method: 'POST', redirect: 'manual', headers: { cookie: operator.cookie, 'x-csrf-token': operator.csrf } });
    assert.equal(response.status, 302); assert.equal((await call('/api/state')).status, 401);
    return { logout: response.status, subsequentAccess: 401 };
  });
} catch (error) { failure = error; console.error(error.message); }
finally {
  const restored = spawnSync(process.env.PSQL, ['-X', '-v', 'ON_ERROR_STOP=1', '-f', 'database/02_preserved_personalized_data.sql'], { encoding: 'utf8', env: process.env });
  const after = await snapshot();
  const restoredExactly = restored.status === 0 && JSON.stringify(after) === JSON.stringify(before);
  results.push({ name: 'isolated database restored exactly after integration checks', pass: restoredExactly });
  if (!restoredExactly) failure ||= new Error('Database restoration verification failed.');
  await writeFile(new URL('integration-after.json', evidence), JSON.stringify(after, null, 2));
  await writeFile(new URL('postgres-integration.json', evidence), JSON.stringify({ executedAt: new Date().toISOString(),
    database: integrationDatabase, port: 55434, providerAuthentication: 'Seeded test sessions, not live provider logins', results }, null, 2));
  external.kill();
  if (server) { app.locals.close(); server.closeAllConnections(); await new Promise(resolve => server.close(resolve)); }
}
console.log(`${results.filter(result => result.pass).length}/${results.length} integration checks passed.`);
if (failure) process.exitCode = 1;

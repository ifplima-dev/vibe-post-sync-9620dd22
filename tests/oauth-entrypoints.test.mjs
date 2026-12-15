import test from 'node:test';
import assert from 'node:assert/strict';

const userId = '11111111-1111-4111-8111-111111111111';
const callback = 'https://studio.example/auth/callback';
const baseEnv = { SUPABASE_URL: 'https://test.invalid', SUPABASE_ANON_KEY: 'test-anon',
  SUPABASE_SERVICE_ROLE_KEY: 'test-service', SOCIALHUB_APP_ORIGINS: 'https://studio.example' };
let env = { ...baseEnv };
let registered;
globalThis.Deno = { env: { get: name => env[name] }, serve: fn => { registered = fn; } };

const handlers = {};
for (const name of ['meta', 'youtube', 'tiktok']) {
  await import(`../supabase/functions/${name}-auth-url/index.ts`);
  handlers[name] = registered;
}
const providers = [
  { name: 'meta', platform: 'instagram', id: 'META_APP_ID', secret: 'META_APP_SECRET', host: 'www.facebook.com', idParam: 'client_id' },
  { name: 'meta', platform: 'facebook', id: 'META_APP_ID', secret: 'META_APP_SECRET', host: 'www.facebook.com', idParam: 'client_id' },
  { name: 'youtube', platform: 'youtube', id: 'GOOGLE_CLIENT_ID', secret: 'GOOGLE_CLIENT_SECRET', host: 'accounts.google.com', idParam: 'client_id' },
  { name: 'tiktok', platform: 'tiktok', id: 'TIKTOK_CLIENT_KEY', secret: 'TIKTOK_CLIENT_SECRET', host: 'www.tiktok.com', idParam: 'client_key' },
];
const request = (platform, redirectUri = callback, authorized = true) => new Request('https://test.invalid/functions/v1/test', {
  method: 'POST', headers: { 'Content-Type': 'application/json', ...(authorized ? { Authorization: 'Bearer user-token' } : {}) },
  body: JSON.stringify({ platform, redirectUri }),
});

async function withTransport(run) {
  const original = globalThis.fetch;
  const stored = [];
  const calls = [];
  globalThis.fetch = async (url, options) => {
    calls.push(url);
    if (url === 'https://test.invalid/auth/v1/user') return Response.json({ id: userId });
    if (url === 'https://test.invalid/rest/v1/oauth_states' && options?.method === 'POST') {
      stored.push(JSON.parse(options.body));
      return new Response(null, { status: 201 });
    }
    throw new Error('Unexpected provider/network request');
  };
  try { await run({ stored, calls }); } finally { globalThis.fetch = original; env = { ...baseEnv }; }
}

test('OAuth configuration failures create no nonce and make no provider request', async t => {
  for (const p of providers) await t.test(p.platform, async () => withTransport(async ({ stored, calls }) => {
    env = { ...baseEnv };
    const missing = await handlers[p.name](request(p.platform));
    assert.equal(missing.status, 503);
    assert.equal((await missing.json()).code, 'oauth_not_configured');
    env[p.id] = 'test-public-client-id';
    const missingSecret = await handlers[p.name](request(p.platform));
    assert.equal(missingSecret.status, 503);
    assert.equal(stored.length, 0);
    assert.deepEqual(calls, ['https://test.invalid/auth/v1/user', 'https://test.invalid/auth/v1/user']);
  }));
});

test('configured OAuth entrypoints bind the nonce and generate exact provider callbacks', async t => {
  for (const p of providers) await t.test(p.platform, async () => withTransport(async ({ stored, calls }) => {
    env = { ...baseEnv, [p.id]: 'test-public-client-id', [p.secret]: 'test-client-secret-not-real' };
    const response = await handlers[p.name](request(p.platform));
    assert.equal(response.status, 200);
    const body = await response.json();
    const auth = new URL(body.authUrl);
    assert.equal(auth.hostname, p.host);
    assert.equal(auth.searchParams.get('redirect_uri'), callback);
    assert.equal(auth.searchParams.get(p.idParam), 'test-public-client-id');
    assert.equal(auth.searchParams.get('state'), body.state);
    assert.match(body.state, new RegExp(`^${p.platform}_`));
    if (p.name === 'meta') assert.equal(auth.pathname, '/v25.0/dialog/oauth');
    if (p.name === 'tiktok') assert.equal(auth.searchParams.get('scope'), 'user.info.basic');
    assert.equal(JSON.stringify(body).includes('test-client-secret-not-real'), false);
    assert.equal(stored.length, 1);
    assert.equal(stored[0].user_id, userId);
    assert.equal(stored[0].platform, p.platform);
    assert.equal(stored[0].redirect_uri, callback);
    assert.match(stored[0].state_hash, /^[a-f0-9]{64}$/);
    assert.equal(calls.length, 2);
  }));
});

test('untrusted callbacks and unsupported Meta platforms create no nonce', async t => {
  for (const p of providers) await t.test(p.platform, async () => withTransport(async ({ stored }) => {
    env = { ...baseEnv, [p.id]: 'test-public-client-id', [p.secret]: 'test-client-secret-not-real' };
    assert.equal((await handlers[p.name](request(p.platform, 'https://evil.invalid/auth/callback'))).status, 400);
    assert.equal(stored.length, 0);
  }));
  await withTransport(async ({ stored }) => {
    assert.equal((await handlers.meta(request('tiktok'))).status, 400);
    assert.equal(stored.length, 0);
  });
});

test('entrypoints still require an authenticated user before disclosing readiness', async () => {
  await withTransport(async ({ stored, calls }) => {
    for (const p of providers) assert.equal((await handlers[p.name](request(p.platform, callback, false))).status, 401);
    assert.equal(calls.length, 0);
    assert.equal(stored.length, 0);
  });
});

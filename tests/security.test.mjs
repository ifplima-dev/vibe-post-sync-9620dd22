import test from 'node:test';
import assert from 'node:assert/strict';
import { secureHandler, verifyMetaSignature, jsonResponse, validateOwnedMediaURL } from '../supabase/functions/_shared/security.ts';
import { validateRedirect } from '../supabase/functions/_shared/oauth.ts';

const userId = '11111111-1111-4111-8111-111111111111';
const service = 'test-service-secret';
const cron = 'test-cron-secret-at-least-32-characters';

test('cron accepts a secret against its SHA256 verifier but never accepts the verifier as a bearer credential',async()=>{
  const hash=Buffer.from(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(cron))).toString('hex');
  const app=setup({scheduler:true},{SOCIALHUB_CRON_SECRET:undefined,SOCIALHUB_CRON_SECRET_SHA256:hash});
  assert.equal((await app.handler(request({},cron))).status,200);
  assert.equal((await app.handler(request({},hash))).status,403);
  assert.equal(app.effects(),1);assert.equal(app.calls.length,0);
});
test('enabling publication leaves comment writes disabled and enforces the configured personal owner',async()=>{
  const comments=setup({}, {SOCIALHUB_ALLOW_REAL_PUBLISH:'true'});
  assert.equal((await comments.handler(request({action:'reply'}))).status,403);
  const publish=setup({publish:true},{SOCIALHUB_ALLOW_REAL_PUBLISH:'true',SOCIALHUB_PUBLISH_OWNER_ID:'different-owner'});
  assert.equal((await publish.handler(request())).status,403);assert.equal(publish.effects(),0);
});
const values = { SUPABASE_URL: 'https://test.invalid', SUPABASE_ANON_KEY: 'test-public',
  SUPABASE_SERVICE_ROLE_KEY: service, SOCIALHUB_CRON_SECRET: cron,
  SOCIALHUB_APP_ORIGINS: 'http://localhost:8080,https://studio.example' };
const request = (body = {}, token = 'user-token', method = 'POST') => new Request('https://test.invalid/functions/v1/test', {
  method, headers: { ...(token ? { Authorization: `Bearer ${token}` } : {}),
    Origin: 'http://localhost:8080', 'Content-Type': 'application/json' },
  ...(method === 'POST' ? { body: typeof body === 'string' ? body : JSON.stringify(body) } : {}),
});
function setup(options = {}, overrides = {}, status = 200) {
  let effects = 0; const calls = [];
  const rt = { env: name => ({ ...values, ...overrides })[name], fetch: async (url, init) => {
    calls.push({ url, init });
    return jsonResponse({ id: userId }, status);
  }};
  const handler = secureHandler(async req => { effects++; return jsonResponse(await req.json()); }, options, rt);
  return { handler, calls, effects: () => effects };
}
test('rejects missing, invalid and expired auth before any handler side effect', async () => {
  const missing = setup(); assert.equal((await missing.handler(request({}, ''))).status, 401);
  assert.equal(missing.calls.length, 0); assert.equal(missing.effects(), 0);
  const expired = setup({}, {}, 401); assert.equal((await expired.handler(request())).status, 401);
  assert.equal(expired.effects(), 0);
});
test('server validates JWT with Auth and injects verified owner', async () => {
  const app = setup(); const response = await app.handler(request());
  assert.equal(response.status, 200); assert.equal((await response.json()).userId, userId);
  assert.equal(app.calls[0].url, 'https://test.invalid/auth/v1/user');
  assert.equal(app.calls[0].init.headers.Authorization, 'Bearer user-token');
});
test('cannot impersonate a different owner with a valid user token', async () => {
  const app = setup(); assert.equal((await app.handler(request({ userId: 'someone-else' }))).status, 403);
  assert.equal(app.effects(), 0);
});
test('public key and user JWT cannot invoke scheduler; dedicated cron secret required', async () => {
  const app = setup({ scheduler: true });
  for (const token of ['test-public', 'user-token', service]) {
    assert.equal((await app.handler(request({}, token))).status, 403);
  }
  assert.equal(app.calls.length, 0); assert.equal(app.effects(), 0);
  assert.equal((await app.handler(request({}, cron))).status, 200);
  const unset = setup({ scheduler: true }, { SOCIALHUB_CRON_SECRET: '' });
  assert.equal((await unset.handler(request({}, cron))).status, 403);
});
test('publication defaults to blocked even for internal or cron calls', async () => {
  const internal = setup({ internal: true, publish: true });
  assert.equal((await internal.handler(request({ userId }, service))).status, 403);
  assert.equal(internal.calls.length, 0); assert.equal(internal.effects(), 0);
  const scheduled = setup({ scheduler: true, publish: true });
  assert.equal((await scheduled.handler(request({}, cron))).status, 403);
  assert.equal(scheduled.effects(), 0);
});
test('simulated authorized publication invokes only the injected fake handler', async () => {
  const app = setup({ publish: true }, { SOCIALHUB_ALLOW_REAL_PUBLISH: 'true' });
  assert.equal((await app.handler(request({ platform: 'youtube' }))).status, 200);
  assert.equal(app.effects(), 1); assert.equal(app.calls.length, 1); // Auth only, no social network.
});
test('comment write actions also blocked, reads permitted', async () => {
  const app = setup();
  for (const action of ['reply', 'hide', 'delete']) assert.equal((await app.handler(request({ action }))).status, 403);
  assert.equal(app.effects(), 0);
  assert.equal((await app.handler(request({ action: 'fetch' }))).status, 200);
});
test('method, JSON and CORS handling do not open anonymous side effects', async () => {
  const app = setup();
  assert.equal((await app.handler(request({}, '', 'OPTIONS'))).status, 204);
  assert.equal(app.calls.length, 0);
  assert.equal((await app.handler(request({}, '', 'GET'))).status, 405);
  for (const body of ['invalid-json', 'null', '[]']) assert.equal((await app.handler(request(body))).status, 400);
  assert.equal((await app.handler(request('x'.repeat(65537)))).status, 413);
  const response = await app.handler(request());
  assert.equal(response.headers.get('Access-Control-Allow-Origin'), 'http://localhost:8080');
  assert.equal(response.headers.get('Cache-Control'), 'no-store');
});
test('webhook checks HMAC on original bytes; tampering and missing secret fail', async () => {
  const raw = new TextEncoder().encode('{"object":"page"}'); const secret = 'test-meta-secret';
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const signature = 'sha256=' + Buffer.from(await crypto.subtle.sign('HMAC', key, raw)).toString('hex');
  assert.equal(await verifyMetaSignature(raw.buffer, signature, secret), true);
  assert.equal(await verifyMetaSignature(new TextEncoder().encode('{}').buffer, signature, secret), false);
  assert.equal(await verifyMetaSignature(raw.buffer, null, secret), false);
  assert.equal(await verifyMetaSignature(raw.buffer, signature, undefined), false);
});
test('OAuth callbacks restricted to exact configured origins and path', () => {
  const env = name => values[name];
  assert.equal(validateRedirect('http://localhost:8080/auth/callback', env), 'http://localhost:8080/auth/callback');
  assert.equal(validateRedirect('https://studio.example/auth/callback', env), 'https://studio.example/auth/callback');
  for (const url of ['https://evil.example/auth/callback', 'https://studio.example.evil.com/auth/callback',
    'https://studio.example/other', 'https://studio.example/auth/callback?next=evil',
    'https://user:pass@studio.example/auth/callback', 'http://studio.example/auth/callback']) {
    assert.throws(() => validateRedirect(url, env));
  }
  assert.throws(() => validateRedirect('https://studio.example/auth/callback', () => undefined));
});

test('server fetch/pull media is restricted to this environment and owner', () => {
  const own = `https://test.invalid/storage/v1/object/public/videos/${userId}/video.mp4`;
  assert.equal(validateOwnedMediaURL(own, userId, values.SUPABASE_URL), own);
  for (const url of ['http://169.254.169.254/latest/meta-data',
    `https://evil.invalid/storage/v1/object/public/videos/${userId}/video.mp4`,
    'https://test.invalid/storage/v1/object/public/videos/another-owner/video.mp4',
    `https://test.invalid/storage/v1/object/public/videos/${userId}/%2e%2e%2fother/video.mp4`]) {
    assert.throws(() => validateOwnedMediaURL(url, userId, values.SUPABASE_URL));
  }
});

import test from 'node:test';
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import { createOAuthState, consumeOAuthState } from '../supabase/functions/_shared/oauth.ts';

// Stub Deno imports; no remote modules or provider connections in these tests.
registerHooks({ resolve(specifier, context, nextResolve) {
  if (specifier === 'npm:zod@3.25.76') return nextResolve('zod', context);
  if (specifier.endsWith('/cors') && specifier.startsWith('npm:@supabase/')) {
    return { url: 'data:text/javascript,export const corsHeaders={};', shortCircuit: true };
  }
  return nextResolve(specifier, context);
}});
const userId = '11111111-1111-4111-8111-111111111111';
const env = { SUPABASE_URL: 'https://test.invalid', SUPABASE_ANON_KEY: 'test-anon',
  SUPABASE_SERVICE_ROLE_KEY: 'test-service', SOCIALHUB_APP_ORIGINS: 'https://studio.example' };
let handler;
globalThis.Deno = { env: { get: name => env[name] }, serve: fn => { handler = fn; } };
const json = (value, status = 200) => new Response(JSON.stringify(value), { status });
const req = body => new Request('https://test.invalid/functions/v1/test', {
  method: 'POST', headers: { Authorization: 'Bearer user-token', 'Content-Type': 'application/json' }, body: JSON.stringify(body),
});
test('OAuth nonce is hashed, bound to owner/provider/callback and consumed only once', async () => {
  let stored; const original = globalThis.fetch;
  globalThis.fetch = async (url, init) => {
    if (init.method === 'POST') { stored = JSON.parse(init.body); return json(null, 201); }
    const q = new URL(url).searchParams;
    const matches = stored && q.get('user_id') === `eq.${stored.user_id}` &&
      q.get('platform') === `eq.${stored.platform}` && q.get('redirect_uri') === `eq.${stored.redirect_uri}` &&
      q.get('state_hash') === `eq.${stored.state_hash}` && stored.expires_at > q.get('expires_at').slice(3);
    if (!matches) return json([]);
    stored = undefined; return json([{ state_hash: 'test-hash' }]);
  };
  try {
    const { state, redirectUri } = await createOAuthState(userId, 'youtube', 'https://studio.example/auth/callback');
    assert.match(state, /^youtube_/); assert.match(stored.state_hash, /^[a-f0-9]{64}$/);
    assert.notEqual(stored.state_hash, state);
    await assert.rejects(consumeOAuthState('other-user', 'youtube', redirectUri, state));
    await assert.rejects(consumeOAuthState(userId, 'instagram', redirectUri, state));
    await consumeOAuthState(userId, 'youtube', redirectUri, state);
    await assert.rejects(consumeOAuthState(userId, 'youtube', redirectUri, state));
    const expired = await createOAuthState(userId, 'youtube', redirectUri);
    stored.expires_at = '2000-01-01T00:00:00Z';
    await assert.rejects(consumeOAuthState(userId, 'youtube', redirectUri, expired.state));
  } finally { globalThis.fetch = original; }
});
test('actual generate-post handler works without AI keys and makes no provider request', async () => {
  const original = globalThis.fetch; const calls = [];
  globalThis.fetch = async url => { calls.push(url); assert.equal(url, 'https://test.invalid/auth/v1/user'); return json({ id: userId }); };
  try {
    await import('../supabase/functions/generate-post/index.ts');
    const result = await handler(req({ theme: 'Planejamento de conteúdo', settings: { hashtagCount: 0 } }));
    assert.equal(result.status, 200); const body = await result.json();
    assert.equal(body.title, 'Planejamento de conteúdo'); assert.deepEqual(body.hashtags, []);
    assert.match(body.notice, /Nenhuma API/); assert.equal(body.imageGenerationAvailable, false);
    assert.equal(calls.length, 1);
  } finally { globalThis.fetch = original; }
});
test('actual generate-image handler is disabled without explicit provider activation', async () => {
  const original = globalThis.fetch; let calls = 0;
  globalThis.fetch = async url => { calls++; assert.equal(url, 'https://test.invalid/auth/v1/user'); return json({ id: userId }); };
  try {
    await import('../supabase/functions/generate-image/index.ts');
    assert.equal((await handler(req({ prompt: 'Uma cidade ao amanhecer' }))).status, 503);
    assert.equal(calls, 1);
  } finally { globalThis.fetch = original; }
});

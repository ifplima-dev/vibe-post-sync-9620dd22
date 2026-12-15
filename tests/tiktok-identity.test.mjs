import test from 'node:test';
import assert from 'node:assert/strict';
import { exchangeTikTokCode, getTikTokIdentity, TikTokConnectionError } from '../supabase/functions/_shared/tiktok-identity.ts';

const input = { code: 'fake-code', redirectUri: 'https://studio.example/auth/callback', clientKey: 'fake-client', clientSecret: 'fake-secret' };
const token = { access_token: 'fake-access', refresh_token: 'fake-refresh', open_id: 'fake-open-id', expires_in: 86400, scope: 'user.info.basic' };
const now = Date.UTC(2026, 0, 1);
const profile = { data: { user: { open_id: token.open_id, display_name: 'Chosen test account' } }, error: { code: 'ok' } };

test('TikTok exchanges a code using the exact server callback and body credentials', async () => {
  const result = await exchangeTikTokCode(input, async (url, init) => {
    assert.equal(url, 'https://open.tiktokapis.com/v2/oauth/token/');
    assert.equal(init.method, 'POST');
    assert.equal(init.redirect, 'error');
    assert.equal(init.headers['Content-Type'], 'application/x-www-form-urlencoded');
    assert.equal(init.body.get('client_secret'), input.clientSecret);
    assert.equal(init.body.get('client_key'), input.clientKey);
    assert.equal(init.body.get('code'), input.code);
    assert.equal(init.body.get('redirect_uri'), input.redirectUri);
    assert.equal(init.body.get('grant_type'), 'authorization_code');
    return Response.json(token);
  }, now);
  assert.deepEqual(result, { accessToken: token.access_token, refreshToken: token.refresh_token, openId: token.open_id, tokenExpiresAt: '2026-01-02T00:00:00.000Z' });
});

test('TikTok token failures do not expose provider payloads', async () => {
  for (const status of [200, 400]) {
    await assert.rejects(exchangeTikTokCode(input, async () => Response.json({ error: 'invalid_client', error_description: 'private-provider-detail' }, { status })), error => {
      assert.equal(error.message.includes('private-provider-detail'), false);
      assert.match(error.message, /autorizar/);
      return true;
    });
  }
});

test('TikTok refuses missing access token, refresh token or subject', async () => {
  for (const field of ['access_token', 'refresh_token', 'open_id']) {
    await assert.rejects(exchangeTikTokCode(input, async () => Response.json({ ...token, [field]: '' })), /autorizar/);
  }
});

test('TikTok diagnostics allow only fixed provider codes and never include arbitrary details', async () => {
  for (const providerError of ['invalid_client', 'private-provider-token']) {
    await assert.rejects(exchangeTikTokCode(input, async () => Response.json({
      error: providerError, error_description: 'private-provider-detail', access_token: 'private-token',
    }, { status: 400 })), error => {
      assert.ok(error instanceof TikTokConnectionError);
      assert.equal(error.code, 'token_exchange_rejected');
      assert.equal(error.providerCode, providerError === 'invalid_client' ? 'invalid_client' : 'unclassified');
      assert.equal(JSON.stringify(error).includes('private-'), false);
      return true;
    });
  }
});

test('TikTok refuses a grant without basic profile permission', async () => {
  await assert.rejects(exchangeTikTokCode(input, async () => Response.json({ ...token, scope: 'video.upload' })), /perfil básico/);
});

test('TikTok refuses invalid or overflowing token expiration', async () => {
  for (const expires_in of [0, -1, null, '86400', Number.MAX_SAFE_INTEGER]) {
    await assert.rejects(exchangeTikTokCode(input, async () => Response.json({ ...token, expires_in })), /validade/);
  }
});

test('TikTok reads only basic identity fields and matches the token subject', async () => {
  const result = await getTikTokIdentity(token.access_token, token.open_id, async (url, init) => {
    const parsed = new URL(url);
    assert.equal(parsed.origin, 'https://open.tiktokapis.com');
    assert.equal(parsed.pathname, '/v2/user/info/');
    assert.equal(parsed.searchParams.get('fields'), 'open_id,display_name');
    assert.equal(parsed.searchParams.has('access_token'), false);
    assert.equal(init.headers.Authorization, 'Bearer ' + token.access_token);
    return Response.json(profile);
  });
  assert.deepEqual(result, { openId: token.open_id, displayName: 'Chosen test account' });
});

test('TikTok profile errors, wrong subjects and absent names cannot masquerade as connected', async () => {
  for (const value of [null, {}, { error: { code: 'scope_not_authorized' } }, { ...profile, data: { user: { open_id: 'another-subject', display_name: 'Wrong account' } } }, { ...profile, data: { user: { open_id: token.open_id, display_name: ' ' } } }]) {
    await assert.rejects(getTikTokIdentity(token.access_token, token.open_id, async () => Response.json(value)), /não foi conectada/);
  }
});

test('TikTok HTTP failure never falls back to storing the open id as a profile name', async () => {
  await assert.rejects(getTikTokIdentity(token.access_token, token.open_id, async () => Response.json(profile, { status: 403 })), /não foi conectada/);
});

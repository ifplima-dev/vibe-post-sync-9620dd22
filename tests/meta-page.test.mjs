import test from 'node:test';
import assert from 'node:assert/strict';
import { getMetaPage, validateMetaPageId } from '../supabase/functions/_shared/meta-page.ts';

const chosen = { id: '123456789', name: 'Chosen test Page', access_token: 'fake-page-token' };

test('Meta chosen Page is queried directly; no asset enumeration or token in URL', async () => {
  const calls = [];
  const page = await getMetaPage('fake-user-token', chosen.id, async (url, init) => {
    calls.push(url);
    const parsed = new URL(url);
    assert.equal(parsed.pathname, '/v25.0/' + chosen.id);
    assert.equal(parsed.searchParams.get('fields'), 'id,name,access_token');
    assert.equal(parsed.searchParams.has('access_token'), false);
    assert.equal(init.headers.Authorization, 'Bearer fake-user-token');
    assert.equal(init.redirect, 'error');
    return Response.json({ ...chosen, irrelevant: 'not propagated' });
  });
  assert.deepEqual(page, chosen);
  assert.equal(calls.length, 1);
});

test('Meta refuses a mismatched chosen Page', async () => {
  await assert.rejects(getMetaPage('fake', chosen.id, async () => Response.json({ ...chosen, id: '987654321' })), /diferente/);
});

test('Meta rejects malformed destination before any provider request', async () => {
  assert.throws(() => validateMetaPageId('../me/accounts'), /inválido/);
  let called = false;
  await assert.rejects(getMetaPage('fake', '../me/accounts', async () => { called = true; }), /inválido/);
  assert.equal(called, false);
});

test('Meta never defaults to the first of multiple Pages', async () => {
  await assert.rejects(getMetaPage('fake', undefined, async () => Response.json({ data: [chosen, { ...chosen, id: '987654321' }] })), /única Página/);
});

test('Meta accepts a single unambiguous Page without a configured destination', async () => {
  const page = await getMetaPage('fake', undefined, async () => Response.json({ data: [chosen] }));
  assert.deepEqual(page, chosen);
});

test('Meta refuses an empty Page list', async () => {
  await assert.rejects(getMetaPage('fake', undefined, async () => Response.json({ data: [] })), /única Página/);
});

test('Meta rejects provider failures without exposing their payload', async () => {
  for (const status of [200, 403]) {
    await assert.rejects(getMetaPage('fake', chosen.id, async () => Response.json({ error: { message: 'private-provider-detail' } }, { status })), error => {
      assert.match(error.message, /acesso concedido/);
      assert.equal(error.message.includes('private-provider-detail'), false);
      return true;
    });
  }
});

test('Meta refuses a Page that lacks its token', async () => {
  await assert.rejects(getMetaPage('fake', chosen.id, async () => Response.json({ id: chosen.id, name: chosen.name })), /dados necessários/);
});

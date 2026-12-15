import { META_GRAPH_VERSION } from './meta-api.ts';
import { PublicationFault, type Account, type Platform, type PublicationStore, type PublicationRuntime } from './publication-types.ts';
import { jsonBody, providerFetch, providerFailure } from './publication-http.ts';

export async function liveAccount(store: PublicationStore, rt: PublicationRuntime, userId: string, platform: Platform): Promise<Account> {
  const account = await store.account(userId, platform);
  if (!account?.is_connected || !account.access_token) throw new PublicationFault('account_missing',false,true);
  if (platform !== 'youtube') return account;
  const expiry = Date.parse(account.token_expires_at || '');
  if (Number.isFinite(expiry) && expiry > rt.now() + 60_000) return account;
  if (!account.refresh_token) throw new PublicationFault('reconnect_required');
  const clientId = rt.env('GOOGLE_CLIENT_ID'), secret = rt.env('GOOGLE_CLIENT_SECRET');
  if (!clientId || !secret) throw new PublicationFault('not_configured');
  const response = await providerFetch(rt, 'https://oauth2.googleapis.com/token', {
    method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ client_id: clientId, client_secret: secret,
      refresh_token: account.refresh_token, grant_type: 'refresh_token' }),
  });
  const data = await jsonBody(response);
  if (!response.ok || data.error) throw providerFailure(response.status, data.error);
  if (typeof data.access_token !== 'string' || !data.access_token ||
      !Number.isSafeInteger(data.expires_in) || Number(data.expires_in) <= 0) throw new PublicationFault('invalid_provider_response');
  const patch: Partial<Account> = { access_token: data.access_token,
    token_expires_at: new Date(rt.now() + Number(data.expires_in) * 1000).toISOString() };
  if (typeof data.refresh_token === 'string' && data.refresh_token) patch.refresh_token = data.refresh_token;
  await store.updateAccount(account.id, userId, patch);
  return { ...account, ...patch };
}

export async function verifyDestination(account: Account, rt: PublicationRuntime): Promise<{id: string; name: string}> {
  const headers = { Authorization: `Bearer ${account.access_token}` };
  if (account.platform === 'youtube') {
    const response = await providerFetch(rt, 'https://www.googleapis.com/youtube/v3/channels?part=id,snippet&mine=true', { headers });
    const data = await jsonBody(response);
    if (!response.ok || data.error) throw providerFailure(response.status, undefined);
    const items = data.items as Array<{id?: string; snippet?: {title?: string}}> | undefined;
    if (items?.length !== 1 || !account.page_id || items[0].id !== account.page_id) throw new PublicationFault('account_changed');
    return { id: items[0].id, name: items[0].snippet?.title || account.platform_username || 'YouTube' };
  }
  const id = account.platform === 'instagram' ? account.instagram_account_id : account.page_id;
  if (!id || !/^\d+$/.test(id)) throw new PublicationFault('account_missing');
  const field = account.platform === 'instagram' ? 'username' : 'name';
  const response = await providerFetch(rt, `https://graph.facebook.com/${META_GRAPH_VERSION}/${id}?fields=id,${field}`, { headers });
  const data = await jsonBody(response);
  if (!response.ok || data.error) throw providerFailure(response.status, (data.error as {code?: number})?.code);
  if (data.id !== id || typeof data[field] !== 'string') throw new PublicationFault('account_changed');
  return { id, name: data[field] as string };
}

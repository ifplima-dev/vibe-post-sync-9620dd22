type Env = (name: string) => string | undefined;
const environment: Env = name => Deno.env.get(name);

export function validateRedirect(redirect: unknown, env: Env = environment): string {
  if (typeof redirect !== 'string') throw new Error('redirectUri obrigatório.');
  const url = new URL(redirect);
  const origins = (env('SOCIALHUB_APP_ORIGINS') ?? '').split(',').map(s => s.trim());
  const local = ['localhost', '127.0.0.1'].includes(url.hostname);
  if (!origins.includes(url.origin) || url.pathname !== '/auth/callback' ||
      url.search || url.hash || url.username || url.password ||
      (url.protocol !== 'https:' && !(local && url.protocol === 'http:'))) {
    throw new Error('Callback OAuth não autorizado para este ambiente.');
  }
  return url.href;
}

const stateHash = async (state: string) => Array.from(new Uint8Array(await crypto.subtle.digest(
  'SHA-256', new TextEncoder().encode(state),
))).map(b => b.toString(16).padStart(2, '0')).join('');

function backend() {
  const key = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
  const base = Deno.env.get('SUPABASE_URL');
  if (!key || !base) throw new Error('Backend OAuth não configurado.');
  return { base, headers: { apikey: key, Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' } };
}

export async function createOAuthState(userId: string, platform: string, redirect: unknown) {
  const redirectUri = validateRedirect(redirect);
  const state = `${platform}_${crypto.randomUUID()}`;
  const { base, headers } = backend();
  const response = await fetch(`${base}/rest/v1/oauth_states`, {
    method: 'POST', headers,
    body: JSON.stringify({ user_id: userId, platform, redirect_uri: redirectUri,
      state_hash: await stateHash(state), expires_at: new Date(Date.now() + 10 * 60_000).toISOString() }),
  });
  if (!response.ok) throw new Error('Não foi possível iniciar OAuth. Verifique a migração de segurança.');
  return { state, redirectUri };
}

export async function consumeOAuthState(userId: string, platform: string, redirect: unknown, state: unknown) {
  const redirectUri = validateRedirect(redirect);
  if (typeof state !== 'string' || !state.startsWith(`${platform}_`) || state.length > 150) {
    throw new Error('State OAuth inválido. Inicie a conexão novamente.');
  }
  const { base, headers } = backend();
  const query = new URLSearchParams({ state_hash: `eq.${await stateHash(state)}`,
    user_id: `eq.${userId}`, platform: `eq.${platform}`, redirect_uri: `eq.${redirectUri}`,
    expires_at: `gt.${new Date().toISOString()}`, select: 'state_hash' });
  // Atomic DELETE RETURNING: exactly one exchange, bound to user/provider/URI, expires in 10 min.
  const response = await fetch(`${base}/rest/v1/oauth_states?${query}`, {
    method: 'DELETE', headers: { ...headers, Prefer: 'return=representation' },
  });
  if (!response.ok || (await response.json()).length !== 1) {
    throw new Error('State OAuth expirado, inválido ou já utilizado. Reconecte a conta.');
  }
  return redirectUri;
}

export class TikTokConnectionError extends Error {
  code: string;
  providerCode?: string;
  constructor(code: string, message: string, providerCode?: string) {
    super(message);
    this.code = code;
    this.providerCode = providerCode;
  }
}

function safeProviderCode(value: unknown): string {
  const allowed = ['invalid_client', 'invalid_grant', 'invalid_request', 'unauthorized_client',
    'unsupported_grant_type', 'server_error', 'temporarily_unavailable',
    'scope_not_authorized', 'access_token_invalid', 'access_token_expired'];
  return typeof value === 'string' && allowed.includes(value) ? value : 'unclassified';
}

export async function exchangeTikTokCode(
  input: { code: string; redirectUri: string; clientKey: string; clientSecret: string },
  transport: typeof fetch = fetch,
  now = Date.now(),
) {
  const response = await transport("https://open.tiktokapis.com/v2/oauth/token/", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    redirect: "error",
    body: new URLSearchParams({
      client_key: input.clientKey, client_secret: input.clientSecret,
      code: input.code, grant_type: "authorization_code", redirect_uri: input.redirectUri,
    }),
  });
  const token = await response.json();
  if (!response.ok || token?.error || typeof token?.access_token !== "string" || !token.access_token ||
      typeof token.refresh_token !== "string" || !token.refresh_token ||
      typeof token.open_id !== "string" || !token.open_id) {
    throw new TikTokConnectionError('token_exchange_rejected', "Não foi possível autorizar a conta TikTok. Confira as credenciais e tente novamente.", safeProviderCode(token?.error));
  }
  if (typeof token.scope !== "string" || !token.scope.split(",").map((s: string) => s.trim()).includes("user.info.basic")) {
    throw new TikTokConnectionError('basic_scope_missing', "Autorize o acesso ao perfil básico do TikTok para conectar a conta.");
  }
  if (!Number.isSafeInteger(token.expires_in) || token.expires_in <= 0) {
    throw new TikTokConnectionError('token_expiration_invalid', "O TikTok retornou uma validade de acesso inválida.");
  }
  const expiresAt = new Date(now + token.expires_in * 1000);
  if (!Number.isFinite(expiresAt.getTime())) throw new TikTokConnectionError('token_expiration_invalid', "O TikTok retornou uma validade de acesso inválida.");
  return {
    accessToken: token.access_token as string, refreshToken: token.refresh_token as string,
    openId: token.open_id as string, tokenExpiresAt: expiresAt.toISOString(),
  };
}

export async function getTikTokIdentity(accessToken: string, expectedOpenId: string, transport: typeof fetch = fetch) {
  const response = await transport("https://open.tiktokapis.com/v2/user/info/?fields=open_id,display_name", {
    headers: { Authorization: `Bearer ${accessToken}` }, redirect: "error",
  });
  const result = await response.json();
  const user = result?.data?.user;
  if (!response.ok || result?.error?.code !== "ok" || user?.open_id !== expectedOpenId ||
      typeof user?.display_name !== "string" || !user.display_name.trim()) {
    throw new TikTokConnectionError('profile_verification_failed', "Não foi possível confirmar o perfil TikTok autorizado. A conta não foi conectada.", safeProviderCode(result?.error?.code));
  }
  return { openId: expectedOpenId, displayName: user.display_name.trim() as string };
}

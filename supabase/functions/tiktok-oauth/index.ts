import { secureHandler } from "../_shared/security.ts";
import { consumeOAuthState } from "../_shared/oauth.ts";
import { exchangeTikTokCode, getTikTokIdentity, TikTokConnectionError } from "../_shared/tiktok-identity.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.86.1";

Deno.serve(secureHandler(async (req) => {
  const headers = { "Content-Type": "application/json" };
  let stage = 'request';
  try {
    const { code, redirectUri: requestedRedirect, userId, state } = await req.json();
    if (typeof code !== "string" || !code || typeof userId !== "string" || !userId) {
      return new Response(JSON.stringify({ error: "Parâmetros de conexão TikTok inválidos." }), { status: 400, headers });
    }
    const clientKey = Deno.env.get("TIKTOK_CLIENT_KEY");
    const clientSecret = Deno.env.get("TIKTOK_CLIENT_SECRET");
    if (!clientKey || !clientSecret) {
      return new Response(JSON.stringify({ code: "oauth_not_configured", error: "A conexão TikTok ainda não está configurada neste ambiente." }), { status: 503, headers });
    }
    stage = 'state';
    const redirectUri = await consumeOAuthState(userId, "tiktok", requestedRedirect, state);
    stage = 'token';
    const tokens = await exchangeTikTokCode({ code, redirectUri, clientKey, clientSecret });
    stage = 'profile';
    const identity = await getTikTokIdentity(tokens.accessToken, tokens.openId);
    stage = 'save';
    const supabase = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
    const { data, error } = await supabase.from("connected_accounts").update({
      access_token: tokens.accessToken, refresh_token: tokens.refreshToken,
      token_expires_at: tokens.tokenExpiresAt, platform_username: identity.displayName,
      page_id: identity.openId, is_connected: true, connected_at: new Date().toISOString(),
    }).eq("user_id", userId).eq("platform", "tiktok").select("id").single();
    if (error || !data) throw new Error("Não foi possível salvar a conexão TikTok.");
    return new Response(JSON.stringify({ success: true, username: identity.displayName, displayName: identity.displayName }), { headers });
  } catch (error: unknown) {
    const classified = error instanceof TikTokConnectionError;
    const code = classified ? error.code : 'callback_failed';
    const message = classified ? error.message : "Não foi possível concluir a conexão TikTok. Tente novamente.";
    // Only our fixed stages/codes enter logs: never provider bodies, credentials, codes or tokens.
    console.error('tiktok_oauth_failed', JSON.stringify({ stage, code,
      providerCode: classified ? error.providerCode : undefined }));
    return new Response(JSON.stringify({ success: false, code, error: message }), { status: 400, headers });
  }
}));

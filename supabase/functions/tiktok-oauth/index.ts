import { secureHandler } from "../_shared/security.ts";
import { consumeOAuthState } from "../_shared/oauth.ts";
import { exchangeTikTokCode, getTikTokIdentity } from "../_shared/tiktok-identity.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.86.1";

Deno.serve(secureHandler(async (req) => {
  const headers = { "Content-Type": "application/json" };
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
    const redirectUri = await consumeOAuthState(userId, "tiktok", requestedRedirect, state);
    const tokens = await exchangeTikTokCode({ code, redirectUri, clientKey, clientSecret });
    const identity = await getTikTokIdentity(tokens.accessToken, tokens.openId);
    const supabase = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
    const { data, error } = await supabase.from("connected_accounts").update({
      access_token: tokens.accessToken, refresh_token: tokens.refreshToken,
      token_expires_at: tokens.tokenExpiresAt, platform_username: identity.displayName,
      page_id: identity.openId, is_connected: true, connected_at: new Date().toISOString(),
    }).eq("user_id", userId).eq("platform", "tiktok").select("id").single();
    if (error || !data) throw new Error("Não foi possível salvar a conexão TikTok.");
    return new Response(JSON.stringify({ success: true, username: identity.displayName, displayName: identity.displayName }), { headers });
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : "Erro ao conectar TikTok.";
    return new Response(JSON.stringify({ success: false, error: message }), { status: 400, headers });
  }
}));

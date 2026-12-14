import { secureHandler } from "../_shared/security.ts";
import { createOAuthState } from "../_shared/oauth.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

Deno.serve(secureHandler(async (req) => {
  // Handle CORS preflight
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    const { redirectUri: requestedRedirect, userId } = await req.json();
    const clientKey = Deno.env.get("TIKTOK_CLIENT_KEY");
    if (!clientKey || !Deno.env.get("TIKTOK_CLIENT_SECRET")) {
      return new Response(JSON.stringify({ code: "oauth_not_configured", error: "A conexão TikTok ainda não está configurada neste ambiente." }), {
        status: 503, headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }
    const { state: csrfState, redirectUri } = await createOAuthState(userId, 'tiktok', requestedRedirect);

    if (!redirectUri) {
      throw new Error("redirectUri é obrigatório");
    }

    // TikTok OAuth 2.0 scopes
    // user.info.basic - Basic user info
    // video.upload - Upload videos (requires approval)
    // video.publish - Publish videos (requires approval)
    const scopes = "user.info.basic,video.upload,video.publish";

    // Generate a random state for security (we'll use "tiktok" as platform identifier)

    // Build TikTok authorization URL
    const params = new URLSearchParams({
      client_key: clientKey,
      scope: scopes,
      response_type: "code",
      redirect_uri: redirectUri,
      state: csrfState,
    });

    const authUrl = `https://www.tiktok.com/v2/auth/authorize/?${params.toString()}`;

    console.log("Generated TikTok auth URL for redirect:", redirectUri);

    return new Response(
      JSON.stringify({ authUrl, state: csrfState }),
      { headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );

  } catch (error: any) {
    console.error("Error generating TikTok auth URL:", error);
    return new Response(
      JSON.stringify({ error: error.message }),
      { 
        status: 400,
        headers: { ...corsHeaders, "Content-Type": "application/json" } 
      }
    );
  }
}));

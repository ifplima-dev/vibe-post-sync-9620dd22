import { secureHandler } from "../_shared/security.ts";
import { createOAuthState } from "../_shared/oauth.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};


Deno.serve(secureHandler(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    const { redirectUri: requestedRedirect, userId } = await req.json();
    const clientId = Deno.env.get("GOOGLE_CLIENT_ID");
    if (!clientId || !Deno.env.get("GOOGLE_CLIENT_SECRET")) {
      return new Response(JSON.stringify({ code: "oauth_not_configured", error: "A conexão YouTube ainda não está configurada neste ambiente." }), {
        status: 503, headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }
    const { state, redirectUri } = await createOAuthState(userId, 'youtube', requestedRedirect);

    // YouTube scopes - upload videos and read basic channel info
    const scopes = [
      "https://www.googleapis.com/auth/youtube.upload",
      "https://www.googleapis.com/auth/youtube.readonly",
      "https://www.googleapis.com/auth/userinfo.profile",
    ].join(" ");


    const params = new URLSearchParams({
      client_id: clientId,
      redirect_uri: redirectUri,
      response_type: "code",
      scope: scopes,
      access_type: "offline",
      prompt: "consent",
      state,
    });

    const authUrl = `https://accounts.google.com/o/oauth2/v2/auth?${params.toString()}`;

    console.log("Generated YouTube auth URL");

    return new Response(
      JSON.stringify({ authUrl, state }),
      { headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  } catch (error: any) {
    console.error("Error generating YouTube auth URL:", error);
    return new Response(
      JSON.stringify({ error: error.message }),
      { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  }
}));

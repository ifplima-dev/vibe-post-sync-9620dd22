import { secureHandler } from "../_shared/security.ts";
import { createOAuthState } from "../_shared/oauth.ts";
import { META_GRAPH_VERSION } from "../_shared/meta-api.ts";
const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

Deno.serve(secureHandler(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    const { platform, redirectUri: requestedRedirect, userId } = await req.json();
    if (!['instagram', 'facebook'].includes(platform)) {
      return new Response(
        JSON.stringify({ error: "Plataforma Meta inválida." }),
        { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    const metaAppId = Deno.env.get("META_APP_ID");
    if (!metaAppId || !Deno.env.get("META_APP_SECRET")) {
      return new Response(
        JSON.stringify({ code: "oauth_not_configured", error: "A conexão Meta ainda não está configurada neste ambiente." }),
        { status: 503, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    const { state, redirectUri } = await createOAuthState(userId, platform, requestedRedirect);

    // Define permissions based on platform
    let permissions: string[];
    
    if (platform === "instagram") {
      permissions = [
        "instagram_basic",
        "instagram_content_publish",
        "instagram_manage_comments",
        "pages_show_list",
        "pages_read_engagement",
      ];
    } else if (platform === "facebook") {
      permissions = [
        "pages_show_list",
        "pages_read_engagement",
        "pages_manage_posts",
        "pages_manage_engagement",
        "pages_read_user_content",
      ];
    } else {
      return new Response(
        JSON.stringify({ error: "Platform not supported for Meta OAuth" }),
        { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    const scope = permissions.join(",");
    const authUrl = `https://www.facebook.com/${META_GRAPH_VERSION}/dialog/oauth?client_id=${metaAppId}&redirect_uri=${encodeURIComponent(redirectUri)}&scope=${scope}&state=${state}&response_type=code`;

    console.log("Generated auth URL for platform:", platform);

    return new Response(
      JSON.stringify({ authUrl, state }),
      { headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );

  } catch (error: unknown) {
    const errorMessage = error instanceof Error ? error.message : "Unknown error";
    console.error("Error in meta-auth-url:", error);
    return new Response(
      JSON.stringify({ error: errorMessage }),
      { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  }
}));

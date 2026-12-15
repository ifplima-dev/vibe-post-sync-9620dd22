import { secureHandler } from "../_shared/security.ts";
import { consumeOAuthState } from "../_shared/oauth.ts";
import { META_GRAPH_VERSION } from "../_shared/meta-api.ts";
import { getMetaPage, validateMetaPageId } from "../_shared/meta-page.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.86.1";
import { jsonBody, providerFetch } from '../_shared/publication-http.ts';
import { publicationRuntime } from '../_shared/publication-types.ts';

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

const META_APP_ID = Deno.env.get("META_APP_ID");
const META_APP_SECRET = Deno.env.get("META_APP_SECRET");
const SUPABASE_URL = Deno.env.get("SUPABASE_URL");
const SUPABASE_SERVICE_ROLE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");

Deno.serve(secureHandler(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    const { code, redirectUri: requestedRedirect, userId, platform, state } = await req.json();
    if (!code || !userId || !['instagram', 'facebook'].includes(platform)) {
      return new Response(JSON.stringify({ error: "Parâmetros de callback inválidos." }), {
        status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }
    if (!META_APP_ID || !META_APP_SECRET) {
      return new Response(JSON.stringify({ code: "oauth_not_configured", error: "A conexão Meta ainda não está configurada neste ambiente." }), {
        status: 503, headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }
    const selectedPageId = validateMetaPageId(Deno.env.get("SOCIALHUB_META_TEST_PAGE_ID"));
    const redirectUri = await consumeOAuthState(userId, platform, requestedRedirect, state);


    if (!code || !redirectUri || !userId || !platform) {
      return new Response(
        JSON.stringify({ error: "Missing required parameters" }),
        { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    // Step 1: Exchange code for short-lived access token
    const tokenUrl = `https://graph.facebook.com/${META_GRAPH_VERSION}/oauth/access_token?${new URLSearchParams({client_id:META_APP_ID,redirect_uri:redirectUri,client_secret:META_APP_SECRET,code})}`;
    
    console.log("Exchanging code for access token...");
    const tokenResponse = await providerFetch(publicationRuntime,tokenUrl);
    const tokenData = await jsonBody(tokenResponse);

    if (!tokenResponse.ok || tokenData.error || typeof tokenData.access_token !== 'string' || !tokenData.access_token) {
      console.error("Meta code exchange failed", tokenResponse.status);
      return new Response(
        JSON.stringify({ error: 'A Meta recusou a autorização. Inicie a conexão novamente.' }),
        { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    const shortLivedToken = tokenData.access_token;
    console.log("Got short-lived token");

    // Step 2: Exchange for long-lived token (60 days)
    const longLivedUrl = `https://graph.facebook.com/${META_GRAPH_VERSION}/oauth/access_token?${new URLSearchParams({grant_type:'fb_exchange_token',client_id:META_APP_ID,client_secret:META_APP_SECRET,fb_exchange_token:shortLivedToken})}`;
    
    console.log("Exchanging for long-lived token...");
    const longLivedResponse = await providerFetch(publicationRuntime,longLivedUrl);
    const longLivedData = await jsonBody(longLivedResponse);

    if (!longLivedResponse.ok || longLivedData.error || typeof longLivedData.access_token !== 'string' || !longLivedData.access_token) {
      console.error("Meta token extension failed", longLivedResponse.status);
      return new Response(
        JSON.stringify({ error: 'Não foi possível renovar a autorização Meta. Reconecte a conta.' }),
        { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    const longLivedToken = longLivedData.access_token;
    const expiresIn = Number(longLivedData.expires_in || 5184000);
    if (!Number.isFinite(expiresIn) || expiresIn <= 0 || expiresIn > 31536000) throw new Error('Invalid expiry');
    const tokenExpiresAt = new Date(Date.now() + expiresIn * 1000);
    console.log("Got long-lived token, expires at:", tokenExpiresAt);

    // Staging can pin the user-approved Page. Query it directly, without enumerating other assets.
    // Without a pinned Page, only an unambiguous single Page is accepted.
    const page = await getMetaPage(longLivedToken, selectedPageId);
    const pageId = page.id;
    const pageAccessToken = page.access_token;
    const pageName = page.name;

    // Step 4: Get Instagram Business Account ID (if platform is instagram)
    let instagramAccountId = null;
    let instagramUsername = null;

    if (platform === "instagram") {
      const igUrl = `https://graph.facebook.com/${META_GRAPH_VERSION}/${pageId}?fields=instagram_business_account`;
      console.log("Getting Instagram business account...");
      const igResponse = await providerFetch(publicationRuntime,igUrl, { headers: { Authorization: `Bearer ${longLivedToken}` } });
      const igData = await jsonBody(igResponse);

      const businessAccount=igData.instagram_business_account as {id?:string}|undefined;
      if (igResponse.ok && businessAccount?.id && /^\d+$/.test(businessAccount.id)) {
        instagramAccountId = businessAccount.id;
        
        // Get Instagram username
        const igUserUrl = `https://graph.facebook.com/${META_GRAPH_VERSION}/${instagramAccountId}?fields=username`;
        const igUserResponse = await providerFetch(publicationRuntime,igUserUrl, { headers: { Authorization: `Bearer ${pageAccessToken}` } });
        const igUserData = await jsonBody(igUserResponse);
        if (!igUserResponse.ok || typeof igUserData.username !== 'string' || !igUserData.username) throw new Error('Invalid Instagram identity');
        instagramUsername = igUserData.username;
      } else {
        return new Response(
          JSON.stringify({ error: "No Instagram Business Account connected to this Facebook page." }),
          { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } }
        );
      }
    }

    // Step 5: Save to database
    const supabase = createClient(SUPABASE_URL!, SUPABASE_SERVICE_ROLE_KEY!);

    const updateData: Record<string, unknown> = {
      is_connected: true,
      connected_at: new Date().toISOString(),
      access_token: pageAccessToken,
      page_id: pageId,
      token_expires_at: tokenExpiresAt.toISOString(),
      platform_username: platform === "instagram" ? instagramUsername : pageName,
    };

    if (platform === "instagram") {
      updateData.instagram_account_id = instagramAccountId;
    }

    console.log("Updating database for platform:", platform);
    const { error: dbError } = await supabase
      .from("connected_accounts")
      .update(updateData)
      .eq("user_id", userId)
      .eq("platform", platform).select('id').single();

    if (dbError) {
      console.error("Meta connection persistence failed");
      return new Response(
        JSON.stringify({ error: "Failed to save connection" }),
        { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    console.log("Successfully connected", platform);
    return new Response(
      JSON.stringify({ 
        success: true, 
        platform,
        username: platform === "instagram" ? instagramUsername : pageName 
      }),
      { headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );

  } catch (error: unknown) {
    console.error("Meta OAuth callback failed");
    return new Response(
      JSON.stringify({ error: 'Não foi possível concluir a conexão Meta. Reconecte e selecione a Página autorizada.' }),
      { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  }
}));

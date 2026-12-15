import { secureHandler, jsonResponse } from '../_shared/security.ts';
import { consumeOAuthState } from '../_shared/oauth.ts';
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.86.1';
import { jsonBody, providerFetch, providerId } from '../_shared/publication-http.ts';
import { publicationRuntime, PublicationFault } from '../_shared/publication-types.ts';

Deno.serve(secureHandler(async req=>{
  try {
    const {code,userId,redirectUri:requestedRedirect,state}=await req.json();
    const redirectUri=await consumeOAuthState(userId,'youtube',requestedRedirect,state);
    if(typeof code!=='string'||!code||code.length>4096)throw new PublicationFault('invalid_request');
    const clientId=Deno.env.get('GOOGLE_CLIENT_ID'),clientSecret=Deno.env.get('GOOGLE_CLIENT_SECRET');
    if(!clientId||!clientSecret)throw new PublicationFault('not_configured');
    const response=await providerFetch(publicationRuntime,'https://oauth2.googleapis.com/token',{
      method:'POST',headers:{'Content-Type':'application/x-www-form-urlencoded'},body:new URLSearchParams({
        code,client_id:clientId,client_secret:clientSecret,redirect_uri:redirectUri,grant_type:'authorization_code',
      }),
    });
    const token=await jsonBody(response);
    if(!response.ok||typeof token.access_token!=='string'||!token.access_token)throw new PublicationFault('reconnect_required');
    const expires=Number(token.expires_in);
    if(!Number.isFinite(expires)||expires<=0||expires>31536000)throw new PublicationFault('invalid_provider_response');
    const channels=await providerFetch(publicationRuntime,'https://www.googleapis.com/youtube/v3/channels?part=snippet&mine=true',{
      headers:{Authorization:`Bearer ${token.access_token}`},
    });
    const data=await jsonBody(channels);
    if(!channels.ok||!Array.isArray(data.items)||data.items.length!==1)throw new PublicationFault('channel_selection_required');
    const channel=data.items[0] as {id?:string;snippet?:{title?:string}};
    const channelId=providerId(channel.id),username=String(channel.snippet?.title||'YouTube').slice(0,200);
    const client=createClient(Deno.env.get('SUPABASE_URL')!,Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!);
    const {data:previous,error:readError}=await client.from('connected_accounts').select('id,page_id,refresh_token')
      .eq('user_id',userId).eq('platform','youtube').single();
    if(readError||!previous)throw new PublicationFault('database_unavailable');
    const refreshToken=typeof token.refresh_token==='string'&&token.refresh_token?token.refresh_token:
      previous.page_id===channelId?previous.refresh_token:null;
    if(!refreshToken)throw new PublicationFault('reconnect_required');
    const {error}=await client.from('connected_accounts').update({access_token:token.access_token,refresh_token:refreshToken,
      token_expires_at:new Date(Date.now()+expires*1000).toISOString(),platform_username:username,page_id:channelId,
      is_connected:true,connected_at:new Date().toISOString()}).eq('id',previous.id).eq('user_id',userId).select('id').single();
    if(error)throw new PublicationFault('database_unavailable');
    return jsonResponse({success:true,username});
  } catch(error) {
    const fault=error instanceof PublicationFault?error:new PublicationFault('reconnect_required');
    return jsonResponse({success:false,code:fault.code,error:fault.message},400);
  }
}));

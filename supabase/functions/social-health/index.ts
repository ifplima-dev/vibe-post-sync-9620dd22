import { secureHandler } from '../_shared/security.ts';
import { makePublicationStore } from '../_shared/publication-store.ts';
import { liveAccount, verifyDestination } from '../_shared/publication-accounts.ts';
import { PublicationFault, publicationRuntime, type Platform } from '../_shared/publication-types.ts';
import {instagramQuota} from '../_shared/publication-limits.ts';
import {createClient} from 'https://esm.sh/@supabase/supabase-js@2.86.1';
import {storageConfig} from '../_shared/storage-config.ts';

// No content writes: verifies only this user's selected destinations and refreshes existing Google consent.
Deno.serve(secureHandler(async req=>{
  const {userId,capacityOnly,retryAssetIds}=await req.json(),store=makePublicationStore(),results=[];
  const config=storageConfig(name=>Deno.env.get(name));
  const client=createClient(Deno.env.get('SUPABASE_URL')!,Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!);
  if(config.provider==='r2'&&(userId!==Deno.env.get('SOCIALHUB_PUBLISH_OWNER_ID')||!Deno.env.get('SOCIALHUB_R2_SECRET_ACCESS_KEY')||!Deno.env.get('SOCIALHUB_R2_ACCESS_KEY_ID')))
    return Response.json({success:false,error:'Armazenamento ainda não disponível.'},{status:503});
  const {data:used,error:capacityError}=config.provider==='r2'?await client.rpc('r2_storage_usage_bytes',{p_owner:userId}):await client.rpc('socialhub_storage_usage_bytes');
  if(capacityError)return Response.json({success:false,error:'Não foi possível verificar o armazenamento.'},{status:503});
  let retryCreditBytes=0;
  if(config.provider==='r2'&&Array.isArray(retryAssetIds)&&retryAssetIds.length<=30&&retryAssetIds.every(id=>typeof id==='string'&&/^[a-f0-9-]{36}$/.test(id))&&retryAssetIds.length){
    const {data,error}=await client.from('r2_uploads').select('byte_size').eq('user_id',userId).in('id',retryAssetIds);
    if(error)return Response.json({success:false,error:'Não foi possível verificar o armazenamento.'},{status:503});
    retryCreditBytes=(data||[]).reduce((sum,row)=>sum+Number(row.byte_size),0);
  }
  const storage={provider:config.provider,usedBytes:Number(used),budgetBytes:config.budgetBytes,
    remainingBytes:Math.max(0,config.budgetBytes-Number(used)),retryCreditBytes,maxFileBytes:config.maxFileBytes,maxBatchVideos:30};
  if(capacityOnly===true)return Response.json({success:true,storage});
  for(const platform of ['facebook','instagram','youtube'] as Platform[]) {
    try {
      const account=await liveAccount(store,publicationRuntime,userId,platform);
      const identity=await verifyDestination(account,publicationRuntime);
      let quota;let quotaError;
      if(platform==='instagram'){
        try{quota=await instagramQuota(account,publicationRuntime);}catch{quotaError='Não foi possível consultar a cota do Instagram.';}
      }
      results.push({platform,connected:true,verified:true,name:identity.name,destinationId:identity.id,
        accessExpiresAt:account.token_expires_at,publicationTested:false,quota,quotaError});
    } catch(error) {
      const fault=error instanceof PublicationFault?error:new PublicationFault('provider_unavailable');
      results.push({platform,verified:false,code:fault.code,error:fault.message,publicationTested:false});
    }
  }
  return Response.json({success:results.every(result=>result.verified),results,storage,
    enabledPlatforms:(Deno.env.get('SOCIALHUB_PUBLISH_PLATFORMS')||'').split(',').filter(p=>['facebook','instagram','youtube'].includes(p)),
    realPublishingEnabled:Deno.env.get('SOCIALHUB_ALLOW_REAL_PUBLISH')==='true'});
}));

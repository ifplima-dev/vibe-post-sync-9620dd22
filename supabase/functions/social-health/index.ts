import { secureHandler } from '../_shared/security.ts';
import { makePublicationStore } from '../_shared/publication-store.ts';
import { liveAccount, verifyDestination } from '../_shared/publication-accounts.ts';
import { PublicationFault, publicationRuntime, type Platform } from '../_shared/publication-types.ts';
import {instagramQuota} from '../_shared/publication-limits.ts';
import {createClient} from 'https://esm.sh/@supabase/supabase-js@2.86.1';

// No content writes: verifies only this user's selected destinations and refreshes existing Google consent.
Deno.serve(secureHandler(async req=>{
  const {userId,capacityOnly}=await req.json(),store=makePublicationStore(),results=[];
  const client=createClient(Deno.env.get('SUPABASE_URL')!,Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!);
  const {data:used,error:capacityError}=await client.rpc('socialhub_storage_usage_bytes');
  if(capacityError)return Response.json({success:false,error:'Não foi possível verificar o armazenamento.'},{status:503});
  const storage={usedBytes:Number(used),budgetBytes:1000000000,remainingBytes:Math.max(0,1000000000-Number(used)),maxFileBytes:50*1024*1024,maxBatchVideos:30};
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

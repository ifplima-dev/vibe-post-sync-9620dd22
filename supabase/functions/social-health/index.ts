import { secureHandler } from '../_shared/security.ts';
import { makePublicationStore } from '../_shared/publication-store.ts';
import { liveAccount, verifyDestination } from '../_shared/publication-accounts.ts';
import { PublicationFault, publicationRuntime, type Platform } from '../_shared/publication-types.ts';

// No content writes: verifies only this user's selected destinations and refreshes existing Google consent.
Deno.serve(secureHandler(async req=>{
  const {userId}=await req.json(),store=makePublicationStore(),results=[];
  for(const platform of ['facebook','instagram','youtube'] as Platform[]) {
    try {
      const account=await liveAccount(store,publicationRuntime,userId,platform);
      const identity=await verifyDestination(account,publicationRuntime);
      results.push({platform,connected:true,verified:true,name:identity.name,destinationId:identity.id,
        accessExpiresAt:account.token_expires_at,publicationTested:false});
    } catch(error) {
      const fault=error instanceof PublicationFault?error:new PublicationFault('provider_unavailable');
      results.push({platform,verified:false,code:fault.code,error:fault.message,publicationTested:false});
    }
  }
  return Response.json({success:results.every(result=>result.verified),results,
    realPublishingEnabled:Deno.env.get('SOCIALHUB_ALLOW_REAL_PUBLISH')==='true'});
}));

import { secureHandler } from '../_shared/security.ts';
import { publicationStep } from '../_shared/publication-engine.ts';
import { makePublicationStore } from '../_shared/publication-store.ts';
import { PublicationFault, publicationRuntime } from '../_shared/publication-types.ts';

Deno.serve(secureHandler(async req=>{
  try {
    const body=await req.json();
    if(!['facebook','instagram'].includes(body.platform))throw new PublicationFault('unsupported_platform');
    const result=await publicationStep(body,makePublicationStore(),publicationRuntime);
    return Response.json(result,{status:result.status==='processing'?202:200});
  } catch(error) {
    const fault=error instanceof PublicationFault?error:new PublicationFault('database_unavailable');
    return Response.json({success:false,code:fault.code,error:fault.message},{status:400});
  }
},{internal:true,publish:true}));

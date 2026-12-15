import { secureHandler } from '../_shared/security.ts';
import { stepSavedPost } from '../_shared/publication-posts.ts';
import { PublicationFault } from '../_shared/publication-types.ts';

Deno.serve(secureHandler(async req=>{
  try {
    const body=await req.json();
    const result=await stepSavedPost(body.userId,body.postId,body.retry===true,body.action==='cancel'?'cancel':'step');
    return Response.json(result,{status:result.pending?202:200});
  } catch(error) {
    const fault=error instanceof PublicationFault?error:new PublicationFault('database_unavailable');
    return Response.json({success:false,code:fault.code,error:fault.message},{status:400});
  }
},{publish:true}));

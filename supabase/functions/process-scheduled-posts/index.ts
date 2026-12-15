import {secureHandler} from '../_shared/security.ts';
import {stepSavedPost} from '../_shared/publication-posts.ts';
import {PublicationFault} from '../_shared/publication-types.ts';
import {runSchedulerBatch} from '../_shared/scheduler-batch.ts';
import {createClient} from 'https://esm.sh/@supabase/supabase-js@2.86.1';

Deno.serve(secureHandler(async req=>{
  const client=createClient(Deno.env.get('SUPABASE_URL')!,Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!);
  const owner=crypto.randomUUID();let claimed=false;
  try {
    const body=await req.json();
    if(body.probe===true)return Response.json({success:true,authenticated:true,processed:0});
    const {data:lease,error:leaseError}=await client.rpc('claim_publication_tick',{p_owner:owner});
    if(leaseError)throw new PublicationFault('database_unavailable');
    if(!lease)return Response.json({success:true,busy:true,processed:0});
    claimed=true;
    const {data,error}=await client.rpc('list_due_publications',{p_owner:Deno.env.get('SOCIALHUB_PUBLISH_OWNER_ID')||null,p_limit:6});
    if(error)throw new PublicationFault('database_unavailable');
    const result=await runSchedulerBatch((data||[]) as {id:string;user_id:string}[],async post=>{
      try{return await stepSavedPost(post.user_id,post.id);}
      catch(error){
        if(error instanceof PublicationFault&&['invalid_request','unsupported_platform','unsupported_media'].includes(error.code)){
          const {error:saveError}=await client.from('scheduled_posts').update({status:'failed',error_message:error.message})
            .eq('id',post.id).eq('user_id',post.user_id).neq('status','published');
          if(saveError)throw new PublicationFault('database_unavailable');
        }
        throw error;
      }
    });
    return Response.json({success:result.failed===0,...result});
  }catch(error){
    const fault=error instanceof PublicationFault?error:new PublicationFault('database_unavailable');
    return Response.json({success:false,code:fault.code,error:fault.message},{status:400});
  }finally{
    if(claimed){const {error}=await client.rpc('release_publication_tick',{p_owner:owner});if(error)console.error('Scheduler lease release failed');}
  }
},{scheduler:true,publish:true}));

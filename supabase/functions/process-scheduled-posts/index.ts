import { secureHandler } from '../_shared/security.ts';
import { stepSavedPost } from '../_shared/publication-posts.ts';
import { PublicationFault } from '../_shared/publication-types.ts';
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.86.1';

// One bounded provider step per invocation. No cron is created or activated here.
Deno.serve(secureHandler(async()=>{
  try {
    const client=createClient(Deno.env.get('SUPABASE_URL')!,Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!);
    const {data,error}=await client.from('scheduled_posts').select('id,user_id').in('status',['scheduled','publishing'])
      .lte('scheduled_date',new Date().toISOString()).order('last_attempt_at',{ascending:true,nullsFirst:true}).order('scheduled_date').limit(1);
    if(error)throw new PublicationFault('database_unavailable');
    if(!data?.length)return Response.json({success:true,processed:0});
    const result=await stepSavedPost(data[0].user_id,data[0].id);
    return Response.json({processed:1,...result});
  } catch(error) {
    const fault=error instanceof PublicationFault?error:new PublicationFault('database_unavailable');
    return Response.json({success:false,code:fault.code,error:fault.message},{status:400});
  }
},{scheduler:true,publish:true}));

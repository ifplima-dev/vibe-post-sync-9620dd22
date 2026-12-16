import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.86.1';
import { publicationStep } from './publication-engine.ts';
import { makePublicationStore } from './publication-store.ts';
import { normalizePublication } from './publication-media.ts';
import { PublicationFault, publicationRuntime, receipt, requirePublicationPlatform, type PublicationInput, type PublicationJob } from './publication-types.ts';
import {storageConfig} from './storage-config.ts';

export async function stepSavedPost(userId: string,postId: unknown,retry=false,action='step') {
  if(typeof postId!=='string'||!/^[0-9a-f-]{36}$/i.test(postId))throw new PublicationFault('invalid_request');
  const client=createClient(Deno.env.get('SUPABASE_URL')!,Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!);
  const {data:post,error}=await client.from('scheduled_posts').select('*').eq('id',postId).eq('user_id',userId).single();
  if(error||!post)throw new PublicationFault('invalid_request');
  if(!Array.isArray(post.platforms)||!post.platforms.length||post.platforms.length>3||new Set(post.platforms).size!==post.platforms.length)throw new PublicationFault('invalid_request');
  const inputs: PublicationInput[]=post.platforms.map((platform: string)=>normalizePublication({
    requestId:post.id,platform,videoUrl:post.video_file_url,mediaUrls:post.media_urls||[post.video_file_url],
    mediaType:post.media_type||'video',title:post.title,description:post.description||'',
    youtubePrivacy:post.youtube_privacy,youtubeMadeForKids:post.youtube_made_for_kids,
  },userId,Deno.env.get('SUPABASE_URL')!,storageConfig(name=>Deno.env.get(name)).mediaOrigin));
  for(const input of inputs)requirePublicationPlatform(input.platform,publicationRuntime);
  const {error:attemptError}=await client.from('scheduled_posts').update({last_attempt_at:new Date().toISOString()})
    .eq('id',post.id).eq('user_id',userId);
  if(attemptError)throw new PublicationFault('database_unavailable');
  const {data:rows,error:jobError}=await client.from('publication_jobs').select('*').eq('user_id',userId).eq('request_key',post.id);
  if(jobError)throw new PublicationFault('database_unavailable');
  let jobs=(rows||[]) as PublicationJob[];
  const next=inputs.find(input=>{
    const job=jobs.find(job=>job.platform===input.platform);
    return !job||job.status==='processing'&&!(Date.parse(job.provider_state.nextCheckAt||'')>Date.now())||
      retry&&job.retryable&&['failed','uncertain'].includes(job.status)||action==='cancel'&&job.status==='processing';
  });
  if(next) {
    const {error:markError}=await client.from('scheduled_posts').update({status:'publishing'}).eq('id',post.id).eq('user_id',userId).neq('status','published');
    if(markError)throw new PublicationFault('database_unavailable');
    await publicationStep({...next,userId,retry,action},makePublicationStore(),publicationRuntime);
    const {data,error}=await client.from('publication_jobs').select('*').eq('user_id',userId).eq('request_key',post.id);
    if(error)throw new PublicationFault('database_unavailable');
    jobs=(data||[]) as PublicationJob[];
  }
  const platforms=inputs.map(input=>{
    const job=jobs.find(job=>job.platform===input.platform);
    return job?receipt(job):{platform:input.platform,status:'processing',success:false};
  });
  const success=platforms.every(result=>result.status==='published');
  const pending=platforms.some(result=>result.status==='processing');
  const status=success?'published':pending?'publishing':'failed';
  const errors=platforms.filter(result=>['failed','uncertain','cancelled'].includes(result.status))
    .map(result=>`${result.platform}: ${'error' in result?result.error||result.status:result.status}`);
  const {error:saveError}=await client.from('scheduled_posts').update({status,platform_results:platforms,
    error_message:errors.length?errors.join(' | ').slice(0,2000):null}).eq('id',post.id).eq('user_id',userId).neq('status','published');
  if(saveError)throw new PublicationFault('database_unavailable');
  if(success&&post.video_id) {
    const {error:videoError}=await client.from('videos').update({status:'published'}).eq('id',post.video_id).eq('user_id',userId);
    if(videoError)throw new PublicationFault('database_unavailable');
  }
  return {success,pending,status,postId:post.id,platforms};
}

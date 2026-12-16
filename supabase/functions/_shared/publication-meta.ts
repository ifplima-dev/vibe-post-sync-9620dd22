import { META_GRAPH_VERSION } from './meta-api.ts';
import { PublicationFault, type PublicationContext, type PublicationRuntime } from './publication-types.ts';
import { facebookUploadURL, jsonBody, providerFetch, providerFailure, providerId } from './publication-http.ts';

export async function graph(rt: PublicationRuntime,token: string,path: string,body?: Record<string,string>) {
  const response=await providerFetch(rt,`https://graph.facebook.com/${META_GRAPH_VERSION}/${path}`,{
    method:body?'POST':'GET',headers:{Authorization:`Bearer ${token}`,...(body?{'Content-Type':'application/x-www-form-urlencoded'}:{})},
    ...(body?{body:new URLSearchParams(body)}:{}),
  },!!body);
  const data=await jsonBody(response,!!body);
  if(!response.ok||data.error)throw providerFailure(response.status,(data.error as {code?:number})?.code,!!body);
  return data;
}
async function wait(ctx: PublicationContext,seconds: number) {
  const polls=(ctx.job.provider_state.polls||0)+1;
  const limit=ctx.job.platform==='facebook'?60:5;
  await ctx.save({status:polls>=limit?'uncertain':'processing',error_code:polls>=limit?'processing_timeout':null,retryable:polls>=limit,
    provider_state:{...ctx.job.provider_state,polls,nextCheckAt:new Date(ctx.rt.now()+seconds*1000).toISOString()}});
}
function completed(value:unknown){return value==='complete'||value==='completed';}
function id(ctx: PublicationContext) {
  const value=ctx.job.provider_state.destination;
  if(!value||!/^\d+$/.test(value))throw new PublicationFault('account_missing');
  return value;
}
export async function metaPublished(ctx: PublicationContext): Promise<boolean> {
  const state=ctx.job.provider_state,token=ctx.account.access_token!;
  if(ctx.job.platform==='instagram'&&state.containerId) {
    const data=await graph(ctx.rt,token,`${state.containerId}?fields=status_code`);
    return data.status_code==='PUBLISHED';
  }
  if(ctx.job.platform==='facebook'&&state.videoId) {
    const data=await graph(ctx.rt,token,`${state.videoId}?fields=status`);
    const status=data.status as {publishing_phase?:{status?:string;publish_status?:string}}|undefined;
    return completed(status?.publishing_phase?.status)&&
      (!status.publishing_phase.publish_status||status.publishing_phase.publish_status==='published');
  }
  return false;
}
export async function stepMeta(ctx: PublicationContext) {
  const job=ctx.job,state=job.provider_state,input=job.request_payload,token=ctx.account.access_token!,destination=id(ctx);
  const ig=job.platform==='instagram',carousel=input.mediaUrls.length>1;
  if(job.phase==='meta_start') {
    if(ig) {
      if(carousel) {await ctx.save({phase:'ig_children'});return;}
      await ctx.write('ig_container',()=>graph(ctx.rt,token,`${destination}/media`,{
        ...(input.mediaType==='video'?{video_url:input.videoUrl,media_type:'REELS'}:{image_url:input.videoUrl}),caption:input.caption,
      }),data=>({phase:'ig_wait',provider_state:{...state,containerId:providerId(data.id),polls:0,nextCheckAt:new Date(ctx.rt.now()+60_000).toISOString()}}));
    } else if(input.mediaType==='video') {
      await ctx.write('fb_start',()=>graph(ctx.rt,token,`${destination}/video_reels`,{upload_phase:'start'}),data=>{
        const videoId=providerId(data.video_id);
        return {phase:'fb_upload',provider_state:{...state,videoId,uploadUrl:facebookUploadURL(data.upload_url,videoId)}};
      });
    } else if(carousel) {await ctx.save({phase:'fb_photos'});}
    else await ctx.write('fb_photo',()=>graph(ctx.rt,token,`${destination}/photos`,{url:input.videoUrl,caption:input.caption,published:'true'}),data=>({
      status:'published',phase:'complete',external_id:providerId(data.post_id||data.id),
    }));
    return;
  }
  if(job.phase==='ig_children') {
    const children=state.children||[];
    if(children.length===input.mediaUrls.length){await ctx.save({phase:'ig_children_wait'});return;}
    await ctx.write('ig_child',()=>graph(ctx.rt,token,`${destination}/media`,{
      image_url:input.mediaUrls[children.length],is_carousel_item:'true',
    }),data=>({provider_state:{...state,children:[...children,providerId(data.id)]}}));return;
  }
  if(job.phase==='ig_children_wait') {
    const statuses=await Promise.all((state.children||[]).map(child=>graph(ctx.rt,token,`${child}?fields=status_code`)));
    if(statuses.some(data=>['ERROR','EXPIRED'].includes(String(data.status_code))))throw new PublicationFault('processing_failed');
    if(!statuses.length||statuses.some(data=>data.status_code!=='FINISHED')){await wait(ctx,60);return;}
    await ctx.save({phase:'ig_parent'});return;
  }
  if(job.phase==='ig_parent') {
    await ctx.write('ig_parent',()=>graph(ctx.rt,token,`${destination}/media`,{
      media_type:'CAROUSEL',children:(state.children||[]).join(','),caption:input.caption,
    }),data=>({phase:'ig_wait',provider_state:{...state,containerId:providerId(data.id),polls:0,nextCheckAt:new Date(ctx.rt.now()+60_000).toISOString()}}));return;
  }
  if(job.phase==='ig_wait') {
    const data=await graph(ctx.rt,token,`${providerId(state.containerId)}?fields=status_code`);
    if(data.status_code==='PUBLISHED'){await ctx.save({status:'published',phase:'complete'});return;}
    if(data.status_code==='FINISHED'){await ctx.save({phase:'ig_publish',provider_state:{...state,polls:0,nextCheckAt:undefined}});return;}
    if(['ERROR','EXPIRED'].includes(String(data.status_code)))throw new PublicationFault('processing_failed');
    if(data.status_code!=='IN_PROGRESS')throw new PublicationFault('invalid_provider_response');
    await wait(ctx,60);return;
  }
  if(job.phase==='ig_publish') {
    await ctx.write('ig_publish',()=>graph(ctx.rt,token,`${destination}/media_publish`,{creation_id:providerId(state.containerId)}),data=>({
      status:'published',phase:'complete',external_id:providerId(data.id),
    }));return;
  }
  if(job.phase==='fb_upload') {
    await ctx.write('fb_upload',async()=>{
      const response=await providerFetch(ctx.rt,facebookUploadURL(state.uploadUrl,providerId(state.videoId)),{
        method:'POST',headers:{Authorization:`OAuth ${token}`,file_url:input.videoUrl},
      },true);
      const data=await jsonBody(response,true);
      if(!response.ok||data.error)throw providerFailure(response.status,(data.error as {code?:number})?.code,true);
      if(data.success!==true)throw new PublicationFault('invalid_provider_response',true);
      return data;
    },()=>({phase:'fb_processing',provider_state:{...state,polls:0,nextCheckAt:new Date(ctx.rt.now()+15_000).toISOString()}}));return;
  }
  if(job.phase==='fb_processing'||job.phase==='fb_confirm') {
    const data=await graph(ctx.rt,token,`${providerId(state.videoId)}?fields=status`);
    const status=data.status as {video_status?:string;uploading_phase?:{status?:string};processing_phase?:{status?:string};publishing_phase?:{status?:string;publish_status?:string}}|undefined;
    if(!status)throw new PublicationFault('invalid_provider_response');
    if(status.video_status==='error'||[status.uploading_phase,status.processing_phase,status.publishing_phase].some(phase=>phase?.status==='error'))throw new PublicationFault('processing_failed');
    if(completed(status.publishing_phase?.status)&&(!status.publishing_phase?.publish_status||status.publishing_phase.publish_status==='published')){
      await ctx.save({status:'published',phase:'complete',external_id:state.videoId});return;
    }
    // Hosted uploads can remain upload_complete / processing not_started until finish.
    // Finalize once upload is complete, then confirm publishing on this same video ID.
    if(job.phase==='fb_processing'&&(completed(status.uploading_phase?.status)||completed(status.processing_phase?.status)||
      ['upload_complete','ready'].includes(status.video_status||''))){
      await ctx.save({phase:'fb_finish',provider_state:{...state,polls:0,nextCheckAt:undefined}});return;
    }
    await wait(ctx,15);return;
  }
  if(job.phase==='fb_finish') {
    await ctx.write('fb_finish',async()=>{
      const data=await graph(ctx.rt,token,`${destination}/video_reels`,{
        upload_phase:'finish',video_id:providerId(state.videoId),video_state:'PUBLISHED',description:input.caption,
      });
      if(data.success!==true)throw new PublicationFault('invalid_provider_response',true);
      return data;
    },()=>({phase:'fb_confirm',provider_state:{...state,polls:0,nextCheckAt:new Date(ctx.rt.now()+15_000).toISOString()}}));return;
  }
  if(job.phase==='fb_photos') {
    const children=state.children||[];
    if(children.length===input.mediaUrls.length){await ctx.save({phase:'fb_feed'});return;}
    await ctx.write('fb_photo_upload',()=>graph(ctx.rt,token,`${destination}/photos`,{
      url:input.mediaUrls[children.length],published:'false',
    }),data=>({provider_state:{...state,children:[...children,providerId(data.id)]}}));return;
  }
  if(job.phase==='fb_feed') {
    await ctx.write('fb_feed',()=>graph(ctx.rt,token,`${destination}/feed`,{
      message:input.caption,attached_media:JSON.stringify((state.children||[]).map(media_fbid=>({media_fbid}))),
    }),data=>({status:'published',phase:'complete',external_id:providerId(data.id)}));return;
  }
  throw new PublicationFault('invalid_request');
}

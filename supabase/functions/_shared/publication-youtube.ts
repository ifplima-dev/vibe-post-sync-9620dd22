import { PublicationFault, type PublicationContext } from './publication-types.ts';
import { googleUploadURL, jsonBody, providerFetch, providerFailure, providerId } from './publication-http.ts';
import { mediaRange } from './publication-media.ts';

function auth(ctx: PublicationContext) {return {Authorization:`Bearer ${ctx.account.access_token}`};}
async function uploadResult(ctx: PublicationContext,response: Response) {
  const state=ctx.job.provider_state;
  if(response.status===308) {
    const range=response.headers.get('range');
    const offset=range?Number(/^bytes=0-(\d+)$/.exec(range)?.[1])+1:0;
    if(!Number.isSafeInteger(offset)||offset<0||offset>Number(state.size))throw new PublicationFault('invalid_provider_response',true);
    await ctx.save({status:'processing',pending_action:null,error_code:null,provider_state:{...state,offset},phase:'yt_upload'});
    return false;
  }
  if(!response.ok)throw providerFailure(response.status,undefined,true);
  const data=await jsonBody(response,true),videoId=providerId(data.id);
  const visibility=(data.status as {privacyStatus?:string})?.privacyStatus;
  await ctx.save({status:'processing',pending_action:null,error_code:null,external_id:videoId,phase:'yt_verify',provider_state:{
    ...state,videoId,offset:state.size,polls:0,visibility,
    warning:visibility&&visibility!==ctx.job.request_payload.youtubePrivacy?'youtube_visibility_changed':undefined,
    nextCheckAt:new Date(ctx.rt.now()+10_000).toISOString(),
  }});
  return true;
}
export async function reconcileYouTube(ctx: PublicationContext) {
  const state=ctx.job.provider_state;
  const response=await providerFetch(ctx.rt,googleUploadURL(state.uploadUrl),{
    method:'PUT',headers:{...auth(ctx),'Content-Length':'0','Content-Range':`bytes */${state.size}`},body:new Uint8Array(),
  });
  return await uploadResult(ctx,response);
}
export async function stepYouTube(ctx: PublicationContext) {
  const job=ctx.job,state=job.provider_state,input=job.request_payload;
  if(job.phase==='yt_start') {
    await ctx.write('yt_session',async()=>{
      const response=await providerFetch(ctx.rt,'https://www.googleapis.com/upload/youtube/v3/videos?uploadType=resumable&part=snippet,status&notifySubscribers=false',{
        method:'POST',headers:{...auth(ctx),'Content-Type':'application/json; charset=UTF-8',
          'X-Upload-Content-Length':String(state.size),'X-Upload-Content-Type':state.contentType!},
        body:JSON.stringify({snippet:{title:input.title,description:input.description,categoryId:'22'},
          status:{privacyStatus:input.youtubePrivacy,selfDeclaredMadeForKids:input.youtubeMadeForKids}}),
      },true);
      if(!response.ok)throw providerFailure(response.status,undefined,true);
      return googleUploadURL(response.headers.get('location'));
    },uploadUrl=>({phase:'yt_upload',provider_state:{...state,uploadUrl,offset:0}}));return;
  }
  if(job.phase==='yt_upload') {
    if(await reconcileYouTube(ctx))return;
    const current=ctx.job.provider_state,offset=current.offset||0,size=current.size!;
    if(offset>=size)throw new PublicationFault('invalid_provider_response',true);
    const bytes=await mediaRange(input.videoUrl,offset,size,ctx.rt);
    // Persist intent before the last byte can publish the video. A retry probes this session first.
    await ctx.save({pending_action:'yt_chunk'});
    const response=await providerFetch(ctx.rt,googleUploadURL(current.uploadUrl),{
      method:'PUT',headers:{...auth(ctx),'Content-Type':current.contentType!,'Content-Length':String(bytes.length),
        'Content-Range':`bytes ${offset}-${offset+bytes.length-1}/${size}`},body:bytes,
    },true);
    await uploadResult(ctx,response);return;
  }
  if(job.phase==='yt_verify') {
    const videoId=providerId(state.videoId);
    const response=await providerFetch(ctx.rt,`https://www.googleapis.com/youtube/v3/videos?part=status,processingDetails&id=${videoId}`,{headers:auth(ctx)});
    const data=await jsonBody(response);
    if(!response.ok||data.error)throw providerFailure(response.status,undefined);
    const items=data.items as Array<{id?:string;status?:{uploadStatus?:string;privacyStatus?:string};processingDetails?:{processingStatus?:string}}>|undefined;
    const item=items?.find(item=>item.id===videoId),status=item?.status,processing=item?.processingDetails?.processingStatus;
    if(['failed','rejected','deleted'].includes(status?.uploadStatus||'')||['failed','terminated'].includes(processing||''))throw new PublicationFault('processing_failed');
    if(status&&['private','unlisted','public'].includes(status.privacyStatus||'')&&
        (status.uploadStatus==='processed'||processing==='succeeded')){
      await ctx.save({status:'published',phase:'complete',external_id:videoId,provider_state:{...state,
        visibility:status.privacyStatus,warning:status.privacyStatus!==input.youtubePrivacy?'youtube_visibility_changed':undefined,nextCheckAt:undefined}});return;
    }
    const polls=(state.polls||0)+1;
    await ctx.save({status:polls>=20?'uncertain':'processing',error_code:polls>=20?'processing_timeout':null,retryable:true,
      provider_state:{...state,polls,nextCheckAt:new Date(ctx.rt.now()+30_000).toISOString()}});return;
  }
  throw new PublicationFault('invalid_request');
}

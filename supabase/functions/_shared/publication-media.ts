import { validateOwnedMediaURL } from './security.ts';
import { PublicationFault, type PublicationInput, type PublicationRuntime } from './publication-types.ts';
import { boundedBody, providerFetch } from './publication-http.ts';
import {storageConfig} from './storage-config.ts';

export const MAX_STORED_VIDEO_BYTES = 50 * 1024 * 1024;
export const YOUTUBE_CHUNK_BYTES = 8 * 1024 * 1024;
export function normalizePublication(raw: Record<string, unknown>, userId: string, base: string,mediaOrigin=''): PublicationInput {
  if (!['facebook','instagram','youtube'].includes(String(raw.platform))) throw new PublicationFault('unsupported_platform');
  if (typeof raw.requestId !== 'string' || !/^[A-Za-z0-9_-]{1,100}$/.test(raw.requestId)) throw new PublicationFault('invalid_request');
  if (typeof raw.videoUrl !== 'string') throw new PublicationFault('invalid_request');
  const urls = raw.mediaUrls == null ? [raw.videoUrl] : raw.mediaUrls;
  if (!Array.isArray(urls) || urls.length<1 || urls.length>10 || urls[0]!==raw.videoUrl || new Set(urls).size!==urls.length) throw new PublicationFault('invalid_request');
  try { for (const url of urls) validateOwnedMediaURL(url,userId,base,mediaOrigin); }
  catch { throw new PublicationFault('invalid_request'); }
  const mediaType = raw.mediaType ?? 'video';
  if (!['video','image'].includes(String(mediaType)) || (mediaType==='video'&&urls.length!==1) ||
      (raw.platform==='youtube'&&mediaType!=='video')) throw new PublicationFault('unsupported_media');
  const title = typeof raw.title==='string' ? raw.title.trim() : '';
  const description = typeof raw.description==='string' ? raw.description : '';
  const caption = typeof raw.caption==='string' ? raw.caption : title+(description?'\n\n'+description:'');
  if (title.length>100 || description.length>5000 || caption.length>(raw.platform==='instagram'?2200:63206)) throw new PublicationFault('invalid_request');
  if (raw.platform==='youtube'&&(!title||/[<>]/.test(title+description)||
      !['private','unlisted','public'].includes(String(raw.youtubePrivacy))||typeof raw.youtubeMadeForKids!=='boolean')) throw new PublicationFault('invalid_request');
  return { requestId:raw.requestId,platform:raw.platform as PublicationInput['platform'],videoUrl:raw.videoUrl,
    mediaUrls:urls as string[],mediaType:mediaType as PublicationInput['mediaType'],title,description,caption,
    youtubePrivacy:(raw.youtubePrivacy??'private') as PublicationInput['youtubePrivacy'],youtubeMadeForKids:raw.youtubeMadeForKids===true };
}
export async function mediaInfo(url: string, input: PublicationInput, rt: PublicationRuntime) {
  const response=await providerFetch(rt,url,{method:'HEAD'});
  if(!response.ok)throw new PublicationFault('media_unavailable');
  const size=Number(response.headers.get('content-length'));
  const contentType=(response.headers.get('content-type')||'').split(';')[0].toLowerCase();
  const image=input.mediaType==='image';
  if(!Number.isSafeInteger(size)||size<=0||size>(image?8*1024*1024:storageConfig(rt.env).maxFileBytes)||
      (image&&!['image/jpeg','image/png'].includes(contentType))||(!image&&!contentType.startsWith('video/'))||
      (image&&input.platform==='instagram'&&contentType!=='image/jpeg'))throw new PublicationFault('unsupported_media');
  return {size,contentType};
}
export async function mediaRange(url: string,offset: number,size: number,rt: PublicationRuntime) {
  const end=Math.min(size-1,offset+YOUTUBE_CHUNK_BYTES-1);
  const response=await providerFetch(rt,url,{headers:{Range:`bytes=${offset}-${end}`}});
  if(response.status===206) {
    if(response.headers.get('content-range')!==`bytes ${offset}-${end}/${size}`)throw new PublicationFault('media_unavailable');
  } else if(!(response.status===200&&offset===0&&size<=YOUTUBE_CHUNK_BYTES))throw new PublicationFault('media_unavailable');
  const bytes=await boundedBody(response,end-offset+1);
  if(bytes.length!==end-offset+1)throw new PublicationFault('media_unavailable');
  return bytes;
}

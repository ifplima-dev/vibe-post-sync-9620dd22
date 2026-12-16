import {supabase} from '@/integrations/supabase/client';
export type UploadCapacity={provider:'supabase'|'r2';usedBytes:number;budgetBytes:number;remainingBytes:number;maxFileBytes:number;maxBatchVideos:number};
export const LEGACY_UPLOAD_BYTES=50*1024*1024;
const originalIds=new WeakMap<File,Map<string,string>>();
export function originalVideoUploadId(file:File,owner:string){
  let owners=originalIds.get(file);if(!owners){owners=new Map();originalIds.set(file,owners);}
  let id=owners.get(owner);if(!id){id=crypto.randomUUID();owners.set(owner,id);}return id;
}
export async function uploadCapacity():Promise<UploadCapacity>{
  const {data,error}=await supabase.functions.invoke('social-health',{body:{capacityOnly:true}});
  const s=data?.storage;
  if(error||!s||![s.remainingBytes,s.maxFileBytes,s.budgetBytes].every(n=>Number.isSafeInteger(n)&&n>=0)||s.maxFileBytes<1||
    ![undefined,'supabase','r2'].includes(s.provider))throw new Error('Não foi possível conferir o espaço disponível.');
  return {...s,provider:s.provider??'supabase'};
}
export async function uploadOriginalVideo(file:File,owner:string,id:string){
  const capacity=await uploadCapacity();
  if(file.size>capacity.maxFileBytes)throw new Error(`Limite atual: ${Math.floor(capacity.maxFileBytes/1024/1024)} MB por vídeo.`);
  if(capacity.provider==='r2'){
    const invoke=async(body:Record<string,unknown>)=>{
      const {data,error}=await supabase.functions.invoke('media-upload',{body});
      if(error||!data?.success)throw new Error('Não foi possível confirmar o envio do original. Tente novamente com o mesmo vídeo.');
      return data;
    };
    const authorization=await invoke({action:'authorize',id,name:file.name,size:file.size,contentType:file.type});
    if(!authorization.complete){
      const url=new URL(authorization.uploadUrl);
      if(url.protocol!=='https:'||!/^\/[a-z0-9-]+\/videos\//.test(url.pathname)||!(/^[a-f0-9]{32}\.r2\.cloudflarestorage\.com$/).test(url.hostname)||url.username||url.password)throw new Error('Endereço de upload inválido.');
      const response=await fetch(url,{method:'PUT',headers:authorization.headers,body:file,redirect:'error'});
      if(!response.ok)throw new Error('O envio foi interrompido. Tente novamente com o mesmo vídeo.');
    }
    const confirmed=await invoke({action:'confirm',id});
    if(typeof confirmed.publicUrl!=='string'||!confirmed.complete)throw new Error('Arquivo ainda não confirmado.');
    return confirmed.publicUrl as string;
  }
  const extension=(file.name.split('.').pop()||'mp4').replace(/[^a-z0-9]/gi,'').toLowerCase().slice(0,8)||'mp4';
  const path=owner+'/'+id+'.'+extension;
  const {error}=await supabase.storage.from('videos').upload(path,file,{contentType:file.type,upsert:false,cacheControl:'3600'});
  if(error&&String('statusCode' in error?error.statusCode:'')!=='409'&&!error.message.toLowerCase().includes('already exists'))throw new Error('Falha ao armazenar o vídeo.');
  return supabase.storage.from('videos').getPublicUrl(path).data.publicUrl;
}

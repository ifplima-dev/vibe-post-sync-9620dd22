import {useState,useRef,useEffect,useCallback} from 'react';
import {supabase} from '@/integrations/supabase/client';
import {useAuth} from '@/contexts/AuthContext';
import {brasiliaToUTC,utcToBrasilia} from '@/lib/timezone';
import {requireRealPublishing} from '@/lib/publishing';
import {savePublicationDraft,resumeSavedPost,ensureUploadCapacity,SUPPORTED_PUBLICATION_PLATFORMS,type YouTubePrivacy} from '@/lib/publicationApi';
import {publicationSummary} from '@/lib/publicationClient';
import {generateVideoThumbnail} from '@/lib/videoThumbnail';
import {titleFromFileName} from '@/lib/fileTitle';
import {loadDailyTimes,previewAutoSchedule,saveAutoScheduledDraft} from '@/lib/autoSchedule';
import {saveQueueItem,loadQueue,removeQueueItem,clearQueueDB,type StoredQueueItem} from '@/lib/indexedDB';

export interface BulkUploadItem {
  id:string;file:File;title:string;description:string;
  status:'pending'|'uploading'|'uploaded'|'scheduling'|'scheduled'|'publishing'|'published'|'failed';
  progress:number;fileUrl?:string;postId?:string;scheduledDate?:Date;error?:string;customized?:boolean;
  platforms:string[];scheduleMode:'immediate'|'scheduled';individualScheduledDate?:Date;thumbnailUrl?:string;
  youtubePrivacy:YouTubePrivacy;youtubeMadeForKids?:boolean;autoScheduleTimes?:number[];
}
export type BulkItemUpdates=Partial<Pick<BulkUploadItem,'title'|'description'|'scheduleMode'|'individualScheduledDate'|'platforms'|'youtubePrivacy'|'youtubeMadeForKids'|'autoScheduleTimes'>>;
export interface BulkUploadProgress {total:number;completed:number;failed:number;uploading:number;currentFile?:string;}
const MAX_VIDEOS=30,MAX_FILE_BYTES=50*1024*1024;
function stored(item:BulkUploadItem,userId:string):StoredQueueItem{return {
  id:item.id,userId,videoBlob:item.file,fileName:item.file.name,fileSize:item.file.size,fileType:item.file.type,
  title:item.title,description:item.description,platforms:item.platforms,scheduleMode:item.scheduleMode,
  individualScheduledDate:item.individualScheduledDate?brasiliaToUTC(item.individualScheduledDate).toISOString():undefined,
  thumbnailUrl:item.thumbnailUrl,status:item.status==='failed'?'failed':item.postId?'processing':'pending',
  error:item.error,createdAt:new Date().toISOString(),fileUrl:item.fileUrl,postId:item.postId,
  youtubePrivacy:item.youtubePrivacy,youtubeMadeForKids:item.youtubeMadeForKids,autoScheduleTimes:item.autoScheduleTimes,
};}
function restored(item:StoredQueueItem):BulkUploadItem{return {
  id:item.id,file:new File([item.videoBlob],item.fileName,{type:item.fileType}),title:item.title,description:item.description,
  platforms:item.platforms,scheduleMode:item.scheduleMode,individualScheduledDate:item.individualScheduledDate?utcToBrasilia(item.individualScheduledDate):undefined,
  thumbnailUrl:item.thumbnailUrl,status:item.status==='failed'?'failed':'pending',progress:item.fileUrl?50:0,
  fileUrl:item.fileUrl,postId:item.postId,error:item.error,youtubePrivacy:item.youtubePrivacy||'private',youtubeMadeForKids:item.youtubeMadeForKids,autoScheduleTimes:item.autoScheduleTimes,
};}
export function useBulkUpload(){
  const {user}=useAuth(),[queue,setQueue]=useState<BulkUploadItem[]>([]),queueRef=useRef<BulkUploadItem[]>([]);
  const [isProcessing,setIsProcessing]=useState(false),[isLoadingQueue,setIsLoadingQueue]=useState(true),[isAdding,setIsAdding]=useState(false);
  const [progress,setProgress]=useState<BulkUploadProgress>({total:0,completed:0,failed:0,uploading:0});
  const controller=useRef<AbortController|null>(null),processing=useRef(false);
  const adding=useRef(false);
  const owner=useRef(user?.id);owner.current=user?.id;
  const replace=useCallback((items:BulkUploadItem[])=>{queueRef.current=items;setQueue(items);},[]);
  const patch=useCallback((id:string,updates:Partial<BulkUploadItem>)=>{
    const next=queueRef.current.map(item=>item.id===id?{...item,...updates}:item);replace(next);
    return next.find(item=>item.id===id)!;
  },[replace]);
  useEffect(()=>{
    let active=true;controller.current?.abort();processing.current=false;setIsProcessing(false);replace([]);setIsLoadingQueue(true);
    if(!user?.id){setIsLoadingQueue(false);return;}
    loadQueue(user.id).then(items=>{if(active)replace(items.map(restored));}).catch(()=>{
      if(active)setProgress({total:0,completed:0,failed:0,uploading:0});
    }).finally(()=>{if(active)setIsLoadingQueue(false);});
    return()=>{active=false;controller.current?.abort();};
  },[user?.id,replace]);
  useEffect(()=>{setProgress(previous=>({...previous,total:queue.length,
    completed:queue.filter(item=>['published','scheduled'].includes(item.status)).length,
    failed:queue.filter(item=>item.status==='failed').length}));},[queue]);
  const addToQueue=async(files:File[],defaultPlatforms:string[]=[]):Promise<{success:boolean;error?:string}>=>{
    if(!user?.id)return {success:false,error:'Entre na sua conta.'};
    const ownerId=user.id;
    if(adding.current||processing.current)return {success:false,error:'Aguarde a preparação da fila atual.'};
    if(queueRef.current.length+files.length>MAX_VIDEOS)return {success:false,error:'Máximo de 30 vídeos por fila.'};
    if(files.some(file=>!file.type.startsWith('video/')||file.size>MAX_FILE_BYTES))return {success:false,error:'Use vídeos de até 50 MB, compatíveis com o armazenamento atual.'};
    adding.current=true;setIsAdding(true);
    try {
    const times=await loadDailyTimes(ownerId);
    const reserved=queueRef.current.filter(item=>!item.postId&&item.scheduleMode==='scheduled'&&item.individualScheduledDate)
      .map(item=>brasiliaToUTC(item.individualScheduledDate!).toISOString());
    const dates=await previewAutoSchedule(files.length,times,reserved);
    const items:BulkUploadItem[]=[];
    for(const file of files){
      const item:BulkUploadItem={id:crypto.randomUUID(),file,title:titleFromFileName(file.name),
        description:'',status:'pending',progress:0,platforms:defaultPlatforms.filter(p=>SUPPORTED_PUBLICATION_PLATFORMS.includes(p)),
        scheduleMode:'scheduled',thumbnailUrl:await generateVideoThumbnail(file),youtubePrivacy:'private',
        autoScheduleTimes:times,individualScheduledDate:utcToBrasilia(dates[items.length])};
      if(owner.current!==ownerId)return {success:false,error:'A sessão mudou. Abra a fila novamente.'};
      await saveQueueItem(stored(item,ownerId));items.push(item);
    }
    if(owner.current!==ownerId)return {success:false,error:'A sessão mudou. Abra a fila novamente.'};
    replace([...queueRef.current,...items]);return {success:true};
    } catch(error){return {success:false,error:error instanceof Error?error.message:'Não foi possível preparar a fila.'};}
    finally{adding.current=false;setIsAdding(false);}
  };
  const removeFromQueue=async(id:string)=>{if(processing.current||adding.current||!user?.id)return;await removeQueueItem(id,user.id);replace(queueRef.current.filter(item=>item.id!==id));};
  const clearQueue=async()=>{if(processing.current||adding.current||!user?.id)return;await clearQueueDB(user.id);replace([]);};
  const updateItem=async(id:string,updates:BulkItemUpdates)=>{
    if(!user?.id||owner.current!==user.id||processing.current)return;const previous=queueRef.current.find(item=>item.id===id);
    if(!previous||previous.postId)return;const item=patch(id,{...updates,customized:true});await saveQueueItem(stored(item,user.id));
  };
  const upload=async(item:BulkUploadItem,ownerId:string)=>{
    if(item.fileUrl)return item.fileUrl;
    const extension=(item.file.name.split('.').pop()||'mp4').replace(/[^a-z0-9]/gi,'').slice(0,8)||'mp4';
    const path=ownerId+'/'+item.id+'.'+extension;
    const {error}=await supabase.storage.from('videos').upload(path,item.file,{contentType:item.file.type,upsert:false,cacheControl:'3600'});
    if(error&&String('statusCode' in error?error.statusCode:'')!=='409'&&!error.message.toLowerCase().includes('already exists'))throw new Error('Falha ao armazenar o vídeo.');
    return supabase.storage.from('videos').getPublicUrl(path).data.publicUrl;
  };
  const processQueue=async(includeFailed=false)=>{
    if(!user?.id||processing.current)return;
    if(adding.current)throw new Error('Aguarde a preparação dos vídeos e da Agenda.');
    const ownerId=user.id;
    const candidates=queueRef.current.filter(item=>['pending','publishing',...(includeFailed?['failed']:[])].includes(item.status));
    for(const item of candidates){
      if(item.platforms.length===0||item.platforms.some(p=>!SUPPORTED_PUBLICATION_PLATFORMS.includes(p)))throw new Error('Selecione Facebook, Instagram ou YouTube.');
      if(!item.postId&&item.platforms.includes('youtube')&&item.youtubeMadeForKids===undefined)throw new Error('Informe o público infantil do YouTube em cada vídeo.');
      if(item.scheduleMode==='immediate')requireRealPublishing();
      if(!item.postId&&!item.autoScheduleTimes&&item.scheduleMode==='scheduled'&&(!item.individualScheduledDate||brasiliaToUTC(item.individualScheduledDate).getTime()<Date.now()+5*60_000))throw new Error('Escolha um horário ao menos cinco minutos no futuro.');
    }
    processing.current=true;setIsProcessing(true);
    try{await ensureUploadCapacity(candidates.filter(item=>!item.fileUrl).map(item=>({size:item.file.size})));}
    catch(error){if(owner.current===ownerId){processing.current=false;setIsProcessing(false);}throw error;}
    if(owner.current!==ownerId)return;
    controller.current=new AbortController();
    const signal=controller.current.signal;
    const current=()=>owner.current===ownerId&&controller.current?.signal===signal;
    const check=()=>{if(!current())throw new DOMException('A sessão mudou.','AbortError');};
    try {for(const initial of candidates){
      if(signal.aborted||!current())break;
      let item=queueRef.current.find(item=>item.id===initial.id)!;
      try {
        patch(item.id,{status:'uploading',error:undefined});setProgress(p=>({...p,uploading:1,currentFile:item.file.name}));
        const fileUrl=await upload(item,ownerId);check();item=patch(item.id,{fileUrl,status:'uploaded',progress:50});await saveQueueItem(stored(item,ownerId));check();
        if(signal.aborted){patch(item.id,{status:'pending'});break;}
        if(!item.postId){
          patch(item.id,{status:'scheduling'});
          const date=item.scheduleMode==='immediate'?new Date():brasiliaToUTC(item.individualScheduledDate!);
          const draft={id:item.id,user_id:ownerId,video_file_url:fileUrl,video_name:item.file.name,title:item.title,
            description:item.description||null,platforms:item.platforms,scheduled_date:date.toISOString(),media_urls:null,media_type:'video',
            youtube_privacy:item.youtubePrivacy,youtube_made_for_kids:item.youtubeMadeForKids??null};
          let actualDate=item.individualScheduledDate;
          if(item.autoScheduleTimes&&item.scheduleMode==='scheduled'){
            const saved=await saveAutoScheduledDraft(draft,item.autoScheduleTimes);actualDate=utcToBrasilia(saved.scheduled_date);
          }else await savePublicationDraft(draft);
          check();item=patch(item.id,{postId:item.id,individualScheduledDate:actualDate});await saveQueueItem(stored(item,ownerId));check();
        }
        if(item.scheduleMode==='scheduled'){
          patch(item.id,{status:'scheduled',progress:100,scheduledDate:item.individualScheduledDate});await removeQueueItem(item.id,ownerId);continue;
        }
        patch(item.id,{status:'publishing',progress:75});
        // Enqueue every file before waiting for a provider. The server worker continues without this tab.
        if(includeFailed&&initial.status==='failed'&&initial.postId){
          const result=await resumeSavedPost(item.postId!);check();
          if(!result.pending&&!result.success){item=patch(item.id,{status:'failed',error:publicationSummary(result)});await saveQueueItem(stored(item,ownerId));continue;}
        }
        item=patch(item.id,{status:'publishing',progress:75,error:undefined});await saveQueueItem(stored(item,ownerId));
      } catch(error){
        if(!current())break;
        const paused=signal.aborted;
        item=patch(item.id,{status:paused?'pending':'failed',error:error instanceof Error?error.message:'Envio interrompido. Consulte a Agenda.'});
        await saveQueueItem(stored(item,ownerId));if(paused)break;
      } finally {if(current())setProgress(p=>({...p,uploading:0,currentFile:undefined}));}
    }} finally {if(current()){processing.current=false;setIsProcessing(false);}}
    const items=queueRef.current;return {completed:items.filter(i=>['scheduled','published'].includes(i.status)).length,
      failed:items.filter(i=>i.status==='failed').length,pending:items.filter(i=>!['scheduled','published','failed'].includes(i.status)).length};
  };
  const waitingIds=queue.filter(item=>item.postId&&item.scheduleMode==='immediate'&&!['published','scheduled','failed'].includes(item.status)).map(item=>item.postId!).join(',');
  useEffect(()=>{
    if(!user?.id||!waitingIds)return;
    const ownerId=user.id;let active=true,busy=false;
    const poll=async()=>{
      if(busy)return;busy=true;
      try{
        const {data,error}=await supabase.from('scheduled_posts').select('id,status,error_message').eq('user_id',ownerId).in('id',waitingIds.split(','));
        if(error||!active||owner.current!==ownerId)return;
        for(const row of data||[]){
          const item=queueRef.current.find(item=>item.postId===row.id);if(!item)continue;
          if(row.status==='published'){
            patch(item.id,{status:'published',progress:100,error:undefined});await removeQueueItem(item.id,ownerId);
          }else if(row.status==='failed'){
            const updated=patch(item.id,{status:'failed',error:row.error_message||'Confira os resultados na Agenda.'});await saveQueueItem(stored(updated,ownerId));
          }
        }
      }catch{ /* The persisted Agenda remains authoritative if a status query fails. */ }
      finally{busy=false;}
    };
    void poll();const timer=setInterval(()=>{void poll();},10000);
    return()=>{active=false;clearInterval(timer);};
  },[waitingIds,user?.id,patch]);
  return {queue,progress,isProcessing,isLoadingQueue,isAdding,addToQueue,removeFromQueue,clearQueue,processQueue,
    retryFailed:()=>processQueue(true),cancelProcessing:()=>controller.current?.abort(),updateItem,MAX_VIDEOS};
}

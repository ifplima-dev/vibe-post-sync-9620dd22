const DB_NAME='bulk-upload-db',DB_VERSION=2,STORE_NAME='queue';
export interface StoredQueueItem {
  id:string;userId:string;videoBlob:Blob;fileName:string;fileSize:number;fileType:string;
  title:string;description:string;platforms:string[];scheduleMode:'immediate'|'scheduled';
  individualScheduledDate?:string;thumbnailUrl?:string;status:'pending'|'failed'|'processing';
  error?:string;createdAt:string;fileUrl?:string;postId?:string;
  youtubePrivacy?:'private'|'unlisted'|'public';youtubeMadeForKids?:boolean;autoScheduleTimes?:number[];
}
function openDB():Promise<IDBDatabase>{return new Promise((resolve,reject)=>{
  const request=indexedDB.open(DB_NAME,DB_VERSION);
  request.onerror=()=>reject(request.error);request.onsuccess=()=>resolve(request.result);
  request.onupgradeneeded=()=>{
    const db=request.result;
    const store=db.objectStoreNames.contains(STORE_NAME)?request.transaction!.objectStore(STORE_NAME):db.createObjectStore(STORE_NAME,{keyPath:'id'});
    if(!store.indexNames.contains('by_user'))store.createIndex('by_user','userId');
  };
});}
export async function saveQueueItem(item:StoredQueueItem):Promise<void>{
  if(!item.userId)throw new Error('Usuário não autenticado.');
  const db=await openDB();await new Promise<void>((resolve,reject)=>{
    const tx=db.transaction(STORE_NAME,'readwrite');tx.objectStore(STORE_NAME).put(item);
    tx.oncomplete=()=>{db.close();resolve();};tx.onerror=()=>{db.close();reject(tx.error);};tx.onabort=()=>{db.close();reject(tx.error);};
  });
}
export async function loadQueue(userId:string):Promise<StoredQueueItem[]>{
  if(!userId)return [];const db=await openDB();return new Promise((resolve,reject)=>{
    const tx=db.transaction(STORE_NAME,'readonly'),request=tx.objectStore(STORE_NAME).index('by_user').getAll(userId);
    request.onsuccess=()=>resolve(request.result);request.onerror=()=>reject(request.error);tx.oncomplete=()=>db.close();
  });
}
export async function removeQueueItem(id:string,userId:string):Promise<void>{
  const db=await openDB();await new Promise<void>((resolve,reject)=>{
    const tx=db.transaction(STORE_NAME,'readwrite'),store=tx.objectStore(STORE_NAME),request=store.get(id);
    request.onsuccess=()=>{if(request.result?.userId===userId)store.delete(id);};
    tx.oncomplete=()=>{db.close();resolve();};tx.onerror=()=>{db.close();reject(tx.error);};
  });
}
export async function clearQueueDB(userId:string):Promise<void>{
  const items=await loadQueue(userId);for(const item of items)await removeQueueItem(item.id,userId);
}

export type PublicationReceipt = {
  platform: string; status: 'processing'|'published'|'failed'|'uncertain'|'cancelled'; success: boolean;
  postId?: string; code?: string; error?: string; retryable?: boolean;
  nextCheckAt?: string; visibility?: string; warning?: string;
};
export type PublicationResult = {
  success: boolean; pending: boolean; status: string; postId: string; platforms: PublicationReceipt[];
};
type Invocation = (body: {postId: string; retry: boolean; action?: string}) => Promise<{data: unknown; error: unknown}>;
export function publicationSummary(result: PublicationResult): string {
  return result.platforms.map(item=>{
    const status=item.status==='published'?'publicado':item.status==='processing'?(item.code==='quota_wait'?'aguardando cota':'em processamento'):
      item.status==='uncertain'?'aguarda conferência na rede':item.status==='cancelled'?'interrompido':item.error||'falhou';
    const visibility=item.platform==='youtube'&&item.visibility?` (${({private:'privado',unlisted:'não listado',public:'público'} as Record<string,string>)[item.visibility]||item.visibility})`:'';
    return `${item.platform}: ${status}${visibility}`;
  }).join(' · ');
}
export function publicationResult(value: unknown): PublicationResult {
  if(!value||typeof value!=='object')throw new Error('Não foi possível confirmar o andamento. Consulte a Agenda antes de reenviar.');
  const data=value as Partial<PublicationResult>;
  if(typeof data.success!=='boolean'||typeof data.pending!=='boolean'||typeof data.postId!=='string'||
    !Array.isArray(data.platforms)||!data.platforms.length||data.platforms.some(item=>
      !item||typeof item!=='object'||!['facebook','instagram','youtube'].includes(item.platform)||
      !['processing','published','failed','uncertain','cancelled'].includes(item.status)||
      item.success!==(item.status==='published'))||
    new Set(data.platforms.map(item=>item.platform)).size!==data.platforms.length||
    data.success!==data.platforms.every(item=>item.status==='published')||
    data.pending!==data.platforms.some(item=>item.status==='processing')) {
    throw new Error('A resposta não confirmou a publicação. Consulte a Agenda antes de reenviar.');
  }
  return data as PublicationResult;
}
export async function runPublication(postId: string,invoke: Invocation,options: {
  signal?: AbortSignal; retry?: boolean; onProgress?: (result: PublicationResult)=>void;
  now?: ()=>number; wait?: (ms: number,signal?: AbortSignal)=>Promise<void>;
}={}) {
  const now=options.now||Date.now,started=now();
  const wait=options.wait||((ms: number,signal?: AbortSignal)=>new Promise<void>((resolve,reject)=>{
    const abort=()=>{clearTimeout(timer);signal?.removeEventListener('abort',abort);reject(new DOMException('Envio pausado. Retome pela Agenda.','AbortError'));};
    const timer=setTimeout(()=>{signal?.removeEventListener('abort',abort);resolve();},ms);
    if(signal?.aborted)abort();else signal?.addEventListener('abort',abort,{once:true});
  }));
  let retry=options.retry===true;
  for(let step=0;step<500;step++) {
    if(options.signal?.aborted)throw new DOMException('Envio pausado. Retome pela Agenda.','AbortError');
    const {data,error}=await invoke({postId,retry});retry=false;
    if(error)throw new Error('Não foi possível consultar o andamento. O envio foi preservado; consulte a Agenda antes de reenviar.');
    const result=publicationResult(data);
    if(result.postId!==postId)throw new Error('O resultado pertence a outro envio. Consulte a Agenda.');
    options.onProgress?.(result);
    if(!result.pending||now()-started>15*60_000)return result;
    const processing=result.platforms.filter(item=>item.status==='processing');
    const next=processing.map(item=>Date.parse(item.nextCheckAt||'')).filter(Number.isFinite);
    const delay=next.length===processing.length?Math.max(1500,Math.min(30000,Math.min(...next)-now())):1500;
    await wait(delay,options.signal);
  }
  throw new Error('O processamento continua. Retome o acompanhamento pela Agenda.');
}

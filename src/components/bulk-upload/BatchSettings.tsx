import {useState} from 'react';
import {Button} from '@/components/ui/button';
import {DateTimePicker} from '@/components/scheduler/DateTimePicker';
import {YouTubeOptions} from '@/components/social/YouTubeOptions';
import {brasiliaToUTC,utcToBrasilia} from '@/lib/timezone';
import type {BulkUploadItem,BulkItemUpdates} from '@/hooks/useBulkUpload';
import type {YouTubePrivacy} from '@/lib/publicationApi';

export function BatchSettings({items,disabled,onUpdate}:{items:BulkUploadItem[];disabled:boolean;
  onUpdate:(id:string,updates:BulkItemUpdates)=>Promise<void>}){
  const [mode,setMode]=useState<'immediate'|'scheduled'>('scheduled'),[date,setDate]=useState<Date>();
  const [interval,setIntervalMinutes]=useState(60),[privacy,setPrivacy]=useState<YouTubePrivacy>('private');
  const [kids,setKids]=useState<boolean|undefined>(),[busy,setBusy]=useState(false),[message,setMessage]=useState('');
  const editable=items.filter(item=>!item.postId&&!['published','scheduled'].includes(item.status));
  const hasYouTube=editable.some(item=>item.platforms.includes('youtube'));
  const apply=async()=>{
    setMessage('');
    if(hasYouTube&&kids===undefined){setMessage('Informe se os vídeos são feitos para crianças.');return;}
    if(mode==='scheduled'&&(!date||brasiliaToUTC(date).getTime()<Date.now()+300000||!Number.isInteger(interval)||interval<1||interval>1440)){
      setMessage('Escolha o primeiro horário ao menos cinco minutos no futuro e um intervalo de 1 a 1440 minutos.');return;
    }
    setBusy(true);
    try{
      const start=date?brasiliaToUTC(date).getTime():0;
      for(let i=0;i<editable.length;i++)await onUpdate(editable[i].id,{scheduleMode:mode,
        individualScheduledDate:mode==='scheduled'?utcToBrasilia(new Date(start+i*interval*60000)):undefined,
        youtubePrivacy:privacy,youtubeMadeForKids:kids});
      setMessage(`Configuração aplicada a ${editable.length} vídeos.`);
    }catch{setMessage('Não foi possível aplicar a toda a fila. Confira os vídeos antes de confirmar.');}
    finally{setBusy(false);}
  };
  if(!editable.length)return null;
  return <fieldset disabled={disabled||busy} className="rounded-xl border border-border p-4 space-y-4">
    <legend className="px-2 text-sm font-medium">Configurar o lote</legend>
    <label className="block text-sm">Quando publicar
      <select aria-label="Modo de publicação do lote" value={mode} onChange={e=>setMode(e.target.value as typeof mode)}
        className="mt-2 w-full rounded-md border border-input bg-background p-2">
        <option value="scheduled">Agendar com intervalo</option><option value="immediate">Enviar à fila agora</option>
      </select>
    </label>
    {mode==='scheduled'&&<>
      <DateTimePicker value={date} onChange={setDate} minDate={new Date()}/>
      <label className="block text-sm">Intervalo entre vídeos (minutos)
        <input aria-label="Intervalo do lote em minutos" type="number" min={1} max={1440} value={interval}
          onChange={e=>setIntervalMinutes(Number(e.target.value))} className="mt-2 w-full rounded-md border border-input bg-background p-2"/>
      </label>
    </>}
    {hasYouTube&&<YouTubeOptions privacy={privacy} madeForKids={kids} onChange={value=>{
      if(value.youtubePrivacy!==undefined)setPrivacy(value.youtubePrivacy);
      if(value.youtubeMadeForKids!==undefined)setKids(value.youtubeMadeForKids);
    }}/>}
    <p className="text-xs text-muted-foreground">Reels 9:16. Facebook: público. A publicação começa no horário escolhido e pode aguardar processamento ou cota da rede.</p>
    <Button type="button" variant="outline" onClick={apply} disabled={disabled||busy}>{busy?'Aplicando...':`Aplicar aos ${editable.length} vídeos`}</Button>
    {message&&<p role="status" className="text-sm">{message}</p>}
  </fieldset>;
}

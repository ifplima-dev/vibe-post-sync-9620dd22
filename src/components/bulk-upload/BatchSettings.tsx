import {useState,useEffect,useRef} from 'react';
import {Button} from '@/components/ui/button';
import {DateTimePicker} from '@/components/scheduler/DateTimePicker';
import {YouTubeOptions} from '@/components/social/YouTubeOptions';
import {brasiliaToUTC,utcToBrasilia,formatBrasiliaDate} from '@/lib/timezone';
import type {BulkUploadItem,BulkItemUpdates} from '@/hooks/useBulkUpload';
import type {YouTubePrivacy} from '@/lib/publicationApi';
import {useAuth} from '@/contexts/AuthContext';
import {DEFAULT_DAILY_TIMES,loadDailyTimes,saveDailyTimes,previewAutoSchedule,timeLabel,validDailyTimes} from '@/lib/autoSchedule';

export function BatchSettings({items,disabled,onUpdate,onBusyChange}:{items:BulkUploadItem[];disabled:boolean;
  onUpdate:(id:string,updates:BulkItemUpdates)=>Promise<void>;onBusyChange:(busy:boolean)=>void}){
  const {user}=useAuth();const owner=useRef(user?.id);owner.current=user?.id;
  const [mode,setMode]=useState<'automatic'|'immediate'|'scheduled'>('automatic'),[date,setDate]=useState<Date>();
  const [times,setTimes]=useState([...DEFAULT_DAILY_TIMES]),[loading,setLoading]=useState(true);
  const [slots,setSlots]=useState<string[]>([]);
  const [interval,setIntervalMinutes]=useState(60),[privacy,setPrivacy]=useState<YouTubePrivacy>('private');
  const [kids,setKids]=useState<boolean|undefined>(),[busy,setBusy]=useState(false),[message,setMessage]=useState('');
  const editable=items.filter(item=>!item.postId&&!['published','scheduled'].includes(item.status));
  const hasYouTube=editable.some(item=>item.platforms.includes('youtube'));
  useEffect(()=>{
    let active=true;setLoading(true);setSlots([]);setMessage('');setKids(undefined);setPrivacy('private');setMode('automatic');
    if(!user?.id){setLoading(false);return;}
    loadDailyTimes(user.id).then(value=>{if(active)setTimes(value);})
      .catch(()=>{if(active)setMessage('Não foi possível carregar o padrão salvo. Tente novamente antes de adicionar vídeos.');})
      .finally(()=>{if(active)setLoading(false);});
    return()=>{active=false;};
  },[user?.id]);
  const apply=async()=>{
    setMessage('');
    if(!user?.id)return;
    const ownerId=user.id;
    if(hasYouTube&&kids===undefined){setMessage('Informe se os vídeos são feitos para crianças.');return;}
    if(mode==='scheduled'&&(!date||brasiliaToUTC(date).getTime()<Date.now()+300000||!Number.isInteger(interval)||interval<1||interval>1440)){
      setMessage('Escolha o primeiro horário ao menos cinco minutos no futuro e um intervalo de 1 a 1440 minutos.');return;
    }
    setBusy(true);onBusyChange(true);
    try{
      let automaticDates:string[]=[];
      if(mode==='automatic'){
        if(!validDailyTimes(times)){setMessage('Escolha três ou quatro horários diferentes.');return;}
        await saveDailyTimes(ownerId,times);
        automaticDates=await previewAutoSchedule(Math.max(editable.length,times.length),times);
      }
      if(owner.current!==ownerId)return;
      setSlots(mode==='automatic'?automaticDates.slice(0,times.length):[]);
      const start=date?brasiliaToUTC(date).getTime():0;
      for(let i=0;i<editable.length;i++){
        if(owner.current!==ownerId)return;
        await onUpdate(editable[i].id,{scheduleMode:mode==='immediate'?'immediate':'scheduled',
          individualScheduledDate:mode==='automatic'?utcToBrasilia(automaticDates[i]):mode==='scheduled'?utcToBrasilia(new Date(start+i*interval*60000)):undefined,
          autoScheduleTimes:mode==='automatic'?[...times]:undefined,youtubePrivacy:privacy,youtubeMadeForKids:kids});
      }
      setMessage(mode==='automatic'?`Padrão salvo: ${times.length} vídeos por dia. ${editable.length?`Agenda consultada e prévia aplicada a ${editable.length} vídeos.`:'Os próximos vídeos serão distribuídos automaticamente.'}`:`Configuração aplicada a ${editable.length} vídeos.`);
    }catch{setMessage('Não foi possível aplicar a toda a fila. Confira os vídeos antes de confirmar.');}
    finally{setBusy(false);onBusyChange(false);}
  };
  return <fieldset disabled={disabled||busy||loading} className="rounded-xl border border-border p-4 space-y-4">
    <legend className="px-2 text-sm font-medium">Configurar o lote</legend>
    <label className="block text-sm">Quando publicar
      <select aria-label="Modo de publicação do lote" value={mode} onChange={e=>setMode(e.target.value as typeof mode)}
        className="mt-2 w-full rounded-md border border-input bg-background p-2">
        <option value="automatic">Automático — continuar a Agenda</option><option value="scheduled">Agendar com intervalo</option><option value="immediate">Enviar à fila agora</option>
      </select>
    </label>
    {mode==='automatic'&&<>
      <label className="block text-sm">Vídeos por dia
        <select aria-label="Vídeos por dia" value={times.length} onChange={e=>setTimes(previous=>Number(e.target.value)===3?previous.slice(0,3):[...previous,previous.includes(1200)?1260:1200])}
          className="mt-2 w-full rounded-md border border-input bg-background p-2"><option value={3}>3 vídeos</option><option value={4}>4 vídeos</option></select>
      </label>
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        {times.map((time,index)=><label key={index} className="text-sm">Horário {index+1}
          <input type="time" aria-label={`Horário diário ${index+1}`} value={Number.isFinite(time)?timeLabel(time):''}
            onChange={e=>{const [h,m]=e.target.value.split(':').map(Number);setTimes(previous=>previous.map((v,i)=>i===index?h*60+m:v));}}
            className="mt-2 w-full rounded-md border border-input bg-background p-2"/>
        </label>)}
      </div>
      <p className="text-xs text-muted-foreground">Horário de Brasília. Novos vídeos continuam após o último agendamento e respeitam o limite diário. Um vídeo nas três redes conta como uma vaga. Os posts existentes são preservados.</p>
      <p className="text-xs text-muted-foreground">Ao adicionar arquivos, o padrão salvo é aplicado automaticamente. As datas são uma prévia: a Agenda é conferida novamente depois de cada upload, ao salvar o agendamento.</p>
    </>}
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
    <Button type="button" variant="outline" onClick={apply} disabled={disabled||busy||loading||(!editable.length&&mode!=='automatic')}>{busy?'Aplicando...':mode==='automatic'?editable.length?`Salvar padrão e distribuir ${editable.length} vídeos`:'Salvar padrão automático':`Aplicar aos ${editable.length} vídeos`}</Button>
    {message&&<p role="status" className="text-sm">{message}</p>}
    {mode==='automatic'&&slots.length>0&&<div className="text-xs text-muted-foreground space-y-1">
      <p>Próximas vagas consultadas na Agenda (prévia):</p>
      <ul>{slots.map(slot=><li key={slot}>{formatBrasiliaDate(slot)}</li>)}</ul>
    </div>}
  </fieldset>;
}

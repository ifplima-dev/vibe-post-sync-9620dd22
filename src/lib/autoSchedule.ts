import {supabase} from '@/integrations/supabase/client';
import type {PostDraft} from './publicationApi';
export const DEFAULT_DAILY_TIMES=[17*60,18*60,19*60,20*60];
export function validDailyTimes(times:number[]):boolean {
  return [3,4].includes(times.length)&&new Set(times).size===times.length&&times.every(t=>Number.isInteger(t)&&t>=0&&t<1440);
}
export function timeLabel(minutes:number){return `${String(Math.floor(minutes/60)).padStart(2,'0')}:${String(minutes%60).padStart(2,'0')}`;}
export async function loadDailyTimes(ownerId:string){
  const {data,error}=await supabase.from('auto_schedule_settings').select('daily_times').eq('user_id',ownerId).maybeSingle();
  if(error)throw new Error('Não foi possível consultar o padrão da Agenda. Tente novamente.');
  return data?.daily_times??[...DEFAULT_DAILY_TIMES];
}
export async function saveDailyTimes(ownerId:string,times:number[]){
  if(!validDailyTimes(times))throw new Error('Escolha três ou quatro horários diferentes.');
  const {error}=await supabase.from('auto_schedule_settings').upsert({user_id:ownerId,daily_times:[...times].sort((a,b)=>a-b)});
  if(error)throw new Error('Não foi possível salvar o padrão de horários.');
}
export async function previewAutoSchedule(count:number,times:number[],reserved:string[]=[]){
  if(!validDailyTimes(times))throw new Error('Escolha três ou quatro horários diferentes.');
  const {data,error}=await supabase.rpc('preview_auto_schedule',{p_count:count,p_times:times,p_reserved:reserved});
  if(error||!data||data.length!==count)throw new Error('Não foi possível distribuir o lote na Agenda. Tente novamente.');
  return data.map(row=>row.scheduled_date);
}
export async function saveAutoScheduledDraft(draft:PostDraft,times:number[]){
  const {data,error}=await supabase.rpc('save_auto_scheduled_post',{p_draft:draft,p_times:times});
  if(error||!data?.[0])throw new Error('Não foi possível salvar o agendamento automático. Confira a Agenda antes de tentar novamente.');
  return data[0];
}

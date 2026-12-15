import test from 'node:test';
import assert from 'node:assert/strict';
import {registerHooks} from 'node:module';
registerHooks({resolve(specifier,context,next){
  if(specifier==='@/integrations/supabase/client')return {url:'data:text/javascript,export const supabase={from:(...a)=>globalThis.autoScheduleClient.from(...a),rpc:(...a)=>globalThis.autoScheduleClient.rpc(...a)}',shortCircuit:true};
  return next(specifier,context);
}});
const {validDailyTimes,timeLabel,loadDailyTimes,saveDailyTimes,previewAutoSchedule,saveAutoScheduledDraft}=await import('../src/lib/autoSchedule.ts');
test('daily pattern accepts only three or four unique minute values',()=>{
  assert.equal(validDailyTimes([1020,1080,1140,1200]),true);
  assert.equal(validDailyTimes([1020,1080,1140]),true);
  for(const times of [[1020,1020,1140],[1020,1080],[0,30,1440],[0,30,NaN],[0,30,60.5]])assert.equal(validDailyTimes(times),false);
  assert.equal(timeLabel(1025),'17:05');
});
test('saved daily pattern is scoped to the current owner; absent setting defaults to 17–20',async()=>{
  let row=null;const calls=[];
  globalThis.autoScheduleClient={from:name=>{assert.equal(name,'auto_schedule_settings');return {
    select:()=>({eq:(key,owner)=>{calls.push([key,owner]);return {maybeSingle:async()=>({data:row,error:null})};}}),
    upsert:async value=>{calls.push(value);return {error:null};},
  };}};
  assert.deepEqual(await loadDailyTimes('owner'),[1020,1080,1140,1200]);
  row={daily_times:[1000,1100,1200]};assert.deepEqual(await loadDailyTimes('owner'),row.daily_times);
  await saveDailyTimes('owner',[1200,1020,1080]);
  assert.deepEqual(calls,[['user_id','owner'],['user_id','owner'],{user_id:'owner',daily_times:[1020,1080,1200]}]);
});
test('preview carries local reservations and fails closed on an incomplete or rejected plan',async()=>{
  const times=[1020,1080,1140,1200],reserved=['2099-12-17T20:00:00Z'];let result={data:[{scheduled_date:'2099-12-17T21:00:00Z'}],error:null};
  globalThis.autoScheduleClient={rpc:async(name,args)=>{assert.equal(name,'preview_auto_schedule');assert.deepEqual(args,{p_count:1,p_times:times,p_reserved:reserved});return result;}};
  assert.deepEqual(await previewAutoSchedule(1,times,reserved),['2099-12-17T21:00:00Z']);
  result={data:[],error:null};await assert.rejects(previewAutoSchedule(1,times,reserved),/distribuir/);
  result={data:null,error:{message:'private database diagnostic'}};await assert.rejects(previewAutoSchedule(1,times,reserved),error=>!error.message.includes('private'));
});
test('automatic save uses the server-assigned date and the original stable draft ID',async()=>{
  const draft={id:'stable-draft',scheduled_date:'2099-12-17T20:00:00Z'},times=[1020,1080,1140];
  globalThis.autoScheduleClient={rpc:async(name,args)=>{assert.equal(name,'save_auto_scheduled_post');assert.deepEqual(args,{p_draft:draft,p_times:times});return {data:[{id:draft.id,scheduled_date:'2099-12-18T20:00:00Z'}],error:null};}};
  assert.deepEqual(await saveAutoScheduledDraft(draft,times),{id:'stable-draft',scheduled_date:'2099-12-18T20:00:00Z'});
});

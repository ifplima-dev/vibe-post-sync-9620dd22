import test from 'node:test';import assert from 'node:assert/strict';import {registerHooks} from 'node:module';
registerHooks({resolve(specifier,context,next){
  if(specifier==='https://esm.sh/@supabase/supabase-js@2.86.1')return {url:'data:text/javascript,export const createClient=(...args)=>globalThis.schedulerTestClient(...args)',shortCircuit:true};
  return next(specifier,context);
}});
let handler,calls=0;const secret='scheduler-test-secret-at-least-32-characters';
globalThis.schedulerTestClient=()=>({rpc:()=>{calls++;throw Error('Probe must not access database');},from:()=>{calls++;throw Error('Probe must not access posts');}});
globalThis.Deno={env:{get:name=>({SOCIALHUB_ALLOW_REAL_PUBLISH:'true',SOCIALHUB_CRON_SECRET:secret,
  SUPABASE_URL:'https://test.invalid',SUPABASE_SERVICE_ROLE_KEY:'fake-service'})[name]},serve:fn=>{handler=fn;}};
await import('../supabase/functions/process-scheduled-posts/index.ts');
test('authenticated scheduler probe returns before leases, post reads or provider processing',async()=>{
  const original=globalThis.fetch;globalThis.fetch=()=>{throw Error('No external network is permitted');};
  try{
    const response=await handler(new Request('https://test.invalid/functions/v1/process-scheduled-posts',{method:'POST',
      headers:{Authorization:`Bearer ${secret}`,'Content-Type':'application/json'},body:JSON.stringify({probe:true})}));
    assert.equal(response.status,200);assert.deepEqual(await response.json(),{success:true,authenticated:true,processed:0});assert.equal(calls,0);
  }finally{globalThis.fetch=original;}
});

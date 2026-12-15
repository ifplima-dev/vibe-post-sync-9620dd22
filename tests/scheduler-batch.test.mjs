import test from 'node:test';
import assert from 'node:assert/strict';
import {runSchedulerBatch} from '../supabase/functions/_shared/scheduler-batch.ts';

test('server batch keeps bounded concurrency and continues after an independent failure',async()=>{
  const calls=[];let running=0,peak=0;
  const result=await runSchedulerBatch([1,2,3,4,5,6],async item=>{
    calls.push(item);running++;peak=Math.max(peak,running);
    try{await new Promise(resolve=>setTimeout(resolve,5));if(item===2)throw Error('private provider data');}
    finally{running--;}
  });
  assert.equal(peak,3);assert.equal(new Set(calls).size,6);
  assert.deepEqual(result,{processed:5,failed:1,deferred:0});
});
test('server batch stops starting new work after its time budget',async()=>{
  let time=0;const calls=[];
  const result=await runSchedulerBatch([1,2,3,4,5,6],async item=>{calls.push(item);time=71000;},()=>time);
  assert.equal(calls.length,1);assert.equal(result.deferred,5);
});

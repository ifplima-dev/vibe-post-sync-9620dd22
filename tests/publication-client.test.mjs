import test from 'node:test';
import assert from 'node:assert/strict';
import {runPublication,publicationResult,publicationSummary} from '../src/lib/publicationClient.ts';
import {brasiliaToUTC,utcToBrasilia,formatBrasiliaDate} from '../src/lib/timezone.ts';

const result=(states)=>({postId:'same-post',status:states.every(s=>s==='published')?'published':'publishing',
  success:states.every(s=>s==='published'),pending:states.includes('processing'),
  platforms:states.map((status,i)=>({platform:['facebook','youtube','instagram'][i],status,success:status==='published'}))});
test('partial results never become a successful publication',()=>{
  const value=publicationResult(result(['published','failed']));
  assert.equal(value.success,false);assert.equal(value.pending,false);
  assert.match(publicationSummary(value),/facebook: publicado/);
  assert.throws(()=>publicationResult({...value,success:true}));
});
test('invalid, duplicate and missing receipts cannot confirm publication',()=>{
  for(const platforms of [[null],[],[{platform:'facebook',status:'published',success:false}],
    [result(['published']).platforms[0],result(['published']).platforms[0]]]) {
    assert.throws(()=>publicationResult({...result(['published']),platforms}));
  }
});
test('resumes one stable post with explicit retry only on the first step',async()=>{
  const calls=[],waits=[];let count=0;
  const final=await runPublication('same-post',async body=>{calls.push(body);return {data:result([++count<3?'processing':'published']),error:null};},
    {retry:true,wait:async ms=>{waits.push(ms);}});
  assert.equal(final.success,true);assert.deepEqual(calls.map(x=>x.retry),[true,false,false]);
  assert.ok(calls.every(x=>x.postId==='same-post'));assert.equal(waits.length,2);
});
test('transport failure never automatically retries an unknown outcome',async()=>{
  let calls=0;
  await assert.rejects(()=>runPublication('same-post',async()=>{calls++;return {data:null,error:new Error('untrusted provider text')};}),/Agenda/);
  assert.equal(calls,1);
});
test('aborted polling stops before another provider invocation',async()=>{
  const controller=new AbortController();let calls=0;
  await assert.rejects(()=>runPublication('same-post',async()=>{calls++;return {data:result(['processing']),error:null};},
    {signal:controller.signal,wait:async()=>controller.abort()}),{name:'AbortError'});
  assert.equal(calls,1);
});
test('a response for a different post is rejected',async()=>{
  await assert.rejects(()=>runPublication('different-post',async()=>({data:result(['published']),error:null})),/outro envio/);
});
test('Brasilia dates round trip across midnight in different browser time zones',()=>{
  const previous=process.env.TZ;
  try {for(const tz of ['UTC','America/Sao_Paulo','America/Los_Angeles','Asia/Tokyo']) {
    process.env.TZ=tz;
    const selected=new Date(2026,11,31,23,45,0);
    const instant=brasiliaToUTC(selected);
    assert.equal(instant.toISOString(),'2027-01-01T02:45:00.000Z',tz);
    const restored=utcToBrasilia(instant);
    assert.deepEqual([restored.getFullYear(),restored.getMonth(),restored.getDate(),restored.getHours(),restored.getMinutes()],
      [2026,11,31,23,45],tz);
    assert.match(formatBrasiliaDate(instant),/31\/12\/2026.*23:45/);
  }} finally {if(previous===undefined)delete process.env.TZ;else process.env.TZ=previous;}
});

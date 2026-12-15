import test from 'node:test';import assert from 'node:assert/strict';import {registerHooks} from 'node:module';
registerHooks({resolve(specifier,context,next){return next(specifier==='https://esm.sh/@supabase/supabase-js@2.86.1'?'@supabase/supabase-js':specifier,context);}});
const owner='11111111-1111-4111-8111-111111111111';let handler;
const env={SUPABASE_URL:'https://test.invalid',SUPABASE_ANON_KEY:'fake-public',SUPABASE_SERVICE_ROLE_KEY:'fake-service',
  SOCIALHUB_ALLOW_REAL_PUBLISH:'true',SOCIALHUB_ALLOW_COMMENT_WRITES:'true'};
globalThis.Deno={env:{get:name=>env[name]},serve:fn=>{handler=fn;}};
await import('../supabase/functions/meta-comments/index.ts');
const request=body=>new Request('https://test.invalid/functions/v1/meta-comments',{method:'POST',headers:{Authorization:'Bearer fake-user','Content-Type':'application/json'},body:JSON.stringify(body)});
test('read-only comments endpoint refuses every write even when publication and comment flags are true',async()=>{
  const original=globalThis.fetch;let calls=0;
  globalThis.fetch=async url=>{calls++;assert.equal(String(url),'https://test.invalid/auth/v1/user');return Response.json({id:owner});};
  try{for(const action of ['reply','hide','delete'])assert.equal((await handler(request({action,platform:'facebook',postId:'123_456'}))).status,403);
    assert.equal(calls,3);}finally{globalThis.fetch=original;}
});
test('read-only comments require an owned receipt and never send credentials in URLs or return pagination secrets',async()=>{
  const original=globalThis.fetch;let owns=false,providerCalls=0;
  globalThis.fetch=async(url,options={})=>{
    const parsed=new URL(String(url));assert.ok(!parsed.searchParams.has('access_token'));
    if(parsed.pathname==='/auth/v1/user')return Response.json({id:owner});
    assert.equal(options.method||'GET','GET');
    if(parsed.pathname==='/rest/v1/publication_jobs')return Response.json(owns?[{id:'owned'}]:[]);
    if(parsed.pathname==='/rest/v1/connected_accounts')return Response.json({is_connected:true,access_token:'fake-access'});
    if(parsed.hostname==='graph.facebook.com'){providerCalls++;assert.equal(options.headers.Authorization,'Bearer fake-access');return Response.json({data:[],paging:{next:'private-provider-url'}});}
    throw Error('Unexpected request');
  };
  try{assert.equal((await handler(request({action:'fetch',platform:'facebook',postId:'123_456'}))).status,403);assert.equal(providerCalls,0);
    owns=true;const response=await handler(request({action:'fetch',platform:'facebook',postId:'123_456'}));assert.equal(response.status,200);
    assert.deepEqual(await response.json(),{success:true,comments:[]});assert.equal(providerCalls,1);
  }finally{globalThis.fetch=original;}
});

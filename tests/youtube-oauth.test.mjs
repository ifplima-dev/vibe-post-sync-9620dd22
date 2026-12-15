import test from 'node:test';
import assert from 'node:assert/strict';
import {registerHooks} from 'node:module';
registerHooks({resolve(specifier,context,next){
  return next(specifier==='https://esm.sh/@supabase/supabase-js@2.86.1'?'@supabase/supabase-js':specifier,context);
}});
const owner='11111111-1111-4111-8111-111111111111',channel='UCchosen',callback='https://studio.example/auth/callback';
const values={SUPABASE_URL:'https://test.invalid',SUPABASE_ANON_KEY:'public-key',SUPABASE_SERVICE_ROLE_KEY:'server-key',
  SOCIALHUB_APP_ORIGINS:'https://studio.example',GOOGLE_CLIENT_ID:'client-id',GOOGLE_CLIENT_SECRET:'fake-secret'};
let handler;
globalThis.Deno={env:{get:name=>values[name]},serve:fn=>{handler=fn;}};
await import('../supabase/functions/youtube-oauth/index.ts');
async function scenario(options={}){
  const original=globalThis.fetch,writes=[],calls=[];
  globalThis.fetch=async(input,init={})=>{
    const url=new URL(typeof input==='string'?input:input.url);calls.push(url.href);
    if(url.pathname==='/auth/v1/user')return Response.json({id:owner});
    if(url.pathname==='/rest/v1/oauth_states')return Response.json([{state_hash:'consumed'}]);
    if(url.hostname==='oauth2.googleapis.com')return Response.json(options.token||{access_token:'fake-new-access',expires_in:3600},
      {status:options.tokenStatus||200});
    if(url.hostname==='www.googleapis.com')return Response.json({items:options.channels||[{id:channel,snippet:{title:'Chosen channel'}}]});
    if(url.pathname==='/rest/v1/connected_accounts'){
      if(init.method==='PATCH'){writes.push(JSON.parse(init.body));return Response.json({id:'account'});}
      return Response.json({id:'account',page_id:options.previousChannel||channel,refresh_token:options.noRefresh?null:'fake-saved-refresh'});
    }
    throw new Error('Unexpected request');
  };
  try {
    const response=await handler(new Request('https://test.invalid/functions/v1/youtube-oauth',{method:'POST',
      headers:{Authorization:'Bearer fake-user-token','Content-Type':'application/json'},
      body:JSON.stringify({code:'fake-code',state:'youtube_'+ 'a'.repeat(64),redirectUri:callback})}));
    return {status:response.status,body:await response.json(),writes,calls};
  }finally{globalThis.fetch=original;}
}
test('YouTube callback preserves refresh token for the same selected channel',async()=>{
  const r=await scenario();assert.equal(r.status,200);assert.equal(r.body.success,true);
  assert.equal(r.writes.length,1);assert.equal(r.writes[0].refresh_token,'fake-saved-refresh');
  assert.equal(r.writes[0].page_id,channel);assert.ok(!JSON.stringify(r.body).includes('fake-'));
});
test('YouTube callback cannot transfer an old refresh token to a different channel',async()=>{
  const r=await scenario({previousChannel:'UCother'});assert.equal(r.status,400);assert.equal(r.writes.length,0);
});
test('YouTube callback rejects ambiguous channels and absent refresh consent',async()=>{
  for(const options of [{channels:[{id:channel},{id:'UCother'}]},{noRefresh:true}]){
    const r=await scenario(options);assert.equal(r.status,400);assert.equal(r.writes.length,0);
  }
});
test('YouTube token failures never expose provider details or save a connection',async()=>{
  const r=await scenario({token:{error:'invalid_grant',error_description:'private-provider-detail'},tokenStatus:400});
  assert.equal(r.status,400);assert.equal(r.writes.length,0);assert.ok(!JSON.stringify(r.body).includes('private-provider-detail'));
});

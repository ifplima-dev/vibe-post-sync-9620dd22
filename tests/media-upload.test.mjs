import test from 'node:test';import assert from 'node:assert/strict';import {registerHooks} from 'node:module';
registerHooks({resolve(specifier,context,next){
  if(specifier==='https://esm.sh/@supabase/supabase-js@2.86.1')return {url:'data:text/javascript,export const createClient=(...a)=>globalThis.mediaUploadClient(...a)',shortCircuit:true};
  return next(specifier,context);
}});
const owner='11111111-1111-4111-8111-111111111111',id='22222222-2222-4222-8222-222222222222';let handler,dbCalls=0,headStatus=404,headSize=157286400;
const row={id,object_key:`videos/${owner}/${id}.mp4`,byte_size:157286400,content_type:'video/mp4',file_name:'Original.mp4'};
const env={SOCIALHUB_STORAGE_PROVIDER:'r2',SOCIALHUB_MEDIA_ORIGIN:'https://media.example',SOCIALHUB_PUBLISH_OWNER_ID:owner,
  SUPABASE_URL:'https://project.supabase.co',SUPABASE_ANON_KEY:'fake-public',SUPABASE_SERVICE_ROLE_KEY:'fake-service',
  SOCIALHUB_R2_ACCOUNT_ID:'a'.repeat(32),SOCIALHUB_R2_BUCKET:'socialhub-original-videos',SOCIALHUB_R2_ACCESS_KEY_ID:'fake-access',SOCIALHUB_R2_SECRET_ACCESS_KEY:'fake-secret'};
globalThis.Deno={env:{get:name=>env[name]},serve:fn=>{handler=fn;}};
globalThis.mediaUploadClient=()=>({
  rpc:async(name,args)=>{dbCalls++;assert.equal(name,'reserve_r2_upload');assert.equal(args.p_owner,owner);return {data:[row],error:null};},
  from:name=>{assert.equal(name,'r2_uploads');const builder={select:()=>builder,update:()=>{dbCalls++;return builder;},eq:()=>builder,
    single:async()=>({data:row,error:null}),then:resolve=>Promise.resolve({error:null}).then(resolve)};return builder;},
});
await import('../supabase/functions/media-upload/index.ts');
const request=(body,auth='Bearer fake-user')=>new Request('https://project.supabase.co/functions/v1/media-upload',{method:'POST',headers:{...(auth?{Authorization:auth}:{}),'Content-Type':'application/json'},body:JSON.stringify(body)});
async function transport(run){
  const previous=globalThis.fetch;
  globalThis.fetch=async(url,options={})=>{
    const p=new URL(url);
    if(p.pathname==='/auth/v1/user')return Response.json({id:owner});
    assert.equal(options.method,'HEAD');assert.equal(p.hostname,'a'.repeat(32)+'.r2.cloudflarestorage.com');
    return new Response(null,{status:headStatus,headers:{'Content-Length':String(headSize),'Content-Type':'video/mp4'}});
  };
  try{await run();}finally{globalThis.fetch=previous;}
}
test('upload authorization authenticates and rejects another owner before database effects',async()=>{
  dbCalls=0;await transport(async()=>{
    assert.equal((await handler(request({action:'authorize',id},''))).status,401);
    assert.equal((await handler(request({action:'authorize',id,userId:id}))).status,403);
  });assert.equal(dbCalls,0);
});
test('150 MiB authorization returns a scoped signed PUT while the server makes only HEAD requests',async()=>{
  headStatus=404;await transport(async()=>{
    const response=await handler(request({action:'authorize',id,name:'Original.mp4',contentType:'video/mp4',size:row.byte_size}));
    assert.equal(response.status,200);const data=await response.json();assert.equal(data.complete,false);
    assert.equal(new URL(data.uploadUrl).searchParams.get('X-Amz-SignedHeaders'),'content-length;content-type;host');
    assert.equal(JSON.stringify(data).includes('fake-secret'),false);
  });
});
test('completion requires the exact original size and returns no signed URL or secret',async()=>{
  headStatus=200;headSize=row.byte_size;
  await transport(async()=>{
    const response=await handler(request({action:'confirm',id}));assert.equal(response.status,200);
    const data=await response.json();assert.equal(data.complete,true);assert.equal(data.uploadUrl,undefined);assert.equal(data.publicUrl,`https://media.example/media/${owner}/${id}.mp4`);
    headSize++;const rejected=await handler(request({action:'confirm',id}));assert.equal(rejected.status,503);
    const message=JSON.stringify(await rejected.json());assert.equal(message.includes('X-Amz'),false);assert.equal(message.includes('fake-secret'),false);
  });
});

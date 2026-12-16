import test from 'node:test';import assert from 'node:assert/strict';import {createHash} from 'node:crypto';
import {storageConfig} from '../supabase/functions/_shared/storage-config.ts';
import {signR2Object} from '../supabase/functions/_shared/r2-signing.ts';
import {validateOwnedMediaURL} from '../supabase/functions/_shared/security.ts';
import {serveMedia} from '../cloudflare/media-worker/worker.mjs';
const owner='11111111-1111-4111-8111-111111111111',id='22222222-2222-4222-8222-222222222222';
const media=`https://media.example/media/${owner}/${id}.mp4`;
test('large storage stays off by default and accepts only an exact HTTPS media origin',()=>{
  assert.equal(storageConfig(()=>undefined).maxFileBytes,50*1024*1024);
  const env=name=>({SOCIALHUB_STORAGE_PROVIDER:'r2',SOCIALHUB_MEDIA_ORIGIN:'https://media.example'})[name];
  assert.equal(storageConfig(env).maxFileBytes,200*1024*1024);assert.equal(storageConfig(env).budgetBytes,9_000_000_000);
  for(const origin of ['http://media.example','https://media.example/','https://user:pass@media.example','https://media.example/path'])
    assert.throws(()=>storageConfig(name=>name==='SOCIALHUB_STORAGE_PROVIDER'?'r2':origin));
});
test('an R2 source must match both the configured domain and the authenticated owner',()=>{
  const base='https://project.supabase.co';
  assert.equal(validateOwnedMediaURL(media,owner,base,'https://media.example'),media);
  for(const url of [media,media.replace(owner,id),media.replace('media.example','media.example.evil'),media+'?redirect=https://evil.example',media.replace(id,'../'+id)]){
    if(url===media)assert.throws(()=>validateOwnedMediaURL(url,owner,base));
    else assert.throws(()=>validateOwnedMediaURL(url,owner,base,'https://media.example'));
  }
});
test('short-lived S3 authorization binds exact object, byte length and video type; no secret key leaves the signer',async()=>{
  const options={accountId:'a'.repeat(32),bucket:'socialhub-original-videos',key:`videos/${owner}/${id}.mp4`,accessKeyId:'fake-key',secretAccessKey:'fake-secret',
    method:'PUT',size:150*1024*1024,contentType:'video/mp4',now:new Date('2026-12-16T01:00:00Z')};
  const signed=await signR2Object(options),url=new URL(signed.url);
  assert.equal(url.searchParams.get('X-Amz-Expires'),'600');
  assert.equal(url.searchParams.get('X-Amz-SignedHeaders'),'content-length;content-type;host');
  assert.equal(url.searchParams.get('X-Amz-Signature').length,64);
  assert.equal(signed.url.includes('fake-secret'),false);assert.deepEqual(signed.headers,{'Content-Type':'video/mp4'});
  assert.notEqual((await signR2Object({...options,size:options.size+1})).url,signed.url);
  assert.notEqual((await signR2Object({...options,key:options.key.replace(id,owner)})).url,signed.url);
  await assert.rejects(signR2Object({...options,key:'videos/../another.mp4'}));
  await assert.rejects(signR2Object({...options,expires:3600}));
});
function bucket(bytes){
  const info={size:bytes.length,httpEtag:'"test-etag"',httpMetadata:{contentType:'video/mp4'}};
  return {head:async()=>info,get:async(key,options)=>{
    const selected=options?.range,b=selected?bytes.slice(selected.offset,selected.offset+selected.length):bytes;
    return {...info,body:new Blob([b]).stream()};
  }};
}
test('media gateway preserves exact bytes and serves bounded ranges required by YouTube',async()=>{
  const bytes=Uint8Array.from({length:256},(_,i)=>i),store=bucket(bytes);
  const full=await serveMedia(new Request(media),store);assert.equal(full.status,200);
  assert.deepEqual(new Uint8Array(await full.arrayBuffer()),bytes);
  for(const [range,expected] of [['bytes=10-19',bytes.slice(10,20)],['bytes=-5',bytes.slice(-5)],['bytes=250-',bytes.slice(250)]]){
    const response=await serveMedia(new Request(media,{headers:{Range:range}}),store);assert.equal(response.status,206);
    assert.deepEqual(new Uint8Array(await response.arrayBuffer()),expected);
  }
  assert.equal((await serveMedia(new Request(media,{headers:{Range:'bytes=999-1000'}}),store)).status,416);
  assert.equal((await serveMedia(new Request(media,{method:'PUT',body:'bad'}),store)).status,405);
  assert.equal((await serveMedia(new Request('https://media.example/'),store)).status,404);
});
test('150 MiB video response is streamed unchanged without constructing a whole-video buffer',async()=>{
  const block=new Uint8Array(1024*1024).fill(123);let emitted=0;const expected=createHash('sha256');
  for(let n=0;n<150;n++)expected.update(block);
  const store={get:async()=>({size:150*block.length,httpEtag:'"large"',httpMetadata:{contentType:'video/mp4'},
    body:new ReadableStream({pull(controller){if(emitted++<150)controller.enqueue(block);else controller.close();}})})};
  const response=await serveMedia(new Request(media),store);assert.equal(response.headers.get('Content-Length'),String(150*block.length));
  const actual=createHash('sha256');for await(const part of response.body)actual.update(part);
  assert.equal(actual.digest('hex'),expected.digest('hex'));
});

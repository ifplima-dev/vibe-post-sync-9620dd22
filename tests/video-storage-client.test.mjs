import test from 'node:test';import assert from 'node:assert/strict';import {registerHooks} from 'node:module';
registerHooks({resolve(specifier,context,next){
  if(specifier==='@/integrations/supabase/client')return {url:'data:text/javascript,export const supabase={functions:{invoke:(...a)=>globalThis.videoStorageClient(...a)}}',shortCircuit:true};
  return next(specifier,context);
}});
const {uploadOriginalVideo}=await import('../src/lib/videoStorage.ts');
test('browser sends the original 150 MiB File directly and confirms it before returning a public source',async()=>{
  const file={name:'Original HD.mp4',type:'video/mp4',size:150*1024*1024},calls=[];
  globalThis.videoStorageClient=async(name,{body})=>{
    calls.push([name,body]);if(name==='social-health')return {data:{storage:{provider:'r2',remainingBytes:9e9,budgetBytes:9e9,maxFileBytes:200*1024*1024}},error:null};
    return {data:body.action==='authorize'?{success:true,complete:false,uploadUrl:'https://'+ 'a'.repeat(32)+'.r2.cloudflarestorage.com/socialhub-original-videos/videos/owner/id.mp4?signature=test',headers:{'Content-Type':'video/mp4'}}:
      {success:true,complete:true,publicUrl:'https://media.example/media/owner/id.mp4'},error:null};
  };
  const previous=globalThis.fetch;let puts=0;
  globalThis.fetch=async(url,options)=>{puts++;assert.equal(options.body,file);assert.equal(options.method,'PUT');return new Response(null,{status:200});};
  try{assert.equal(await uploadOriginalVideo(file,'owner','id'),'https://media.example/media/owner/id.mp4');
    assert.equal(puts,1);assert.equal(calls.at(-1)[1].action,'confirm');}
  finally{globalThis.fetch=previous;}
});
test('an already completed upload is reused without another PUT',async()=>{
  globalThis.videoStorageClient=async(name)=>({data:name==='social-health'?{storage:{provider:'r2',remainingBytes:0,budgetBytes:9e9,maxFileBytes:200*1024*1024}}:
    {success:true,complete:true,publicUrl:'https://media.example/media/owner/id.mp4'},error:null});
  const previous=globalThis.fetch;globalThis.fetch=()=>{throw Error('Unexpected repeat upload');};
  try{assert.equal(await uploadOriginalVideo({name:'file.mp4',type:'video/mp4',size:150*1024*1024},'owner','id'),'https://media.example/media/owner/id.mp4');}
  finally{globalThis.fetch=previous;}
});

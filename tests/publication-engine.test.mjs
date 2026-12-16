import test from 'node:test';
import assert from 'node:assert/strict';
import { publicationStep } from '../supabase/functions/_shared/publication-engine.ts';
import { PublicationFault } from '../supabase/functions/_shared/publication-types.ts';
import { liveAccount, verifyDestination } from '../supabase/functions/_shared/publication-accounts.ts';
import { googleUploadURL, facebookUploadURL, boundedBody } from '../supabase/functions/_shared/publication-http.ts';
import { normalizePublication } from '../supabase/functions/_shared/publication-media.ts';

const owner='11111111-1111-4111-8111-111111111111';
const base='https://project.supabase.co';
const source=`${base}/storage/v1/object/public/videos/${owner}/video.mp4`;
const input=(platform='facebook',extra={})=>({userId:owner,requestId:'request-1',platform,videoUrl:source,
  mediaType:'video',title:'Video title',description:'Description',youtubePrivacy:'public',youtubeMadeForKids:false,...extra});
const json=(value,status=200,headers={})=>Response.json(value,{status,headers});
class FakeStore {
  quotaAllowed=true;quotaCalls=[];
  async reserveQuota(...args){this.quotaCalls.push(args);return {allowed:this.quotaAllowed,retryAt:'2026-12-16T00:00:00Z'};}
  async releaseQuota(){}
  jobs=[]; updates=[]; failReceipt=false;
  accountData={id:'account',user_id:owner,is_connected:true,access_token:'fake-access',refresh_token:'fake-refresh',
    token_expires_at:'2099-01-01T00:00:00Z',page_id:'12345',instagram_account_id:'67890',platform_username:'Chosen account'};
  async getOrCreate(userId,request,hash) {
    let job=this.jobs.find(j=>j.user_id===userId&&j.platform===request.platform&&j.request_key===request.requestId);
    if(!job){job={id:crypto.randomUUID(),user_id:userId,platform:request.platform,request_key:request.requestId,
      payload_hash:hash,request_payload:request,status:'processing',phase:'new',provider_state:{},pending_action:null,
      external_id:null,error_code:null,retryable:false,lease_owner:null};this.jobs.push(job);}
    return structuredClone(job);
  }
  async claim(id,userId,lease) {
    const job=this.jobs.find(j=>j.id===id&&j.user_id===userId);
    if(!job||job.lease_owner)return null;
    job.lease_owner=lease;return structuredClone(job);
  }
  async save(id,lease,patch) {
    const job=this.jobs.find(j=>j.id===id&&j.lease_owner===lease);
    if(!job)throw new PublicationFault('database_unavailable',true);
    if(this.failReceipt&&patch.status==='published'){this.failReceipt=false;throw new PublicationFault('database_unavailable',true);}
    Object.assign(job,structuredClone(patch));return structuredClone(job);
  }
  async release(id,lease) {const job=this.jobs.find(j=>j.id===id&&j.lease_owner===lease);if(job)job.lease_owner=null;}
  async account(userId,platform) {assert.equal(userId,owner);return {...this.accountData,platform};}
  async updateAccount(id,userId,patch) {assert.equal(id,'account');assert.equal(userId,owner);this.updates.push(patch);Object.assign(this.accountData,patch);}
}
function harness(route) {
  const store=new FakeStore();let now=Date.UTC(2026,11,15);const calls=[];
  const rt={now:()=>now,env:name=>({SUPABASE_URL:base,GOOGLE_CLIENT_ID:'fake-client',GOOGLE_CLIENT_SECRET:'fake-secret',SOCIALHUB_PUBLISH_PLATFORMS:'facebook,instagram,youtube'})[name],
    fetch:async(url,options={})=>{
      const parsed=new URL(url),method=options.method||'GET';calls.push({url:String(url),method,options});
      assert.equal(parsed.searchParams.has('access_token'),false);
      assert.equal(parsed.searchParams.has('client_secret'),false);
      assert.equal(options.redirect,'manual');
      if(method==='HEAD')return new Response(null,{headers:{'content-length':'2','content-type':url.endsWith('.jpg')?'image/jpeg':'video/mp4'}});
      if(parsed.origin===base)return new Response(new Uint8Array([1,2]),{status:206,headers:{'content-range':'bytes 0-1/2'}});
      if(parsed.pathname.endsWith('/channels'))return json({items:[{id:'12345',snippet:{title:'Chosen channel'}}]});
      if(parsed.searchParams.get('fields')==='id,name')return json({id:'12345',name:'Chosen Page'});
      if(parsed.searchParams.get('fields')==='id,username')return json({id:'67890',username:'Chosen Instagram'});
      if(parsed.pathname.endsWith('/content_publishing_limit'))return json({data:[{quota_usage:0,config:{quota_total:50,quota_duration:86400}}]});
      return route(String(url),options,store);
    }};
  return {store,rt,calls,advance:ms=>{now+=ms;},step:raw=>publicationStep(raw,store,rt)};
}
const imageInput=(extra={})=>input('facebook',{videoUrl:source.replace('.mp4','.jpg'),mediaType:'image',...extra});

test('quota exhaustion preserves the job and performs no provider write until capacity returns',async()=>{
  let writes=0;const h=harness(()=>{writes++;return json({id:'photo1'});});
  await h.step(imageInput());h.store.quotaAllowed=false;
  const waiting=await h.step(imageInput());assert.equal(waiting.status,'processing');assert.equal(waiting.code,'quota_wait');assert.equal(writes,0);
  await h.step(imageInput());assert.equal(writes,0);
  h.advance(86400001);h.store.quotaAllowed=true;
  assert.equal((await h.step(imageInput())).success,true);assert.equal(writes,1);
});
test('expired connection cannot erase an unresolved write intent and cause a duplicate',async()=>{
  let writes=0;const h=harness(()=>{writes++;throw Error('lost reply');});
  await h.step(imageInput());await h.step(imageInput());
  const intent=h.store.jobs[0].pending_action;assert.ok(intent);
  h.store.accountData.is_connected=false;
  const result=await h.step(imageInput({retry:true}));assert.equal(result.status,'uncertain');assert.equal(h.store.jobs[0].pending_action,intent);
  h.store.accountData.is_connected=true;await h.step(imageInput({retry:true}));assert.equal(writes,1);
});

test('owned sources, supported destinations and explicit YouTube audience are required before effects',()=>{
  for(const raw of [input('tiktok'),input('youtube',{youtubeMadeForKids:undefined}),input('youtube',{youtubePrivacy:undefined}),
    input('youtube',{title:'<invalid>'}),input('facebook',{videoUrl:'https://evil.example/file.mp4'}),
    input('facebook',{mediaUrls:[source,source]})])assert.throws(()=>normalizePublication(raw,owner,base),PublicationFault);
});
test('concurrent and repeated requests publish a Facebook image only once',async()=>{
  let writes=0;const h=harness(async()=>{writes++;await new Promise(r=>setTimeout(r,10));return json({id:'photo1',post_id:'12345_999'});});
  await Promise.all([h.step(imageInput()),h.step(imageInput())]);
  const results=await Promise.all([h.step(imageInput()),h.step(imageInput())]);
  assert.equal(writes,1);assert.ok(results.some(r=>r.success));
  assert.equal((await h.step(imageInput())).postId,'12345_999');assert.equal(writes,1);
});
test('publication requires an explicit destination allowlist before creating a job or calling a provider',async()=>{
  const h=harness(()=>{throw Error('no call');});const env=h.rt.env;h.rt.env=name=>name==='SOCIALHUB_PUBLISH_PLATFORMS'?undefined:env(name);
  await assert.rejects(h.step(imageInput()),error=>error.code==='platform_not_enabled');
  assert.equal(h.store.jobs.length,0);assert.equal(h.calls.length,0);
});
test('the same request id cannot be reused with changed content',async()=>{
  const h=harness(()=>{throw Error('no write expected');});await h.step(imageInput());
  await assert.rejects(h.step(imageInput({title:'Changed title'})),e=>e.code==='request_conflict');
});
test('an ambiguous Facebook write is never automatically repeated',async()=>{
  let writes=0;const h=harness(()=>{writes++;throw Error('private-provider-token');});
  await h.step(imageInput());const failed=await h.step(imageInput());
  assert.equal(failed.status,'uncertain');assert.equal(JSON.stringify(failed).includes('private-'),false);
  await h.step({...imageInput(),retry:true});assert.equal(writes,1);
});
test('lost database receipt after an accepted write cannot cause duplicate publishing',async()=>{
  let writes=0;const h=harness(()=>{writes++;return json({id:'photo1'});});
  await h.step(imageInput());h.store.failReceipt=true;
  assert.equal((await h.step(imageInput())).status,'uncertain');
  await h.step({...imageInput(),retry:true});assert.equal(writes,1);
});
test('known permission rejection may be retried explicitly without losing successful receipts',async()=>{
  let writes=0;const h=harness(()=>++writes===1?json({error:{code:190,message:'private-token'}},400):json({id:'photo1'}));
  await h.step(imageInput());assert.equal((await h.step(imageInput())).code,'reconnect_required');
  assert.equal((await h.step(imageInput())).status,'failed');assert.equal(writes,1);
  assert.equal((await h.step({...imageInput(),retry:true})).success,true);assert.equal(writes,2);
});
test('Instagram processing persists between short calls and respects its polling interval',async()=>{
  let status='IN_PROGRESS',published=0,reads=0;
  const h=harness((url,options)=>{
    if(url.endsWith('/media'))return json({id:'100'});
    if(url.includes('fields=status_code')){reads++;return json({status_code:status});}
    if(url.endsWith('/media_publish')){published++;return json({id:'200'});}
    throw Error('unexpected route');
  });
  const i=input('instagram');await h.step(i);await h.step(i);
  await h.step(i);assert.equal(reads,0);assert.equal(published,0);
  h.advance(60000);assert.equal((await h.step(i)).status,'processing');assert.equal(reads,1);
  status='FINISHED';h.advance(60000);await h.step(i);
  assert.equal((await h.step(i)).postId,'200');assert.equal(published,1);
});
test('Instagram publication with lost response is reconciled by container status without republishing',async()=>{
  let published=0;const h=harness((url)=>{
    if(url.endsWith('/media'))return json({id:'100'});
    if(url.endsWith('/media_publish')){published++;throw Error('lost response');}
    return json({status_code:published?'PUBLISHED':'FINISHED'});
  });
  const i=input('instagram');await h.step(i);await h.step(i);h.advance(60000);await h.step(i);
  assert.equal((await h.step(i)).status,'uncertain');
  assert.equal((await h.step(i)).success,true);assert.equal(published,1);
});
test('Facebook Reels are not marked published until its publishing phase completes',async()=>{
  let phase='ready',finished=0;
  const h=harness((url,options)=>{
    if(url.endsWith('/video_reels')) {
      if(options.body.get('upload_phase')==='start')return json({video_id:'100',upload_url:'https://rupload.facebook.com/video-upload/v25.0/100'});
      assert.equal(options.body.get('video_state'),'PUBLISHED');finished++;return json({success:true});
    }
    if(url.includes('rupload.facebook.com'))return json({success:true});
    return json({status:{video_status:phase,publishing_phase:{status:phase==='published'?'complete':'not_started'}}});
  });
  const i=input();await h.step(i);await h.step(i);await h.step(i);h.advance(15000);await h.step(i);
  assert.equal((await h.step(i)).success,false);assert.equal(finished,1);
  h.advance(15000);phase='published';assert.equal((await h.step(i)).success,true);
});
test('Facebook hosted upload is finalized before processing starts, and completed spelling confirms the same video',async()=>{
  let starts=0,uploads=0,finishes=0,confirmed=false;
  const h=harness((url,options)=>{
    if(url.endsWith('/video_reels')){
      if(options.body.get('upload_phase')==='start'){starts++;return json({video_id:'100',upload_url:'https://rupload.facebook.com/video-upload/v25.0/100'});}
      assert.equal(options.body.get('video_id'),'100');finishes++;return json({success:true});
    }
    if(url.includes('rupload.facebook.com')){uploads++;return json({success:true});}
    return json({status:{video_status:confirmed?'ready':'upload_complete',uploading_phase:{status:'completed'},
      processing_phase:{status:confirmed?'completed':'not_started'},publishing_phase:{status:confirmed?'completed':'not_started',publish_status:confirmed?'published':'draft'}}});
  });
  const i=input();await h.step(i);await h.step(i);await h.step(i);h.advance(15000);
  await h.step(i);assert.equal(h.store.jobs[0].phase,'fb_finish');
  await h.step(i);assert.equal(finishes,1);h.advance(15000);
  assert.equal((await h.step(i)).status,'processing');
  confirmed=true;h.advance(15000);assert.equal((await h.step(i)).postId,'100');
  await h.step(i);assert.deepEqual({starts,uploads,finishes},{starts:1,uploads:1,finishes:1});
});

test('Facebook continues observing a completed upload beyond five polls without starting another upload or repeating finish',async()=>{
  let finishes=0;
  const h=harness((url,options)=>{
    if(url.endsWith('/video_reels')){
      if(options.body.get('upload_phase')==='start')return json({video_id:'100',upload_url:'https://rupload.facebook.com/video-upload/v25.0/100'});
      finishes++;return json({success:true});
    }
    if(url.includes('rupload.facebook.com'))return json({success:true});
    return json({status:{video_status:'processing',uploading_phase:{status:'complete'},processing_phase:{status:'in_progress'},publishing_phase:{status:'in_progress'}}});
  });
  const i=input();await h.step(i);await h.step(i);await h.step(i);h.advance(15000);await h.step(i);await h.step(i);
  for(let p=0;p<6;p++){h.advance(15000);assert.equal((await h.step(i)).status,'processing');}
  assert.equal(finishes,1);assert.equal(h.store.jobs[0].provider_state.polls,6);
});

test('HTTP 200 with success false cannot count as an accepted Facebook upload',async()=>{
  const h=harness(url=>url.endsWith('/video_reels')?json({video_id:'100',upload_url:'https://rupload.facebook.com/video-upload/v25.0/100'}):json({success:false}));
  const i=input();await h.step(i);await h.step(i);assert.equal((await h.step(i)).status,'uncertain');
});
test('provider-supplied upload addresses cannot receive tokens outside exact trusted origins and paths',()=>{
  for(const value of ['https://evil.example/upload/youtube/v3/videos?upload_id=x','https://www.googleapis.com.evil.example/upload/youtube/v3/videos?upload_id=x',
    'https://user@www.googleapis.com/upload/youtube/v3/videos?upload_id=x','https://www.googleapis.com/other?upload_id=x'])assert.throws(()=>googleUploadURL(value));
  assert.throws(()=>facebookUploadURL('https://evil.example/video-upload/v25.0/100','100'));
  assert.throws(()=>facebookUploadURL('https://rupload.facebook.com/video-upload/v25.0/101','100'));
});
test('YouTube refresh persists replacement tokens and never returns credentials to the browser',async()=>{
  const h=harness((url,options)=>{
    assert.equal(url,'https://oauth2.googleapis.com/token');assert.equal(options.body.get('grant_type'),'refresh_token');
    return json({access_token:'replacement-access',refresh_token:'replacement-refresh',expires_in:3600});
  });
  h.store.accountData.token_expires_at='2020-01-01T00:00:00Z';
  const account=await liveAccount(h.store,h.rt,owner,'youtube');
  assert.equal(account.access_token,'replacement-access');assert.equal(h.store.updates[0].refresh_token,'replacement-refresh');
  const result=await h.step(input('youtube'));assert.equal(JSON.stringify(result).includes('replacement-'),false);
});
test('expired Google consent fails without exposing its response or attempting a media upload',async()=>{
  const h=harness(()=>json({error:'invalid_grant',error_description:'private-provider-detail'},400));
  h.store.accountData.token_expires_at='2020-01-01T00:00:00Z';
  const result=await h.step(input('youtube'));assert.equal(result.code,'reconnect_required');
  assert.equal(JSON.stringify(result).includes('private-'),false);assert.equal(h.store.updates.length,0);
});
test('a different YouTube channel fails before any upload',async()=>{
  const h=harness(()=>{throw Error('no write');});h.store.accountData.page_id='different';
  assert.equal((await h.step(input('youtube'))).code,'account_changed');
  assert.equal(h.calls.some(c=>c.url.includes('/upload/')),false);
});
test('YouTube resumes an ambiguous final chunk by probing the same upload session, preserving actual visibility',async()=>{
  let chunks=0,finished=false;const session='https://www.googleapis.com/upload/youtube/v3/videos?upload_id=fake-session';
  const h=harness((url,options)=>{
    if(url.includes('uploadType=resumable'))return new Response(null,{headers:{location:session}});
    if(url===session) {
      if(options.headers['Content-Range']==='bytes */2')return finished?json({id:'video-id',status:{privacyStatus:'private'}},201):new Response(null,{status:308});
      chunks++;finished=true;throw Error('lost final response');
    }
    if(url.includes('/videos?'))return json({items:[{id:'video-id',status:{uploadStatus:'processed',privacyStatus:'private'},processingDetails:{processingStatus:'succeeded'}}]});
    throw Error('unexpected route');
  });
  const i=input('youtube');await h.step(i);await h.step(i);
  assert.equal((await h.step(i)).status,'uncertain');
  assert.equal((await h.step(i)).status,'processing');assert.equal(chunks,1);
  h.advance(10000);const result=await h.step(i);
  assert.equal(result.success,true);assert.equal(result.visibility,'private');
  assert.equal(result.warning,'youtube_visibility_changed');assert.equal(chunks,1);
});
test('bounded media reads cancel oversized streams before buffering the complete file',async()=>{
  let cancelled=false;const stream=new ReadableStream({start(controller){controller.enqueue(new Uint8Array(5));},cancel(){cancelled=true;}});
  await assert.rejects(boundedBody(new Response(stream),4),PublicationFault);assert.equal(cancelled,true);
});
test('an explicit cancellation before publishing prevents subsequent provider writes',async()=>{
  let writes=0;const h=harness(()=>{writes++;return json({id:'photo1'});});
  await h.step(imageInput());assert.equal((await h.step({...imageInput(),action:'cancel'})).status,'cancelled');
  await h.step(imageInput());assert.equal(writes,0);
});

import { PublicationFault, receipt, requirePublicationPlatform, type JobPatch, type PublicationContext, type PublicationRuntime, type PublicationStore } from './publication-types.ts';
import { normalizePublication, mediaInfo } from './publication-media.ts';
import { liveAccount, verifyDestination } from './publication-accounts.ts';
import { metaPublished, stepMeta } from './publication-meta.ts';
import { reconcileYouTube, stepYouTube } from './publication-youtube.ts';
import {instagramQuota} from './publication-limits.ts';
import {storageConfig} from './storage-config.ts';

export async function publicationStep(raw: Record<string,unknown>,store: PublicationStore,rt: PublicationRuntime) {
  const userId=String(raw.userId||''),base=rt.env('SUPABASE_URL')||'';
  if(!/^[0-9a-f-]{36}$/i.test(userId))throw new PublicationFault('invalid_request');
  const input=normalizePublication(raw,userId,base,storageConfig(rt.env).mediaOrigin);
  requirePublicationPlatform(input.platform,rt);
  const bytes=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(JSON.stringify(input)));
  const hash=Array.from(new Uint8Array(bytes)).map(b=>b.toString(16).padStart(2,'0')).join('');
  const existing=await store.getOrCreate(userId,input,hash);
  if(existing.payload_hash!==hash)throw new PublicationFault('request_conflict');
  if(existing.status==='published'||existing.status==='cancelled')return receipt(existing);
  const lease=crypto.randomUUID(),job=await store.claim(existing.id,userId,lease);
  if(!job)return {...receipt(existing),status:'processing',success:false,retryAfterMs:2000};
  let attemptedWrite=false;
  const ctx: PublicationContext={job,account:undefined as unknown as PublicationContext['account'],rt,
    async save(patch: JobPatch){ctx.job=await store.save(job.id,lease,patch);},
    async write<T>(action: string,operation:()=>Promise<T>,result:(value:T)=>JobPatch) {
      if(['ig_publish','fb_finish','fb_photo','fb_feed','yt_session'].includes(action)){
        const quota=input.platform==='instagram'?await instagramQuota(ctx.account,rt):{limit:input.platform==='youtube'?100:30,usage:0};
        const slot=await store.reserveQuota(job.id,userId,input.platform,ctx.job.provider_state.destination!,quota.limit,quota.usage);
        if(!slot.allowed){await ctx.save({status:'processing',error_code:'quota_wait',retryable:true,
          provider_state:{...ctx.job.provider_state,nextCheckAt:slot.retryAt||new Date(rt.now()+3600000).toISOString()}});return;}
      }
      await ctx.save({pending_action:action});
      attemptedWrite=true;
      const value=await operation();
      await ctx.save({...result(value),pending_action:null,error_code:null,retryable:false});
    },
  };
  try {
    if(raw.action==='cancel') {
      const uncertain=!!ctx.job.pending_action||['yt_verify','fb_confirm'].includes(ctx.job.phase);
      await ctx.save({status:uncertain?'uncertain':'cancelled',error_code:uncertain?'confirmation_required':'cancelled'});
      return receipt(ctx.job);
    }
    if(ctx.job.status==='failed') {
      if(raw.retry!==true||!ctx.job.retryable)return receipt(ctx.job);
      await ctx.save({status:'processing',error_code:null});
    }
    if(ctx.job.status==='uncertain'&&ctx.job.error_code==='processing_timeout'&&!ctx.job.pending_action&&raw.retry===true) {
      await ctx.save({status:'processing',error_code:null,provider_state:{...ctx.job.provider_state,polls:0,nextCheckAt:undefined}});
    }
    if(Date.parse(ctx.job.provider_state.nextCheckAt||'')>rt.now())return receipt(ctx.job);
    ctx.account=await liveAccount(store,rt,userId,input.platform);
    const destination=input.platform==='instagram'?ctx.account.instagram_account_id:ctx.account.page_id;
    if(ctx.job.provider_state.destination&&ctx.job.provider_state.destination!==destination)throw new PublicationFault('account_changed');
    if(ctx.job.pending_action) {
      if(input.platform==='youtube'&&ctx.job.pending_action==='yt_chunk'&&ctx.job.provider_state.uploadUrl) {
        await reconcileYouTube(ctx);return receipt(ctx.job);
      }
      if(['ig_publish','fb_finish'].includes(ctx.job.pending_action)&&await metaPublished(ctx)) {
        await ctx.save({status:'published',phase:'complete',pending_action:null,error_code:null,
          external_id:ctx.job.provider_state.videoId||ctx.job.external_id});
      } else await ctx.save({status:'uncertain',error_code:'confirmation_required',retryable:false});
      return receipt(ctx.job);
    }
    if(ctx.job.status==='uncertain') {
      if(input.platform!=='youtube'&&await metaPublished(ctx))await ctx.save({status:'published',phase:'complete',error_code:null,
        external_id:ctx.job.provider_state.videoId||ctx.job.external_id});
      return receipt(ctx.job);
    }
    if(ctx.job.phase==='new') {
      const identity=await verifyDestination(ctx.account,rt);
      const infos=await Promise.all(input.mediaUrls.map(url=>mediaInfo(url,input,rt)));
      await ctx.save({phase:input.platform==='youtube'?'yt_start':'meta_start',provider_state:{destination:identity.id,...infos[0]}});
      return receipt(ctx.job);
    }
    if(input.platform==='youtube')await stepYouTube(ctx);else await stepMeta(ctx);
  } catch(error) {
    const fault=error instanceof PublicationFault?error:new PublicationFault('provider_unavailable',!!ctx.job.pending_action,true);
    const uncertain=fault.uncertain||!!ctx.job.pending_action&&!attemptedWrite;
    const status=uncertain?'uncertain':fault.retryable&&!ctx.job.pending_action&&fault.code==='provider_unavailable'?'processing':'failed';
    if(!uncertain&&input.platform!=='youtube')await store.releaseQuota(job.id);
    await ctx.save({status,error_code:fault.code,retryable:fault.retryable,
      ...(uncertain?{}:{pending_action:null})});
  } finally {await store.release(job.id,lease);}
  return receipt(ctx.job);
}

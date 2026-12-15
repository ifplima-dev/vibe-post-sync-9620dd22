import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.86.1';
import { PublicationFault, type Account, type JobPatch, type Platform, type PublicationInput,
  type PublicationJob, type PublicationStore } from './publication-types.ts';

export function makePublicationStore(): PublicationStore {
  const client = createClient(Deno.env.get('SUPABASE_URL')!,Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!);
  return {
    async reserveQuota(jobId,userId,platform,destination,limit,usage){
      const {data,error}=await client.rpc('reserve_publication_quota',{p_job:jobId,p_user:userId,p_platform:platform,
        p_destination:destination,p_limit:limit,p_usage:usage});
      if(error||!data)throw new PublicationFault('database_unavailable');
      return data as {allowed:boolean;retryAt?:string};
    },
    async releaseQuota(jobId){
      const {error}=await client.from('publication_quota_slots').delete().eq('job_id',jobId);
      if(error)throw new PublicationFault('database_unavailable');
    },
    async getOrCreate(userId: string,input: PublicationInput,hash: string) {
      const {error:insertError}=await client.from('publication_jobs').upsert({user_id:userId,
        platform:input.platform,request_key:input.requestId,payload_hash:hash,request_payload:input},
        {onConflict:'user_id,platform,request_key',ignoreDuplicates:true});
      if(insertError)throw new PublicationFault('database_unavailable');
      const {data,error}=await client.from('publication_jobs').select('*').eq('user_id',userId)
        .eq('platform',input.platform).eq('request_key',input.requestId).single();
      if(error||!data)throw new PublicationFault('database_unavailable');
      return data as PublicationJob;
    },
    async claim(id: string,userId: string,lease: string) {
      const {data,error}=await client.rpc('claim_publication_job',{p_id:id,p_user_id:userId,p_lease:lease});
      if(error)throw new PublicationFault('database_unavailable');
      return (data?.[0] as PublicationJob)||null;
    },
    async save(id: string,lease: string,patch: JobPatch) {
      const {data,error}=await client.from('publication_jobs').update({...patch,updated_at:new Date().toISOString()})
        .eq('id',id).eq('lease_owner',lease).gt('lease_until',new Date().toISOString()).select('*').single();
      if(error||!data)throw new PublicationFault('database_unavailable',true);
      return data as PublicationJob;
    },
    async release(id: string,lease: string) {
      const {error}=await client.from('publication_jobs').update({lease_owner:null,lease_until:null})
        .eq('id',id).eq('lease_owner',lease);
      if(error)throw new PublicationFault('database_unavailable');
    },
    async account(userId: string,platform: Platform) {
      const {data,error}=await client.from('connected_accounts').select('*').eq('user_id',userId).eq('platform',platform).single();
      if(error||!data)throw new PublicationFault('account_missing');
      return data as Account;
    },
    async updateAccount(id: string,userId: string,patch: Partial<Account>) {
      const {data,error}=await client.from('connected_accounts').update(patch).eq('id',id).eq('user_id',userId).select('id').single();
      if(error||!data)throw new PublicationFault('database_unavailable');
    },
  };
}

import {secureHandler,jsonResponse} from '../_shared/security.ts';
import {META_GRAPH_VERSION} from '../_shared/meta-api.ts';
import {createClient} from 'https://esm.sh/@supabase/supabase-js@2.86.1';
import {jsonBody,providerFetch,providerFailure} from '../_shared/publication-http.ts';
import {PublicationFault,publicationRuntime} from '../_shared/publication-types.ts';

type MetaComment={id?:string;text?:string;message?:string;username?:string;timestamp?:string;created_time?:string;
  from?:{id?:string;name?:string};like_count?:number;replies?:{data?:MetaComment[]};comments?:{data?:MetaComment[]}};
const text=(value:unknown,max=10000)=>typeof value==='string'?value.slice(0,max):'';

// Publication release must never enable replies, hiding or deletion. This endpoint only reads.
Deno.serve(secureHandler(async req=>{
  const {action,userId,platform,postId}=await req.json();
  if(action!=='fetch')return jsonResponse({error:'Respostas e moderação de comentários continuam desativadas.'},403);
  if(!['facebook','instagram'].includes(platform)||typeof postId!=='string'||!/^\d+(?:_\d+)?$/.test(postId))
    return jsonResponse({error:'Publicação inválida.'},400);
  try{
    const client=createClient(Deno.env.get('SUPABASE_URL')!,Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!);
    const {data:owned,error:ownerError}=await client.from('publication_jobs').select('id').eq('user_id',userId)
      .eq('platform',platform).eq('external_id',postId).eq('status','published').limit(1);
    if(ownerError)throw new PublicationFault('database_unavailable');
    if(!owned?.length)return jsonResponse({error:'Publicação fora do histórico deste usuário.'},403);
    const {data:account,error:accountError}=await client.from('connected_accounts').select('access_token,is_connected')
      .eq('user_id',userId).eq('platform',platform).single();
    if(accountError||!account?.is_connected||!account.access_token)throw new PublicationFault('account_missing');
    const fields=platform==='instagram'?'id,text,timestamp,username,like_count,replies{id,text,timestamp,username}':
      'id,message,created_time,from,like_count,comments{id,message,created_time,from}';
    const response=await providerFetch(publicationRuntime,`https://graph.facebook.com/${META_GRAPH_VERSION}/${postId}/comments?${new URLSearchParams({fields,limit:'100'})}`,
      {method:'GET',headers:{Authorization:`Bearer ${account.access_token}`}});
    const data=await jsonBody(response);
    if(!response.ok||data.error)throw providerFailure(response.status,(data.error as {code?:number})?.code);
    if(!Array.isArray(data.data))throw new PublicationFault('invalid_provider_response');
    const normalize=(item:MetaComment)=>({id:text(item.id,150),text:text(item.text||item.message),authorName:text(item.username||item.from?.name,200),
      createdAt:text(item.timestamp||item.created_time,100)});
    const comments=(data.data as MetaComment[]).slice(0,100).map(item=>({...normalize(item),authorId:platform==='facebook'?text(item.from?.id,150):null,
      likeCount:Number.isSafeInteger(item.like_count)?item.like_count:0,replies:(item.replies?.data||item.comments?.data||[]).slice(0,100).map(normalize)}));
    return jsonResponse({success:true,comments});
  }catch(error){const fault=error instanceof PublicationFault?error:new PublicationFault('provider_unavailable');
    return jsonResponse({success:false,code:fault.code,error:fault.message},400);}
}));

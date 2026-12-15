import {META_GRAPH_VERSION} from './meta-api.ts';
import {PublicationFault,type Account,type PublicationRuntime} from './publication-types.ts';
import {jsonBody,providerFetch,providerFailure} from './publication-http.ts';

export async function instagramQuota(account:Account,rt:PublicationRuntime){
  const id=account.instagram_account_id;
  if(!id||!/^\d+$/.test(id))throw new PublicationFault('account_missing');
  const response=await providerFetch(rt,`https://graph.facebook.com/${META_GRAPH_VERSION}/${id}/content_publishing_limit?fields=quota_usage,config`,
    {headers:{Authorization:`Bearer ${account.access_token}`}});
  const data=await jsonBody(response);
  if(!response.ok||data.error)throw providerFailure(response.status,(data.error as {code?:number})?.code);
  const rows=data.data as Array<{quota_usage?:number;config?:{quota_total?:number;quota_duration?:number}}>;
  const row=rows?.[0],limit=row?.config?.quota_total,usage=row?.quota_usage;
  if(!Number.isSafeInteger(limit)||Number(limit)<1||Number(limit)>1000||!Number.isSafeInteger(usage)||Number(usage)<0)
    throw new PublicationFault('invalid_provider_response');
  return {limit:Number(limit),usage:Number(usage),remaining:Math.max(0,Number(limit)-Number(usage)),windowSeconds:row?.config?.quota_duration||86400};
}

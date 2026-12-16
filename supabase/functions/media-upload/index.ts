import {secureHandler} from '../_shared/security.ts';
import {storageConfig} from '../_shared/storage-config.ts';
import {signR2Object} from '../_shared/r2-signing.ts';
import {createClient} from 'https://esm.sh/@supabase/supabase-js@2.86.1';

// Authorizes bytes only; this endpoint never creates a post or calls a social API.
Deno.serve(secureHandler(async req=>{
  try{
    const body=await req.json(),env=(name:string)=>Deno.env.get(name),config=storageConfig(env);
    if(config.provider!=='r2')return Response.json({success:false,error:'Armazenamento de arquivos maiores ainda não ativado.'},{status:409});
    const owner=env('SOCIALHUB_PUBLISH_OWNER_ID');
    if(!owner||body.userId!==owner)return Response.json({success:false,error:'Envio restrito ao proprietário.'},{status:403});
    const client=createClient(env('SUPABASE_URL')!,env('SUPABASE_SERVICE_ROLE_KEY')!);
    if(typeof body.id!=='string'||!/^[a-f0-9-]{36}$/.test(body.id))throw Error();
    const signing={accountId:env('SOCIALHUB_R2_ACCOUNT_ID')||'',bucket:env('SOCIALHUB_R2_BUCKET')||'',
      accessKeyId:env('SOCIALHUB_R2_ACCESS_KEY_ID')||'',secretAccessKey:env('SOCIALHUB_R2_SECRET_ACCESS_KEY')||''};
    let row:{id:string;object_key:string;byte_size:number;content_type:string;file_name:string}|undefined;
    if(body.action==='authorize'){
      if(typeof body.name!=='string'||body.name.length>255||!Number.isSafeInteger(body.size)||body.size<1||body.size>config.maxFileBytes||
        typeof body.contentType!=='string'||!/^video\/[a-zA-Z0-9.+-]+$/.test(body.contentType))throw Error();
      const extension=(body.name.includes('.')?body.name.split('.').pop():'mp4').toLowerCase().replace(/[^a-z0-9]/g,'').slice(0,8)||'mp4';
      const {data,error}=await client.rpc('reserve_r2_upload',{p_owner:owner,p_id:body.id,p_name:body.name,p_type:body.contentType,p_size:body.size,p_extension:extension});
      if(error||!data?.[0])return Response.json({success:false,error:'Não foi possível reservar espaço. Confira a capacidade e tente novamente com o mesmo arquivo.'},{status:409});
      row=data[0];
    }else if(body.action==='confirm'){
      const {data,error}=await client.from('r2_uploads').select('id,object_key,byte_size,content_type,file_name').eq('id',body.id).eq('user_id',owner).single();
      if(error||!data)throw Error();row=data;
    }else return Response.json({success:false,error:'Ação inválida.'},{status:400});
    if(!row)throw Error();
    const head=await signR2Object({...signing,key:row.object_key,method:'HEAD'});
    const existing=await fetch(head.url,{method:'HEAD',redirect:'manual',signal:AbortSignal.timeout(18000)});
    const publicUrl=config.mediaOrigin+'/media/'+row.object_key.slice('videos/'.length);
    if(existing.ok){
      if(Number(existing.headers.get('content-length'))!==Number(row.byte_size)||
        existing.headers.get('content-type')?.split(';')[0]!==row.content_type)throw Error();
      const {error}=await client.from('r2_uploads').update({uploaded_at:new Date().toISOString()}).eq('id',row.id).eq('user_id',owner);
      if(error)throw Error();
      return Response.json({success:true,complete:true,publicUrl});
    }
    if(existing.status!==404||body.action==='confirm')throw Error();
    const signed=await signR2Object({...signing,key:row.object_key,method:'PUT',size:Number(row.byte_size),contentType:row.content_type});
    return Response.json({success:true,complete:false,publicUrl,uploadUrl:signed.url,headers:signed.headers});
  }catch{return Response.json({success:false,error:'Não foi possível confirmar o arquivo original. Tente novamente com o mesmo vídeo.'},{status:503});}
}));

// AWS Signature V4, path-style R2, scoped to one object and a short expiry.
// No credentials or signed URLs may be logged or persisted in client settings.
const encode=(s:string)=>encodeURIComponent(s).replace(/[!'()*]/g,c=>'%'+c.charCodeAt(0).toString(16).toUpperCase());
const bytes=(s:string)=>new TextEncoder().encode(s);
const hex=(v:ArrayBuffer)=>Array.from(new Uint8Array(v)).map(b=>b.toString(16).padStart(2,'0')).join('');
async function hmac(key:Uint8Array,value:string){
  const k=await crypto.subtle.importKey('raw',key as BufferSource,{name:'HMAC',hash:'SHA-256'},false,['sign']);
  return new Uint8Array(await crypto.subtle.sign('HMAC',k,bytes(value)));
}
export async function signR2Object(options:{accountId:string;bucket:string;key:string;accessKeyId:string;secretAccessKey:string;
  method:'PUT'|'HEAD';size?:number;contentType?:string;now?:Date;expires?:number}){
  const {accountId,bucket,key,accessKeyId,secretAccessKey,method}=options;
  if(!/^[a-f0-9]{32}$/.test(accountId)||!/^socialhub-[a-z0-9-]+$/.test(bucket)||!/^videos\/[a-f0-9-]{36}\/[a-f0-9-]{36}\.[a-z0-9]{1,8}$/.test(key)||!accessKeyId||!secretAccessKey)throw Error('Invalid storage configuration');
  const expires=options.expires??600;
  if(!Number.isInteger(expires)||expires<1||expires>900)throw Error('Invalid expiry');
  const host=`${accountId}.r2.cloudflarestorage.com`,path='/'+[bucket,...key.split('/')].map(encode).join('/');
  const date=(options.now??new Date()).toISOString().replace(/[:-]|\.\d{3}/g,''),day=date.slice(0,8);
  const scope=`${day}/auto/s3/aws4_request`;
  const headers:Record<string,string>={host};
  if(method==='PUT'){
    if(!Number.isSafeInteger(options.size)||options.size!<=0||!/^video\/[a-zA-Z0-9.+-]+$/.test(options.contentType||''))throw Error('Invalid upload');
    headers['content-length']=String(options.size);headers['content-type']=options.contentType!;
  }
  const names=Object.keys(headers).sort(),signedHeaders=names.join(';');
  const params:Record<string,string>={'X-Amz-Algorithm':'AWS4-HMAC-SHA256','X-Amz-Credential':`${accessKeyId}/${scope}`,
    'X-Amz-Date':date,'X-Amz-Expires':String(expires),'X-Amz-SignedHeaders':signedHeaders};
  const query=Object.keys(params).sort().map(k=>encode(k)+'='+encode(params[k])).join('&');
  const canonical=[method,path,query,names.map(k=>k+':'+headers[k]+'\n').join(''),signedHeaders,'UNSIGNED-PAYLOAD'].join('\n');
  const digest=hex(await crypto.subtle.digest('SHA-256',bytes(canonical)));
  let signingKey=await hmac(bytes('AWS4'+secretAccessKey),day);
  for(const step of ['auto','s3','aws4_request'])signingKey=await hmac(signingKey,step);
  const signature=hex((await hmac(signingKey,`AWS4-HMAC-SHA256\n${date}\n${scope}\n${digest}`)).buffer as ArrayBuffer);
  return {url:`https://${host}${path}?${query}&X-Amz-Signature=${signature}`,
    headers:method==='PUT'?{'Content-Type':options.contentType!}:{}};
}

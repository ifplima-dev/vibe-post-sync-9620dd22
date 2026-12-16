// Private bucket, opaque per-owner media keys, read-only streaming gateway.
// Uploads go directly to R2 via a short-lived, size-bound S3 signature.
export async function serveMedia(request,bucket){
  const url=new URL(request.url);
  if(!['GET','HEAD'].includes(request.method))return new Response(null,{status:405,headers:{Allow:'GET, HEAD'}});
  if(url.pathname==='/robots.txt')return new Response(request.method==='HEAD'?null:'User-agent: *\nAllow: /media/\n',{headers:{'Content-Type':'text/plain'}});
  const match=/^\/media\/([a-f0-9-]{36}\/[a-f0-9-]{36}\.[a-z0-9]{1,8})$/.exec(url.pathname);
  if(!match||url.search)return new Response(null,{status:404});
  const key='videos/'+match[1],range=request.headers.get('range');
  let object,selected;
  if(request.method==='HEAD'||range){
    object=await bucket.head(key);
    if(!object)return new Response(null,{status:404});
    if(range&&request.method==='GET'){
      const parsed=/^bytes=(\d*)-(\d*)$/.exec(range),size=object.size;
      if(!parsed||!parsed[1]&&!parsed[2])return new Response(null,{status:416,headers:{'Content-Range':`bytes */${size}`}});
      const offset=parsed[1]?Number(parsed[1]):Math.max(0,size-Number(parsed[2]));
      const end=parsed[1]&&parsed[2]?Math.min(Number(parsed[2]),size-1):size-1;
      if(!Number.isSafeInteger(offset)||!Number.isSafeInteger(end)||offset<0||offset>=size||end<offset)return new Response(null,{status:416,headers:{'Content-Range':`bytes */${size}`}});
      selected={offset,length:end-offset+1};
    }
  }
  if(request.method==='GET')object=await bucket.get(key,selected?{range:selected}:undefined);
  if(!object)return new Response(null,{status:404});
  if(object.size>200*1024*1024||!object.httpMetadata?.contentType?.startsWith('video/'))return new Response(null,{status:415});
  const headers=new Headers({'Content-Type':object.httpMetadata.contentType,'Content-Length':String(selected?.length??object.size),
    'Accept-Ranges':'bytes','ETag':object.httpEtag,'Cache-Control':'public, max-age=3600','X-Content-Type-Options':'nosniff'});
  if(selected)headers.set('Content-Range',`bytes ${selected.offset}-${selected.offset+selected.length-1}/${object.size}`);
  return new Response(request.method==='HEAD'?null:object.body,{status:selected?206:200,headers});
}
export default {async fetch(request,env){
  try{return await serveMedia(request,env.MEDIA);}
  catch{console.error(JSON.stringify({event:'media_read_failed'}));return new Response(null,{status:503});}
}};

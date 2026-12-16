type Runtime = {
  env: (name: string) => string | undefined;
  fetch: typeof fetch;
};
type Options = { internal?: boolean; publish?: boolean; scheduler?: boolean };
export const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};
const runtime: Runtime = { env: (name) => Deno.env.get(name), fetch: (...args) => fetch(...args) };
export const jsonResponse = (body: unknown, status = 200) => new Response(JSON.stringify(body), {
  status, headers: { 'Content-Type': 'application/json' },
});

/** verify_jwt=false is intentional: Auth /user validates user tokens server-side.
 * Never authorize using a decoded (unverified) JWT or a client-supplied userId.
 */
export function secureHandler(
  handler: (req: Request) => Promise<Response>, options: Options = {}, rt: Runtime = runtime,
) {
  return async (req: Request): Promise<Response> => {
    const origin = req.headers.get('origin');
    const allowed = (rt.env('SOCIALHUB_APP_ORIGINS') ?? '').split(',').map(s => s.trim());
    const finish = (response: Response) => {
      const headers = new Headers(response.headers);
      headers.delete('Access-Control-Allow-Origin');
      if (origin && allowed.includes(origin)) headers.set('Access-Control-Allow-Origin', origin);
      headers.set('Vary', 'Origin');
      headers.set('Access-Control-Allow-Headers', 'authorization, x-client-info, apikey, content-type');
      headers.set('Access-Control-Allow-Methods', 'POST, OPTIONS');
      headers.set('Cache-Control', 'no-store');
      return new Response(response.body, { status: response.status, headers });
    };
    const fail = (error: string, status: number) => finish(jsonResponse({ error }, status));
    if (req.method === 'OPTIONS') return finish(new Response(null, { status: 204 }));
    if (req.method !== 'POST') return fail('Método não permitido.', 405);
    const token = /^Bearer (\S+)$/i.exec(req.headers.get('authorization') ?? '')?.[1];
    if (!token) return fail('Autenticação obrigatória.', 401);
    try {
      const serviceKey = rt.env('SUPABASE_SERVICE_ROLE_KEY');
      const internal = !!options.internal && !!serviceKey && token === serviceKey;
      let authenticatedId: string | undefined;
      if (options.scheduler) {
        const cronSecret = rt.env('SOCIALHUB_CRON_SECRET');
        const expectedHash=rt.env('SOCIALHUB_CRON_SECRET_SHA256');
        let valid=!!cronSecret&&cronSecret.length>=32&&token===cronSecret;
        if(!valid&&expectedHash&&/^[a-f0-9]{64}$/.test(expectedHash)&&token.length>=32&&token.length<=256){
          const bytes=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(token));
          const actual=Array.from(new Uint8Array(bytes)).map(value=>value.toString(16).padStart(2,'0')).join('');
          let different=0;for(let i=0;i<64;i++)different|=actual.charCodeAt(i)^expectedHash.charCodeAt(i);
          valid=different===0;
        }
        if(!valid)return fail('Acesso restrito ao cron.',403);
      } else if (!internal) {
        const base = rt.env('SUPABASE_URL');
        const key = rt.env('SUPABASE_ANON_KEY') ?? rt.env('SUPABASE_PUBLISHABLE_KEY');
        if (!base || !key) return fail('Auth do ambiente não configurado.', 503);
        const response = await rt.fetch(`${base}/auth/v1/user`, {
          headers: { Authorization: `Bearer ${token}`, apikey: key },
        });
        if (!response.ok) return fail('Sessão inválida ou expirada.', 401);
        const user = await response.json();
        if (!user.id || typeof user.id !== 'string') return fail('Sessão inválida.', 401);
        authenticatedId = user.id;
      }
      let body: Record<string, unknown>;
      try {
        const raw = await req.text();
        if (raw.length > 65536) return fail('Requisição muito grande.', 413);
        body = JSON.parse(raw);
        if (!body || typeof body !== 'object' || Array.isArray(body)) throw new Error();
      } catch { return fail('JSON inválido.', 400); }
      if (authenticatedId) {
        if (body.userId !== undefined && body.userId !== authenticatedId) return fail('Proprietário inválido.', 403);
        body.userId = authenticatedId;
      }
      if (internal && (typeof body.userId !== 'string' || !body.userId)) return fail('Proprietário obrigatório.', 400);
      // Also block comment replies/deletes/hiding during migration.
      const writesComment = ['reply', 'delete', 'hide'].includes(String(body.action));
      if ((options.publish && rt.env('SOCIALHUB_ALLOW_REAL_PUBLISH') !== 'true') ||
          (writesComment && rt.env('SOCIALHUB_ALLOW_COMMENT_WRITES') !== 'true')) {
        return fail('Publicação real e ações sociais de escrita bloqueadas na homologação.', 403);
      }
      const publishOwner=rt.env('SOCIALHUB_PUBLISH_OWNER_ID');
      if(options.publish&&!options.scheduler&&publishOwner&&body.userId!==publishOwner)return fail('Publicação restrita ao proprietário deste SocialHub.',403);
      if (options.publish && !options.scheduler && body.videoUrl) {
        try {
          validateOwnedMediaURL(body.videoUrl, String(body.userId), rt.env('SUPABASE_URL') ?? '',rt.env('SOCIALHUB_STORAGE_PROVIDER')==='r2'?rt.env('SOCIALHUB_MEDIA_ORIGIN'):'');
          if (body.mediaUrls !== undefined && body.mediaUrls !== null) {
            if (!Array.isArray(body.mediaUrls)) return fail('Lista de mídias inválida.', 400);
            for (const url of body.mediaUrls) validateOwnedMediaURL(url, String(body.userId), rt.env('SUPABASE_URL') ?? '',rt.env('SOCIALHUB_STORAGE_PROVIDER')==='r2'?rt.env('SOCIALHUB_MEDIA_ORIGIN'):'');
          }
        } catch { return fail('Mídia fora do storage autorizado deste usuário.', 400); }
      }
      return finish(await handler(new Request(req.url, {
        method: 'POST', headers: req.headers, body: JSON.stringify(body),
      })));
    } catch {
      // Provider responses, tokens and URLs must never enter this response/log.
      return fail('Não foi possível validar a requisição.', 503);
    }
  };
}

/** Restrict server-side downloads/pull URLs to this environment and owner's bucket path. */
export function validateOwnedMediaURL(input: unknown, userId: string, base: string,mediaOrigin='') {
  if (typeof input !== 'string') throw new Error('Mídia inválida.');
  const url = new URL(input); const origin = new URL(base).origin;
  const path = decodeURIComponent(url.pathname);
  if(mediaOrigin&&url.origin===mediaOrigin&&url.protocol==='https:'&&!url.search&&!url.hash&&!url.username&&!url.password&&
    new RegExp(`^/media/${userId}/[a-f0-9-]{36}\\.[a-z0-9]{1,8}$`).test(path))return url.href;
  if (url.origin !== origin || url.username || url.password || url.hash ||
      path.split('/').some(part => part === '.' || part === '..') ||
      !['public', 'sign'].some(mode => path.startsWith(`/storage/v1/object/${mode}/videos/${userId}/`))) {
    throw new Error('Mídia não autorizada.');
  }
  return url.href;
}

export async function verifyMetaSignature(raw: ArrayBuffer, signature: string | null, secret: string | undefined) {
  if (!secret || !signature || !/^sha256=[a-f0-9]{64}$/.test(signature)) return false;
  const bytes = Uint8Array.from(signature.slice(7).match(/../g)!, h => parseInt(h, 16));
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(secret),
    { name: 'HMAC', hash: 'SHA-256' }, false, ['verify']);
  return crypto.subtle.verify('HMAC', key, bytes, raw);
}

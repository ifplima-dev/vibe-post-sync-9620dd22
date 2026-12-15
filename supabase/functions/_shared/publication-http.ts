import { PublicationFault, type PublicationRuntime } from './publication-types.ts';

export function googleUploadURL(value: unknown): string {
  if (typeof value !== 'string') throw new PublicationFault('unsafe_upload_url');
  const url = new URL(value);
  if (!['https://www.googleapis.com', 'https://youtube.googleapis.com'].includes(url.origin) ||
      url.pathname !== '/upload/youtube/v3/videos' || !url.searchParams.get('upload_id') ||
      url.username || url.password || url.hash) throw new PublicationFault('unsafe_upload_url');
  return url.href;
}
export function facebookUploadURL(value: unknown, videoId: string): string {
  if (typeof value !== 'string') throw new PublicationFault('unsafe_upload_url');
  const url = new URL(value);
  if (url.origin !== 'https://rupload.facebook.com' ||
      !new RegExp(`^/video-upload/(?:v\\d+\\.0/)?${videoId}$`).test(url.pathname) ||
      url.username || url.password || url.hash || url.search) throw new PublicationFault('unsafe_upload_url');
  return url.href;
}
export async function boundedBody(response: Response, max: number): Promise<Uint8Array> {
  const advertised = Number(response.headers.get('content-length'));
  if (advertised > max) throw new PublicationFault('unsupported_media');
  const reader = response.body?.getReader();
  if (!reader) return new Uint8Array();
  const chunks: Uint8Array[] = []; let size = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.length;
      if (size > max) { await reader.cancel(); throw new PublicationFault('unsupported_media'); }
      chunks.push(value);
    }
  } finally { reader.releaseLock(); }
  const bytes = new Uint8Array(size); let offset = 0;
  for (const chunk of chunks) { bytes.set(chunk, offset); offset += chunk.length; }
  return bytes;
}
export async function jsonBody(response: Response, mutating = false): Promise<Record<string, unknown>> {
  try {
    const value = JSON.parse(new TextDecoder().decode(await boundedBody(response, 1024 * 1024)));
    if (!value || typeof value !== 'object' || Array.isArray(value)) throw new Error();
    return value;
  } catch { throw new PublicationFault('invalid_provider_response', mutating); }
}
export async function providerFetch(rt: PublicationRuntime, url: string, init: RequestInit = {}, mutating = false) {
  try {
    return await rt.fetch(url, { ...init, redirect: 'manual', signal: AbortSignal.timeout(18_000) });
  } catch { throw new PublicationFault('provider_unavailable', mutating, !mutating); }
}
export function providerFailure(status: number, providerCode: unknown, mutating = false): PublicationFault {
  if (status === 401 || providerCode === 190 || providerCode === 'invalid_grant') return new PublicationFault('reconnect_required', false, true);
  if (status === 403 || providerCode === 10 || providerCode === 200) return new PublicationFault('permission_denied', false, true);
  if (status === 429 || [4, 17, 32, 613].includes(Number(providerCode))) return new PublicationFault('rate_limited', false, true);
  if (status >= 500) return new PublicationFault('provider_unavailable', mutating, !mutating);
  return new PublicationFault('provider_rejected');
}
export function providerId(value: unknown): string {
  if (typeof value !== 'string' || !/^[A-Za-z0-9_-]{1,150}$/.test(value)) throw new PublicationFault('invalid_provider_response', true);
  return value;
}

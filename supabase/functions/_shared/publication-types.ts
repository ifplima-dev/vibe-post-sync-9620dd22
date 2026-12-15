export type Platform = 'facebook' | 'instagram' | 'youtube';
export type JobStatus = 'processing' | 'published' | 'failed' | 'uncertain' | 'cancelled';
export type PublicationInput = {
  requestId: string; platform: Platform; videoUrl: string; mediaUrls: string[];
  mediaType: 'video' | 'image'; title: string; description: string; caption: string;
  youtubePrivacy: 'private' | 'unlisted' | 'public'; youtubeMadeForKids: boolean;
};
export type Account = {
  id: string; user_id: string; platform: string; is_connected: boolean;
  access_token: string | null; refresh_token: string | null; token_expires_at: string | null;
  page_id: string | null; instagram_account_id: string | null; platform_username: string | null;
};
export type ProviderState = {
  destination?: string; children?: string[]; containerId?: string; videoId?: string;
  uploadUrl?: string; offset?: number; size?: number; contentType?: string;
  visibility?: string; warning?: string; nextCheckAt?: string; polls?: number;
};
export type PublicationJob = {
  id: string; user_id: string; platform: Platform; request_key: string; payload_hash: string;
  request_payload: PublicationInput; status: JobStatus; phase: string; provider_state: ProviderState;
  pending_action: string | null; external_id: string | null; error_code: string | null;
  retryable: boolean; lease_owner: string | null; lease_until: string | null;
  created_at: string; updated_at: string;
};
export type JobPatch = Partial<Pick<PublicationJob, 'status' | 'phase' | 'provider_state' |
  'pending_action' | 'external_id' | 'error_code' | 'retryable'>>;
export interface PublicationStore {
  getOrCreate(userId: string, input: PublicationInput, hash: string): Promise<PublicationJob>;
  claim(id: string, userId: string, lease: string): Promise<PublicationJob | null>;
  save(id: string, lease: string, patch: JobPatch): Promise<PublicationJob>;
  release(id: string, lease: string): Promise<void>;
  account(userId: string, platform: Platform): Promise<Account>;
  updateAccount(id: string, userId: string, patch: Partial<Account>): Promise<void>;
  reserveQuota(jobId: string,userId: string,platform: Platform,destination: string,limit: number,usage: number): Promise<{allowed:boolean;retryAt?:string}>;
  releaseQuota(jobId: string): Promise<void>;
}
export type PublicationRuntime = {
  fetch: typeof fetch; env: (name: string) => string | undefined; now: () => number;
};
export interface PublicationContext {
  job: PublicationJob; account: Account; rt: PublicationRuntime;
  save(patch: JobPatch): Promise<void>;
  write<T>(action: string, operation: () => Promise<T>, result: (value: T) => JobPatch): Promise<void>;
}
export const publicationRuntime: PublicationRuntime = {
  fetch: (...args) => fetch(...args), env: name => Deno.env.get(name), now: () => Date.now(),
};

const messages: Record<string, string> = {
  invalid_request: 'Dados de publicação inválidos.', unsupported_platform: 'Esta plataforma não está disponível para publicação.',
  unsupported_media: 'Este tipo ou tamanho de mídia não é compatível com o destino.',
  account_missing: 'Conecte a conta desta plataforma antes de publicar.',
  account_changed: 'A conta conectada mudou. Confira o destino antes de criar uma nova publicação.',
  reconnect_required: 'A autorização da rede expirou ou foi revogada. Reconecte a conta.',
  permission_denied: 'A rede não concedeu a permissão necessária para esta operação.',
  rate_limited: 'A rede limitou as solicitações. Aguarde antes de tentar novamente.',
  provider_rejected: 'A rede recusou a solicitação. Confira o conteúdo e as permissões.',
  provider_unavailable: 'A rede está temporariamente indisponível. O andamento foi preservado.',
  invalid_provider_response: 'A rede retornou uma resposta que não pôde ser confirmada.',
  unsafe_upload_url: 'A rede retornou um endereço de envio não autorizado.',
  media_unavailable: 'Não foi possível acessar a mídia armazenada.',
  processing_failed: 'A rede informou que o processamento da mídia falhou.',
  processing_timeout: 'A rede ainda não concluiu o processamento. Confira o destino antes de reenviar.',
  confirmation_required: 'O resultado do envio não pôde ser confirmado. Confira a rede antes de reenviar; o aplicativo não repetirá a publicação automaticamente.',
  request_conflict: 'Este envio já foi iniciado com outros dados. Retome o envio original ou crie uma nova publicação.',
  database_unavailable: 'Não foi possível preservar o andamento. Tente consultar novamente antes de reenviar.',
  not_configured: 'As credenciais desta rede ainda não estão configuradas.',
  channel_selection_required: 'Selecione somente o canal desejado na autorização do YouTube e reconecte a conta.',
  cancelled: 'O envio foi interrompido antes da próxima etapa. Conteúdo já aceito pela rede pode precisar ser removido nela.',
  platform_not_enabled: 'A publicação nesta rede ainda não foi liberada neste ambiente.',
  quota_wait: 'Aguardando disponibilidade na cota da rede. O envio permanece na fila.',
};
export class PublicationFault extends Error {
  code: string; uncertain: boolean; retryable: boolean;
  constructor(code: string, uncertain = false, retryable = false) {
    super(messages[code] ?? messages.provider_rejected);
    this.code = messages[code] ? code : 'provider_rejected';
    this.uncertain = uncertain; this.retryable = retryable;
  }
}
export function requirePublicationPlatform(platform: Platform, rt: PublicationRuntime) {
  const enabled=(rt.env('SOCIALHUB_PUBLISH_PLATFORMS')||'').split(',').map(value=>value.trim());
  if(!enabled.includes(platform))throw new PublicationFault('platform_not_enabled');
}
export function receipt(job: PublicationJob) {
  return {
    success: job.status === 'published', jobId: job.id, requestId: job.request_key,
    platform: job.platform, status: job.status, postId: job.external_id || undefined,
    code: job.error_code || undefined, error: job.error_code ? new PublicationFault(job.error_code).message : undefined,
    retryable: job.retryable, retryAfterMs: job.status === 'processing' ? 2000 : undefined,
    nextCheckAt: job.provider_state.nextCheckAt, visibility: job.provider_state.visibility,
    warning: job.provider_state.warning,
  };
}

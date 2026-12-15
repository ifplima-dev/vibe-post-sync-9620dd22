import { FunctionsHttpError } from "@supabase/supabase-js";

export async function socialConnectionError(error: unknown): Promise<string> {
  if (error instanceof FunctionsHttpError) {
    try {
      const body = await error.context.clone().json();
      if (body.code === "oauth_not_configured") {
        return "A conexão desta rede ainda está em configuração. Nenhuma conta foi conectada e as publicações continuam bloqueadas.";
      }
      const messages:Record<string,string>={
        reconnect_required:'A autorização expirou ou foi recusada. Inicie a conexão novamente.',
        channel_selection_required:'Selecione somente o canal desejado na autorização do YouTube.',
        database_unavailable:'Não foi possível salvar a conexão. Tente novamente.',
        not_configured:'A conexão desta rede ainda não está configurada.',
      };
      if(typeof body.code==='string'&&messages[body.code])return messages[body.code];
    } catch {
      // Keep the SDK error when the response isn't JSON.
    }
  }
  return error instanceof Error ? error.message : "Não foi possível iniciar a conexão.";
}

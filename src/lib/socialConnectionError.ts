import { FunctionsHttpError } from "@supabase/supabase-js";

export async function socialConnectionError(error: unknown): Promise<string> {
  if (error instanceof FunctionsHttpError) {
    try {
      const body = await error.context.clone().json();
      if (body.code === "oauth_not_configured") {
        return "A conexão desta rede ainda está em configuração. Nenhuma conta foi conectada e as publicações continuam bloqueadas.";
      }
    } catch {
      // Keep the SDK error when the response isn't JSON.
    }
  }
  return error instanceof Error ? error.message : "Não foi possível iniciar a conexão.";
}

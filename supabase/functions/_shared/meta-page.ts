import { META_GRAPH_VERSION } from "./meta-api.ts";

export function validateMetaPageId(value?: string): string | undefined {
  if (!value) return undefined;
  if (!/^\d{1,32}$/.test(value)) throw new Error("O destino Meta configurado é inválido.");
  return value;
}

/** Resolve only the chosen Page when staging pins a destination. Never pick the first Page. */
export async function getMetaPage(
  userAccessToken: string,
  configuredPageId?: string,
  transport: typeof fetch = fetch,
): Promise<{ id: string; name: string; access_token: string }> {
  const pageId = validateMetaPageId(configuredPageId);
  const url = new URL(`https://graph.facebook.com/${META_GRAPH_VERSION}/${pageId || "me/accounts"}`);
  url.searchParams.set("fields", "id,name,access_token");
  const response = await transport(url.toString(), {
    headers: { Authorization: `Bearer ${userAccessToken}` },
    redirect: "error",
  });
  const result = await response.json();
  if (!response.ok || result.error) {
    throw new Error("Não foi possível acessar a Página escolhida. Confira o acesso concedido no consentimento Meta.");
  }
  let page;
  if (pageId) {
    if (result.id !== pageId) throw new Error("A Meta retornou uma Página diferente do destino escolhido.");
    page = result;
  } else {
    if (!Array.isArray(result.data) || result.data.length !== 1) {
      throw new Error("É necessário selecionar uma única Página antes de conectar. Nenhuma conta foi conectada.");
    }
    page = result.data[0];
  }
  if (!/^\d{1,32}$/.test(page.id || "") || typeof page.name !== "string" ||
      typeof page.access_token !== "string" || !page.access_token) {
    throw new Error("A Página escolhida não retornou os dados necessários para a conexão.");
  }
  return { id: page.id, name: page.name, access_token: page.access_token };
}

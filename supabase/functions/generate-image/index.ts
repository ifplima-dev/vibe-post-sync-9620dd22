import { secureHandler, corsHeaders } from "../_shared/security.ts";
import { z } from "npm:zod@3.25.76";

const BodySchema = z.object({
  prompt: z.string().min(3).max(2000),
  size: z.enum(["1024x1024", "1536x1024", "1024x1536"]).default("1024x1024"),
  quality: z.enum(["low", "medium", "high"]).default("low"),
});

Deno.serve(secureHandler(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }

  const json = (body: unknown, status = 200) =>
    new Response(JSON.stringify(body), {
      status,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });

  try {
    let raw: unknown;
    try {
      raw = await req.json();
    } catch {
      return json({ error: "Corpo da requisição inválido." }, 400);
    }

    const parsed = BodySchema.safeParse(raw);
    if (!parsed.success) {
      return json({ error: "Prompt da imagem inválido (mínimo 3 caracteres)." }, 400);
    }
    const { prompt, size, quality } = parsed.data;

    const apiKey = Deno.env.get("AI_API_KEY");
    const model = Deno.env.get("AI_IMAGE_MODEL");
    if (Deno.env.get("SOCIALHUB_IMAGE_AI_ENABLED") !== "true" || !apiKey || !model) {
      return json({ error: "Geração de imagens desativada. Upload e publicação manual independem de IA." }, 503);
    }
    const base = new URL(Deno.env.get("AI_BASE_URL") || "https://api.openai.com/v1");
    if (base.protocol !== 'https:' && !['localhost', '127.0.0.1'].includes(base.hostname)) {
      return json({ error: "Endpoint de IA inválido." }, 503);
    }
    const provider = "configured-provider";
    const response = await fetch(`${base.href.replace(/\/$/, '')}/images/generations`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${apiKey}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ model, prompt, size, quality, n: 1 }),
    });

    if (!response.ok) {
      const errorText = await response.text().catch(() => "");
      console.error("Erro na geração de imagem", provider, response.status, errorText);

      let message = `Falha na geração da imagem (${response.status}).`;
      try {
        const body = JSON.parse(errorText);
        if (body?.error?.message) message = body.error.message as string;
        else if (body?.message) message = body.message as string;
      } catch { /* mantém mensagem genérica */ }

      if (response.status === 402) {
        message = "Provedor de imagem sem cota. A publicação manual continua disponível.";
      }
      if (response.status === 403) {
        message = "Acesso ao provedor de imagem recusado.";
      }

      return json({ error: message }, response.status === 429 ? 429 : 502);
    }

    const data = await response.json();
    const b64 = data?.data?.[0]?.b64_json;
    if (!b64) {
      return json({ error: "A IA não retornou nenhuma imagem. Tente novamente." }, 502);
    }

    return json({ image: `data:image/png;base64,${b64}`, provider });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Erro desconhecido";
    console.error("generate-image error:", message);
    return json({ error: message }, 500);
  }
}));

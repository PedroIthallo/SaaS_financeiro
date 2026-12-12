import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

const inputSchema = z.object({
  filename: z.string().min(1).max(200),
  mimeType: z.enum(["image/png", "image/jpeg", "image/webp", "application/pdf"]),
  /** data URL: data:<mime>;base64,<data> (até ~5 MB) */
  fileData: z
    .string()
    .min(20)
    .max(7_000_000)
    .regex(/^data:(image\/(png|jpeg|webp)|application\/pdf);base64,[A-Za-z0-9+/=]+$/),
});

export interface BillScanResult {
  description: string | null;
  /** Valor em reais, ex. "182.45" */
  amount: string | null;
  /** ISO yyyy-mm-dd (vencimento) */
  date: string | null;
  issuer: string | null;
  kindGuess: "AGUA" | "ENERGIA" | "TELEFONE" | "INTERNET" | "GAS" | "OUTRO" | null;
}

const SYSTEM = `Você extrai dados de contas/faturas brasileiras (água, energia, telefone, internet, gás, boletos).
Responda SOMENTE com JSON válido, sem texto extra, no formato:
{"description":string|null,"amount":string|null,"date":string|null,"issuer":string|null,"kindGuess":"AGUA"|"ENERGIA"|"TELEFONE"|"INTERNET"|"GAS"|"OUTRO"|null}
Regras: amount é o valor total a pagar em reais com ponto decimal (ex. "182.45"), sem "R$".
date é a data de vencimento em formato ISO yyyy-mm-dd.
description é curta, ex. "Energia - Equatorial".`;

export const scanBill = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data: unknown) => inputSchema.parse(data))
  .handler(async ({ data, context }): Promise<BillScanResult> => {
    const { enforceRateLimit } = await import("@/lib/security/rate-limit.server");
    await enforceRateLimit(context.supabase, "bill-scan", 20, 3600);
    const { aiConfig } = await import("./provider.server");
    const ai = aiConfig();
    if (!ai.apiKey) throw new Error("Leitura automática indisponível no momento.");

    const isImage = data.mimeType.startsWith("image/");
    const content = isImage
      ? [
          { type: "text", text: "Extraia os dados desta conta." },
          { type: "image_url", image_url: { url: data.fileData } },
        ]
      : [
          { type: "text", text: "Extraia os dados desta conta." },
          {
            type: "file",
            file: { filename: data.filename, file_data: data.fileData },
          },
        ];

    const response = await fetch(`${ai.baseURL}/chat/completions`, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        Authorization: `Bearer ${ai.apiKey}`,
      },
      body: JSON.stringify({
        model: ai.visionModel,
        max_tokens: 400,
        messages: [
          { role: "system", content: SYSTEM },
          { role: "user", content },
        ],
      }),
    });

    if (!response.ok) {
      const body = await response.text();
      if (response.status === 429) throw new Error("Muitas leituras seguidas. Tente em instantes.");
      console.error("bill scan failed", response.status, body.slice(0, 300));
      if (response.status === 401 || response.status === 402 || response.status === 403)
        throw new Error("A leitura automática está indisponível no momento. Preencha manualmente.");
      throw new Error("Não foi possível ler o arquivo. Tente outra foto ou preencha manualmente.");
    }

    const payload = (await response.json()) as {
      choices?: { message?: { content?: string } }[];
    };
    const raw = payload.choices?.[0]?.message?.content ?? "";
    const json = raw.slice(raw.indexOf("{"), raw.lastIndexOf("}") + 1);
    try {
      const parsed = JSON.parse(json) as BillScanResult;
      return {
        description: parsed.description ?? null,
        amount: parsed.amount ?? null,
        date: parsed.date ?? null,
        issuer: parsed.issuer ?? null,
        kindGuess: parsed.kindGuess ?? null,
      };
    } catch {
      throw new Error("Não conseguimos entender o arquivo. Preencha manualmente.");
    }
  });

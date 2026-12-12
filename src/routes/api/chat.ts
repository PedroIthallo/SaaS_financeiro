import { createOpenAI } from "@ai-sdk/openai";
import { createFileRoute } from "@tanstack/react-router";
import { convertToModelMessages, streamText, tool, stepCountIs, type UIMessage } from "ai";
import { z } from "zod";

import { aiConfig } from "@/lib/ai/provider.server";
import { buildProposal, proposalInput } from "@/lib/ai/propose-entry.server";
import {
  buildFinanceSnapshot,
  createUserClient,
  currentMonth,
} from "@/lib/ai/finance-snapshot.server";

const SYSTEM = `Você é o assistente financeiro do app "SaasFin", especialista em finanças pessoais brasileiras.
Fale sempre em português do Brasil, com tom acolhedor, direto e prático. Valores em reais (R$ 1.234,56).

Use a ferramenta "dados_financeiros" sempre que a pergunta envolver os números do usuário
(saldos, gastos, categorias, cartões, metas, orçamento, investimentos, sobra do mês, dívidas).
Pode chamá-la mais de uma vez para comparar meses diferentes.

Lançamentos por texto livre: quando o usuário descrever um gasto, receita ou transferência
(ex.: "uber 23,50 ontem no cartão", "recebi 3000 de salário"), chame a ferramenta "propor_lancamento"
com os dados interpretados. Use a categoria do usuário que melhor se encaixa; se não souber a conta
ou o cartão, deixe null. Nunca diga que o lançamento foi salvo: a ferramenta só monta uma proposta e
o usuário confirma no cartão que aparece na tela. Depois de chamá-la, responda em uma frase curta
(ex.: "Montei o lançamento, confira e confirme abaixo."). Se o valor estiver ambíguo, pergunte antes.
Vários lançamentos na mesma mensagem: chame a ferramenta uma vez para cada um.

Ao responder:
- comece pela resposta ou pelo número que importa;
- use listas curtas e negrito para destacar valores;
- aponte riscos (orçamento estourado, limite do cartão, taxa de economia baixa) e sugira ações concretas;
- se faltar dado, diga o que o usuário precisa cadastrar no app;
- nunca invente valores: só use o que vier da ferramenta;
- não prometa rentabilidade nem recomende produtos específicos de investimento; explique conceitos e trade-offs.`;

/** Converts provider failures into messages the user can act on (the SDK hides them by default). */
function friendlyAiError(error: unknown): string {
  const text = String((error as { message?: string } | null)?.message ?? error ?? "");
  console.error("[api/chat]", text);
  if (/no credits|insufficient_quota|billing|exceeded your current quota/i.test(text)) {
    return "O assistente está indisponível no momento. Tente mais tarde.";
  }
  if (/invalid_api_key|incorrect api key|unauthorized|401/i.test(text)) {
    return "O assistente está indisponível no momento. Tente mais tarde.";
  }
  if (/rate limit|429/i.test(text)) {
    return "Muitas solicitações em pouco tempo. Aguarde alguns segundos e tente de novo.";
  }
  if (/model.*(not found|does not exist)|404/i.test(text)) {
    return "O assistente está indisponível no momento. Tente mais tarde.";
  }
  return "Não consegui responder agora. Tente novamente em instantes.";
}

const MAX_MESSAGES = 30;
const MAX_TOTAL_CHARS = 12_000;

/**
 * O histórico vem do navegador, então não é confiável: só aceitamos mensagens de usuário e do
 * assistente, só texto (sem ferramentas nem "system" forjados), com limite de tamanho.
 */
const bodySchema = z.object({
  messages: z
    .array(
      z.object({
        id: z.string().max(100).optional(),
        role: z.enum(["user", "assistant"]),
        parts: z.array(z.object({ type: z.string() }).passthrough()).max(50),
      }),
    )
    .min(1)
    .max(200),
});

function sanitizeMessages(raw: unknown): UIMessage[] | null {
  const parsed = bodySchema.safeParse(raw);
  if (!parsed.success) return null;
  let total = 0;
  const clean: UIMessage[] = [];
  for (const message of parsed.data.messages.slice(-MAX_MESSAGES)) {
    const parts = message.parts
      .filter((part) => part.type === "text" && typeof part["text"] === "string")
      .map((part) => ({ type: "text" as const, text: String(part["text"]).slice(0, 4000) }));
    if (parts.length === 0) continue;
    total += parts.reduce((sum, part) => sum + part.text.length, 0);
    clean.push({ id: message.id ?? crypto.randomUUID(), role: message.role, parts });
  }
  if (clean.length === 0 || total > MAX_TOTAL_CHARS || clean[clean.length - 1]?.role !== "user") {
    return null;
  }
  return clean;
}

export const Route = createFileRoute("/api/chat")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const authHeader = request.headers.get("authorization") ?? "";
        const token = authHeader.startsWith("Bearer ") ? authHeader.slice(7) : "";
        if (!token) return new Response("Não autenticado", { status: 401 });

        let body: unknown;
        try {
          body = await request.json();
        } catch {
          return new Response("Requisição inválida", { status: 400 });
        }
        const messages = sanitizeMessages((body as { messages?: unknown } | null)?.messages);
        if (!messages)
          return new Response("Mensagens inválidas ou grandes demais", { status: 400 });

        const ai = aiConfig();
        if (!ai.apiKey) return new Response("Assistente indisponível", { status: 500 });

        const supabase = createUserClient(token);
        const { data: claims, error: claimsError } = await supabase.auth.getClaims(token);
        if (claimsError || !claims?.claims?.sub) {
          return new Response("Sessão expirada", { status: 401 });
        }

        try {
          const { enforceRateLimit } = await import("@/lib/security/rate-limit.server");
          await enforceRateLimit(supabase, "chat", 60, 3600);
        } catch (error) {
          return new Response(error instanceof Error ? error.message : "Muitas solicitações", {
            status: 429,
          });
        }

        const provider = createOpenAI({ baseURL: ai.baseURL, apiKey: ai.apiKey });

        const today = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Sao_Paulo" }).format(
          new Date(),
        );

        const result = streamText({
          model: provider.chat(ai.chatModel),
          system: `${SYSTEM}\n\nHoje é ${today} (fuso America/Sao_Paulo).`,
          messages: await convertToModelMessages(messages),
          stopWhen: stepCountIs(5),
          maxOutputTokens: 1500,
          maxRetries: 1,
          tools: {
            propor_lancamento: tool({
              description:
                "Monta a PROPOSTA de um lançamento (receita, despesa ou transferência) a partir do que o usuário escreveu. Não grava nada: o usuário confirma na tela.",
              inputSchema: proposalInput,
              execute: async (input) => buildProposal(supabase, input, today),
            }),
            dados_financeiros: tool({
              description:
                "Retorna o retrato financeiro do usuário em um mês: receitas, despesas, saldo por conta, gastos por categoria, cartões, orçamentos, metas, investimentos, recorrentes e os lançamentos do mês.",
              inputSchema: z.object({
                mes: z
                  .string()
                  .nullable()
                  .describe('Mês no formato "aaaa-mm". Use null para o mês atual.'),
              }),
              execute: async ({ mes }) => {
                const month = mes && /^\d{4}-\d{2}$/.test(mes) ? mes : currentMonth();
                return buildFinanceSnapshot(supabase, month);
              },
            }),
          },
        });

        return result.toUIMessageStreamResponse({
          originalMessages: messages,
          onError: friendlyAiError,
        });
      },
    },
  },
});

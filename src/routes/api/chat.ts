import { createOpenAI } from "@ai-sdk/openai";
import { createFileRoute } from "@tanstack/react-router";
import { convertToModelMessages, streamText, tool, stepCountIs, type UIMessage } from "ai";
import { z } from "zod";

import {
  createLovableAiGatewayRunIdFetch,
  getLovableAiGatewayResponseHeaders,
  getLovableAiGatewayRunId,
  withLovableAiGatewayRunIdHeader,
} from "@/lib/ai-gateway.server";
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

Ao responder:
- comece pela resposta ou pelo número que importa;
- use listas curtas e negrito para destacar valores;
- aponte riscos (orçamento estourado, limite do cartão, taxa de economia baixa) e sugira ações concretas;
- se faltar dado, diga o que o usuário precisa cadastrar no app;
- nunca invente valores: só use o que vier da ferramenta;
- não prometa rentabilidade nem recomende produtos específicos de investimento; explique conceitos e trade-offs.`;

type ChatRequestBody = { messages?: unknown };

export const Route = createFileRoute("/api/chat")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const authHeader = request.headers.get("authorization") ?? "";
        const token = authHeader.startsWith("Bearer ") ? authHeader.slice(7) : "";
        if (!token) return new Response("Não autenticado", { status: 401 });

        const { messages } = (await request.json()) as ChatRequestBody;
        if (!Array.isArray(messages)) return new Response("Mensagens obrigatórias", { status: 400 });

        const key = process.env["LOVABLE_API_KEY"];
        if (!key) return new Response("Assistente indisponível", { status: 500 });

        const supabase = createUserClient(token);
        const { data: claims, error: claimsError } = await supabase.auth.getClaims(token);
        if (claimsError || !claims?.claims?.sub) {
          return new Response("Sessão expirada", { status: 401 });
        }

        const initialRunId = getLovableAiGatewayRunId(request);
        const runIdFetch = createLovableAiGatewayRunIdFetch(initialRunId);
        const lovable = createOpenAI({
          baseURL: "https://ai.gateway.lovable.dev/v1",
          apiKey: key,
          headers: { "Lovable-API-Key": key, "X-Lovable-AIG-SDK": "vercel-ai-sdk" },
          fetch: runIdFetch.fetch,
        });

        const result = streamText({
          model: lovable.responses("openai/gpt-6-astra"),
          system: SYSTEM,
          messages: await convertToModelMessages(messages as UIMessage[]),
          stopWhen: stepCountIs(50),
          tools: {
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
          providerOptions: {
            openai: {
              store: false,
              include: ["reasoning.encrypted_content"],
              forceReasoning: true,
              reasoningEffort: "low",
              reasoningSummary: "auto",
            },
          },
        });

        return withLovableAiGatewayRunIdHeader(
          result.toUIMessageStreamResponse({
            originalMessages: messages as UIMessage[],
            sendReasoning: true,
            headers: getLovableAiGatewayResponseHeaders(undefined, {
              ...(initialRunId ? { "X-Lovable-AIG-Run-ID": initialRunId } : {}),
            }),
          }),
          runIdFetch,
        );
      },
    },
  },
});

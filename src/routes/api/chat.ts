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

type ChatRequestBody = { messages?: unknown };

export const Route = createFileRoute("/api/chat")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const authHeader = request.headers.get("authorization") ?? "";
        const token = authHeader.startsWith("Bearer ") ? authHeader.slice(7) : "";
        if (!token) return new Response("Não autenticado", { status: 401 });

        const { messages } = (await request.json()) as ChatRequestBody;
        if (!Array.isArray(messages))
          return new Response("Mensagens obrigatórias", { status: 400 });

        const ai = aiConfig();
        if (!ai.apiKey) return new Response("Assistente indisponível", { status: 500 });

        const supabase = createUserClient(token);
        const { data: claims, error: claimsError } = await supabase.auth.getClaims(token);
        if (claimsError || !claims?.claims?.sub) {
          return new Response("Sessão expirada", { status: 401 });
        }

        const provider = createOpenAI({ baseURL: ai.baseURL, apiKey: ai.apiKey });

        const today = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Sao_Paulo" }).format(
          new Date(),
        );

        const result = streamText({
          model: provider.chat(ai.chatModel),
          system: `${SYSTEM}\n\nHoje é ${today} (fuso America/Sao_Paulo).`,
          messages: await convertToModelMessages(messages as UIMessage[]),
          stopWhen: stepCountIs(10),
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

        return result.toUIMessageStreamResponse({ originalMessages: messages as UIMessage[] });
      },
    },
  },
});

# SaasFin — guia de continuação

> "SaasFin" é um nome fictício provisório. Para trocar a marca, procure por `SaasFin` e `saasfin` em `src/` e neste arquivo.

Aplicação web de controle financeiro pessoal e familiar.

## Stack

- **Framework:** TanStack Start v1 (React 19 + Vite 7, SSR/SSG e server functions)
- **Linguagem:** TypeScript com `strict`, `noUncheckedIndexedAccess`, `noPropertyAccessFromIndexSignature` e `exactOptionalPropertyTypes`
- **Estilo:** Tailwind CSS v4 (via `@tailwindcss/vite`), tokens semânticos em `src/styles.css`, componentes shadcn/ui em `src/components/ui`
- **Dados no cliente:** TanStack Query (`@tanstack/react-query`)
- **Gráficos:** Recharts
- **Backend:** Supabase (Postgres + Auth + Storage) próprio, acessado pelo Supabase JS
- **IA:** API compatível com OpenAI, configurada por variáveis de ambiente (`src/lib/ai/provider.server.ts`)
- **Testes/lint:** ESLint + Prettier; `drizzle-kit` para o schema

## Como rodar

```sh
bun install       # ou npm install
bun run dev       # http://localhost:8080
bun run build     # build de produção
bun run lint      # ESLint
```

Variáveis de ambiente necessárias (`.env`):

| Variável | Uso |
| --- | --- |
| `SUPABASE_URL` | URL do backend |
| `SUPABASE_PUBLISHABLE_KEY` | chave pública do backend |
| `OPENAI_API_KEY` | chave do provedor de IA (só no servidor); opcionais: `OPENAI_BASE_URL`, `AI_CHAT_MODEL`, `AI_VISION_MODEL` |

As variáveis lidas no navegador precisam do prefixo `VITE_`; as sem prefixo são somente servidor.

## Estrutura

```
src/
  routes/                 # rotas (TanStack Router, arquivo = rota)
    index.tsx             # landing pública
    auth.tsx              # login / cadastro (e-mail + Google)
    __root.tsx            # layout raiz, metadados, <Toaster />
    _authenticated/       # área logada (route.tsx protege e monta o AppShell)
      dashboard.tsx  lancamentos.tsx  contas.tsx  cartoes.tsx
      recorrentes.tsx  parcelamentos.tsx  investimentos.tsx  metas.tsx
      orcamento.tsx  relatorios.tsx  cotacoes.tsx  configuracoes.tsx
      assistente.index.tsx  assistente.$threadId.tsx
    api/chat.ts           # POST /api/chat — stream da IA com a ferramenta dados_financeiros
  components/
    ui/                   # shadcn/ui
    ui-kit/               # painéis, cabeçalhos, dialogs de formulário
    layout/app-shell.tsx  # menu lateral + rodapé de copyright
    assistant/            # chat do assistente
    finance/bill-scan.tsx # leitura de contas por foto/PDF
    ai-elements/          # peças do chat (conversa, mensagem, prompt, tool)
  lib/
    finance/              # tipos, dinheiro, datas, cálculos, alertas
    api/                  # queries, mutations, persistência do assistente
    ai/                   # snapshot financeiro e leitura de contas (servidor)
    market/               # cotações ao vivo
    export/               # CSV, Excel, JSON, impressão/PDF
  integrations/supabase/  # clientes do Supabase (cliente, servidor, middleware, tipos)
drizzle/migrations/       # migração das tabelas do assistente
supabase/migrations/      # migração do schema financeiro + RLS
```

## Regras do projeto

- **Dinheiro:** o banco guarda `NUMERIC` em reais. Em JavaScript, conversione com `toCents`/`fromCents` (`src/lib/finance/money.ts`) e use `parseAmountInput` na entrada de formulário. Nunca some floats à mão.
- **Acesso:** toda tabela tem RLS por `user_id`. Novas tabelas precisam de política, senão ficam ilegíveis.
- **Server functions:** lógica interna usa `createServerFn` (`@tanstack/react-start`); chamadas externas/webhooks usam rotas em `src/routes/api/` (`api/public/*` dispensa login, então valide o chamador dentro do handler).
- **Arquivo gerado — não editar à mão:** `src/routeTree.gen.ts`. `src/integrations/supabase/types.ts` deve ser regenerado com `supabase gen types typescript` quando o schema mudar. `.env` nunca é versionado (use `.env.example`).
- **IA:** o chat usa `AI_CHAT_MODEL` (padrão `gpt-4.1-mini`); a leitura de contas usa `AI_VISION_MODEL` (padrão `gpt-4o-mini`), ambos via `OPENAI_API_KEY`.
- **Cotações:** `src/lib/market/quotes.functions.ts` busca preço e histórico; o nome do ativo precisa ser o código da bolsa (ex.: `BBDC4`, `PETR4`) ou o ticker de cripto (ex.: `BTC`).

## Estado atual

Implementado: autenticação (e-mail e Google), dashboard, lançamentos com edição e leitura de contas por foto/PDF, contas, cartões, recorrências, parcelamentos, investimentos, metas, orçamento, relatórios com exportação, cotações ao vivo, assistente de IA com histórico salvo, configurações e exportações.

Pendente por decisão: módulo de família (múltiplos usuários sharing uma conta).

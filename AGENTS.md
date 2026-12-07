# Guia para agentes e contribuidores

Projeto SaasFin: TanStack Start + React 19 + Tailwind v4 + Supabase. Sem dependência de
plataformas de terceiros de geração de código: tudo roda e é hospedado por conta própria.

- Leia `HANDOFF.md` (stack, estrutura, regras) antes de alterar.
- Dinheiro: use `toCents`/`fromCents` e `parseAmountInput` (`src/lib/finance/money.ts`).
- Toda tabela nova precisa de RLS por `user_id` em uma migração em `supabase/migrations/`.
- `src/routeTree.gen.ts` é gerado pelo roteador: não edite à mão.
- Antes de abrir PR: `bun run typecheck`, `bun run lint` e `bun run build`.

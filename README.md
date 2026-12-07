# SaasFin

Aplicação web de controle financeiro pessoal e familiar (nome provisório).

## Rodar localmente

```sh
bun install            # ou npm install
cp .env.example .env   # preencha com as chaves do seu projeto Supabase
bun run dev            # http://localhost:8080
```

Scripts: `dev`, `build`, `preview`, `typecheck`, `lint`, `format`.

## Banco de dados (Supabase)

1. Crie um projeto em https://supabase.com.
2. Aplique, em ordem, os arquivos de `supabase/migrations/*.sql` (SQL Editor ou `supabase db push`)
   e depois `drizzle/migrations/0000_create_assistant_threads.sql`.
3. Em Authentication → URL Configuration, informe a URL do site e as URLs de redirecionamento.
4. (Opcional) Login com Google: Authentication → Providers → Google, com o Client ID/Secret do Google Cloud.

## Deploy na Vercel

1. Importe o repositório na Vercel (framework: TanStack Start / Nitro; o preset `vercel` é automático).
2. Em Settings → Environment Variables, cadastre as variáveis de `.env.example`.
3. Cada push na branch `main` publica uma nova versão.

Para outros destinos use `NITRO_PRESET` (ex.: `node-server`, `cloudflare-module`).

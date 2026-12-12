import tailwindcss from "@tailwindcss/vite";
import { tanstackStart } from "@tanstack/react-start/plugin/vite";
import viteReact from "@vitejs/plugin-react";
import { nitro } from "nitro/vite";
import { defineConfig } from "vite";
import tsConfigPaths from "vite-tsconfig-paths";

// Configuração própria (sem dependência de plataformas de terceiros).
// - `nitro()` gera o servidor de produção: na Vercel (variável VERCEL=1) ele usa
//   automaticamente o preset "vercel"; localmente usa o preset Node.
//   Para forçar outro alvo, defina NITRO_PRESET (ex.: node-server, cloudflare-module).
// - Variáveis VITE_* são expostas ao navegador pelo próprio Vite.
// Cabeçalhos de segurança aplicados a todas as respostas.
const SUPABASE_HOST = "kwmogmzfmtkgouafnvhv.supabase.co";
const CSP = [
  "default-src 'self'",
  // 'unsafe-inline': o React Start injeta scripts de hidratação e o tema usa um script inline.
  "script-src 'self' 'unsafe-inline'",
  "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
  "font-src 'self' data: https://fonts.gstatic.com",
  `img-src 'self' data: blob: https:`,
  `connect-src 'self' https://${SUPABASE_HOST} wss://${SUPABASE_HOST}`,
  "frame-ancestors 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "object-src 'none'",
].join("; ");

const SECURITY_HEADERS = {
  "Content-Security-Policy": CSP,
  "X-Frame-Options": "DENY",
  "X-Content-Type-Options": "nosniff",
  "Referrer-Policy": "strict-origin-when-cross-origin",
  "Permissions-Policy": "camera=(), microphone=(self), geolocation=(), payment=()",
};

export default defineConfig(({ command }) => ({
  resolve: {
    alias: { "@": `${process.cwd()}/src` },
    dedupe: [
      "react",
      "react-dom",
      "react/jsx-runtime",
      "react/jsx-dev-runtime",
      "@tanstack/react-query",
      "@tanstack/query-core",
    ],
  },
  optimizeDeps: {
    include: [
      "react",
      "react-dom",
      "react-dom/client",
      "react/jsx-runtime",
      "react/jsx-dev-runtime",
    ],
  },
  server: { port: 8080 },
  plugins: [
    tailwindcss(),
    tsConfigPaths({ projects: ["./tsconfig.json"] }),
    tanstackStart({
      // Entrada do servidor com tratamento de erros de SSR (src/server.ts).
      server: { entry: "server" },
      importProtection: {
        behavior: "error",
        client: { files: ["**/server/**"], specifiers: ["server-only"] },
      },
    }),
    ...(command === "build"
      ? [nitro({ routeRules: { "/**": { headers: SECURITY_HEADERS } } })]
      : []),
    viteReact(),
  ],
}));

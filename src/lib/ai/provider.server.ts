/**
 * Configuração do provedor de IA (servidor). Qualquer API compatível com a da
 * OpenAI funciona: defina OPENAI_BASE_URL para usar outro provedor.
 *
 * OPENAI_API_KEY    chave do provedor (obrigatória para a IA funcionar)
 * OPENAI_BASE_URL   padrão: https://api.openai.com/v1
 * AI_CHAT_MODEL     modelo do assistente  (padrão: gpt-4.1-mini)
 * AI_VISION_MODEL   modelo que lê contas por foto/PDF (padrão: gpt-4o-mini)
 */
export function aiConfig() {
  return {
    apiKey: process.env["OPENAI_API_KEY"] ?? "",
    baseURL: (process.env["OPENAI_BASE_URL"] ?? "https://api.openai.com/v1").replace(/\/+$/, ""),
    chatModel: process.env["AI_CHAT_MODEL"] ?? "gpt-4.1-mini",
    visionModel: process.env["AI_VISION_MODEL"] ?? "gpt-4o-mini",
  };
}

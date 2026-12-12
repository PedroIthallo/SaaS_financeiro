import type { SupabaseClient } from "@supabase/supabase-js";

/**
 * Limita quantas vezes o usuário logado pode chamar uma função cara numa janela de tempo.
 * O contador fica no banco (função check_rate_limit), então vale entre instâncias do servidor.
 */
export async function enforceRateLimit(
  supabase: SupabaseClient<never> | SupabaseClient,
  bucket: string,
  max: number,
  windowSeconds: number,
) {
  const { data, error } = await (supabase as SupabaseClient).rpc("check_rate_limit", {
    p_bucket: bucket,
    p_max: max,
    p_window_seconds: windowSeconds,
  });
  if (error) {
    console.error("[rate-limit]", error.message);
    throw new Error("Não consegui processar agora. Tente novamente em instantes.");
  }
  if (data !== true) {
    throw new Error("Muitas solicitações em pouco tempo. Aguarde um pouco e tente de novo.");
  }
}

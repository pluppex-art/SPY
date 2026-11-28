/**
 * Endereço do chat da Aurora no n8n (workflow "[PLUPPEX AI OS] Aurora - Chat do SPY"). Ele confere o token de login
 * no Supabase e identifica sozinho quem está falando. `AURORA_SPY_WEBHOOK_URL` tem prioridade; sem ela, usa o mesmo
 * servidor de `AURORA_WEBHOOK_URL` (o antigo endereço do chat público, que foi fechado).
 */
export function urlDoChatDaAurora(env: Record<string, string | undefined> = process.env): string | null {
  if (env.AURORA_SPY_WEBHOOK_URL) return env.AURORA_SPY_WEBHOOK_URL;
  if (!env.AURORA_WEBHOOK_URL) return null;
  try {
    return `${new URL(env.AURORA_WEBHOOK_URL).origin}/webhook/aurora-spy-chat`;
  } catch {
    return null;
  }
}

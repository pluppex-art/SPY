/**
 * De quem é a sessão de WhatsApp de um chatbot. `chatbots.whatsapp_session` é gravável pelo administrador da
 * empresa direto no banco, então o servidor não confia no texto: a sessão precisa ter o nome que SÓ esse bot gera
 * e estar registrada para a mesma empresa. Sem isso, dava para apontar o bot para o WhatsApp de outra empresa
 * (ver o QR code, reiniciar a conexão ou enviar mensagens por ele).
 */
export const nomeDaSessaoDoBot = (botId: string) => `chatbot-${String(botId).replace(/-/g, "").slice(0, 12)}`;

export async function sessaoPertenceAoBot(db: any, bot: { id: string; tenant_id: string; whatsapp_session?: string | null }): Promise<boolean> {
  const sessao = bot.whatsapp_session;
  if (!db || !sessao || sessao !== nomeDaSessaoDoBot(bot.id)) return false;
  const { data } = await db.from("whatsapp_instances").select("tenant_id").eq("name", sessao).maybeSingle();
  return !!data && data.tenant_id === bot.tenant_id;
}

export const MSG_SESSAO_INVALIDA = "A conexão de WhatsApp deste chatbot não é válida. Fale com a equipe do SPY.";

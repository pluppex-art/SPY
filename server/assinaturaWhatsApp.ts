// Manda o link de assinatura pelo WhatsApp conectado no SPY: primeiro o número do próprio vendedor,
// depois o número que já conversa com o cliente. Sem número conectado, a tela oferece o envio manual.
import type { SupabaseClient } from "@supabase/supabase-js";

export type EnvioWhatsApp = { ativo: () => boolean; enviar: (session: string, telefone: string, texto: string) => Promise<unknown> };

export async function enviarLinkPorWhatsApp(
  sb: SupabaseClient,
  zap: EnvioWhatsApp | undefined,
  p: { tenantId: string; userId: string; soMeus: boolean; telefone: string; texto: string },
): Promise<{ enviado: boolean; motivo?: string }> {
  if (!zap?.ativo()) return { enviado: false, motivo: "o envio automático não está ligado neste ambiente" };
  try {
    const [{ data: numeros }, { data: eu }, { data: conversas }] = await Promise.all([
      sb.from("whatsapp_instances").select("id, colaborador_id").eq("tenant_id", p.tenantId).eq("status", "CONNECTED").eq("finalidade", "vendas").neq("provider", "cloud_api"),
      sb.from("colaboradores").select("id").eq("tenant_id", p.tenantId).eq("user_id", p.userId),
      sb.from("chat_contacts").select("id, phone, whatsapp_instance_id").eq("tenant_id", p.tenantId).ilike("phone", `%${p.telefone.slice(-8)}`).order("last_message_at", { ascending: false }).limit(20),
    ]);
    const meus = new Set((eu ?? []).map((c: any) => c.id));
    // Mesmo DDD: os oito últimos dígitos sozinhos podem ser de outra cidade.
    const daPessoa = (conversas ?? []).filter((c: any) => String(c.phone).replace(/\D/g, "").slice(0, 4) === p.telefone.slice(0, 4));
    const meu = (numeros ?? []).find((n: any) => meus.has(n.colaborador_id));
    // Quem só enxerga os próprios dados não envia pelo número de um colega.
    const daConversa = p.soMeus ? undefined : daPessoa.find((c: any) => (numeros ?? []).some((n: any) => n.id === c.whatsapp_instance_id));
    const sessao: string | undefined = meu?.id ?? daConversa?.whatsapp_instance_id;
    if (!sessao) return { enviado: false, motivo: "não há um número de WhatsApp seu conectado" };
    const conversa: any = daPessoa.find((c: any) => c.whatsapp_instance_id === sessao);
    await zap.enviar(sessao, conversa?.phone ?? p.telefone, p.texto);
    if (conversa) {
      await sb.from("chat_messages").insert({ tenant_id: p.tenantId, contact_id: conversa.id, whatsapp_instance_id: sessao, text: p.texto, sender: "human", status: "sent" });
      await sb.from("chat_contacts").update({ last_message: p.texto.split("\n")[0], last_message_at: new Date().toISOString() }).eq("tenant_id", p.tenantId).eq("id", conversa.id);
    }
    return { enviado: true };
  } catch (e: any) {
    console.error("[assinaturas:whatsapp]", e?.message);
    return { enviado: false, motivo: "o WhatsApp não respondeu" };
  }
}

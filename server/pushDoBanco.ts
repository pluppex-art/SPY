// Avisos que nascem direto no banco (SLA pela rotina do Postgres; "cliente esperando" e repescagem pelo n8n) não
// passam pelo servidor, então nunca chegavam ao celular. Esta rotina pega os recentes e manda a notificação do sistema,
// uma vez só cada um (a trava é a chave em notification_email_log).
import { sendWebPushToUsers } from "./webPush.js";

/** Só avisos de automação. Os que o servidor ou a tela criam já saem pelo emailNotifyTenant (não repetir aqui). */
export const TITULOS_COM_PUSH = [
  "SLA de primeiro contato estourado",
  "Cliente esperando resposta",
  "Cliente levantou a mão",
  "Aurora chamou o cliente",
  "Cliente pediu para não ser chamado",
  "Novo contrato para fazer",
];

/** Aviso mais velho que isso não é mais notícia (e evita despejar o histórico no celular). */
export const JANELA_MINUTOS = 30;

type Enviar = typeof sendWebPushToUsers;

export async function enviarPushDosAvisos(db: any, agora = Date.now(), enviar: Enviar = sendWebPushToUsers): Promise<{ avisos: number; enviados: number }> {
  const saida = { avisos: 0, enviados: 0 };
  const { data, error } = await db.from("notifications")
    .select("id, tenant_id, user_id, title, description, link_url")
    .in("title", TITULOS_COM_PUSH)
    .not("user_id", "is", null)
    .eq("is_read", false)
    .gte("created_at", new Date(agora - JANELA_MINUTOS * 60_000).toISOString())
    .order("created_at", { ascending: true })
    .limit(60);
  if (error) { console.error("[push-do-banco]", error.message); return saida; }
  for (const n of data || []) {
    // Reserva antes de enviar: se outra rodada já pegou este aviso, a chave repetida dá erro e pulamos.
    const { error: jaFoi } = await db.from("notification_email_log").insert({ tenant_id: n.tenant_id, dedupe_key: `push:${n.id}` });
    if (jaFoi) continue;
    saida.avisos++;
    const r = await enviar(db, n.tenant_id, [n.user_id], { title: n.title, body: n.description || "", url: n.link_url, tag: `aviso:${n.id}` });
    saida.enviados += r.sent;
  }
  return saida;
}

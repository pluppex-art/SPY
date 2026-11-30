// Lembretes de reunião e de tarefa no sino e no celular (o e-mail continua em notificationCron.ts).
// Roda a cada minuto pela rotina do banco; a trava em notification_email_log garante um aviso por compromisso.
import { sendWebPushToUsers } from "./webPush.js";
import { linkDoCompromisso } from "../src/lib/linksDoAviso.js";

const MIN = 60_000;
/** Antecedência do aviso "está chegando". */
export const ANTECEDENCIA_MIN = 30;

interface Aviso {
  chave: string; tenantId: string; usuarios: string[]; preferencia: string;
  titulo: string; descricao: string; tipo: "info" | "warning"; link: string;
}

const quando = (iso: string) => new Date(iso).toLocaleString("pt-BR", { timeZone: "America/Sao_Paulo", day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" });
const igual = (a: unknown, b: unknown) => String(a || "").trim().toLowerCase() === String(b || "").trim().toLowerCase();
/** Reservas sincronizadas de outros sistemas (boliche, por exemplo) não são reunião de venda. */
const ehReserva = (r: any) => /^\s*reserva\b/i.test(String(r.pauta || ""));

/** Quem cuida da reunião: o responsável informado; senão, o vendedor do lead. */
export function responsaveisDaReuniao(reuniao: any, lead: any, usuarios: any[]): string[] {
  const daEmpresa = usuarios.filter((u) => u.tenant_id === reuniao.tenant_id && u.active !== false);
  const porEmail = daEmpresa.filter((u) => reuniao.closerEmail && igual(u.email, reuniao.closerEmail));
  const achados = porEmail.length ? porEmail : daEmpresa.filter((u) => lead && (u.id === lead.seller_id || (lead.seller && igual(u.name, lead.seller))));
  return achados.map((u) => u.id);
}

const querNoApp = (u: any, preferencia: string) => {
  const p = Array.isArray(u?.preferences?.notification_prefs) ? u.preferences.notification_prefs.find((x: any) => x?.id === preferencia) : null;
  return typeof p?.inApp === "boolean" ? p.inApp : true;
};

export async function lembretesNoSino(db: any, agora = Date.now(), enviar: typeof sendWebPushToUsers = sendWebPushToUsers): Promise<{ criados: number }> {
  const iso = (ms: number) => new Date(ms).toISOString();
  const colunas = 'id, tenant_id, "leadId", "leadName", "companyName", "closerEmail", "scheduledAt", status, pauta';
  const [proximas, novas, tarefas] = await Promise.all([
    db.from("reunioes").select(colunas).not("status", "ilike", "%cancel%").not("status", "ilike", "%conclu%")
      .gte("scheduledAt", iso(agora)).lte("scheduledAt", iso(agora + ANTECEDENCIA_MIN * MIN)).limit(100),
    db.from("reunioes").select(colunas).not("status", "ilike", "%cancel%").not("status", "ilike", "%conclu%")
      .gte("createdAt", iso(agora - 30 * MIN)).gt("scheduledAt", iso(agora + ANTECEDENCIA_MIN * MIN)).limit(100),
    db.from("tasks").select("id, tenant_id, lead_id, assigned_to, title, due_date").is("deleted_at", null).is("completed_at", null).neq("status", "Done")
      .not("assigned_to", "is", null).gte("due_date", iso(agora)).lte("due_date", iso(agora + ANTECEDENCIA_MIN * MIN)).limit(100),
  ]);
  for (const r of [proximas, novas, tarefas]) if (r.error) console.error("[lembretes-no-sino]", r.error.message);

  const reunioes = [
    ...(proximas.data || []).map((r: any) => ({ r, comecando: true })),
    ...(novas.data || []).map((r: any) => ({ r, comecando: false })),
  ].filter(({ r }) => !ehReserva(r));
  const listaDeTarefas = tarefas.data || [];
  if (!reunioes.length && !listaDeTarefas.length) return { criados: 0 };

  const empresas = [...new Set([...reunioes.map((x) => x.r.tenant_id), ...listaDeTarefas.map((t: any) => t.tenant_id)])];
  // reunioes.leadId é texto e leads.id é uuid: um valor fora do formato derrubaria a consulta inteira
  const idsDeLead = [...new Set(reunioes.map((x) => String(x.r.leadId || "")).filter((id) => /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id)))];
  const [usuarios, leads] = await Promise.all([
    db.from("users").select("id, tenant_id, name, email, active, preferences").in("tenant_id", empresas).limit(1000),
    idsDeLead.length ? db.from("leads").select("id, tenant_id, seller, seller_id").in("id", idsDeLead) : Promise.resolve({ data: [] }),
  ]);
  const todos: any[] = usuarios.data || [];
  const leadPorId = new Map<string, any>((leads.data || []).map((l: any) => [String(l.id), l]));

  const avisos: Aviso[] = [];
  for (const { r, comecando } of reunioes) {
    const lead = leadPorId.get(String(r.leadId));
    const quem = [r.leadName, r.companyName].filter(Boolean).join(" · ") || "Cliente";
    avisos.push({
      // o horário entra na chave: se a reunião for remarcada, avisa de novo
      chave: `sino:reuniao_${comecando ? "comecando" : "nova"}:${r.id}:${r.scheduledAt}`,
      tenantId: r.tenant_id,
      usuarios: responsaveisDaReuniao(r, lead && lead.tenant_id === r.tenant_id ? lead : null, todos),
      preferencia: comecando ? "tarefa_proxima" : "reuniao_confirmada",
      titulo: comecando ? "Reunião começando" : "Reunião agendada",
      descricao: `${quem} · ${quando(r.scheduledAt)}`,
      tipo: comecando ? "warning" : "info",
      link: linkDoCompromisso("reuniao", lead ? r.leadId : null, r.id),
    });
  }
  for (const t of listaDeTarefas) {
    avisos.push({
      chave: `sino:tarefa_proxima:${t.id}:${t.due_date}`, tenantId: t.tenant_id,
      usuarios: todos.filter((u) => u.id === t.assigned_to && u.tenant_id === t.tenant_id && u.active !== false).map((u) => u.id),
      preferencia: "tarefa_proxima", titulo: "Tarefa vence em breve", descricao: `${t.title} · ${quando(t.due_date)}`, tipo: "warning",
      link: linkDoCompromisso("tarefa", t.lead_id, t.id),
    });
  }

  let criados = 0;
  for (const a of avisos) {
    const destinos = a.usuarios.filter((id) => querNoApp(todos.find((u) => u.id === id), a.preferencia));
    if (!destinos.length) continue;
    const { error: jaFoi } = await db.from("notification_email_log").insert({ tenant_id: a.tenantId, dedupe_key: a.chave });
    if (jaFoi) continue;
    const { error } = await db.from("notifications").insert(destinos.map((user_id) => ({
      tenant_id: a.tenantId, user_id, title: a.titulo, description: a.descricao, type: a.tipo, link_url: a.link,
    })));
    if (error) { console.error("[lembretes-no-sino]", error.message); continue; }
    criados += destinos.length;
    await enviar(db, a.tenantId, destinos, { title: a.titulo, body: a.descricao, url: a.link, tag: a.chave });
  }
  return { criados };
}

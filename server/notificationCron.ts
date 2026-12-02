import { emailNotifyTenant } from "./emailNotify.js";
import { linkDoCompromisso } from "../src/lib/linksDoAviso.js";
import { formatBRL } from "../src/lib/dinheiro.js";
import { getWhatsAppProvider, isWahaConfigured } from "./whatsappProvider.js";

const MIN = 60_000;
// A função serverless morre em 60 s: manda 5 e-mails por vez e para com folga; o que sobrar sai na rodada
// seguinte (a notification_email_log impede repetir o que já foi).
const CONCURRENCY = 5;
const TIME_BUDGET_MS = 40_000;

async function forEachBudgeted<T>(items: T[], deadline: number, fn: (item: T) => Promise<void>) {
  for (let i = 0; i < items.length; i += CONCURRENCY) {
    if (Date.now() > deadline) return;
    await Promise.all(items.slice(i, i + CONCURRENCY).map(fn));
  }
}
const fmtWhen = (iso: string) =>
  new Date(iso).toLocaleString("pt-BR", { timeZone: "America/Sao_Paulo", day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" });
const fmtMoney = (v: any) => formatBRL(v);

export interface ReminderSummary {
  tarefasProximas: number;
  tarefasVencidas: number;
  reunioesProximas: number;
  reunioesNovas: number;
  pagamentos: number;
  sessoesCaidas: number;
}

/**
 * Lembretes por horário. Roda de tempos em tempos (a cada ~5 min) e manda os e-mails de:
 *  - tarefa chegando ao prazo (próximos 30 min) e tarefa vencida (últimas 48 h);
 *  - reunião/ligação começando (próximos 30 min) e reunião nova na agenda (criada na última hora);
 *  - pagamento de proposta confirmado (última hora, só administradores).
 * A janela é larga de propósito e a notification_email_log impede repetir: se uma rodada falhar,
 * a seguinte recupera. Cada tipo respeita a preferência "E-mail" de cada usuário.
 */
export async function runNotificationReminders(db: any, baseUrl: string): Promise<ReminderSummary> {
  const now = Date.now();
  const deadline = now + TIME_BUDGET_MS;
  const iso = (ms: number) => new Date(ms).toISOString();
  const out: ReminderSummary = { tarefasProximas: 0, tarefasVencidas: 0, reunioesProximas: 0, reunioesNovas: 0, pagamentos: 0, sessoesCaidas: 0 };

  const leadInfo = async (ids: (string | null)[]) => {
    const list = [...new Set(ids.filter(Boolean) as string[])];
    if (!list.length) return new Map<string, any>();
    const { data } = await db.from("leads").select("id, name, company, phone").in("id", list);
    return new Map<string, any>((data || []).map((l: any) => [l.id, l]));
  };

  // ── Tarefas ──
  const taskCols = "id, tenant_id, lead_id, assigned_to, title, due_date";
  const [{ data: soon }, { data: late }] = await Promise.all([
    db.from("tasks").select(taskCols).is("deleted_at", null).is("completed_at", null).neq("status", "Done")
      .not("assigned_to", "is", null).gte("due_date", iso(now)).lte("due_date", iso(now + 30 * MIN)).limit(200),
    db.from("tasks").select(taskCols).is("deleted_at", null).is("completed_at", null).neq("status", "Done")
      .not("assigned_to", "is", null).lt("due_date", iso(now - 10 * MIN)).gte("due_date", iso(now - 48 * 60 * MIN)).limit(200),
  ]);
  const leads = await leadInfo([...(soon || []), ...(late || [])].map((t: any) => t.lead_id));

  const taskNotice = async (t: any, kind: "proxima" | "vencida") => {
    const lead = t.lead_id ? leads.get(t.lead_id) : null;
    const key = kind === "proxima" ? "tarefa_proxima" : "tarefa_vencida";
    const r = await emailNotifyTenant(db, t.tenant_id, baseUrl, {
      triggerId: key,
      title: kind === "proxima" ? "Tarefa vence em breve" : "Tarefa vencida",
      description: t.title,
      kind: kind === "proxima" ? "warning" : "error",
      linkPath: linkDoCompromisso("tarefa", t.lead_id, t.id),
      userIds: [t.assigned_to],
      details: [
        { label: "Tarefa", value: t.title },
        { label: "Prazo", value: fmtWhen(t.due_date) },
        ...(lead?.name ? [{ label: "Lead", value: lead.company ? `${lead.name} · ${lead.company}` : lead.name }] : []),
      ],
      phone: lead?.phone,
      dedupeKey: `${key}:${t.id}`,
    });
    return r.sent;
  };
  await forEachBudgeted(soon || [], deadline, async (t) => { out.tarefasProximas += await taskNotice(t, "proxima"); });
  await forEachBudgeted(late || [], deadline, async (t) => { out.tarefasVencidas += await taskNotice(t, "vencida"); });

  // ── Reuniões / ligações agendadas ──
  const meetCols = 'id, tenant_id, "leadName", "companyName", "closerEmail", "scheduledAt", "meetLink", status, "createdAt"';
  const [{ data: nextMeetings }, { data: newMeetings }] = await Promise.all([
    db.from("reunioes").select(meetCols).not("closerEmail", "is", null).not("status", "ilike", "%cancel%")
      .gte("scheduledAt", iso(now)).lte("scheduledAt", iso(now + 30 * MIN)).limit(200),
    db.from("reunioes").select(meetCols).not("closerEmail", "is", null).not("status", "ilike", "%cancel%")
      .gte("createdAt", iso(now - 60 * MIN)).gt("scheduledAt", iso(now + 30 * MIN)).limit(200),
  ]);
  const meetingNotice = async (m: any, copyKey: "reuniao_proxima" | "reuniao_confirmada") => {
    const who = [m.leadName, m.companyName].filter(Boolean).join(" · ") || "Compromisso";
    const r = await emailNotifyTenant(db, m.tenant_id, baseUrl, {
      triggerId: copyKey === "reuniao_proxima" ? "tarefa_proxima" : "reuniao_confirmada",
      copyKey,
      title: copyKey === "reuniao_proxima" ? "Reunião começando" : "Reunião agendada",
      description: `${who} — ${fmtWhen(m.scheduledAt)}`,
      kind: "info",
      linkPath: "/app/agenda",
      emails: [m.closerEmail],
      details: [{ label: "Compromisso", value: who }, { label: "Quando", value: fmtWhen(m.scheduledAt) }],
      externalButton: m.meetLink ? { label: "Entrar na reunião", url: m.meetLink } : undefined,
      dedupeKey: `${copyKey}:${m.id}`,
    });
    return r.sent;
  };
  await forEachBudgeted(nextMeetings || [], deadline, async (m) => { out.reunioesProximas += await meetingNotice(m, "reuniao_proxima"); });
  await forEachBudgeted(newMeetings || [], deadline, async (m) => { out.reunioesNovas += await meetingNotice(m, "reuniao_confirmada"); });

  // ── Pagamento de proposta confirmado (financeiro: só administradores) ──
  const { data: paid } = await db.from("finance_entries")
    .select("id, tenant_id, description, value, counterparty")
    .eq("status", "Pago").not("proposal_id", "is", null).gte("updated_at", iso(now - 60 * MIN)).limit(100);
  await forEachBudgeted((paid || []) as any[], deadline, async (p) => {
    const r = await emailNotifyTenant(db, p.tenant_id, baseUrl, {
      triggerId: "pagamento_recebido",
      title: "Pagamento recebido",
      description: `${p.description || "Pagamento"} — ${fmtMoney(p.value)}`,
      kind: "success",
      linkPath: "/app/financeiro",
      adminsOnly: true,
      details: [
        { label: "Descrição", value: p.description || "Pagamento" },
        { label: "Valor", value: fmtMoney(p.value) },
        ...(p.counterparty ? [{ label: "Cliente", value: p.counterparty }] : []),
      ],
      dedupeKey: `pagamento_recebido:${p.id}`,
    });
    out.pagamentos += r.sent;
  });

  // ── Assessor Secreto desconectado do WhatsApp (sessão WAHA fora de WORKING) ──
  // Só colaborador Ativo (quem está de férias/afastado não deve ser cobrado). Avisa o próprio vendedor
  // (se tiver login) e os administradores, no máximo uma vez por dia por colaborador. Se o WAHA em si não
  // responder, não alarma ninguém: seria um falso positivo para todos de uma vez.
  if (isWahaConfigured()) {
    const { data: sessoes } = await db.from("whatsapp_instances")
      .select("id, name, colaborador_id, status").not("colaborador_id", "is", null).eq("finalidade", "vendas").limit(200);
    const ids = (sessoes || []).map((s: any) => s.colaborador_id);
    const { data: colabs } = ids.length
      ? await db.from("colaboradores").select("id, tenant_id, nome, user_id").in("id", ids).eq("status", "Ativo")
      : { data: [] };
    const sessaoDe = new Map<string, string>((sessoes || []).map((s: any) => [s.colaborador_id, s.name]));
    const agentes = (colabs || []).map((c: any) => ({ ...c, waha_session: sessaoDe.get(c.id) }));
    const provider = getWhatsAppProvider();
    // Mantém whatsapp_instances.status igual ao do WAHA (o n8n só trata sessões CONNECTED): uma consulta só para todas.
    try {
      const estados = (await provider.listSessionStates?.()) || {};
      await Promise.all((sessoes || [])
        .filter((s: any) => estados[s.name] && estados[s.name] !== s.status)
        .map((s: any) => db.from("whatsapp_instances").update({ status: estados[s.name], updated_at: new Date().toISOString() }).eq("id", s.id)));
    } catch { /* WAHA fora do ar: não mexe no status */ }
    // Um e-mail por QUEDA (não mais um por dia): a "queda" é identificada pelo momento em que a sessão passou a não
    // conectada (whatsapp_instances.updated_at só muda quando o status muda). Se reconectar e cair de novo, sai outro
    // e-mail. Se a sessão oscilar entre estados desconectados, no máximo um e-mail a cada 6 h por colaborador.
    const { data: atuais } = await db.from("whatsapp_instances").select("colaborador_id, updated_at").not("colaborador_id", "is", null).eq("finalidade", "vendas").limit(200);
    const quedaDesde = new Map<string, string>((atuais || []).map((s: any) => [s.colaborador_id, s.updated_at]));
    const seisHoras = new Date(Date.now() - 6 * 60 * MIN).toISOString();
    await forEachBudgeted((agentes || []) as any[], deadline, async (c) => {
      let status: string;
      try { status = (await provider.getConnectionState(c.waha_session)).status; } catch { return; }
      if (status === "CONNECTED") return;
      const desde = quedaDesde.get(c.id) || new Date().toISOString();
      const { data: recente } = await db.from("notification_email_log").select("dedupe_key").eq("tenant_id", c.tenant_id)
        .like("dedupe_key", `agente_secreto_caiu%:${c.id}:%`).gte("sent_at", seisHoras).limit(1);
      if (recente?.length) return;
      const detalhes = [{ label: "Colaborador", value: c.nome }, { label: "Desconectou em", value: fmtWhen(desde) }];
      const base = {
        triggerId: "agente_secreto_desconectado",
        title: "Assessor Secreto desconectado",
        kind: "error" as const,
        linkPath: "/app/equipe",
        details: detalhes,
      };
      if (c.user_id) {
        const r = await emailNotifyTenant(db, c.tenant_id, baseUrl, { ...base, linkPath: "/app", description: `A sua sessão de WhatsApp caiu e o Assessor Secreto parou de acompanhar suas conversas. Reconecte lendo o QR code no SPY.`, userIds: [c.user_id], dedupeKey: `agente_secreto_caiu:${c.id}:${desde}` });
        out.sessoesCaidas += r.sent;
      }
      const a = await emailNotifyTenant(db, c.tenant_id, baseUrl, { ...base, copyKey: "agente_secreto_desconectado_gestor", description: `O Assessor Secreto de ${c.nome} desconectou do WhatsApp. Você pode reconectar pelo RH (menu do colaborador › Conectar WhatsApp do colaborador) ou pedir que ele leia o QR code.`, adminsOnly: true, dedupeKey: `agente_secreto_caiu_admin:${c.id}:${desde}` });
      out.sessoesCaidas += a.sent;
    });
  }

  return out;
}

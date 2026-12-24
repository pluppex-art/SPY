// Confirmação de consulta pelo WhatsApp.
//  * Lembrete ao paciente 24 h e 2 h antes, com "responda 1 para confirmar ou 2 se não puder ir".
//  * Lê a resposta: 1 confirma (status vira Confirmado), 2 marca "cancelada pelo paciente" e avisa a equipe.
// Só vale para empresas com app_settings 'confirmacao_consulta' = {"ativa": true}. Sem a chave, nada acontece.
// A parte que decide (horários, texto, leitura da resposta) é pura e testada; o resto só fala com o banco e o WhatsApp.

export const CHAVE_CONFIRMACAO = "confirmacao_consulta";
export type TipoLembrete = "24h" | "2h";
export type Resposta = "confirmar" | "cancelar";

const MIN = 60_000;
const HORA = 60 * MIN;
/** Brasília não tem horário de verão desde 2019: UTC-3 fixo. */
const FUSO_MIN = -180;
/** Só manda mensagem entre 8h e 20h (horário de Brasília). */
export const HORA_INICIAL = 8;
export const HORA_FINAL = 20;

export interface Consulta {
  id: string; tenant_id: string; patient: string | null; phone: string | null; date: string; time: string;
  status: string | null; dr_name?: string | null; confirmacao_status?: string | null;
}

/** Instante (ms UTC) do começo da consulta; null se data ou hora não forem válidas. */
export function inicioDaConsulta(date: string, time: string): number | null {
  const d = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(date || ""));
  const h = /^(\d{1,2}):(\d{2})/.exec(String(time || "").trim());
  if (!d || !h) return null;
  const hh = Number(h[1]), mm = Number(h[2]);
  if (hh > 23 || mm > 59) return null;
  return Date.UTC(Number(d[1]), Number(d[2]) - 1, Number(d[3]), hh, mm) - FUSO_MIN * MIN;
}

const horaLocal = (ms: number) => new Date(ms + FUSO_MIN * MIN).getUTCHours();
export const dentroDoHorario = (ms: number) => { const h = horaLocal(ms); return h >= HORA_INICIAL && h < HORA_FINAL; };

/** Status que não recebem lembrete: a consulta já aconteceu, está acontecendo ou o paciente já desistiu. */
const SEM_LEMBRETE = /finaliz|atendimento|cancel|faltou|realizad/i;

/**
 * Quais lembretes devem sair agora. Janela do de 24 h: de 24 h até 4 h antes (consulta marcada em cima da hora
 * não recebe aviso de "amanhã"). Janela do de 2 h: de 2 h até 20 min antes; quem já confirmou não recebe o de 2 h.
 */
export function lembretesDevidos(consultas: Consulta[], jaEnviados: Set<string>, agora: number): Array<{ consulta: Consulta; tipo: TipoLembrete }> {
  const saida: Array<{ consulta: Consulta; tipo: TipoLembrete }> = [];
  if (!dentroDoHorario(agora)) return saida;
  for (const c of consultas) {
    if (SEM_LEMBRETE.test(String(c.status || ""))) continue;
    if (c.confirmacao_status === "cancelada_paciente") continue;
    if (String(c.phone || "").replace(/\D/g, "").length < 10) continue;
    const inicio = inicioDaConsulta(c.date, c.time);
    if (inicio === null) continue;
    const falta = inicio - agora;
    if (falta > 4 * HORA && falta <= 24 * HORA && !jaEnviados.has(`${c.id}|24h`)) saida.push({ consulta: c, tipo: "24h" });
    else if (falta > 20 * MIN && falta <= 2 * HORA && !jaEnviados.has(`${c.id}|2h`) && c.confirmacao_status !== "confirmada") saida.push({ consulta: c, tipo: "2h" });
  }
  return saida;
}

const DIAS = ["domingo", "segunda-feira", "terça-feira", "quarta-feira", "quinta-feira", "sexta-feira", "sábado"];
const primeiroNome = (n: string | null) => String(n || "").trim().split(/\s+/)[0] || "";

export function montarLembrete(c: Consulta, clinica: string, tipo: TipoLembrete, agora: number): string {
  const inicio = inicioDaConsulta(c.date, c.time) ?? agora;
  const diaSemana = DIAS[new Date(inicio + FUSO_MIN * MIN).getUTCDay()];
  const hora = String(c.time).slice(0, 5);
  const hoje = new Date(agora + FUSO_MIN * MIN).toISOString().slice(0, 10) === c.date;
  const quando = hoje ? `hoje às ${hora}` : `${diaSemana} (${c.date.slice(8, 10)}/${c.date.slice(5, 7)}) às ${hora}`;
  const nome = primeiroNome(c.patient);
  const medico = c.dr_name ? ` com ${c.dr_name}` : "";
  const abertura = nome ? `Olá, ${nome}!` : "Olá!";
  const lugar = clinica ? ` na ${clinica}` : "";
  const corpo = tipo === "2h"
    ? `Lembrando que sua consulta${medico}${lugar} é ${quando}.`
    : `Sua consulta${medico}${lugar} está marcada para ${quando}.`;
  return `${abertura} ${corpo}\n\nResponda *1* para confirmar sua presença ou *2* se não puder ir.`;
}

const semAcento = (s: string) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
const CONFIRMA = new Set(["1", "sim", "s", "confirmo", "confirmado", "confirmada", "ok", "okay", "pode ser", "vou sim", "estarei la", "estarei ai", "presente", "combinado"]);
const CANCELA = new Set(["2", "nao", "n", "nao vou", "nao vou poder", "nao posso", "nao poderei", "nao vou poder ir", "cancelar", "cancela", "cancelado", "preciso remarcar", "remarcar", "quero remarcar", "nao consigo ir"]);

/** Resposta curta do paciente ao lembrete. Texto longo ou duvidoso volta null (vai para a equipe, nunca adivinha). */
export function lerResposta(texto: string): Resposta | null {
  const t = semAcento(String(texto || "")).replace(/[!?,;:.]+/g, "").replace(/\s+/g, " ").trim();
  if (!t || t.length > 40) return null;
  if (CONFIRMA.has(t)) return "confirmar";
  if (CANCELA.has(t)) return "cancelar";
  return null;
}

/** Mesmo número? Compara DDD (2 dígitos depois do 55) e os 8 últimos dígitos, ignorando o 9 a mais do celular. */
export function mesmoTelefone(a: string | null, b: string | null): boolean {
  const limpa = (x: string | null) => { const d = String(x || "").replace(/\D/g, ""); return d.startsWith("55") && d.length >= 12 ? d.slice(2) : d; };
  const x = limpa(a), y = limpa(b);
  if (x.length < 10 || y.length < 10) return false;
  return x.slice(0, 2) === y.slice(0, 2) && x.slice(-8) === y.slice(-8);
}

/** Entre as consultas pendentes de resposta, a do paciente que escreveu: a mais próxima que ainda não começou. */
export function consultaDaResposta(pendentes: Consulta[], telefone: string, agora: number): Consulta | null {
  const doPaciente = pendentes
    .filter((c) => mesmoTelefone(c.phone, telefone))
    .map((c) => ({ c, inicio: inicioDaConsulta(c.date, c.time) }))
    .filter((x): x is { c: Consulta; inicio: number } => x.inicio !== null && x.inicio > agora - HORA)
    .sort((a, b) => a.inicio - b.inicio);
  return doPaciente[0]?.c ?? null;
}

// ---------------------------------------------------------------------------------------------------------------
// Parte que fala com o banco e o WhatsApp.

export type EnviarWhatsApp = (session: string, telefone: string, texto: string) => Promise<unknown>;

async function empresasLigadas(db: any): Promise<Map<string, { clinica: string }>> {
  const { data } = await db.from("app_settings").select("tenant_id, value").eq("key", CHAVE_CONFIRMACAO);
  const ligadas = (data || []).filter((r: any) => r?.value?.ativa === true);
  const mapa = new Map<string, { clinica: string }>();
  if (!ligadas.length) return mapa;
  const { data: empresas } = await db.from("tenants").select("id, name").in("id", ligadas.map((r: any) => r.tenant_id));
  for (const r of ligadas) mapa.set(r.tenant_id, { clinica: String((empresas || []).find((e: any) => e.id === r.tenant_id)?.name || "") });
  return mapa;
}

/** Número que conversa com o paciente: o do WhatsApp da empresa (não o pessoal de um colaborador). */
export async function sessaoDaEmpresa(db: any, tenantId: string): Promise<string | null> {
  const { data } = await db.from("whatsapp_instances").select("id, colaborador_id, finalidade, provider, status")
    .eq("tenant_id", tenantId).eq("status", "CONNECTED").neq("provider", "cloud_api").limit(20);
  const ok = (data || []).filter((i: any) => i.finalidade !== "interno");
  return (ok.find((i: any) => !i.colaborador_id) ?? ok[0])?.id ?? null;
}

export async function registrarNoChat(db: any, tenantId: string, sessao: string, telefone: string, texto: string) {
  const { data: contatos } = await db.from("chat_contacts").select("id, phone").eq("tenant_id", tenantId).eq("whatsapp_instance_id", sessao)
    .ilike("phone", `%${telefone.replace(/\D/g, "").slice(-8)}`).limit(5);
  const contato = (contatos || []).find((c: any) => mesmoTelefone(c.phone, telefone));
  if (!contato) return;
  await db.from("chat_messages").insert({ tenant_id: tenantId, contact_id: contato.id, whatsapp_instance_id: sessao, text: texto, sender: "human", status: "sent" });
  await db.from("chat_contacts").update({ last_message: texto.split("\n")[0], last_message_at: new Date().toISOString() }).eq("tenant_id", tenantId).eq("id", contato.id);
}

/** Roda a cada minuto (junto do /api/push/cron). Devolve só contagens. */
export async function lembretesDeConsulta(db: any, enviar: EnviarWhatsApp, agora = Date.now()): Promise<{ lembretes: number; falhas: number }> {
  const out = { lembretes: 0, falhas: 0 };
  const empresas = await empresasLigadas(db);
  if (!empresas.size) return out;
  const hojeLocal = new Date(agora + FUSO_MIN * MIN).toISOString().slice(0, 10);
  const depoisDeAmanha = new Date(agora + FUSO_MIN * MIN + 2 * 24 * HORA).toISOString().slice(0, 10);
  for (const [tenantId, cfg] of empresas) {
    const { data: consultas, error } = await db.from("appointments")
      .select("id, tenant_id, patient, phone, date, time, status, dr_name, confirmacao_status")
      .eq("tenant_id", tenantId).gte("date", hojeLocal).lte("date", depoisDeAmanha).limit(500);
    if (error) { console.error("[confirmacao-consulta]", error.message); continue; }
    const { data: feitos } = await db.from("consulta_lembretes").select("appointment_id, tipo").eq("tenant_id", tenantId)
      .in("appointment_id", (consultas || []).map((c: any) => c.id));
    const jaEnviados = new Set<string>((feitos || []).map((f: any) => `${f.appointment_id}|${f.tipo}`));
    const devidos = lembretesDevidos(consultas || [], jaEnviados, agora);
    if (!devidos.length) continue;
    const sessao = await sessaoDaEmpresa(db, tenantId);
    if (!sessao) { console.warn("[confirmacao-consulta] empresa sem WhatsApp conectado:", tenantId); continue; }
    for (const { consulta, tipo } of devidos) {
      // Reserva o lembrete antes de enviar: se duas rotinas rodarem juntas, a chave única deixa passar só uma.
      const { error: reserva } = await db.from("consulta_lembretes").insert({ tenant_id: tenantId, appointment_id: consulta.id, tipo, telefone: consulta.phone });
      if (reserva) continue;
      const texto = montarLembrete(consulta, cfg.clinica, tipo, agora);
      try {
        await enviar(sessao, String(consulta.phone).replace(/\D/g, ""), texto);
        await db.from("consulta_lembretes").update({ ok: true }).eq("appointment_id", consulta.id).eq("tipo", tipo);
        if (consulta.confirmacao_status !== "confirmada") await db.from("appointments").update({ confirmacao_status: "pendente" }).eq("id", consulta.id).eq("tenant_id", tenantId);
        await registrarNoChat(db, tenantId, sessao, String(consulta.phone), texto).catch(() => {});
        out.lembretes++;
      } catch (e: any) {
        await db.from("consulta_lembretes").update({ ok: false, erro: String(e?.message || "falha").slice(0, 200) }).eq("appointment_id", consulta.id).eq("tipo", tipo);
        out.falhas++;
      }
    }
  }
  return out;
}

/** Grava a resposta do paciente (WhatsApp ou portal) e devolve a mensagem para ele; null se não gravou. */
export async function aplicarResposta(db: any, tenantId: string, consulta: Consulta, resposta: Resposta, agora: number, canal: string): Promise<string | null> {
  const quando = `${consulta.date.slice(8, 10)}/${consulta.date.slice(5, 7)} às ${String(consulta.time).slice(0, 5)}`;
  let aviso: string;
  if (resposta === "confirmar") {
    const { error } = await db.from("appointments").update({ status: "Confirmado", confirmacao_status: "confirmada", confirmacao_em: new Date(agora).toISOString() })
      .eq("id", consulta.id).eq("tenant_id", tenantId);
    if (error) { console.error("[confirmacao-consulta]", error.message); return null; }
    aviso = `Presença confirmada! Te esperamos ${quando}. Até lá!`;
  } else {
    const { error } = await db.from("appointments").update({ confirmacao_status: "cancelada_paciente", confirmacao_em: new Date(agora).toISOString() })
      .eq("id", consulta.id).eq("tenant_id", tenantId);
    if (error) { console.error("[confirmacao-consulta]", error.message); return null; }
    aviso = "Tudo bem, obrigado por avisar! Nossa equipe vai entrar em contato para remarcar.";
    const { data: usuarios } = await db.from("users").select("id").eq("tenant_id", tenantId).neq("active", false).limit(50);
    if (usuarios?.length) {
      await db.from("notifications").insert(usuarios.map((u: any) => ({
        tenant_id: tenantId, user_id: u.id, type: "warning", link_url: "/app/clinica/agenda",
        title: "Paciente não vai à consulta",
        description: `${consulta.patient || "Um paciente"} avisou ${canal} que não poderá ir (${quando}). Ligue para remarcar.`,
      })));
    }
  }
  return aviso;
}

/**
 * Chamada pelo webhook do WhatsApp depois de gravar a mensagem. Devolve true se a mensagem era a resposta a um
 * lembrete de consulta (e foi tratada); false deixa o fluxo normal da conversa seguir.
 */
export async function tratarRespostaDeConsulta(db: any, enviar: EnviarWhatsApp, p: { tenantId: string; sessao: string; telefone: string; texto: string }, agora = Date.now()): Promise<boolean> {
  const resposta = lerResposta(p.texto);
  if (!resposta) return false;
  const ligadas = await empresasLigadas(db);
  if (!ligadas.has(p.tenantId)) return false;
  const { data: pendentes } = await db.from("appointments")
    .select("id, tenant_id, patient, phone, date, time, status, dr_name, confirmacao_status")
    .eq("tenant_id", p.tenantId).eq("confirmacao_status", "pendente").gte("date", new Date(agora + FUSO_MIN * MIN - 24 * HORA).toISOString().slice(0, 10)).limit(200);
  const consulta = consultaDaResposta(pendentes || [], p.telefone, agora);
  if (!consulta) return false;
  const aviso = await aplicarResposta(db, p.tenantId, consulta, resposta, agora, "pelo WhatsApp");
  if (!aviso) return false;
  try { await enviar(p.sessao, p.telefone.replace(/\D/g, ""), aviso); await registrarNoChat(db, p.tenantId, p.sessao, p.telefone, aviso); }
  catch (e: any) { console.error("[confirmacao-consulta] resposta ao paciente não saiu:", e?.message); }
  return true;
}

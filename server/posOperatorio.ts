// Pós-operatório automático.
//  * A equipe registra a cirurgia de um paciente. Nos dias combinados (1, 3, 7 e 30) ele recebe pelo WhatsApp o link
//    do checklist pós-operatório (server/fichaPaciente.ts cuida da resposta e dos alertas).
//  * 24 h sem resposta: a equipe é avisada para ligar.
//  * Mensagem solta do paciente com sinal de alarme ("estou com febre"): a equipe é avisada. O sistema não responde
//    nem avalia o caso; só chama uma pessoa.
import type { Express, RequestHandler } from "express";
import rateLimit from "express-rate-limit";
import type { SupabaseClient } from "@supabase/supabase-js";
import { MODELOS } from "../src/lib/fichaPaciente.js";
import { novoToken } from "./fichaPaciente.js";
import { mesmoTelefone, registrarNoChat, sessaoDaEmpresa, type EnviarWhatsApp } from "./confirmacaoConsulta.js";

export const DIAS_PADRAO = [1, 3, 7, 30];
const FUSO_MS = -3 * 3_600_000;
const DIA_MS = 86_400_000;
export const HORA_INICIAL = 9;
export const HORA_FINAL = 19;
/** Depois de quantos dias da cirurgia uma mensagem de alarme ainda chama a equipe. */
const JANELA_ALARME_DIAS = 45;

const hojeLocal = (agora: number) => new Date(agora + FUSO_MS).toISOString().slice(0, 10);
const horaLocal = (agora: number) => new Date(agora + FUSO_MS).getUTCHours();
const diasEntre = (de: string, ate: string) => Math.round((Date.parse(ate) - Date.parse(de)) / DIA_MS);
const primeiroNome = (n: unknown) => String(n || "").trim().split(/\s+/)[0] || "";

export function normalizarDias(v: unknown): number[] {
  const lista = Array.isArray(v) ? v : String(v ?? "").split(/[^0-9]+/);
  const dias = [...new Set(lista.map(Number).filter((n) => Number.isInteger(n) && n >= 1 && n <= 90))].sort((a, b) => a - b).slice(0, 10);
  return dias.length ? dias : DIAS_PADRAO;
}

/**
 * Qual dia deve sair agora (null = nenhum). Aceita um dia de atraso (rotina parada, envio que não coube no horário);
 * mais antigo que isso não é mandado em bloco.
 */
export function diaDevido(cirurgiaEm: string, dias: number[], jaCriados: number[], agora: number): number | null {
  const h = horaLocal(agora);
  if (h < HORA_INICIAL || h >= HORA_FINAL) return null;
  const passados = diasEntre(cirurgiaEm, hojeLocal(agora));
  const candidatos = dias.filter((d) => passados - d >= 0 && passados - d <= 1 && !jaCriados.includes(d));
  return candidatos.length ? Math.max(...candidatos) : null;
}

const semAcento = (s: string) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
const SINAIS = /\b(febre|febril|sangr\w*|falta de ar|dor no peito|muita dor|dor forte|dor insuportavel|doendo muito|pus|secrecao|inchad\w*|inchaco|desmai\w*|tontura forte|vomit\w*|necros\w*|abriu (o )?(ponto|corte)|pontos? abri\w*)\b/g;
const NEGACAO = /\b(sem|nao (tive|tenho|estou com|to com|senti|sinto|teve|tem)|nenhum\w*)\s+(\w+\s+){0,2}$/;

/** Há sinal de alarme no texto? "Sem febre" e "não tive sangramento" não contam. */
export function temSinalDeAlarme(texto: string): boolean {
  const t = semAcento(String(texto || "")).replace(/\s+/g, " ");
  for (const m of t.matchAll(SINAIS)) if (!NEGACAO.test(t.slice(0, m.index))) return true;
  return false;
}

export const textoDoConvite = (paciente: string, clinica: string, dia: number, link: string) =>
  `Olá${primeiroNome(paciente) ? `, ${primeiroNome(paciente)}` : ""}! ${clinica ? `Aqui é da ${clinica}. ` : ""}Como você está no ${dia}º dia depois do procedimento? Responda pelo link, leva 1 minuto:\n\n${link}\n\nSe estiver passando mal, não espere: ligue para o seu médico ou para o SAMU (192).`;

async function avisar(db: any, tenantId: string, titulo: string, descricao: string, soPara?: string | null) {
  const { data: usuarios } = await db.from("users").select("id, active, is_tenant_admin").eq("tenant_id", tenantId);
  const ativos = (usuarios || []).filter((u: any) => u.active !== false);
  let alvos = ativos.filter((u: any) => u.is_tenant_admin || (soPara && u.id === soPara));
  if (!alvos.length) alvos = ativos;
  if (!alvos.length) return;
  await db.from("notifications").insert(alvos.map((u: any) => ({ tenant_id: tenantId, user_id: u.id, type: "warning", link_url: "/app/clinicas/pacientes", title: titulo, description: descricao })));
}

/** Roda a cada minuto (junto do /api/push/cron). Devolve só contagens. */
export async function rodarPosOperatorio(db: any, enviar: EnviarWhatsApp, appUrl: string, agora = Date.now()): Promise<{ convites: number; semResposta: number }> {
  const out = { convites: 0, semResposta: 0 };
  const desde = new Date(agora + FUSO_MS - 92 * DIA_MS).toISOString().slice(0, 10);
  const { data: ativos, error } = await db.from("pos_operatorio").select("id, tenant_id, paciente_id, cirurgia_em, dias, criado_por").eq("ativo", true).gte("cirurgia_em", desde).limit(1000);
  if (error) { console.error("[pos-operatorio]", error.message); return out; }
  if (!ativos?.length) return out;

  const { data: fichas } = await db.from("paciente_formularios").select("id, acompanhamento_id, dia, status, criado_em, sem_resposta_avisado_em, paciente_id")
    .in("acompanhamento_id", ativos.map((a: any) => a.id));

  for (const a of ativos) {
    const dele = (fichas || []).filter((f: any) => f.acompanhamento_id === a.id);

    for (const f of dele) {
      if (f.status !== "aguardando" || f.sem_resposta_avisado_em || agora - Date.parse(f.criado_em) < DIA_MS) continue;
      // Marca antes de avisar: um aviso só por ficha.
      const { data: marcada } = await db.from("paciente_formularios").update({ sem_resposta_avisado_em: new Date(agora).toISOString() })
        .eq("id", f.id).is("sem_resposta_avisado_em", null).select("id").maybeSingle();
      if (!marcada) continue;
      const { data: p } = await db.from("pacientes").select("nome").eq("id", a.paciente_id).maybeSingle();
      await avisar(db, a.tenant_id, "Pós-operatório sem resposta", `${p?.nome || "Um paciente"} não respondeu o acompanhamento do ${f.dia}º dia. Vale ligar.`, a.criado_por);
      out.semResposta++;
    }

    const dia = diaDevido(a.cirurgia_em, a.dias || DIAS_PADRAO, dele.map((f: any) => f.dia), agora);
    if (dia === null) continue;
    const [{ data: paciente }, { data: empresa }] = await Promise.all([
      db.from("pacientes").select("nome, telefone").eq("id", a.paciente_id).maybeSingle(),
      db.from("tenants").select("name").eq("id", a.tenant_id).maybeSingle(),
    ]);
    const token = novoToken();
    // A chave única (acompanhamento, dia) faz a reserva: se duas rotinas rodarem juntas, só uma envia.
    const { error: reserva } = await db.from("paciente_formularios").insert({
      tenant_id: a.tenant_id, paciente_id: a.paciente_id, tipo: "pos_op", itens: MODELOS.pos_op, token, criado_por: a.criado_por,
      acompanhamento_id: a.id, dia, expira_em: new Date(agora + 3 * DIA_MS).toISOString(),
    });
    if (reserva) continue;
    let telefone = String(paciente?.telefone || "").replace(/\D/g, "");
    if (telefone.length === 10 || telefone.length === 11) telefone = `55${telefone}`;
    const sessao = telefone.length >= 12 ? await sessaoDaEmpresa(db, a.tenant_id) : null;
    const texto = textoDoConvite(paciente?.nome || "", empresa?.name || "", dia, `${appUrl}/ficha/${token}`);
    try {
      if (!sessao) throw new Error(telefone.length >= 12 ? "empresa sem WhatsApp conectado" : "paciente sem WhatsApp");
      await enviar(sessao, telefone, texto);
      await registrarNoChat(db, a.tenant_id, sessao, telefone, texto).catch(() => {});
      out.convites++;
    } catch (e: any) {
      console.warn("[pos-operatorio] convite não saiu:", e?.message);
      await avisar(db, a.tenant_id, "Pós-operatório não enviado", `Não foi possível enviar o acompanhamento do ${dia}º dia de ${paciente?.nome || "um paciente"}. Copie o link na ficha do paciente.`, a.criado_por);
    }
  }
  return out;
}

/** Chamada pelo webhook do WhatsApp. Só avisa a equipe; a conversa segue normal. */
export async function vigiarMensagemDePosOperatorio(db: any, p: { tenantId: string; telefone: string; texto: string }, agora = Date.now()): Promise<boolean> {
  if (!temSinalDeAlarme(p.texto)) return false;
  const desde = new Date(agora + FUSO_MS - JANELA_ALARME_DIAS * DIA_MS).toISOString().slice(0, 10);
  const { data: ativos } = await db.from("pos_operatorio").select("id, paciente_id, criado_por, alerta_avisado_em").eq("tenant_id", p.tenantId).eq("ativo", true).gte("cirurgia_em", desde).limit(500);
  if (!ativos?.length) return false;
  const { data: pacientes } = await db.from("pacientes").select("id, nome, telefone").eq("tenant_id", p.tenantId).in("id", ativos.map((a: any) => a.paciente_id));
  const paciente = (pacientes || []).find((x: any) => mesmoTelefone(x.telefone, p.telefone));
  if (!paciente) return false;
  const a = ativos.find((x: any) => x.paciente_id === paciente.id);
  // Várias mensagens seguidas geram um aviso só a cada 2 horas.
  if (a.alerta_avisado_em && agora - Date.parse(a.alerta_avisado_em) < 2 * 3_600_000) return false;
  await db.from("pos_operatorio").update({ alerta_avisado_em: new Date(agora).toISOString() }).eq("id", a.id);
  await avisar(db, p.tenantId, "Atenção: paciente operado escreveu", `${paciente.nome} mandou uma mensagem que pede atenção. Abra a conversa agora.`, a.criado_por);
  return true;
}

interface Deps { requireUser: RequestHandler; supabaseService: SupabaseClient | null }

export function registrarPosOperatorio(app: Express, { requireUser, supabaseService: db }: Deps) {
  const limite = rateLimit({ windowMs: 60_000, limit: 60, standardHeaders: true, legacyHeaders: false });
  const COLUNAS = "id, paciente_id, cirurgia_em, procedimento, dias, ativo, criado_em";

  app.get("/api/clinica/pos-operatorio", requireUser, limite, async (req: any, res) => {
    const { data, error } = await req.supabase.from("pos_operatorio").select(COLUNAS).eq("paciente_id", String(req.query.pacienteId || "")).order("cirurgia_em", { ascending: false }).limit(10);
    if (error) return res.status(500).json({ error: "Não foi possível carregar o acompanhamento." });
    res.json({ acompanhamentos: data || [] });
  });

  app.post("/api/clinica/pos-operatorio", requireUser, limite, async (req: any, res) => {
    if (!db) return res.status(503).json({ error: "Servidor indisponível." });
    const { pacienteId, cirurgiaEm, procedimento, dias } = req.body || {};
    const data = String(cirurgiaEm || "");
    if (!/^\d{4}-\d{2}-\d{2}$/.test(data) || Number.isNaN(Date.parse(data))) return res.status(400).json({ error: "Informe a data do procedimento." });
    if (Math.abs(diasEntre(data, hojeLocal(Date.now()))) > 90) return res.status(400).json({ error: "A data precisa estar a no máximo 90 dias de hoje." });
    // Lido com o login de quem pede: a RLS só devolve paciente da empresa dele.
    const { data: paciente } = await req.supabase.from("pacientes").select("id, tenant_id").eq("id", String(pacienteId || "")).maybeSingle();
    if (!paciente) return res.status(404).json({ error: "Paciente não encontrado." });
    const { data: ja } = await req.supabase.from("pos_operatorio").select("id").eq("paciente_id", paciente.id).eq("ativo", true).eq("cirurgia_em", data).maybeSingle();
    if (ja) return res.status(409).json({ error: "Já existe um acompanhamento deste paciente nessa data." });
    const { data: novo, error } = await db.from("pos_operatorio").insert({
      tenant_id: paciente.tenant_id, paciente_id: paciente.id, cirurgia_em: data, procedimento: String(procedimento || "").trim().slice(0, 160),
      dias: normalizarDias(dias), criado_por: req.user.id,
    }).select(COLUNAS).single();
    if (error) { console.error("[pos-operatorio] criar:", error.message); return res.status(500).json({ error: "Não foi possível iniciar o acompanhamento." }); }
    res.status(201).json({ acompanhamento: novo });
  });

  app.post("/api/clinica/pos-operatorio/:id/encerrar", requireUser, limite, async (req: any, res) => {
    if (!db) return res.status(503).json({ error: "Servidor indisponível." });
    const { data: a } = await req.supabase.from("pos_operatorio").select("id, tenant_id").eq("id", req.params.id).maybeSingle();
    if (!a) return res.status(404).json({ error: "Acompanhamento não encontrado." });
    const { error } = await db.from("pos_operatorio").update({ ativo: false }).eq("id", a.id).eq("tenant_id", a.tenant_id);
    if (error) return res.status(500).json({ error: "Não foi possível encerrar." });
    res.json({ ok: true });
  });
}

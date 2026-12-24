/**
 * Portal do paciente: ele entra com o número de WhatsApp cadastrado na clínica e um código de 6 dígitos, vê as
 * próximas consultas, confirma ou avisa que não vai, e abre as fichas pendentes.
 *  - Só abre em empresas que ligaram o portal (app_settings 'portal_paciente').
 *  - O pedido de código responde sempre igual, exista o número ou não (não revela quem é paciente).
 *  - Código vale 10 min e 5 tentativas; no máximo 3 por número a cada 15 min e 100 por empresa por hora.
 *  - No banco ficam só o resumo (hash) do código e da sessão. A sessão vale 12 h.
 * Quem tem o WhatsApp vê os pacientes cadastrados com aquele número (é o mesmo que já recebe os links deles).
 */
import { createHash, createHmac, randomBytes, randomInt, timingSafeEqual } from "node:crypto";
import type { Express, Request, RequestHandler, Response } from "express";
import rateLimit from "express-rate-limit";
import type { SupabaseClient } from "@supabase/supabase-js";
import { aplicarResposta, inicioDaConsulta, mesmoTelefone, sessaoDaEmpresa } from "./confirmacaoConsulta.js";
import { NOMES_FICHA, type TipoFicha } from "../src/lib/fichaPaciente.js";
import { registrarPasskeys } from "./portalPasskey.js";

export const CHAVE_PORTAL = "portal_paciente";
const MIN = 60_000;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const ENCERRADA = /finaliz|cancel|faltou|realizad/i;
/** Marca a sessão aberta por Face ID (não houve código). */
const SEM_CODIGO = "face-id";

const primeiroNome = (n: unknown) => String(n || "").trim().split(/\s+/)[0] || "";
/** Número do Brasil só com dígitos e sem o 55; "" se não parecer um telefone. */
export const telefoneLimpo = (v: unknown) => {
  let d = String(v ?? "").replace(/\D/g, "");
  if (d.startsWith("55") && d.length >= 12) d = d.slice(2);
  return d.length === 10 || d.length === 11 ? d : "";
};
/** Mesma pessoa escrevendo com ou sem o 9: a chave guarda DDD + 8 últimos. */
export const chaveDoTelefone = (t: string) => t.slice(0, 2) + t.slice(-8);
const sha = (v: string) => createHash("sha256").update(v).digest("hex");

interface Deps {
  requireUser: RequestHandler;
  resolveRequestedTenantId: (req: any, res: any) => Promise<string | null>;
  supabaseService: SupabaseClient | null;
  publicAppUrl: string;
  enviar: (session: string, telefone: string, texto: string) => Promise<unknown>;
  segredo: string;
  /** Só nos testes. */
  esperaMinimaMs?: number;
}

export function registrarPortalPaciente(app: Express, deps: Deps) {
  const { requireUser, resolveRequestedTenantId, supabaseService: db, publicAppUrl, enviar, segredo } = deps;
  const espera = deps.esperaMinimaMs ?? 1500;
  const hashDoCodigo = (tenantId: string, chave: string, codigo: string) => createHmac("sha256", segredo).update(`${tenantId}|${chave}|${codigo}`).digest("hex");
  const indisponivel = (res: Response) => res.status(503).json({ error: "Portal indisponível." });

  const ligado = async (tenantId: string) => {
    const { data } = await db!.from("app_settings").select("value").eq("tenant_id", tenantId).eq("key", CHAVE_PORTAL).maybeSingle();
    return (data as any)?.value?.ativo === true;
  };

  /** Pacientes da empresa com este WhatsApp. */
  const pacientesDo = async (tenantId: string, telefone: string) => {
    const { data } = await db!.from("pacientes").select("id, nome, telefone").eq("tenant_id", tenantId).ilike("telefone", `%${telefone.slice(-4)}`).limit(500);
    return (data || []).filter((p: any) => mesmoTelefone(p.telefone, telefone));
  };

  // ---------------------------------------------------------------------------------------------------------------
  // Liga/desliga (administrador da empresa).
  const limiteEquipe = rateLimit({ windowMs: MIN, limit: 30, standardHeaders: true, legacyHeaders: false });
  const equipe = async (req: any, res: any) => {
    const tenantId = await resolveRequestedTenantId(req, res);
    if (!tenantId) return null;
    const { data: u } = await db!.from("users").select("is_master, is_tenant_admin, tenant_id").eq("id", req.user.id).maybeSingle();
    const admin = (u as any)?.is_master === true || ((u as any)?.is_tenant_admin === true && (u as any)?.tenant_id === tenantId);
    return { tenantId, admin };
  };
  const situacao = async (tenantId: string, admin: boolean) => ({ ativo: await ligado(tenantId), admin, link: `${publicAppUrl}/paciente/${tenantId}` });

  app.get("/api/clinica/portal", requireUser, limiteEquipe, async (req: any, res) => {
    if (!db) return indisponivel(res);
    const c = await equipe(req, res);
    if (c) res.json(await situacao(c.tenantId, c.admin));
  });

  app.put("/api/clinica/portal", requireUser, limiteEquipe, async (req: any, res) => {
    if (!db) return indisponivel(res);
    const c = await equipe(req, res);
    if (!c) return;
    if (!c.admin) return res.status(403).json({ error: "Só o administrador liga ou desliga o portal." });
    const value = { ativo: req.body?.ativo === true };
    const { data: ja } = await db.from("app_settings").select("id").eq("tenant_id", c.tenantId).eq("key", CHAVE_PORTAL).maybeSingle();
    const { error } = ja
      ? await db.from("app_settings").update({ value }).eq("id", (ja as any).id).eq("tenant_id", c.tenantId)
      : await db.from("app_settings").insert({ id: randomBytes(16).toString("hex"), tenant_id: c.tenantId, key: CHAVE_PORTAL, value });
    if (error) { console.error("[portal] ligar:", error.message); return res.status(500).json({ error: "Não foi possível salvar." }); }
    res.json(await situacao(c.tenantId, true));
  });

  // ---------------------------------------------------------------------------------------------------------------
  // Público.
  const limite = (n: number) => rateLimit({ windowMs: MIN, limit: n, standardHeaders: true, legacyHeaders: false });
  const abrir = async (req: Request, res: Response) => {
    res.setHeader("Cache-Control", "no-store");
    if (!db || !segredo) { indisponivel(res); return null; }
    const tenantId = String(req.params.tenant);
    if (!UUID.test(tenantId) || !(await ligado(tenantId))) { res.status(404).json({ error: "Portal não encontrado." }); return null; }
    return tenantId;
  };
  const nomeDaClinica = async (tenantId: string) => (await db!.from("tenants").select("name, primary_color").eq("id", tenantId).maybeSingle()).data as any;

  app.get("/api/public-portal/:tenant", limite(60), async (req, res) => {
    const tenantId = await abrir(req, res);
    if (!tenantId) return;
    const t = await nomeDaClinica(tenantId);
    res.json({ clinica: t?.name || "", cor: t?.primary_color || null });
  });

  const mandarCodigo = async (tenantId: string, telefone: string) => {
    const chave = chaveDoTelefone(telefone), agora = Date.now();
    if (!(await pacientesDo(tenantId, telefone)).length) return;
    const { data: recentes } = await db!.from("paciente_acessos").select("id").eq("tenant_id", tenantId).neq("codigo_hash", SEM_CODIGO).eq("telefone", chave).gte("criado_em", new Date(agora - 15 * MIN).toISOString()).limit(3);
    const { data: daEmpresa } = await db!.from("paciente_acessos").select("id").eq("tenant_id", tenantId).neq("codigo_hash", SEM_CODIGO).gte("criado_em", new Date(agora - 60 * MIN).toISOString()).limit(100);
    if ((recentes || []).length >= 3 || (daEmpresa || []).length >= 100) return;
    const sessao = await sessaoDaEmpresa(db, tenantId);
    if (!sessao) return;
    const codigo = String(randomInt(0, 1_000_000)).padStart(6, "0");
    // Só o código mais novo vale.
    await db!.from("paciente_acessos").update({ usado_em: new Date(agora).toISOString() }).eq("tenant_id", tenantId).eq("telefone", chave).is("usado_em", null);
    const { error } = await db!.from("paciente_acessos").insert({ tenant_id: tenantId, telefone: chave, codigo_hash: hashDoCodigo(tenantId, chave, codigo), expira_em: new Date(agora + 10 * MIN).toISOString() });
    if (error) throw new Error(error.message);
    const t = await nomeDaClinica(tenantId);
    // O código não entra no histórico do chat: a equipe não precisa vê-lo.
    await enviar(sessao, `55${telefone}`, `Seu código para entrar no portal${t?.name ? ` da ${t.name}` : ""}: *${codigo}*\nVale por 10 minutos. Não passe para ninguém.`);
  };

  app.post("/api/public-portal/:tenant/codigo", limite(5), async (req, res) => {
    const tenantId = await abrir(req, res);
    if (!tenantId) return;
    const telefone = telefoneLimpo(req.body?.telefone);
    if (!telefone) return res.status(400).json({ error: "Informe o WhatsApp com DDD." });
    const inicio = Date.now();
    await mandarCodigo(tenantId, telefone).catch((e: any) => console.error("[portal] código:", e?.message));
    // Mesmo tempo de resposta com ou sem cadastro.
    await new Promise((r) => setTimeout(r, Math.max(0, espera - (Date.now() - inicio))));
    res.json({ ok: true, mensagem: "Se este número estiver cadastrado, o código chega no WhatsApp em instantes." });
  });

  app.post("/api/public-portal/:tenant/entrar", limite(10), async (req, res) => {
    const tenantId = await abrir(req, res);
    if (!tenantId) return;
    const telefone = telefoneLimpo(req.body?.telefone), codigo = String(req.body?.codigo || "").replace(/\D/g, "");
    const errado = () => res.status(401).json({ error: "Código errado ou vencido. Peça um novo." });
    if (!telefone || codigo.length !== 6) return errado();
    const chave = chaveDoTelefone(telefone), agora = Date.now();
    const { data } = await db!.from("paciente_acessos").select("id, codigo_hash, expira_em, tentativas")
      .eq("tenant_id", tenantId).eq("telefone", chave).is("usado_em", null).order("criado_em", { ascending: false }).limit(1);
    const a: any = data?.[0];
    if (!a || Date.parse(a.expira_em) < agora || a.tentativas >= 5) return errado();
    // Conta a tentativa antes de conferir; duas ao mesmo tempo não passam com a mesma contagem.
    const { data: contada } = await db!.from("paciente_acessos").update({ tentativas: a.tentativas + 1 }).eq("id", a.id).eq("tentativas", a.tentativas).select("id").maybeSingle();
    if (!contada) return errado();
    const esperado = Buffer.from(a.codigo_hash), recebido = Buffer.from(hashDoCodigo(tenantId, chave, codigo));
    if (esperado.length !== recebido.length || !timingSafeEqual(esperado, recebido)) return errado();
    const sessao = randomBytes(32).toString("base64url");
    const { data: usada } = await db!.from("paciente_acessos")
      .update({ usado_em: new Date(agora).toISOString(), sessao_hash: sha(sessao), sessao_expira_em: new Date(agora + 12 * 60 * MIN).toISOString() })
      .eq("id", a.id).is("usado_em", null).select("id").maybeSingle();
    if (!usada) return errado();
    res.json({ sessao });
  });

  /** Pacientes pela chave guardada no acesso (DDD + 8 últimos). */
  const pacientesDaChave = async (tenantId: string, chave: string) => {
    const { data: todos } = await db!.from("pacientes").select("id, nome, telefone").eq("tenant_id", tenantId).ilike("telefone", `%${chave.slice(-4)}`).limit(500);
    return (todos || []).filter((p: any) => { const t = telefoneLimpo(p.telefone); return t && chaveDoTelefone(t) === chave; });
  };

  /** Confere a sessão e devolve os pacientes daquele número. */
  const entrou = async (req: Request, res: Response) => {
    const tenantId = await abrir(req, res);
    if (!tenantId) return null;
    const sessao = String(req.headers.authorization || "").replace(/^Bearer\s+/i, "");
    const fora = () => { res.status(401).json({ error: "Entre de novo para continuar." }); return null; };
    if (!sessao) return fora();
    const { data: a } = await db!.from("paciente_acessos").select("telefone, sessao_expira_em").eq("tenant_id", tenantId).eq("sessao_hash", sha(sessao)).maybeSingle();
    if (!a || Date.parse((a as any).sessao_expira_em) < Date.now()) return fora();
    const telefone = (a as any).telefone as string; // DDD + 8 últimos
    const pacientes = await pacientesDaChave(tenantId, telefone);
    if (!pacientes.length) return fora();
    return { tenantId, telefone, pacientes };
  };

  /** Consultas de hoje em diante dos pacientes da sessão (pelo cadastro ou pelo telefone da consulta). */
  const consultasDe = async (tenantId: string, pacientes: any[]) => {
    const desde = new Date(Date.now() - 27 * 60 * MIN).toISOString().slice(0, 10);
    const { data } = await db!.from("appointments").select("id, tenant_id, patient, patient_id, phone, date, time, status, type, dr_name, confirmacao_status")
      .eq("tenant_id", tenantId).gte("date", desde).order("date").limit(1000);
    const ids = new Set(pacientes.map((p) => p.id));
    return (data || []).filter((c: any) => (c.patient_id && ids.has(c.patient_id)) || (!c.patient_id && pacientes.some((p) => mesmoTelefone(p.telefone, c.phone))));
  };
  const podeResponder = (c: any) => !ENCERRADA.test(String(c.status || "")) && (inicioDaConsulta(c.date, c.time) ?? 0) > Date.now();

  app.get("/api/public-portal/:tenant/painel", limite(60), async (req, res) => {
    const s = await entrou(req, res);
    if (!s) return;
    const [t, consultas, { data: fichas }] = await Promise.all([
      nomeDaClinica(s.tenantId),
      consultasDe(s.tenantId, s.pacientes),
      db!.from("paciente_formularios").select("paciente_id, tipo, status, token, expira_em, respondido_em, criado_em").eq("tenant_id", s.tenantId)
        .in("paciente_id", s.pacientes.map((p: any) => p.id)).order("criado_em", { ascending: false }).limit(50),
    ]);
    const nomeDe = (id: string) => primeiroNome(s.pacientes.find((p: any) => p.id === id)?.nome);
    res.json({
      clinica: t?.name || "", cor: t?.primary_color || null,
      nomes: [...new Set(s.pacientes.map((p: any) => primeiroNome(p.nome)))],
      consultas: consultas.filter((c: any) => !ENCERRADA.test(String(c.status || ""))).map((c: any) => ({
        id: c.id, data: c.date, hora: String(c.time).slice(0, 5), tipo: c.type || "Consulta", profissional: c.dr_name || "",
        confirmacao: c.confirmacao_status || (c.status === "Confirmado" ? "confirmada" : null), podeResponder: podeResponder(c),
      })),
      fichas: (fichas || []).filter((f: any) => f.status === "respondido" || Date.parse(f.expira_em) > Date.now()).map((f: any) => ({
        titulo: NOMES_FICHA[f.tipo as TipoFicha], paciente: nomeDe(f.paciente_id), respondidaEm: f.respondido_em,
        caminho: f.status === "aguardando" ? `/ficha/${f.token}` : null,
      })),
    });
  });

  app.post("/api/public-portal/:tenant/consultas/:id", limite(20), async (req, res) => {
    const s = await entrou(req, res);
    if (!s) return;
    const resposta = req.body?.resposta;
    if (resposta !== "confirmar" && resposta !== "cancelar") return res.status(400).json({ error: "Escolha confirmar ou avisar que não vai." });
    const consulta = (await consultasDe(s.tenantId, s.pacientes)).find((c: any) => c.id === req.params.id);
    if (!consulta) return res.status(404).json({ error: "Consulta não encontrada." });
    if (!podeResponder(consulta)) return res.status(409).json({ error: "Esta consulta não aceita mais resposta. Fale com a clínica." });
    if (consulta.confirmacao_status === (resposta === "confirmar" ? "confirmada" : "cancelada_paciente")) return res.json({ ok: true, mensagem: "Já estava registrado." });
    const mensagem = await aplicarResposta(db, s.tenantId, consulta, resposta, Date.now(), "pelo portal");
    if (!mensagem) return res.status(500).json({ error: "Não foi possível registrar. Tente de novo." });
    res.json({ ok: true, mensagem });
  });

  registrarPasskeys(app, {
    db, publicAppUrl, segredo, limite, abrir, entrou, pacientesDoTelefone: pacientesDaChave, nomeDaClinica,
    novaSessao: async (tenantId, chave) => {
      const sessao = randomBytes(32).toString("base64url"), agora = Date.now();
      const { error } = await db!.from("paciente_acessos").insert({
        tenant_id: tenantId, telefone: chave, codigo_hash: SEM_CODIGO, expira_em: new Date(agora).toISOString(), usado_em: new Date(agora).toISOString(),
        sessao_hash: sha(sessao), sessao_expira_em: new Date(agora + 12 * 60 * MIN).toISOString(),
      });
      return error ? null : sessao;
    },
  });
}

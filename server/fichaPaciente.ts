/**
 * Fichas do paciente por link (anamnese, pré e pós-operatório).
 *  - /api/clinica/fichas: a equipe cria, lista, envia e cancela (com login; o acesso ao paciente é conferido pela RLS).
 *  - /api/public-ficha/:token: o paciente abre e responde, sem login, só pelo token do link. A resposta vale uma vez.
 * São dados de saúde: a página pública recebe só o primeiro nome, o nome da clínica e as perguntas; os avisos à
 * equipe não levam nenhuma resposta, e nada das respostas vai para o log.
 */
import { randomBytes } from "node:crypto";
import type { Express, RequestHandler, Response } from "express";
import rateLimit from "express-rate-limit";
import type { SupabaseClient } from "@supabase/supabase-js";
import { enviarLinkPorWhatsApp, type EnvioWhatsApp } from "./assinaturaWhatsApp.js";
import { DIAS_DE_VALIDADE, NOMES_FICHA, alertas, ehTipoFicha, montarItens, validarRespostas, type Pergunta, type TipoFicha } from "../src/lib/fichaPaciente.js";

const TOKEN = /^[A-Za-z0-9_-]{43}$/;
export const novoToken = () => randomBytes(32).toString("base64url");
export const tokenDeFichaValido = (t: unknown) => typeof t === "string" && TOKEN.test(t);

const COLUNAS = "id, tenant_id, paciente_id, tipo, itens, respostas, status, token, criado_por, criado_em, expira_em, respondido_em";
const primeiroNome = (n: unknown) => String(n || "").trim().split(/\s+/)[0] || "";
const vencida = (f: any, agora = Date.now()) => Date.parse(f.expira_em) < agora;

interface Deps {
  requireUser: RequestHandler;
  supabaseService: SupabaseClient | null;
  publicAppUrl: string;
  whatsapp: EnvioWhatsApp;
}

export function registrarFichasPaciente(app: Express, { requireUser, supabaseService: db, publicAppUrl, whatsapp }: Deps) {
  const linkDe = (token: string) => `${publicAppUrl}/ficha/${token}`;
  const paraEquipe = (f: any) => ({ ...f, token: undefined, link: f.status === "aguardando" && !vencida(f) ? linkDe(f.token) : null });
  const indisponivel = (res: Response) => res.status(503).json({ error: "Servidor indisponível." });
  const limiteEquipe = rateLimit({ windowMs: 60_000, limit: 60, standardHeaders: true, legacyHeaders: false });

  app.get("/api/clinica/fichas", requireUser, limiteEquipe, async (req: any, res) => {
    const pacienteId = String(req.query.pacienteId || "");
    if (!pacienteId) return res.status(400).json({ error: "Informe o paciente." });
    const { data, error } = await req.supabase.from("paciente_formularios").select(COLUNAS)
      .eq("paciente_id", pacienteId).order("criado_em", { ascending: false }).limit(50);
    if (error) { console.error("[fichas] lista:", error.message); return res.status(500).json({ error: "Não foi possível carregar as fichas." }); }
    res.json({ fichas: (data || []).map(paraEquipe) });
  });

  app.post("/api/clinica/fichas", requireUser, limiteEquipe, async (req: any, res) => {
    if (!db) return indisponivel(res);
    const { pacienteId, tipo, incluir, extras } = req.body || {};
    if (!ehTipoFicha(tipo)) return res.status(400).json({ error: "Escolha o tipo de ficha." });
    // Lido com o login de quem pede: a RLS só devolve paciente da empresa dele.
    const { data: paciente } = await req.supabase.from("pacientes").select("id, tenant_id").eq("id", String(pacienteId || "")).maybeSingle();
    if (!paciente) return res.status(404).json({ error: "Paciente não encontrado." });
    const itens = montarItens(tipo, incluir, extras);
    if (!itens.length) return res.status(400).json({ error: "A ficha precisa de pelo menos um item." });
    const { data, error } = await db.from("paciente_formularios").insert({
      tenant_id: paciente.tenant_id, paciente_id: paciente.id, tipo, itens, token: novoToken(), criado_por: req.user.id,
      expira_em: new Date(Date.now() + DIAS_DE_VALIDADE * 86_400_000).toISOString(),
    }).select(COLUNAS).single();
    if (error) { console.error("[fichas] criar:", error.message); return res.status(500).json({ error: "Não foi possível criar a ficha." }); }
    res.status(201).json({ ficha: paraEquipe(data) });
  });

  app.post("/api/clinica/fichas/:id/enviar", requireUser, limiteEquipe, async (req: any, res) => {
    if (!db) return indisponivel(res);
    const { data: f } = await req.supabase.from("paciente_formularios").select(COLUNAS).eq("id", req.params.id).maybeSingle();
    if (!f) return res.status(404).json({ error: "Ficha não encontrada." });
    if (f.status !== "aguardando" || vencida(f)) return res.status(409).json({ error: "Esta ficha já foi respondida ou venceu. Crie uma nova." });
    const { data: paciente } = await req.supabase.from("pacientes").select("nome, telefone").eq("id", f.paciente_id).maybeSingle();
    let telefone = String(paciente?.telefone || "").replace(/\D/g, "");
    if (telefone.length === 10 || telefone.length === 11) telefone = `55${telefone}`;
    if (telefone.length < 12) return res.status(400).json({ error: "O paciente está sem WhatsApp cadastrado. Copie o link e envie por outro meio." });
    const nome = primeiroNome(paciente?.nome);
    const r = await enviarLinkPorWhatsApp(db, whatsapp, {
      tenantId: f.tenant_id, userId: req.user.id, soMeus: false, telefone,
      texto: `Olá${nome ? `, ${nome}` : ""}! Preencha sua ficha (${NOMES_FICHA[f.tipo as TipoFicha]}) pelo link abaixo. Ele vale por ${DIAS_DE_VALIDADE} dias.\n\n${linkDe(f.token)}`,
    });
    res.json(r);
  });

  app.delete("/api/clinica/fichas/:id", requireUser, limiteEquipe, async (req: any, res) => {
    if (!db) return indisponivel(res);
    const { data: f } = await req.supabase.from("paciente_formularios").select("id, tenant_id, status").eq("id", req.params.id).maybeSingle();
    if (!f) return res.status(404).json({ error: "Ficha não encontrada." });
    // Ficha respondida é registro clínico: não se apaga por aqui.
    if (f.status !== "aguardando") return res.status(409).json({ error: "Ficha já respondida não pode ser cancelada." });
    const { error } = await db.from("paciente_formularios").delete().eq("id", f.id).eq("tenant_id", f.tenant_id).eq("status", "aguardando");
    if (error) return res.status(500).json({ error: "Não foi possível cancelar a ficha." });
    res.json({ ok: true });
  });

  // ---------------------------------------------------------------------------------------------------------------
  // Página do paciente (sem login).
  const ler = rateLimit({ windowMs: 60_000, limit: 60, standardHeaders: true, legacyHeaders: false });
  const gravar = rateLimit({ windowMs: 60_000, limit: 20, standardHeaders: true, legacyHeaders: false });
  const naoEncontrada = (res: Response) => res.status(404).json({ error: "Link não encontrado ou vencido. Peça um novo link à clínica." });
  const porToken = async (token: string) => (await db!.from("paciente_formularios").select(COLUNAS).eq("token", token).maybeSingle()).data;

  app.get("/api/public-ficha/:token", ler, async (req, res) => {
    res.setHeader("Cache-Control", "no-store");
    if (!db) return indisponivel(res);
    if (!tokenDeFichaValido(req.params.token)) return naoEncontrada(res);
    const f: any = await porToken(req.params.token);
    if (!f || (f.status === "aguardando" && vencida(f))) return naoEncontrada(res);
    const [{ data: empresa }, { data: paciente }] = await Promise.all([
      db.from("tenants").select("name, primary_color").eq("id", f.tenant_id).maybeSingle(),
      db.from("pacientes").select("nome").eq("id", f.paciente_id).maybeSingle(),
    ]);
    const respondida = f.status !== "aguardando";
    res.json({
      clinica: empresa?.name || "", cor: empresa?.primary_color || null, paciente: primeiroNome(paciente?.nome),
      tipo: f.tipo, titulo: NOMES_FICHA[f.tipo as TipoFicha], respondida, itens: respondida ? [] : f.itens,
    });
  });

  app.post("/api/public-ficha/:token", gravar, async (req, res) => {
    res.setHeader("Cache-Control", "no-store");
    if (!db) return indisponivel(res);
    if (!tokenDeFichaValido(req.params.token)) return naoEncontrada(res);
    if (req.body?.consentimento !== true) return res.status(400).json({ error: "Marque que você autoriza a clínica a usar as respostas." });
    const f: any = await porToken(req.params.token);
    if (!f || vencida(f)) return naoEncontrada(res);
    if (f.status !== "aguardando") return res.status(409).json({ error: "Esta ficha já foi enviada. Obrigado!" });
    const itens = f.itens as Pergunta[];
    const v = validarRespostas(itens, req.body?.respostas);
    if (v.ok === false) return res.status(400).json({ error: v.erro, pergunta: v.pergunta });
    const agora = new Date().toISOString();
    // O filtro por status garante uma resposta só, mesmo com dois envios ao mesmo tempo.
    const { data: gravada, error } = await db.from("paciente_formularios")
      .update({ respostas: v.respostas, status: "respondido", respondido_em: agora, consentimento_em: agora })
      .eq("id", f.id).eq("status", "aguardando").select("id").maybeSingle();
    if (error) { console.error("[fichas] responder:", error.message); return res.status(500).json({ error: "Não foi possível enviar. Tente de novo." }); }
    if (!gravada) return res.status(409).json({ error: "Esta ficha já foi enviada. Obrigado!" });
    await avisarEquipe(db, f, alertas(itens, v.respostas).length).catch((e: any) => console.error("[fichas] aviso à equipe:", e?.message));
    await preencherAlergias(db, f, v.respostas.alergias).catch((e: any) => console.error("[fichas] alergias:", e?.message));
    res.json({ ok: true, urgente: f.tipo === "pos_op" && alertas(itens, v.respostas).length > 0 });
  });
}

/** Avisa quem criou a ficha e os administradores. O aviso não leva nenhuma resposta. */
async function avisarEquipe(db: SupabaseClient, f: any, quantosAlertas: number) {
  const [{ data: usuarios }, { data: paciente }] = await Promise.all([
    db.from("users").select("id, active, is_tenant_admin").eq("tenant_id", f.tenant_id),
    db.from("pacientes").select("nome").eq("id", f.paciente_id).maybeSingle(),
  ]);
  const ativos = (usuarios ?? []).filter((u: any) => u.active !== false);
  let alvos = ativos.filter((u: any) => u.id === f.criado_por || u.is_tenant_admin);
  if (!alvos.length) alvos = ativos;
  if (!alvos.length) return;
  const nome = (paciente as any)?.nome || "Um paciente";
  const ficha = NOMES_FICHA[f.tipo as TipoFicha];
  await db.from("notifications").insert(alvos.map((u: any) => ({
    tenant_id: f.tenant_id, user_id: u.id, link_url: "/app/clinicas/pacientes",
    type: quantosAlertas ? "warning" : "info",
    title: quantosAlertas ? "Atenção: ficha com alerta" : "Ficha respondida",
    description: quantosAlertas ? `${nome} respondeu "${ficha}" e há resposta que pede atenção. Abra a ficha.` : `${nome} respondeu "${ficha}".`,
  })));
}

/** Alergia informada na anamnese entra no cadastro só se o campo estiver vazio (nunca troca o que a equipe escreveu). */
async function preencherAlergias(db: SupabaseClient, f: any, alergias: unknown) {
  const texto = String(alergias || "").trim();
  if (f.tipo !== "anamnese" || !texto || /^(n[aã]o|nenhuma?)\.?$/i.test(texto)) return;
  await db.from("pacientes").update({ alergias: texto }).eq("id", f.paciente_id).eq("tenant_id", f.tenant_id).or("alergias.is.null,alergias.eq.");
}

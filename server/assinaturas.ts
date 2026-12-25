// Assinatura eletrônica de documentos usando uma instância própria do Documenso (https://github.com/documenso/documenso),
// acessada só pela API — o código dele (AGPL) não entra aqui.
//
// Fluxo: a tela manda o PDF e quem assina → o servidor acrescenta uma folha de assinaturas no fim (ninguém precisa posicionar
// campo), cria o "envelope" no Documenso, envia e guarda o vínculo em public.assinaturas. O Documenso avisa por webhook;
// o aviso é só um sinal: o estado é sempre relido pela API com o nosso token.
//
// Configuração (só no servidor): DOCUMENSO_URL, DOCUMENSO_API_TOKEN, DOCUMENSO_WEBHOOK_SECRET. Sem as duas primeiras fica desligado.

import { mensagemDeAssinatura, telefoneWhatsApp } from "../src/lib/mensagemAssinatura.js";
import { enviarLinkPorWhatsApp, type EnvioWhatsApp } from "./assinaturaWhatsApp.js";
import { marcaDaEmpresa } from "./emailCampaigns.js";
import { logoDaEmpresa } from "./faturaPdf.js";
import { corDeFundo, logoComFundo } from "./logoFundo.js";
import { AGRADECIMENTO_PADRAO, buscarPadrao, CHAVE_PADRAO, empresaPodeAssinar, lerPadrao } from "./assinaturaPadrao.js";
import { efetivarPropostaAceita } from "./propostaAceita.js";
import { Router } from "express";
import type { NextFunction, Response } from "express";
import type { SupabaseClient } from "@supabase/supabase-js";
import { createHash, randomUUID, timingSafeEqual } from "crypto";
import rateLimit from "express-rate-limit";
import { PDFDocument, StandardFonts, rgb } from "pdf-lib";
import { modulosDoCargo, restritoAosProprios } from "../src/lib/cargosUsuario.js";
import { gerarContratoSpy, lerDadosContrato, TENANTS_COM_CONTRATO_SPY } from "./modelos/contratoSpy.js";
import { CLAUSULAS } from "./modelos/textoContratoSpy.js";

/** A Vercel recusa corpo acima de 4,5 MB e o PDF viaja em base64 (+33%). */
export const MAX_PDF_BYTES = 3 * 1024 * 1024;
export const MAX_SIGNATARIOS = 10;
const POR_FOLHA = 4;
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export type Config = { url: string; token: string; webhookSecret?: string };
export function lerConfigAssinatura(env: Record<string, string | undefined> = process.env): Config | null {
  const url = env.DOCUMENSO_URL?.trim().replace(/\/+$/, "");
  const token = env.DOCUMENSO_API_TOKEN?.trim();
  return url && token ? { url, token, webhookSecret: env.DOCUMENSO_WEBHOOK_SECRET?.trim() || undefined } : null;
}

const ehPdf = (b: Buffer) => b.length >= 100 && b.subarray(0, 5).toString() === "%PDF-";

/** Recebe PDF ou Word e devolve PDF. O Word passa pelo conversor próprio (Gotenberg). */
export async function arquivoEmPdf(base64: unknown, nome: unknown, env: Record<string, string | undefined> = process.env, f: typeof fetch = fetch): Promise<Buffer> {
  let bytes = Buffer.from(String(base64 ?? ""), "base64");
  if (!ehPdf(bytes)) {
    const extensao = /\.(docx?|odt)$/i.exec(String(nome ?? ""))?.[1]?.toLowerCase();
    if (!extensao || bytes.length < 100) throw new ErroAssinatura(400, "Envie um arquivo PDF ou Word.");
    if (bytes.length > MAX_PDF_BYTES) throw new ErroAssinatura(413, "O arquivo passa de 3 MB.");
    const url = env.GOTENBERG_URL?.trim().replace(/\/+$/, "");
    if (!url) throw new ErroAssinatura(503, "A conversão de Word não está ativa. No Word, use Salvar como PDF e envie o PDF.");
    const form = new FormData();
    form.append("files", new Blob([bytes as any]), `documento.${extensao}`);
    const credencial = Buffer.from(`${env.GOTENBERG_USER ?? ""}:${env.GOTENBERG_PASSWORD ?? ""}`).toString("base64");
    const r = await f(`${url}/forms/libreoffice/convert`, { method: "POST", headers: { Authorization: `Basic ${credencial}` }, body: form, signal: AbortSignal.timeout(40000) }).catch(() => null);
    if (!r?.ok) throw new ErroAssinatura(502, "Não foi possível converter o Word. Tente de novo ou envie em PDF.");
    bytes = Buffer.from(await r.arrayBuffer());
    if (!ehPdf(bytes)) throw new ErroAssinatura(502, "Não foi possível converter o Word. Tente de novo ou envie em PDF.");
  }
  if (bytes.length > MAX_PDF_BYTES) throw new ErroAssinatura(413, "O PDF passa de 3 MB.");
  return bytes;
}

export type Signatario = { nome: string; email: string; telefone?: string };
export function validarSignatarios(bruto: unknown): { ok: boolean; erro?: string; lista: Signatario[] } {
  const lista: Signatario[] = (Array.isArray(bruto) ? bruto : []).map((s: any) => {
    const telefone = telefoneWhatsApp(s?.telefone);
    return { nome: String(s?.nome ?? "").trim().slice(0, 120), email: String(s?.email ?? "").trim().toLowerCase().slice(0, 254), ...(telefone ? { telefone } : {}) };
  });
  if (!lista.length) return { ok: false, erro: "Informe pelo menos uma pessoa para assinar.", lista };
  if (lista.length > MAX_SIGNATARIOS) return { ok: false, erro: `No máximo ${MAX_SIGNATARIOS} pessoas por documento.`, lista };
  if (lista.some((s) => !s.nome || !EMAIL.test(s.email))) return { ok: false, erro: "Cada pessoa precisa de nome e e-mail válidos.", lista };
  if (new Set(lista.map((s) => s.email)).size !== lista.length) return { ok: false, erro: "Há e-mails repetidos.", lista };
  return { ok: true, lista };
}

/** As fontes padrão do PDF só escrevem Latin-1: tira emoji e afins para não derrubar o envio. */
const latin = (t: string) => t.replace(/[^\x20-\x7E\xA0-\xFF]/g, "").trim();

export type Campo = { type: "SIGNATURE" | "DATE"; identifier: number; page: number; positionX: number; positionY: number; width: number; height: number };

/** Acrescenta a(s) folha(s) de assinatura e devolve o PDF novo + os campos de cada pessoa (posições em % da página, Y a partir do topo). */
export type MarcaDaFolha = { nome?: string; cor?: string | null; logo?: string };

export async function montarPdfComAssinaturas(pdf: Uint8Array, titulo: string, signatarios: Signatario[], marca: MarcaDaFolha = {}, assinaturaSalva = ""): Promise<{ bytes: Uint8Array; campos: Campo[][] }> {
  const doc = await PDFDocument.load(pdf); // PDF protegido por senha lança aqui
  const fonte = await doc.embedFont(StandardFonts.Helvetica);
  const negrito = await doc.embedFont(StandardFonts.HelveticaBold);
  const [L, A] = [595.28, 841.89]; // A4
  // Folha de assinaturas com a cor e a logo de quem envia (o PDF só aceita PNG e JPG).
  const hex = /^#([0-9a-f]{6})$/i.exec(marca.cor ?? "")?.[1];
  const cor = hex ? rgb(parseInt(hex.slice(0, 2), 16) / 255, parseInt(hex.slice(2, 4), 16) / 255, parseInt(hex.slice(4), 16) / 255) : null;
  const imagem = /^data:image\/(png|jpe?g);base64,(.+)$/.exec(marca.logo ?? "");
  const logo = imagem
    ? await (imagem[1] === "png" ? doc.embedPng(Buffer.from(imagem[2], "base64")) : doc.embedJpg(Buffer.from(imagem[2], "base64"))).catch(() => null)
    : null;
  // Com assinatura salva, o primeiro da lista é a empresa: sai assinado e sem campo para preencher.
  const salva = assinaturaSalva ? await doc.embedPng(assinaturaSalva) : null;
  const campos: Campo[][] = [];
  let folha = doc.getPageCount();
  let pagina: ReturnType<PDFDocument["addPage"]> | null = null;
  signatarios.forEach((s, i) => {
    const posicao = i % POR_FOLHA;
    if (posicao === 0) {
      pagina = doc.addPage([L, A]);
      folha = doc.getPageCount();
      if (cor) pagina.drawRectangle({ x: 0, y: A - 8, width: L, height: 8, color: cor });
      if (logo) {
        const t = logo.scaleToFit(130, 44);
        // Logo de letras claras não aparece no papel branco.
        if (corDeFundo(marca.logo ?? "")?.cor === "#17111F") pagina.drawRectangle({ x: L - 66 - t.width, y: A - 86, width: t.width + 12, height: t.height + 12, color: rgb(0.09, 0.067, 0.12) });
        pagina.drawImage(logo, { x: L - 60 - t.width, y: A - 80, width: t.width, height: t.height });
      } else if (marca.nome) {
        const nome = latin(marca.nome).slice(0, 40);
        pagina.drawText(nome, { x: L - 60 - negrito.widthOfTextAtSize(nome, 12), y: A - 70, size: 12, font: negrito, ...(cor ? { color: cor } : {}) });
      }
      pagina.drawText("Assinaturas", { x: 60, y: A - 70, size: 18, font: negrito });
      pagina.drawText(latin(titulo).slice(0, 80), { x: 60, y: A - 92, size: 10, font: fonte, color: rgb(0.35, 0.35, 0.35) });
    }
    const topo = 18 + posicao * 19; // % a partir do topo
    const yLinha = A - ((topo + 8.5) / 100) * A;
    pagina!.drawLine({ start: { x: 0.1 * L, y: yLinha }, end: { x: 0.55 * L, y: yLinha }, thickness: 0.8 });
    pagina!.drawText(latin(s.nome).slice(0, 60), { x: 0.1 * L, y: yLinha - 14, size: 10, font: negrito });
    pagina!.drawText(latin(s.email).slice(0, 70), { x: 0.1 * L, y: yLinha - 27, size: 9, font: fonte, color: rgb(0.35, 0.35, 0.35) });
    pagina!.drawText("Data", { x: 0.62 * L, y: yLinha - 14, size: 9, font: fonte, color: rgb(0.35, 0.35, 0.35) });
    pagina!.drawLine({ start: { x: 0.62 * L, y: yLinha }, end: { x: 0.85 * L, y: yLinha }, thickness: 0.8 });
    if (i === 0 && salva) {
      const t = salva.scaleToFit(0.4 * L, 0.07 * A);
      pagina!.drawImage(salva, { x: 0.1 * L + 10, y: yLinha + 2, width: t.width, height: t.height });
      pagina!.drawText(new Date().toLocaleDateString("pt-BR", { timeZone: "America/Sao_Paulo" }), { x: 0.62 * L + 8, y: yLinha + 4, size: 10, font: fonte });
      campos.push([]);
      return;
    }
    campos.push([
      { type: "SIGNATURE", identifier: 0, page: folha, positionX: 10, positionY: topo, width: 45, height: 8 },
      { type: "DATE", identifier: 0, page: folha, positionX: 62, positionY: topo + 4, width: 23, height: 4 },
    ]);
  });
  return { bytes: await doc.save(), campos };
}

export type StatusAssinatura = "enviado" | "parcial" | "concluido" | "recusado" | "cancelado";
export function statusDe(envelope: any): StatusAssinatura {
  const s = String(envelope?.status || "").toUpperCase();
  if (s === "COMPLETED") return "concluido";
  if (s === "REJECTED") return "recusado";
  if (s === "CANCELLED") return "cancelado";
  return (envelope?.recipients ?? []).some((r: any) => r?.signingStatus === "SIGNED") ? "parcial" : "enviado";
}

/** Junta o que já tínhamos (com o link de cada um) com o que o Documenso diz agora. */
export function atualizarSignatarios(atuais: any[], envelope: any) {
  const porEmail = new Map((envelope?.recipients ?? []).map((r: any) => [String(r.email).toLowerCase(), r]));
  return (atuais ?? []).map((s: any) => {
    if (s.preAssinado) return s; // não está no Documenso (e o e-mail pode coincidir com o de outra pessoa)
    const r: any = porEmail.get(String(s.email).toLowerCase());
    return r ? { ...s, status: r.signingStatus, assinadoEm: r.signedAt ?? null } : s;
  });
}

export class ErroAssinatura extends Error {
  constructor(public status: number, mensagem: string) { super(mensagem); }
}

export function criarClienteDocumenso(cfg: Config, f: typeof fetch = fetch) {
  const chamar = async (metodo: string, caminho: string, corpo?: any): Promise<globalThis.Response> => {
    const form = typeof FormData !== "undefined" && corpo instanceof FormData;
    const r = await f(`${cfg.url}/api/v2${caminho}`, {
      method: metodo,
      headers: { Authorization: cfg.token, ...(corpo && !form ? { "content-type": "application/json" } : {}) },
      body: corpo ? (form ? corpo : JSON.stringify(corpo)) : undefined,
      signal: AbortSignal.timeout(25000),
    });
    if (!r.ok) {
      let msg = "";
      try { msg = String(((await r.json()) as any)?.message || "").slice(0, 200); } catch { /* sem corpo */ }
      throw new ErroAssinatura(r.status, `Documenso respondeu ${r.status}${msg ? `: ${msg}` : ""}`);
    }
    return r;
  };
  return {
    async criar(payload: any, pdf: Uint8Array, nome: string): Promise<string> {
      const form = new FormData();
      form.append("payload", JSON.stringify(payload));
      form.append("files", new Blob([pdf as any], { type: "application/pdf" }), nome);
      return ((await (await chamar("POST", "/envelope/create", form)).json()) as any).id;
    },
    enviar: async (envelopeId: string, meta: any) => (await (await chamar("POST", "/envelope/distribute", { envelopeId, meta })).json()) as any,
    obter: async (envelopeId: string) => (await (await chamar("GET", `/envelope/${encodeURIComponent(envelopeId)}`)).json()) as any,
    cancelar: async (envelopeId: string) => { await chamar("POST", "/envelope/cancel", { envelopeId }); },
    excluir: async (envelopeId: string) => { await chamar("POST", "/envelope/delete", { envelopeId }); },
    baixar: async (itemId: string) => Buffer.from(await (await chamar("GET", `/envelope/item/${encodeURIComponent(itemId)}/download?version=signed`)).arrayBuffer()),
  };
}
export type ClienteDocumenso = ReturnType<typeof criarClienteDocumenso>;

const confere = (a: string | undefined, b: string | undefined) => {
  if (!a || !b) return false;
  const h = (x: string) => createHash("sha256").update(x).digest();
  return timingSafeEqual(h(a), h(b));
};

type Deps = {
  requireUser: (req: any, res: Response, next: NextFunction) => any;
  resolveRequestedTenantId: (req: any, res: any) => Promise<string | null>;
  supabaseService: SupabaseClient | null;
  criarCliente?: (c: Config) => ClienteDocumenso;
  whatsapp?: EnvioWhatsApp;
  /** Endereço do SPY para onde o cliente volta depois de assinar. */
  publicAppUrl?: string;
};

/** `assinaturas.contrato_id` guarda o id do contrato ou, quando o envio nasceu de uma proposta, "proposta:<id>". */
const DE_PROPOSTA = "proposta:";

/**
 * Todos assinaram um documento que veio de uma proposta: ela vira "Aceita", como no aceite pelo link público.
 * O contrato e os lançamentos saem da rotina que o sistema já roda para propostas aceitas.
 */
async function aceitarProposta(sb: SupabaseClient, linha: any, quando: string) {
  const id = String(linha.contrato_id ?? "").startsWith(DE_PROPOSTA) ? String(linha.contrato_id).slice(DE_PROPOSTA.length) : "";
  if (!id) return;
  const nomes = (linha.signatarios ?? []).filter((s: any) => !s.preAssinado).map((s: any) => s.nome).filter(Boolean).join(", ").slice(0, 120);
  const { data, error } = await sb.from("proposals")
    .update({ status: "Aceita", aceite_nome: nomes || null, aceite_em: quando, updated_at: new Date().toISOString() })
    .eq("id", id).eq("tenant_id", linha.tenant_id).in("status", ["Enviada", "Aberta"])
    .select("titulo, cliente").maybeSingle();
  if (error) return console.error("[assinaturas:proposta]", error.message);
  // Empresas com o aceite automático ligado: contrato, cobranças e Ganho saem aqui, sem esperar alguém abrir o sistema.
  if (data) await efetivarPropostaAceita(sb, linha.tenant_id, id);
  if (!data || !linha.criado_por) return;
  const { error: aviso } = await sb.from("notifications").insert({
    tenant_id: linha.tenant_id, user_id: linha.criado_por, type: "success", link_url: "/app/crm/propostas",
    title: "Proposta assinada",
    description: `${(data as any).cliente || "O cliente"} assinou "${(data as any).titulo}". A proposta foi marcada como aceita.`,
  });
  if (aviso) console.error("[assinaturas:aviso]", aviso.message);
}

async function reler(sb: SupabaseClient, cli: ClienteDocumenso, linha: any) {
  const envelope = await cli.obter(linha.envelope_id);
  const status = statusDe(envelope);
  const mudanca = { status, signatarios: atualizarSignatarios(linha.signatarios, envelope), concluido_em: status === "concluido" ? envelope.completedAt ?? new Date().toISOString() : null, atualizado_em: new Date().toISOString() };
  await sb.from("assinaturas").update(mudanca).eq("id", linha.id).eq("tenant_id", linha.tenant_id);
  // Só na virada: se alguém reabrir a proposta depois, atualizar a assinatura não a aceita de novo.
  if (status === "concluido" && linha.status !== "concluido") await aceitarProposta(sb, { ...linha, ...mudanca }, mudanca.concluido_em);
  return { envelope, linha: { ...linha, ...mudanca } };
}

export function createAssinaturasRouter(deps: Deps): Router {
  const router = Router();
  router.use(rateLimit({ windowMs: 60_000, limit: 60, standardHeaders: true, legacyHeaders: false }));
  const clienteDe = (c: Config) => (deps.criarCliente ?? criarClienteDocumenso)(c);
  const falha = (res: Response, e: any, rotulo: string) => {
    console.error(`[assinaturas:${rotulo}]`, e?.message);
    return res.status(502).json({ error: "O serviço de assinatura não respondeu. Tente de novo em instantes." });
  };

  // Empresa, módulo CRM e perfil: vendedor restrito aos próprios dados só vê o que ele mesmo enviou.
  router.use(deps.requireUser, async (req: any, res: Response, next: NextFunction) => {
    try {
      const sb = deps.supabaseService;
      if (!sb) return res.status(503).json({ error: "Banco de dados não configurado no servidor." });
      const tenantId = await deps.resolveRequestedTenantId(req, res);
      if (!tenantId) return;
      const [{ data: t }, { data: u }, { data: cargos }, { data: colabs }] = await Promise.all([
        sb.from("tenants").select("modules, name").eq("id", tenantId).maybeSingle(),
        sb.from("users").select("role, is_master, is_tenant_admin, tenant_id").eq("id", req.user.id).maybeSingle(),
        sb.from("cargos").select("nome, modulos, restringir_aos_proprios_dados").eq("tenant_id", tenantId),
        sb.from("colaboradores").select("cargos").eq("tenant_id", tenantId).eq("user_id", req.user.id),
      ]);
      if (!u) return res.status(403).json({ error: "Não foi possível verificar permissões." });
      const admin = u.is_master === true || (u.is_tenant_admin === true && u.tenant_id === tenantId);
      if (u.is_master !== true && (t as any)?.modules?.crm !== true) return res.status(403).json({ error: "O módulo de Vendas não está ativo nesta empresa." });
      let soMeus = false;
      if (!admin) {
        const pessoa = { role: u.role, roles: (colabs ?? []).flatMap((c: any) => c.cargos ?? []) };
        const mods = modulosDoCargo(pessoa, cargos ?? []);
        if (mods && !mods.includes("crm")) return res.status(403).json({ error: "Seu perfil não tem acesso a Vendas." });
        soMeus = restritoAosProprios(pessoa, cargos ?? []);
      }
      req.tenantId = tenantId; req.empresa = (t as any)?.name ?? ""; req.soMeus = soMeus; req.admin = admin;
      next();
    } catch (e: any) {
      console.error("[assinaturas:acesso]", e?.message);
      res.status(500).json({ error: "Não foi possível conferir a permissão." });
    }
  });

  const buscar = async (req: any, res: Response): Promise<any | null> => {
    if (!UUID.test(String(req.params.id))) { res.status(400).json({ error: "Documento inválido." }); return null; }
    let q = deps.supabaseService!.from("assinaturas").select("*").eq("id", req.params.id).eq("tenant_id", req.tenantId);
    if (req.soMeus) q = q.eq("criado_por", req.user.id);
    const { data } = await q.maybeSingle();
    if (!data) { res.status(404).json({ error: "Documento não encontrado." }); return null; }
    return data;
  };

  router.get("/", async (req: any, res) => {
    let q = deps.supabaseService!.from("assinaturas").select("*").eq("tenant_id", req.tenantId).order("criado_em", { ascending: false }).limit(500);
    if (req.soMeus) q = q.eq("criado_por", req.user.id);
    const { data, error } = await q;
    if (error) return res.status(500).json({ error: "Não foi possível carregar os documentos." });
    res.json({ configurado: !!lerConfigAssinatura(), documentos: data ?? [] });
  });

  const enderecoDoSpy = (req: any) => {
    const origem = String(req.headers?.origin ?? "");
    return /^https:\/\/([a-z0-9-]+\.)?spycrm\.com\.br$/.test(origem) ? origem : deps.publicAppUrl || "https://www.spycrm.com.br";
  };
  const temContratoSpy = (req: any) => TENANTS_COM_CONTRATO_SPY.includes(req.tenantId);

  const recusar = (res: Response, e: any, rotulo: string) => {
    if (e instanceof ErroAssinatura) return res.status(e.status).json({ error: e.message });
    console.error(`[assinaturas:${rotulo}]`, e?.message);
    return res.status(500).json({ error: "Não foi possível concluir." });
  };
  const meuModelo = async (req: any, id: unknown) => {
    if (!UUID.test(String(id))) throw new ErroAssinatura(400, "Modelo inválido.");
    const { data } = await deps.supabaseService!.from("assinatura_modelos").select("*").eq("id", id).eq("tenant_id", req.tenantId).maybeSingle();
    if (!data) throw new ErroAssinatura(404, "Modelo não encontrado.");
    return data as any;
  };

  router.get("/padrao", async (req: any, res) => {
    const p = await buscarPadrao(deps.supabaseService!, req.tenantId);
    const pode = empresaPodeAssinar(p) && (req.admin || p.vendedoresTambem);
    // A imagem da assinatura só volta para quem administra.
    res.json({ ...(req.admin ? p : { mensagem: p.mensagem, nome: p.nome, email: p.email }), admin: !!req.admin, podeAssinarPelaEmpresa: pode, agradecimentoPadrao: AGRADECIMENTO_PADRAO });
  });

  router.put("/padrao", async (req: any, res) => {
    if (!req.admin) return res.status(403).json({ error: "Só um administrador pode mudar os padrões de assinatura." });
    const p = lerPadrao(req.body);
    if (req.body?.assinatura && !p.assinatura) return res.status(400).json({ error: "Não foi possível ler a assinatura. Desenhe de novo ou envie uma imagem menor." });
    if (p.assinatura && !empresaPodeAssinar(p)) return res.status(400).json({ error: "Informe o nome e o e-mail de quem é dono da assinatura." });
    const { error } = await deps.supabaseService!.from("app_settings").upsert({ tenant_id: req.tenantId, key: CHAVE_PADRAO, value: p, updated_at: new Date().toISOString() }, { onConflict: "tenant_id,key" });
    if (error) { console.error("[assinaturas:padrao]", error.message); return res.status(500).json({ error: "Não foi possível salvar." }); }
    res.json({ ok: true });
  });

  /** Assinatura salva a aplicar neste envio; vazio quando não foi pedida. */
  const assinaturaDaEmpresa = async (req: any) => {
    if (req.body?.assinarPelaEmpresa !== true) return null;
    const p = await buscarPadrao(deps.supabaseService!, req.tenantId);
    if (!empresaPodeAssinar(p)) throw new ErroAssinatura(400, "Não há assinatura da empresa salva. Cadastre em Padrões.");
    if (!req.admin && !p.vendedoresTambem) throw new ErroAssinatura(403, "Só um administrador pode enviar já assinado pela empresa.");
    return p;
  };

  router.get("/modelos", async (req: any, res) => {
    const { data: meus } = await deps.supabaseService!.from("assinatura_modelos").select("id, nome, criado_por").eq("tenant_id", req.tenantId).order("nome").limit(100);
    res.json({
      meus: (meus ?? []).map((m: any) => ({ id: m.id, nome: m.nome, podeExcluir: req.admin || m.criado_por === req.user.id })),
      modelos: temContratoSpy(req)
        ? [{ id: "contrato-spy", nome: "Contrato de licença do SPY", clausulas: CLAUSULAS.map((c) => ({ ...c, editavel: c.editavel || req.admin })) }]
        : [],
    });
  });

  router.post("/modelos/meus", async (req: any, res) => {
    try {
      const nome = String(req.body?.nome ?? "").trim().slice(0, 100);
      if (!nome) throw new ErroAssinatura(400, "Dê um nome ao modelo.");
      const pdf = await arquivoEmPdf(req.body?.arquivoBase64, req.body?.arquivoNome);
      await PDFDocument.load(pdf).catch(() => { throw new ErroAssinatura(400, "Não foi possível ler o PDF (ele está protegido por senha ou corrompido?)."); });
      const linha = { id: randomUUID(), tenant_id: req.tenantId, nome, arquivo_base64: pdf.toString("base64"), criado_por: req.user.id };
      const { error } = await deps.supabaseService!.from("assinatura_modelos").insert(linha);
      if (error) throw error;
      res.json({ id: linha.id, nome, podeExcluir: true });
    } catch (e) { recusar(res, e, "salvar-modelo"); }
  });

  router.get("/modelos/meus/:id/arquivo", async (req: any, res) => {
    try {
      const m = await meuModelo(req, req.params.id);
      res.setHeader("content-type", "application/pdf");
      res.end(Buffer.from(m.arquivo_base64, "base64"));
    } catch (e) { recusar(res, e, "ver-modelo"); }
  });

  router.delete("/modelos/meus/:id", async (req: any, res) => {
    try {
      const m = await meuModelo(req, req.params.id);
      if (!req.admin && m.criado_por !== req.user.id) throw new ErroAssinatura(403, "Só quem criou ou um administrador pode excluir o modelo.");
      await deps.supabaseService!.from("assinatura_modelos").delete().eq("id", m.id).eq("tenant_id", req.tenantId);
      res.json({ ok: true });
    } catch (e) { recusar(res, e, "excluir-modelo"); }
  });

  // Converte sem guardar, para a pessoa conferir como o Word vai ficar antes de enviar.
  router.post("/converter", async (req: any, res) => {
    try {
      const pdf = await arquivoEmPdf(req.body?.arquivoBase64, req.body?.arquivoNome);
      res.setHeader("content-type", "application/pdf");
      res.end(pdf);
    } catch (e) { recusar(res, e, "converter"); }
  });

  // Mostra o PDF como vai ficar, sem enviar nada (funciona mesmo com a assinatura desativada).
  router.post("/modelos/previa", async (req: any, res) => {
    if (!temContratoSpy(req)) return res.status(404).json({ error: "Modelo não disponível nesta empresa." });
    const d = lerDadosContrato(req.body?.modelo, req.admin);
    if (!d.ok) return res.status(400).json({ error: d.erro });
    try {
      const salva = await assinaturaDaEmpresa(req);
      const { bytes } = await gerarContratoSpy(d.dados, salva ? [salva] : [], salva?.assinatura);
      res.setHeader("content-type", "application/pdf");
      res.end(Buffer.from(bytes));
    } catch (e: any) {
      console.error("[assinaturas:previa]", e?.message);
      res.status(500).json({ error: "Não foi possível gerar o contrato." });
    }
  });

  router.post("/", async (req: any, res) => {
    const c = lerConfigAssinatura();
    if (!c) return res.status(503).json({ error: "A assinatura eletrônica ainda não foi ativada neste servidor." });
    const titulo = String(req.body?.titulo ?? "").trim().slice(0, 150);
    if (!titulo) return res.status(400).json({ error: "Dê um título ao documento." });
    const s = validarSignatarios(req.body?.signatarios);
    if (!s.ok) return res.status(400).json({ error: s.erro });
    let salva: Awaited<ReturnType<typeof assinaturaDaEmpresa>>;
    try { salva = await assinaturaDaEmpresa(req); } catch (e) { return recusar(res, e, "assinatura-salva"); }
    // Quem vai no documento, na ordem. Com assinatura salva, a empresa é a primeira e não recebe link.
    let pessoas = s.lista;
    let montado: { bytes: Uint8Array; campos: unknown[][] };
    if (req.body?.modelo) {
      if (!temContratoSpy(req)) return res.status(404).json({ error: "Modelo não disponível nesta empresa." });
      if (s.lista.length < 2 || s.lista.length > 4) return res.status(400).json({ error: "O contrato é assinado pela contratada, pelo contratante e até duas testemunhas." });
      const d = lerDadosContrato(req.body.modelo, req.admin);
      if (!d.ok) return res.status(400).json({ error: d.erro });
      const cpfs = req.body?.signatarios ?? [];
      if (salva) pessoas = [{ nome: salva.nome, email: salva.email }, ...s.lista.slice(1)];
      try { montado = await gerarContratoSpy(d.dados, pessoas.map((p, i) => ({ ...p, cpf: String(cpfs[i]?.cpf ?? "").slice(0, 20) })), salva?.assinatura); }
      catch (e: any) { console.error("[assinaturas:modelo]", e?.message); return res.status(500).json({ error: "Não foi possível gerar o contrato." }); }
    } else {
      let pdf: Buffer;
      try {
        pdf = req.body?.modeloProprioId ? Buffer.from((await meuModelo(req, req.body.modeloProprioId)).arquivo_base64, "base64") : await arquivoEmPdf(req.body?.arquivoBase64, req.body?.arquivoNome);
      } catch (e) { return recusar(res, e, "arquivo-enviado"); }
      let marca: MarcaDaFolha = {};
      try {
        const m = await marcaDaEmpresa(deps.supabaseService, req.tenantId);
        marca = { nome: m.nome, cor: m.cor, logo: await logoDaEmpresa(m.logo) };
      } catch { /* sem marca: folha neutra */ }
      if (salva) pessoas = [{ nome: salva.nome, email: salva.email }, ...s.lista.filter((p) => p.email !== salva!.email)];
      try { montado = await montarPdfComAssinaturas(pdf, titulo, pessoas, marca, salva?.assinatura); }
      catch { return res.status(400).json({ error: "Não foi possível ler o PDF (ele está protegido por senha ou corrompido?)." }); }
    }

    const quemAssina = salva ? pessoas.slice(1) : pessoas;
    if (!quemAssina.length) return res.status(400).json({ error: "Informe quem vai assinar além da empresa." });
    const camposDeQuemAssina = salva ? montado.campos.slice(1) : montado.campos;
    const porZap = req.body?.canal === "whatsapp";
    if (porZap && !quemAssina.some((p) => p.telefone)) return res.status(400).json({ error: "Informe o WhatsApp de quem vai assinar." });
    const mensagem = String(req.body?.mensagem ?? "").trim().slice(0, 1000);

    const id = randomUUID();
    const cli = clienteDe(c);
    let envelopeId: string | null = null;
    try {
      envelopeId = await cli.criar({
        type: "DOCUMENT", title: titulo, externalId: id,
        recipients: quemAssina.map((p, i) => ({ email: p.email, name: p.nome, role: "SIGNER", fields: camposDeQuemAssina[i] })),
      }, montado.bytes, `${latin(titulo).replace(/[^\w-]+/g, "-").slice(0, 60) || "documento"}.pdf`);
      const enviado = await cli.enviar(envelopeId!, {
        language: "pt-BR", timezone: "America/Sao_Paulo", dateFormat: "dd/MM/yyyy",
        subject: `${req.empresa || "Sua empresa"}: documento para assinar — ${titulo}`.slice(0, 250),
        message: mensagem || `Segue o documento "${titulo}" para assinatura.`,
        // Depois de assinar, o cliente cai na tela de agradecimento da empresa.
        redirectUrl: `${enderecoDoSpy(req)}/obrigado/${id}`,
        // Pelo WhatsApp o Documenso não manda e-mail: só devolve o link de cada um.
        ...(porZap ? { distributionMethod: "NONE" } : {}),
      });
      const links = new Map((enviado?.recipients ?? []).map((r: any) => [String(r.email).toLowerCase(), r.signingUrl]));
      const linha = {
        id, tenant_id: req.tenantId, titulo, envelope_id: envelopeId, status: "enviado", criado_por: req.user.id,
        contrato_id: typeof req.body?.propostaId === "string" && /^[\w-]{1,70}$/.test(req.body.propostaId) ? DE_PROPOSTA + req.body.propostaId
          : typeof req.body?.contratoId === "string" ? req.body.contratoId.slice(0, 80) : null,
        signatarios: [
          ...(salva ? [{ nome: salva.nome, email: salva.email, signingUrl: null, status: "SIGNED", assinadoEm: new Date().toISOString(), preAssinado: true }] : []),
          ...quemAssina.map((p) => ({ ...p, signingUrl: links.get(p.email) ?? null, status: "NOT_SIGNED", assinadoEm: null })),
        ] as any[],
      };
      const { error } = await deps.supabaseService!.from("assinaturas").insert(linha);
      if (error) throw error;
      const envios: { email: string; enviado: boolean; motivo?: string }[] = [];
      for (const p of porZap ? linha.signatarios : []) {
        if (!p.telefone || !p.signingUrl) continue;
        envios.push({ email: p.email, ...(await enviarLinkPorWhatsApp(deps.supabaseService!, deps.whatsapp, {
          tenantId: req.tenantId, userId: req.user.id, soMeus: !!req.soMeus, telefone: p.telefone,
          texto: mensagemDeAssinatura(p.nome, titulo, String(p.signingUrl), mensagem),
        })) });
      }
      res.json({ ...linha, canal: porZap ? "whatsapp" : "email", envios });
    } catch (e) {
      // Não deixa envelope solto no Documenso se o SPY não conseguiu registrar.
      if (envelopeId) await cli.excluir(envelopeId).catch(() => undefined);
      falha(res, e, "criar");
    }
  });

  router.post("/:id/atualizar", async (req: any, res) => {
    const c = lerConfigAssinatura();
    if (!c) return res.status(503).json({ error: "Assinatura eletrônica desativada." });
    const linha = await buscar(req, res);
    if (!linha) return;
    try { res.json((await reler(deps.supabaseService!, clienteDe(c), linha)).linha); } catch (e) { falha(res, e, "atualizar"); }
  });

  router.get("/:id/arquivo", async (req: any, res) => {
    const c = lerConfigAssinatura();
    if (!c) return res.status(503).json({ error: "Assinatura eletrônica desativada." });
    const linha = await buscar(req, res);
    if (!linha) return;
    try {
      const cli = clienteDe(c);
      const { envelope } = await reler(deps.supabaseService!, cli, linha);
      if (statusDe(envelope) !== "concluido") return res.status(409).json({ error: "O PDF assinado só sai depois que todos assinarem." });
      const bytes = await cli.baixar(envelope.envelopeItems[0].id);
      res.setHeader("content-type", "application/pdf");
      res.setHeader("content-disposition", `attachment; filename="assinado-${linha.id.slice(0, 8)}.pdf"`);
      res.end(bytes);
    } catch (e) { falha(res, e, "arquivo"); }
  });

  router.post("/:id/cancelar", async (req: any, res) => {
    const c = lerConfigAssinatura();
    if (!c) return res.status(503).json({ error: "Assinatura eletrônica desativada." });
    const linha = await buscar(req, res);
    if (!linha) return;
    if (linha.status === "concluido") return res.status(409).json({ error: "Documento já assinado por todos: não dá para cancelar." });
    try {
      await clienteDe(c).cancelar(linha.envelope_id);
      await deps.supabaseService!.from("assinaturas").update({ status: "cancelado", atualizado_em: new Date().toISOString() }).eq("id", linha.id).eq("tenant_id", linha.tenant_id);
      res.json({ ...linha, status: "cancelado" });
    } catch (e) { falha(res, e, "cancelar"); }
  });

  return router;
}

/**
 * GET /api/assinaturas-marca/:token — cor, logo e nome da empresa dona do documento, para a tela de assinar.
 * Público: quem assina não tem conta; só responde a quem já tem o link individual.
 */
export function createMarcaAssinatura(deps: Pick<Deps, "supabaseService">) {
  return async (req: any, res: Response) => {
    res.setHeader("Access-Control-Allow-Origin", "*");
    const c = lerConfigAssinatura();
    const sb = deps.supabaseService;
    const token = String(req.params.token ?? "");
    if (!c || !sb || !/^[A-Za-z0-9_-]{16,40}$/.test(token)) return res.status(404).json({ error: "não encontrado" });
    try {
      const { data } = await sb.from("assinaturas").select("tenant_id").contains("signatarios", JSON.stringify([{ signingUrl: `${c.url}/sign/${token}` }])).limit(1).maybeSingle();
      if (!data) return res.status(404).json({ error: "não encontrado" });
      const m = await marcaDaEmpresa(sb, (data as any).tenant_id);
      res.setHeader("Cache-Control", "public, max-age=300");
      const logo = await logoDaEmpresa(m.logo);
      res.json({ nome: m.nome, cor: /^#[0-9a-f]{6}$/i.test(m.cor ?? "") ? m.cor : null, logo: logo ? logoComFundo(logo) : null });
    } catch (e: any) {
      console.error("[assinaturas:marca]", e?.message);
      res.status(500).json({ error: "falhou" });
    }
  };
}

/** GET /api/assinaturas-obrigado/:id — o que a tela de agradecimento mostra. Público: só nome, cor, logo e mensagem da empresa. */
export function createObrigadoAssinatura(deps: Pick<Deps, "supabaseService">) {
  return async (req: any, res: Response) => {
    const sb = deps.supabaseService;
    const id = String(req.params.id ?? "");
    if (!sb || !UUID.test(id)) return res.status(404).json({ error: "não encontrado" });
    try {
      const { data } = await sb.from("assinaturas").select("tenant_id").eq("id", id).maybeSingle();
      if (!data) return res.status(404).json({ error: "não encontrado" });
      const tenantId = (data as any).tenant_id;
      const [m, p] = await Promise.all([marcaDaEmpresa(sb, tenantId), buscarPadrao(sb, tenantId)]);
      const logo = await logoDaEmpresa(m.logo);
      res.setHeader("Cache-Control", "public, max-age=60");
      res.json({ nome: m.nome, cor: /^#[0-9a-f]{6}$/i.test(m.cor ?? "") ? m.cor : null, logo: logo ? logoComFundo(logo) : null, mensagem: p.agradecimento || AGRADECIMENTO_PADRAO });
    } catch (e: any) {
      console.error("[assinaturas:obrigado]", e?.message);
      res.status(500).json({ error: "falhou" });
    }
  };
}

/** POST /api/webhooks/assinaturas — o Documenso manda o segredo em X-Documenso-Secret. */
export function createAssinaturasWebhook(deps: Pick<Deps, "supabaseService" | "criarCliente">) {
  return async (req: any, res: Response) => {
    const c = lerConfigAssinatura();
    const sb = deps.supabaseService;
    if (!c || !sb) return res.status(503).json({ error: "indisponível" });
    if (!confere(req.headers["x-documenso-secret"] as string | undefined, c.webhookSecret)) return res.status(401).json({ error: "não autorizado" });
    try {
      const corpo = Buffer.isBuffer(req.body) ? JSON.parse(req.body.toString("utf8")) : req.body;
      const id = String(corpo?.payload?.externalId ?? "");
      if (!UUID.test(id)) return res.json({ ignorado: true });
      const { data: linha } = await sb.from("assinaturas").select("*").eq("id", id).maybeSingle();
      if (!linha) return res.json({ ignorado: true });
      await reler(sb, (deps.criarCliente ?? criarClienteDocumenso)(c), linha);
      res.json({ ok: true });
    } catch (e: any) {
      console.error("[assinaturas:webhook]", e?.message);
      res.status(500).json({ error: "falha ao processar" });
    }
  };
}

// Checkout publico com Pix avulso (sem gateway). Fluxo:
//  1. cliente preenche o cadastro (nome, telefone, e-mail, CPF/CNPJ, empresa) e escolhe o plano;
//  2. o servidor calcula o preco (plano + promocao) e gera o Pix "copia e cola" (BR Code) com o valor exato;
//  3. o cliente paga e avisa; o admin confirma (Planos > Checkout) e o sistema cria a empresa, libera o acesso,
//     atualiza o lead e avisa o cliente por e-mail.
// Seguranca: preco NUNCA vem do cliente; rotas publicas com limite de requisicoes e sem dados sensiveis na resposta;
// rotas de administracao exigem super admin; o pedido e acessado por um token aleatorio (nao adivinhavel).

import { provisionarRadarDaEmpresa } from "./radarWebhook.js";
import { socialProofItems, type SocialProofItem } from "./socialProof.js";
import { formatBRLCentavos } from "../src/lib/dinheiro.js";
import { documentoValido } from "../src/lib/documentoBR.js";
export { documentoValido };
import { Router } from "express";
import type { NextFunction, Response } from "express";
import type { SupabaseClient } from "@supabase/supabase-js";
import { createHash, randomBytes, timingSafeEqual } from "crypto";
import rateLimit from "express-rate-limit";
import { verificarRobo } from "./botCheckout.js";
import { sendPlatformEmail } from "./mailer.js";
import { ensureAdminColaborador } from "./tenantAdminColaborador.js";
import { aplicarImplantacao } from "./implantacaoDoPlano.js";
import { taxaCartaoDoAmbiente, taxaDoCartaoCents } from "../src/lib/taxaCartao.js";
import { MINIMO_ASAAS_CENTS, PAGO_NA_COBRANCA, type CobrancaPix } from "./pixDaCobranca.js";
import { nomeDoCobrador, pixDoAmbiente, recorrenciaDoAmbiente } from "./cobranca.js";
import { MINIMO_STRIPE_CENTS, stripeDoServidor, stripeEmTeste } from "./stripe.js";
import { sincronizarAdicionalNoStripe, sincronizarPlanoPorId, sincronizarTodosOsPlanos } from "./catalogoStripe.js";
import { agentesDoTenant } from "./agentesDoCliente.js";
import { openaiParaAgente } from "./openaiProjeto.js";
import { upsertLead, atualizarLeadPorId } from "./leadUpsert.js";
import { notificationEmail, type NotificationKind } from "./emailTemplates.js";
import { whatsappUrl, formatPhoneBR } from "./emailNotify.js";
import { modulosDeAgenteNovos } from "../src/lib/modulosDeAgente.js";
import QRCode from "qrcode";
import { contextoDoDocumento, gerarReciboPdf, numeroDoRecibo } from "./reciboDaAssinatura.js";
import { MOTIVOS_DE_CANCELAMENTO, cancelamentoPedido, conferirDados, gravarDados, lerDados } from "./dadosDeCobranca.js";
import { avisarCartoesVencendo } from "./cartaoVencendo.js";
import { ErroDeRecorrencia, createRecorrencia, type CobrancaRecorrente } from "./recorrencia.js";
import { diferencasDaPagina, juntarPagina, lerPagina } from "../src/lib/paginaDoCheckout.js";
import { DESCONTO_ANUAL, ITENS_SPY, cicloValido, escolherItens, itensGravados, jaAtivo, modulosDosItens, precoDoCiclo, proporcional, reprecificar, somaItens, unirItens, type Ciclo, type ItemPedido, type ItemVenda } from "../src/lib/catalogoSpy.js";
import { MODULOS_PADRAO_EMPRESA } from "../src/lib/modulosPadrao.js";

type Deps = {
  requireUser: (req: any, res: Response, next: NextFunction) => any;
  requireMaster: (req: any, res: Response, next: NextFunction) => any;
  supabaseService: SupabaseClient | null;
  provisionPlan: (tenantId: string, planId: string, by?: string, opcoes?: { manterSituacao?: boolean }) => Promise<{ planCode: string; status: string }>;
  publicAppUrl: string;
  /** Cria os agentes do n8n quando uma renovação/troca de plano liga um módulo novo. */
  acionarAgentes?: (tenantId: string) => Promise<unknown>;
  /** Cobrança recorrente no cartão; sem informar, usa as variáveis do servidor. */
  recorrente?: CobrancaRecorrente | null;
  /** Pix do checkout pelo Asaas; sem informar, usa as variáveis do servidor. */
  cobrancaPix?: CobrancaPix | null;
};

/** O número da cobrança (Asaas ou Stripe) fica no txid do pedido, com o prefixo de quem cobrou. */
const PREFIXO_ASAAS = "ASAAS:";
const PREFIXO_STRIPE = "STRIPE:";
/** Venda que veio paga da HeroSpark (ver server/herospark.ts): o código do pagamento fica no txid. */
const PREFIXO_HEROSPARK = "HEROSPARK:";
const daHeroSpark = (o: any) => String(o?.txid || "").startsWith(PREFIXO_HEROSPARK);
const cobrancaDoPedido = (o: any): string => {
  const txid = String(o?.txid || "");
  const prefixo = [PREFIXO_ASAAS, PREFIXO_STRIPE].find((p) => txid.startsWith(p));
  return prefixo ? txid.slice(prefixo.length) : "";
};

// ── Pix (BR Code estatico com valor) ────────────────────────────────────────
const tlv = (id: string, value: string) => `${id}${String(value.length).padStart(2, "0")}${value}`;

function crc16(payload: string): string {
  let crc = 0xffff;
  for (let i = 0; i < payload.length; i++) {
    crc ^= payload.charCodeAt(i) << 8;
    for (let b = 0; b < 8; b++) crc = crc & 0x8000 ? ((crc << 1) ^ 0x1021) & 0xffff : (crc << 1) & 0xffff;
  }
  return crc.toString(16).toUpperCase().padStart(4, "0");
}

const semAcento = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^A-Za-z0-9 .\-]/g, "").trim();

/** O Pix exige a chave "crua": CPF/CNPJ só com números, telefone como +55DDDNÚMERO, e-mail em minúsculas. */
export function normalizaChavePix(raw: string): string {
  const k = String(raw || "").trim();
  if (k.includes("@")) return k.toLowerCase();
  if (/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(k)) return k.toLowerCase();
  if (/^\+/.test(k)) return `+${k.replace(/\D/g, "")}`;
  if (/^\(?\d{2}\)?[\s-]?9?\d{4}-?\d{4}$/.test(k) && k.replace(/\D/g, "").length <= 11 && /[()\s]/.test(k)) return `+55${k.replace(/\D/g, "")}`;
  if (/^[\d.\-/\s]+$/.test(k)) return k.replace(/\D/g, "");
  return k;
}

export function pixBrCode(o: { key: string; name: string; city: string; amountCents: number; txid: string }): string {
  const conta = tlv("00", "br.gov.bcb.pix") + tlv("01", normalizaChavePix(o.key));
  const body =
    tlv("00", "01") + tlv("01", "12") + tlv("26", conta) + tlv("52", "0000") + tlv("53", "986") +
    tlv("54", (o.amountCents / 100).toFixed(2)) + tlv("58", "BR") +
    tlv("59", (semAcento(o.name) || "RECEBEDOR").toUpperCase().slice(0, 25)) +
    tlv("60", (semAcento(o.city) || "SAO PAULO").toUpperCase().slice(0, 15)) +
    tlv("62", tlv("05", o.txid.replace(/[^A-Za-z0-9]/g, "").slice(0, 25) || "***"));
  const semCrc = body + "6304";
  return semCrc + crc16(semCrc);
}

const brl = (c: number) => formatBRLCentavos(c);
const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c] as string));
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
/** Escapa % _ \\ para usar o e-mail em ilike como igualdade case-insensitive. */
/** Pedido criado pela equipe para o cliente só cadastrar a senha em /primeiro-acesso (server/evento.ts). */
export const LINK_CADASTRO = "link-cadastro";
const PRAZO_DO_LINK_MS = 7 * 24 * 3600_000;
const likeEsc = (s: string) => s.replace(/[\\%_]/g, (c) => `\\${c}`);
/** Usuario desativado/excluido nao e reaproveitado pelo checkout (reativacao so pelo admin). */
const usuarioInativo = (u: any) => !!u && (u.active === false || !!u.deleted_at);

/** Varios destinatarios no mesmo campo (separados por virgula, ponto e virgula ou espaco). */
const destinatarios = (raw: unknown): string[] => [...new Set(String(raw || "").split(/[,;\s]+/).map((e) => e.trim().toLowerCase()).filter((e) => EMAIL_RE.test(e)))].slice(0, 6);

export function createCheckoutRouter({ requireUser, requireMaster, supabaseService: db, provisionPlan, publicAppUrl, acionarAgentes: acionarModulosNovos, recorrente: recorrenteInformado, cobrancaPix: pixInformado }: Deps) {
  const router = Router();
  const pixDaCobranca = pixInformado !== undefined ? pixInformado : pixDoAmbiente();
  const recorrente = recorrenteInformado !== undefined ? recorrenteInformado : recorrenciaDoAmbiente();
  /** Quem cobra, para os textos: Stripe ou Asaas. */
  const cobrador = nomeDoCobrador(pixDaCobranca ?? recorrente);
  /** Taxa do cartão repassada ao cliente (o Pix não paga taxa). */
  const taxaCartao = taxaCartaoDoAmbiente();
  /** Troca de plano de quem já é cliente: só o plano e os módulos mudam; vencimento e cobrança ficam. Módulo novo de agente liga o agente. */
  const aplicarPlano = async (tenantId: string, planId: string, by?: string) => {
    const lerModulos = async () => (await db!.from("tenants").select("modules").eq("id", tenantId).maybeSingle()).data?.modules;
    const antes = acionarModulosNovos ? await lerModulos() : null;
    await provisionPlan(tenantId, planId, by, { manterSituacao: true });
    if (acionarModulosNovos && modulosDeAgenteNovos(antes, await lerModulos()).length) await acionarModulosNovos(tenantId).catch((e: any) => console.error("[checkout] agentes da troca de plano:", e?.message));
  };
  const recorrencia = createRecorrencia({ db: db!, recorrente, publicAppUrl, catalogo: () => catalogo(), aplicarPlano });
  /** Aviso do Stripe de que o cartão foi confirmado dentro do SPY. Pedido que já não vale (409) não é erro: o Stripe não precisa reenviar. */
  const cartaoConcluido = async (tenantId: string, setupIntentId: string) => {
    try { await recorrencia.concluirCartao(tenantId, setupIntentId); }
    catch (e: any) { if (!(e instanceof ErroDeRecorrencia) || e.status >= 500) throw e; }
  };
  /** Frase para a equipe quando uma compra muda o valor de quem paga no cartão. */
  const avisoDoCartao = (r: Awaited<ReturnType<typeof recorrencia.atualizarValor>>) =>
    !r ? "" : r.ok ? ` A cobrança automática passou para ${brl(r.valorCents)} por mês.` : ` ATENÇÃO: não foi possível mudar a cobrança automática; ajuste no ${cobrador} para ${brl(r.valorCents)} por mês.`;

  /** Avisos internos no mesmo modelo dos avisos do SPY (financeiro/comercial). Nunca lança; espera no máximo 8s. */
  async function avisarEquipe(copyKey: string, kind: NotificationKind, title: string, description: string, details: { label: string; value: string }[], phone?: string, link = `${publicAppUrl}/app/admin?tab=plans&sub=checkout`) {
    try {
      const cfg = await config();
      const para = destinatarios(cfg?.notify_email);
      if (!para.length) return;
      const wa = whatsappUrl(phone);
      const det = [...details];
      if (wa && phone) det.push({ label: "WhatsApp", value: formatPhoneBR(phone) });
      const mail = notificationEmail({ kind, copyKey, title, description, details: det, linkUrl: link, primaryButton: wa ? { label: "Chamar no WhatsApp", url: wa } : undefined, name: "equipe" });
      await Promise.race([
        Promise.allSettled(para.map((to) => sendPlatformEmail({ to, ...mail }))),
        new Promise((r) => setTimeout(r, 8000)),
      ]);
    } catch (e: any) { console.error("[checkout] aviso interno:", e?.message); }
  }
  const pub = rateLimit({ windowMs: 60_000, limit: 40, standardHeaders: true, legacyHeaders: false });
  const pubWrite = rateLimit({ windowMs: 60_000, limit: 8, standardHeaders: true, legacyHeaders: false });

  /** priceCents = plano no ciclo; itensCents = adicionais no ciclo; setupCents = implantação do plano + dos adicionais. */
  type Quote = { plan: any; promo: any | null; priceCents: number; setupCents: number; discountCents: number; totalCents: number; listCents: number; listSetupCents?: number; listMonthlyCents?: number; ciclo?: Ciclo; itens?: ItemPedido[]; itensCents?: number };

  /** Produtos dos adicionais na empresa que é dona dos produtos dos planos (ativos ou não). */
  async function produtosDosAdicionais(): Promise<any[]> {
    const { data: planos } = await db!.from("subscription_plans").select("product_id").eq("active", true);
    const ids = (planos || []).map((p: any) => p.product_id).filter(Boolean);
    if (!ids.length) return [];
    const { data: donos } = await db!.from("products").select("tenant_id").in("id", ids);
    const tenants = [...new Set((donos || []).map((d: any) => d.tenant_id).filter(Boolean))];
    if (!tenants.length) return [];
    const { data, error } = await db!.from("products").select("id,sku,name,description,price,implementation_fee,active,deleted_at").in("tenant_id", tenants).in("sku", Object.keys(ITENS_SPY));
    if (error) { console.error("[checkout] catálogo:", error.message); return []; }
    const ordem = Object.keys(ITENS_SPY);
    return (data || []).filter((p: any) => !p.deleted_at).sort((a: any, b: any) => ordem.indexOf(a.sku) - ordem.indexOf(b.sku));
  }

  const PREFIXO_DO_PRODUTO = /^(S\.P\.Y\.|SPY) \| /;
  const itemDeVenda = (p: any): ItemVenda => ({ sku: String(p.sku), nome: String(p.name).replace(PREFIXO_DO_PRODUTO, ""), descricao: String(p.description || ""), mensalCents: Math.round(Number(p.price) * 100), implCents: Math.max(0, Math.round(Number(p.implementation_fee || 0) * 100)) });

  /** Adicionais à venda: produtos ativos, com SKU conhecido e preço. */
  async function catalogo(): Promise<ItemVenda[]> {
    return (await produtosDosAdicionais()).filter((p) => p.active === true && Number(p.price) > 0).map(itemDeVenda);
  }

  async function quoteFor(planCode: string, promoCode?: string, ciclo: Ciclo = "monthly"): Promise<Quote> {
    if (!db) throw new Error("Indisponível.");
    const { data: plan } = await db.from("subscription_plans").select("*").eq("code", String(planCode || "").toLowerCase()).eq("active", true).maybeSingle();
    if (!plan) throw new Error("Plano não encontrado.");
    const now = Date.now();
    const { data: promos } = await db.from("checkout_promos").select("*").eq("active", true);
    const vale = (p: any) =>
      (!p.valid_until || new Date(p.valid_until).getTime() > now) &&
      (p.max_uses == null || p.uses < p.max_uses) &&
      (!p.plan_code || p.plan_code === plan.code);
    const anual = ciclo === "yearly" && plan.billing_interval !== "yearly";
    const base = precoDoCiclo(Math.max(0, Number(plan.price_cents) || 0), anual ? "yearly" : "monthly");
    const setup = Math.max(0, Number(plan.setup_price_cents) || 0);
    const desconto = (p: any) => Math.min(base + setup,
      Math.round(base * (p.percent_off / 100)) + Number(p.amount_off_cents || 0) + (p.setup_waived ? setup : 0));

    let promo: any = null;
    const code = String(promoCode || "").trim().toLowerCase();
    if (code) {
      promo = (promos || []).find((p: any) => p.code && p.code.toLowerCase() === code && vale(p)) || null;
      if (!promo) throw new Error("Cupom inválido ou expirado.");
    } else {
      promo = (promos || []).filter((p: any) => !p.code && vale(p)).sort((a: any, b: any) => desconto(b) - desconto(a))[0] || null;
    }
    const discountCents = promo ? desconto(promo) : 0;
    return { plan: anual ? { ...plan, billing_interval: "yearly" } : plan, ciclo: anual || plan.billing_interval === "yearly" ? "yearly" : "monthly", promo, priceCents: base, setupCents: setup, discountCents, totalCents: base + setup - discountCents, listCents: base + setup };
  }

  /** Produto unico: o valor promocional do checkout (sem implantacao) substitui a tabela do plano; o "de" riscado vem da config. */
  async function finalQuote(planCode: string, promoCode?: string, ciclo: Ciclo = "monthly", pedidoItens?: unknown): Promise<Quote> {
    const cfg = await config();
    if (cfg?.single_plan_code && cfg.offer_cents && String(planCode).toLowerCase() === cfg.single_plan_code.toLowerCase()) {
      const q = await quoteFor(cfg.single_plan_code);
      const detalhado = (cfg.list_setup_cents || 0) > 0 && (cfg.list_monthly_cents || 0) > 0;
      const lista = Math.max(detalhado ? (cfg.list_setup_cents as number) + (cfg.list_monthly_cents as number) : cfg.list_price_cents || 0, cfg.offer_cents);
      return { ...q, promo: { label: "Oferta de lançamento", code: null }, priceCents: lista, setupCents: 0, discountCents: lista - cfg.offer_cents, totalCents: cfg.offer_cents, listCents: lista, ...(detalhado ? { listSetupCents: cfg.list_setup_cents as number, listMonthlyCents: cfg.list_monthly_cents as number } : {}) };
    }
    const q = await quoteFor(planCode, promoCode, ciclo);
    const itens = Array.isArray(pedidoItens) && pedidoItens.length ? escolherItens(pedidoItens, await catalogo()) : [];
    const soma = somaItens(itens, q.ciclo!);
    const extra = soma.recorrente + soma.implantacao;
    return { ...q, itens, itensCents: soma.recorrente, setupCents: q.setupCents + soma.implantacao, totalCents: q.totalCents + extra, listCents: q.listCents + extra };
  }

  const quoteJson = (q: Quote) => ({
    plan: { code: q.plan.code, name: q.plan.name, tagline: q.plan.tagline ?? "", interval: q.plan.billing_interval, features: Array.isArray(q.plan.features) ? q.plan.features : [] },
    priceCents: q.priceCents, setupCents: q.setupCents, discountCents: q.discountCents, totalCents: q.totalCents, listCents: q.listCents, listSetupCents: q.listSetupCents ?? null, listMonthlyCents: q.listMonthlyCents ?? null,
    promo: q.promo ? { label: q.promo.label || q.promo.code || "Promoção", code: q.promo.code ?? null, auto: !q.promo.code } : null,
    ciclo: q.ciclo ?? "monthly", itensCents: q.itensCents ?? 0,
    itens: (q.itens ?? []).map((i) => ({ ...i, valorCents: precoDoCiclo(i.mensalCents, q.ciclo ?? "monthly") * i.qtd })),
  });

  /** Nome do que foi comprado, para avisos e e-mails: plano, ciclo e adicionais. */
  const resumoDoPedido = (o: any) => {
    const itens = itensGravados(o.itens);
    const extras = itens.map((i) => `${i.qtd > 1 ? `${i.qtd}× ` : ""}${i.nome}`).join(", ");
    if (o.kind === "addon") return `Adicionais: ${extras}`;
    return `${o.plan_name}${o.ciclo === "yearly" ? " (anual)" : ""}${extras ? ` + ${extras}` : ""}`;
  };

  async function config() {
    const { data } = await db!.from("checkout_config").select("*").eq("id", "main").maybeSingle();
    return data as { active: boolean; pix_key: string; receiver_name: string; receiver_city: string; notify_email: string; single_plan_code: string | null; list_price_cents: number; offer_cents: number | null; list_setup_cents?: number | null; list_monthly_cents?: number | null; pagina?: unknown } | null;
  }

  class FulfillError extends Error { constructor(msg: string, public code = 500) { super(msg); } }

  const AUTO_FULFILL = () => process.env.CHECKOUT_AUTO_FULFILL === "true";
  const addPeriod = (from: Date, interval?: string | null) => { const d = new Date(from); if (interval === "yearly") d.setFullYear(d.getFullYear() + 1); else d.setMonth(d.getMonth() + 1); return d; };
  const clientIp = (req: any) => String(req.headers?.["x-forwarded-for"] || req.ip || "").split(",")[0].trim().slice(0, 64) || null;

  /** Id do usuario no Auth por e-mail (RPC so do service role). Null se nao existe ou a RPC ainda nao foi aplicada. */
  async function authIdByEmail(email: string): Promise<string | null> {
    const { data, error } = await db!.rpc("auth_user_id_by_email", { p_email: email });
    if (error) { console.error("[checkout] auth_user_id_by_email:", error.message); return null; }
    return (data as string | null) || null;
  }

  /**
   * Agente de implantacao (n8n), igual ao cadastro manual de empresa. Aguarda a resposta por ate 6s (AbortController);
   * o resultado e gravado no pedido e, se falhar, a equipe e avisada. URL e implementation_id vem de env (com o padrao atual).
   */
  async function acionarAgentes(o: any, tenantId: string): Promise<{ ok: boolean; erro: string | null }> {
    // Radar da empresa: webhook de busca próprio, criado sozinho (best-effort; não bloqueia a liberação do pedido).
    provisionarRadarDaEmpresa(db, tenantId, o.empresa).catch(() => {});
    const secret = process.env.SPY_IMPLEMENTACAO_WEBHOOK_SECRET;
    if (!secret) return { ok: false, erro: "SPY_IMPLEMENTACAO_WEBHOOK_SECRET não configurada: agentes não acionados." };
    const url = process.env.SPY_IMPLEMENTACAO_WEBHOOK_URL || "https://n8n.spycrm.com.br/webhook/spy-agente-implementacao-tenant-criado";
    // Projeto da OpenAI da empresa (credencial no n8n) ANTES do aviso, para o agente ligar a Aurora dela; fora do prazo de 6 s do aviso.
    const openai = await openaiParaAgente(db, tenantId, o.empresa);
    const ac = new AbortController();
    const timer = setTimeout(() => ac.abort(), 6000);
    try {
      const r = await fetch(url, {
        method: "POST", headers: { "Content-Type": "application/json", "X-Webhook-Secret": secret }, signal: ac.signal,
        body: JSON.stringify({ tenant_id: tenantId, company: o.empresa, email: o.email, phone: o.telefone, implementation_id: process.env.SPY_IMPLEMENTACAO_ID || "", agentes: await agentesDoTenant(db!, tenantId), openai }),
      });
      if (!r.ok) return { ok: false, erro: `n8n respondeu HTTP ${r.status}` };
      return { ok: true, erro: null };
    } catch (e: any) {
      return { ok: false, erro: e?.name === "AbortError" ? "n8n não respondeu em 6 segundos" : String(e?.message || "falha ao chamar o n8n").slice(0, 200) };
    } finally { clearTimeout(timer); }
  }

  /**
   * Libera o pedido. Dois caminhos:
   *  - kind 'new': cria empresa + admin + assinatura (ou, se o e-mail JA tem acesso, reaproveita a empresa dele: ver abaixo);
   *  - kind 'renewal' (renovacao, cliente cancelado/suspenso voltando, segunda compra do mesmo e-mail): NAO cria empresa nova.
   *    Decisao de modelo: um e-mail = uma empresa (users.email e unico). Entao reativa/estende a assinatura da empresa que ja existe.
   * Idempotente e recuperavel: tenant_id e created_user_id sao gravados no pedido logo que existem; uma retentativa reaproveita
   * o que ja foi criado. Se este passe criou algo e falhar antes de concluir, desfaz TUDO que ele criou (sem orfaos).
   * `by` = quem confirmou (null = venda automatica pelo comprovante, so com CHECKOUT_AUTO_FULFILL=true).
   */
  async function fulfill(o: any, by: string | null, res: any, opts: { recover?: boolean; senha?: string; semEmail?: boolean } = {}): Promise<any> {
    if (o.kind === "addon") return liberarAdicionais(o, by, res, opts);
    const agora = new Date().toISOString();
    // Reserva o pedido (evita confirmar em duplicidade com dois cliques ao mesmo tempo).
    const base = db!.from("checkout_orders").update({ status: "paid", paid_at: agora, confirmed_by: by, error: null }).eq("id", o.id);
    const { data: lock } = await (opts.recover
      ? base.eq("status", "paid").is("fulfilled_at", null).lt("paid_at", new Date(Date.now() - 3 * 60_000).toISOString())
      : base.neq("status", "paid")).select("id").maybeSingle();
    if (!lock) return opts.recover
      ? res.status(409).json({ error: "Este pedido ainda está sendo processado. Aguarde 3 minutos e tente de novo." })
      : res.json({ ok: true, jaConfirmado: true });
    const desfazer = async (msg: string) => { await db!.from("checkout_orders").update({ status: o.status, paid_at: opts.recover ? o.paid_at : null, confirmed_by: null, error: msg }).eq("id", o.id); };

    let tenantId: string | null = o.tenant_id || null;
    let userId: string | null = o.created_user_id || null;
    const criado = { tenant: false, authUser: false, userRow: false };
    let reuse = o.kind === "renewal"; // true = empresa que ja existia (nao e venda nova)

    const rollback = async () => {
      try {
        if (criado.userRow && userId) await db!.from("users").delete().eq("id", userId);
        if (criado.authUser && userId) await db!.auth.admin.deleteUser(userId);
        let tenantFicou = false;
        if (criado.tenant && tenantId) {
          await db!.from("app_settings").delete().eq("tenant_id", tenantId);
          const { error: dErr } = await db!.from("tenants").delete().eq("id", tenantId);
          if (dErr) {
            tenantFicou = true;
            console.error("[checkout] rollback: não removeu a empresa:", dErr.message);
            // Mantem tenant_id/created_user_id no pedido: a retentativa reaproveita o que ficou.
            await db!.from("checkout_orders").update({ tenant_id: tenantId, created_user_id: userId }).eq("id", o.id);
            await avisarEquipe("checkout_atencao", "warning", `Atenção no checkout: sobrou empresa incompleta (${o.empresa})`,
              `A liberação do pedido de ${o.nome} falhou e a empresa criada (${tenantId}) não pôde ser removida (${dErr.message}). O pedido foi mantido ligado a ela: tente confirmar de novo no painel.`,
              [{ label: "Cliente", value: o.nome }, { label: "E-mail", value: o.email }, { label: "Empresa (id)", value: String(tenantId) }], o.telefone);
          }
        }
        if (!tenantFicou && (criado.tenant || criado.authUser)) await db!.from("checkout_orders").update({ tenant_id: o.kind === "renewal" ? o.tenant_id : null, created_user_id: null }).eq("id", o.id);
      } catch (e: any) { console.error("[checkout] rollback:", e?.message); }
    };

    try {
      // 1) Empresa + acesso
      if (tenantId && o.kind !== "renewal") {
        const { data: ainda } = await db!.from("tenants").select("id").eq("id", tenantId).maybeSingle();
        if (!ainda) tenantId = null; // a empresa de uma tentativa anterior sumiu: recria
      }
      if (!tenantId) {
        const { data: existente } = await db!.from("users").select("*").ilike("email", likeEsc(o.email)).limit(1).maybeSingle();
        // Com senha escolhida pela pessoa, nunca se mexe em conta que já existe.
        if (existente && opts.senha) throw new FulfillError("Este e-mail já tem acesso ao SPY. Use outro e-mail.", 409);
        if (existente) {
          if (usuarioInativo(existente)) {
            await avisarEquipe("checkout_atencao", "warning", `Atenção no checkout: acesso desativado (${o.empresa})`,
              `${o.nome} (${o.empresa}) pagou, mas o e-mail ${o.email} pertence a um usuário desativado/excluído. A reativação deve ser feita por um administrador; o pedido segue pendente de liberação.`,
              [{ label: "Cliente", value: o.nome }, { label: "E-mail", value: o.email }, { label: "Plano / valor", value: `${resumoDoPedido(o)} · ${brl(o.total_cents)}` }], o.telefone);
            throw new FulfillError("Este e-mail tem um acesso desativado. A reativação deve ser feita por um administrador; a equipe foi avisada.", 409);
          }
          if (existente.is_master || !existente.tenant_id) throw new FulfillError("Este e-mail pertence a um administrador do sistema. Use outro e-mail ou crie o acesso manualmente.", 409);
          tenantId = existente.tenant_id; reuse = true;
        } else {
          const { data: tenant, error: tErr } = await db!.from("tenants").insert({
            name: o.empresa, niche: "Geral", plan: o.plan_code, status: "Active", timezone: "America/Sao_Paulo", primary_color: "#7C3AED",
            modules: { ...MODULOS_PADRAO_EMPRESA },
          }).select().maybeSingle();
          if (tErr || !tenant) throw new FulfillError("Erro ao criar a empresa.");
          tenantId = tenant.id; criado.tenant = true;
          await db!.from("checkout_orders").update({ tenant_id: tenantId }).eq("id", o.id); // recuperavel numa retentativa
        }
      }
      if (!tenantId) throw new FulfillError("Empresa não encontrada para este pedido.");

      if (!reuse) {
        const { data: u } = await db!.from("users").select("id").eq("tenant_id", tenantId).ilike("email", likeEsc(o.email)).limit(1).maybeSingle();
        if (u) { userId = u.id; if (opts.senha) await db!.auth.admin.updateUserById(u.id, { password: opts.senha }); }
        else {
          let authId: string | null = o.created_user_id || (await authIdByEmail(o.email));
          if (authId && opts.senha) {
            if (authId !== o.created_user_id) throw new FulfillError("Este e-mail já tem acesso ao SPY. Use outro e-mail.", 409);
            await db!.auth.admin.updateUserById(authId, { password: opts.senha });
          }
          if (!authId) {
            const senha = opts.senha || randomBytes(18).toString("base64url");
            const c = await db!.auth.admin.createUser({ email: o.email, password: senha, email_confirm: true });
            if (!c.data?.user) throw new FulfillError("Não foi possível criar o acesso: o e-mail pode já ter um login no sistema.", 409);
            authId = c.data.user.id; criado.authUser = true;
          }
          userId = authId;
          await db!.from("checkout_orders").update({ created_user_id: authId }).eq("id", o.id);
          const { error: uErr } = await db!.from("users").insert({
            id: authId, tenant_id: tenantId, name: o.nome, email: o.email, role: "Admin", is_master: false, is_tenant_admin: true, active: true,
          });
          if (uErr) throw new FulfillError("Erro ao criar o perfil de acesso.");
          criado.userRow = true;
          await ensureAdminColaborador(db!, { tenantId, userId: authId, nome: o.nome, email: o.email, phone: o.telefone }); // gestor também no RH (falha só gera log)
        }
        const { data: emp } = await db!.from("app_settings").select("tenant_id").eq("tenant_id", tenantId).eq("key", "empresa_dados").maybeSingle();
        if (!emp) await db!.from("app_settings").insert({ tenant_id: tenantId, key: "empresa_dados", value: { nome: o.empresa, cnpj: o.documento, email: o.email, telefone: o.telefone } });
      }

      // 2) Assinatura: plano (so quando preciso) + periodo pago. O periodo so e estendido uma vez por pedido.
      if (o.plan_id) {
        const { data: sub } = await db!.from("tenant_subscriptions").select("status,plan_id,current_period_end,itens").eq("tenant_id", tenantId).maybeSingle();
        const comprados = itensGravados(o.itens);
        const precisaPlano = !reuse || !sub || sub.plan_id !== o.plan_id || ["canceled", "suspended"].includes(sub.status);
        // Cliente que já existia: se o plano ou um adicional ligar um módulo novo, cria o agente dele (a empresa nova é tratada adiante).
        const modulos = async () => (await db!.from("tenants").select("modules").eq("id", tenantId!).maybeSingle()).data?.modules;
        const antes = reuse && acionarModulosNovos && (precisaPlano || comprados.length) ? await modulos() : null;
        if (precisaPlano) await provisionPlan(tenantId, o.plan_id, by || undefined);
        if (comprados.length) await ligarModulos(tenantId, comprados);
        if (reuse && acionarModulosNovos && (precisaPlano || comprados.length) && modulosDeAgenteNovos(antes, await modulos()).length) {
          const r = await acionarModulosNovos(tenantId);
          console.log("[checkout] agentes dos módulos novos:", JSON.stringify(r));
        }
        const { data: jaAplicado } = await db!.from("billing_events").select("id").eq("tenant_id", tenantId).eq("type", "payment_confirmed").contains("payload", { order: o.id }).limit(1).maybeSingle();
        if (!jaAplicado) {
          const { data: plan } = await db!.from("subscription_plans").select("billing_interval").eq("id", o.plan_id).maybeSingle();
          const atualFim = reuse && sub?.current_period_end && new Date(sub.current_period_end) > new Date() ? new Date(sub.current_period_end) : new Date();
          const { error: sErr } = await db!.from("tenant_subscriptions").update({
            status: "active", trial_ends_at: null, last_payment_at: agora, current_period_end: addPeriod(atualFim, o.ciclo === "yearly" ? "yearly" : plan?.billing_interval).toISOString(), suspended_at: null, updated_at: agora,
            ciclo: cicloValido(o.ciclo), itens: unirItens(itensGravados(sub?.itens), comprados, "substituir"), // nada que já era pago some da cobrança
          }).eq("tenant_id", tenantId);
          if (sErr) throw new FulfillError("Erro ao ativar a assinatura.");
          await db!.from("billing_events").insert({ tenant_id: tenantId, type: "payment_confirmed", to_status: "active", amount_cents: o.total_cents, payload: { by, source: "checkout_pix", order: o.id } });
          if (reuse) await recorrencia.ajusteDoPlanoPago(tenantId).catch(() => {}); // a diferença do plano foi paga junto da renovação
        }
      }

      else throw new FulfillError("Este pedido não tem plano associado. Não foi possível ativar a assinatura; confira o pedido.", 422);

      // 3) Concluido no banco: daqui em diante nada desfaz a venda (e-mail e agentes so geram aviso se falharem).
      await db!.from("checkout_orders").update({ tenant_id: tenantId, fulfilled_at: new Date().toISOString() }).eq("id", o.id);
      if (o.promo_id) {
        const { data: marcou } = await db!.from("checkout_orders").update({ promo_consumed_at: agora }).eq("id", o.id).is("promo_consumed_at", null).select("id").maybeSingle();
        if (marcou) {
          const { data: okUso, error: uErr } = await db!.rpc("checkout_promo_consume", { p_id: o.promo_id });
          if (uErr) console.error("[checkout] cupom:", uErr.message);
          else if (okUso === false) console.warn("[checkout] cupom esgotou entre o pedido e a confirmação; venda mantida:", o.promo_id);
        }
      }
      const vendedor = process.env.SPY_FORM_TENANT_ID || process.env.AXIS_FORM_TENANT_ID;
      if (o.lead_id && vendedor) await atualizarLeadPorId(db!, vendedor, o.lead_id, "ganho", `Checkout: pagamento de ${brl(o.total_cents)} confirmado (${o.plan_name}). ${reuse ? "Assinatura renovada/reativada." : "Empresa criada e acesso enviado."}`, o.total_cents / 100).catch((e: any) => console.error("[checkout] lead ganho:", e?.message));

      // 4) E-mail ao cliente e agentes n8n, em paralelo (cada um com seu proprio tratamento de erro).
      const enviarEmail = async (): Promise<boolean> => {
        if (opts.semEmail) return true; // a pessoa acabou de criar a própria senha
        try {
          let mail;
          if (!reuse) {
            // Acesso: link para o cliente definir a propria senha (nada de senha por e-mail). O link tem validade limitada.
            const link = await db!.auth.admin.generateLink({ type: "recovery", email: o.email, options: { redirectTo: `${publicAppUrl}/redefinir-senha` } });
            const url = link.data?.properties?.action_link;
            if (!url) return false;
            mail = notificationEmail({
              kind: "success", copyKey: "checkout_acesso", title: "Pagamento confirmado — seu acesso ao SPY",
              description: `Recebemos o pagamento de ${brl(o.total_cents)} (plano ${o.plan_name}). Defina sua senha para entrar.${recorrente && !daHeroSpark(o) && cicloValido(o.ciclo) === "monthly" ? " Para pagar as próximas mensalidades no cartão, de forma automática, entre e abra Liberar módulos." : ""}`,
              details: [{ label: "Empresa", value: o.empresa }, { label: "Plano", value: o.plan_name }, { label: "Valor", value: brl(o.total_cents) }, { label: "Validade do link", value: "limitada (cerca de 1 hora). Se expirar, use “Esqueci a senha” em " + publicAppUrl.replace(/^https?:\/\//, "") + "/login" }],
              primaryButton: { label: "Definir minha senha e entrar", url }, name: o.nome,
            });
          } else {
            mail = notificationEmail({
              kind: "success", copyKey: "checkout_renovacao", title: "Pagamento confirmado — assinatura em dia",
              description: `Recebemos o pagamento de ${brl(o.total_cents)} (plano ${o.plan_name}).`,
              details: [{ label: "Empresa", value: o.empresa }, { label: "Plano", value: o.plan_name }, { label: "Valor", value: brl(o.total_cents) }],
              primaryButton: { label: "Entrar no SPY", url: `${publicAppUrl}/login` }, name: o.nome,
            });
          }
          await sendPlatformEmail({ to: o.email, ...mail });
          return true;
        } catch (e: any) { console.error("[checkout] e-mail de acesso:", e?.message); return false; }
      };
      const [emailEnviado, agentes] = await Promise.all([
        enviarEmail(),
        reuse ? Promise.resolve({ ok: true, erro: null as string | null }) : acionarAgentes(o, tenantId),
      ]);
      await db!.from("checkout_orders").update({ acesso_email_ok: emailEnviado, agentes_ok: reuse ? null : agentes.ok, agentes_erro: agentes.erro }).eq("id", o.id);
      if (!agentes.ok) console.error("[checkout] agentes:", agentes.erro);

      const cartao = reuse ? await recorrencia.atualizarValor(tenantId).catch(() => null) : null;
      const problemas: string[] = [];
      if (cartao) problemas.push(`Esta empresa paga no cartão e acabou de pagar um Pix: confira no ${cobrador} se a próxima data de cobrança precisa mudar.${avisoDoCartao(cartao)}`);
      if (!emailEnviado) problemas.push(`O e-mail de acesso para ${o.email} NÃO foi enviado. Oriente o cliente a abrir a tela de login e usar “Esqueci a senha”.`);
      if (!agentes.ok) problemas.push(`Os agentes de implantação (n8n) não foram acionados: ${agentes.erro}. Acione manualmente.`);
      const info = [{ label: "Cliente", value: o.nome }, { label: "Empresa", value: o.empresa }, { label: "Plano / valor", value: `${resumoDoPedido(o)} · ${brl(o.total_cents)}` }, { label: "E-mail", value: o.email }];
      if (problemas.length) {
        await avisarEquipe("checkout_atencao", "warning", `Atenção no checkout: ${o.empresa}`, `Venda confirmada, mas ${problemas.join(" ")}`, info, o.telefone);
      } else if (by === null) {
        await avisarEquipe("checkout_venda", "success", `Venda no checkout: ${o.empresa} — ${brl(o.total_cents)}`, o.consent_version === LINK_CADASTRO
          ? `${o.nome} (${o.empresa}) criou o acesso pelo link de cadastro gerado pela equipe (valor informado: ${brl(o.total_cents)}).`
          : daHeroSpark(o)
          ? `Pagamento de ${brl(o.total_cents)} confirmado pela HeroSpark (${o.nome}): o acesso foi liberado sozinho.`
          : cobrancaDoPedido(o)
          ? `O ${cobrador} confirmou o pagamento de ${brl(o.total_cents)} de ${o.nome} (${o.empresa}) e o acesso foi liberado sozinho.`
          : `${o.nome} (${o.empresa}) enviou o comprovante de ${brl(o.total_cents)} e a venda foi liberada automaticamente. Confira o Pix no banco.`, info, o.telefone);
      }

      // Verificacao multi-tenant: a empresa existe, tem admin proprio, assinatura ativa e nenhum outro tenant foi tocado.
      const [tn, us, sb] = await Promise.all([
        db!.from("tenants").select("id").eq("id", tenantId).maybeSingle(),
        db!.from("users").select("id", { count: "exact", head: true }).eq("tenant_id", tenantId).eq("email", o.email),
        db!.from("tenant_subscriptions").select("status").eq("tenant_id", tenantId).maybeSingle(),
      ]);
      const checks = { empresa: !!tn.data, acesso: (us.count ?? 0) >= 1, assinatura: sb.data?.status === "active", agentes: reuse ? true : agentes.ok, email: emailEnviado };
      res.json({ ok: true, tenantId, emailEnviado, checks, renovacao: reuse });
    } catch (e: any) {
      const msg = e instanceof FulfillError ? e.message : "Erro inesperado ao confirmar. Tente de novo.";
      console.error("[checkout] confirm:", e?.message);
      await rollback();
      await desfazer(msg);
      res.status(e instanceof FulfillError ? e.code : 500).json({ error: msg });
    }
  }

  /** Liga na empresa os módulos dos itens comprados, sem desligar nenhum. */
  async function ligarModulos(tenantId: string, itens: ItemPedido[]) {
    const { data: t } = await db!.from("tenants").select("modules,name").eq("id", tenantId).maybeSingle();
    if (!t) throw new FulfillError("Empresa não encontrada para este pedido.");
    const { error } = await db!.from("tenants").update({ modules: { ...((t as any).modules || {}), ...modulosDosItens(itens) } }).eq("id", tenantId);
    if (error) throw new FulfillError("Erro ao liberar os módulos.");
    if (itens.some((i) => i.sku === "SPY-ADD-RADAR")) provisionarRadarDaEmpresa(db, tenantId, (t as any).name).catch(() => {});
  }

  /** Pedido de adicionais: liga os módulos e soma os itens à assinatura. Não mexe no plano nem no vencimento. */
  async function liberarAdicionais(o: any, by: string | null, res: any, opts: { recover?: boolean } = {}): Promise<any> {
    const agora = new Date().toISOString();
    const base = db!.from("checkout_orders").update({ status: "paid", paid_at: agora, confirmed_by: by, error: null }).eq("id", o.id);
    const { data: lock } = await (opts.recover
      ? base.eq("status", "paid").is("fulfilled_at", null).lt("paid_at", new Date(Date.now() - 3 * 60_000).toISOString())
      : base.neq("status", "paid")).select("id").maybeSingle();
    if (!lock) return opts.recover
      ? res.status(409).json({ error: "Este pedido ainda está sendo processado. Aguarde 3 minutos e tente de novo." })
      : res.json({ ok: true, jaConfirmado: true });
    try {
      const itens = itensGravados(o.itens);
      if (!o.tenant_id || !itens.length) throw new FulfillError("Pedido de adicionais sem empresa ou sem itens.", 422);
      const modulos = async () => (await db!.from("tenants").select("modules").eq("id", o.tenant_id).maybeSingle()).data?.modules;
      const antes = acionarModulosNovos ? await modulos() : null;
      await ligarModulos(o.tenant_id, itens);

      const { data: sub } = await db!.from("tenant_subscriptions").select("itens").eq("tenant_id", o.tenant_id).maybeSingle();
      const { data: jaAplicado } = await db!.from("billing_events").select("id").eq("tenant_id", o.tenant_id).eq("type", "payment_confirmed").contains("payload", { order: o.id }).limit(1).maybeSingle();
      if (!jaAplicado) { // soma uma única vez por pedido, mesmo numa retentativa
        if (sub) {
          const { error } = await db!.from("tenant_subscriptions").update({ itens: unirItens(itensGravados((sub as any).itens), itens, "somar"), updated_at: agora }).eq("tenant_id", o.tenant_id);
          if (error) throw new FulfillError("Erro ao incluir os adicionais na assinatura.");
        }
        await db!.from("billing_events").insert({ tenant_id: o.tenant_id, type: "payment_confirmed", amount_cents: o.total_cents, payload: { by, source: "checkout_pix", order: o.id, adicionais: itens.map((i) => ({ sku: i.sku, qtd: i.qtd })) } });
      }
      await db!.from("checkout_orders").update({ fulfilled_at: new Date().toISOString() }).eq("id", o.id);

      if (acionarModulosNovos && modulosDeAgenteNovos(antes, await modulos()).length) await acionarModulosNovos(o.tenant_id).catch((e: any) => console.error("[checkout] agentes dos adicionais:", e?.message));
      let emailEnviado = false;
      try {
        await sendPlatformEmail({ to: o.email, ...notificationEmail({
          kind: "success", copyKey: "checkout_renovacao", title: "Pagamento confirmado — adicionais liberados",
          description: `Recebemos o pagamento de ${brl(o.total_cents)}.`,
          details: [{ label: "Empresa", value: o.empresa }, { label: "Itens", value: resumoDoPedido(o) }, { label: "Valor", value: brl(o.total_cents) }],
          primaryButton: { label: "Entrar no SPY", url: `${publicAppUrl}/login` }, name: o.nome,
        }) });
        emailEnviado = true;
      } catch (e: any) { console.error("[checkout] e-mail dos adicionais:", e?.message); }
      await db!.from("checkout_orders").update({ acesso_email_ok: emailEnviado }).eq("id", o.id);
      const cartao = await recorrencia.atualizarValor(o.tenant_id).catch(() => null);
      await avisarEquipe("checkout_venda", sub && cartao?.ok !== false ? "success" : "warning", `Adicionais liberados: ${o.empresa} — ${brl(o.total_cents)}`,
        `${o.nome} (${o.empresa}) contratou ${resumoDoPedido(o)}. Faça a configuração desses itens.${sub ? "" : " ATENÇÃO: esta empresa não tem assinatura cadastrada; a mensalidade dos adicionais precisa ser cobrada à parte."}${avisoDoCartao(cartao)}`,
        [{ label: "Empresa", value: o.empresa }, { label: "Itens / valor", value: `${resumoDoPedido(o)} · ${brl(o.total_cents)}` }, { label: "E-mail", value: o.email }], o.telefone);
      res.json({ ok: true, tenantId: o.tenant_id, emailEnviado, renovacao: true, checks: { modulos: true, assinatura: !!sub, email: emailEnviado } });
    } catch (e: any) {
      const msg = e instanceof FulfillError ? e.message : "Erro inesperado ao confirmar. Tente de novo.";
      console.error("[checkout] adicionais:", e?.message);
      await db!.from("checkout_orders").update({ status: o.status, paid_at: opts.recover ? o.paid_at : null, confirmed_by: null, error: msg }).eq("id", o.id);
      res.status(e instanceof FulfillError ? e.code : 500).json({ error: msg });
    }
  }

  /**
   * Abre (ou reaproveita) um pedido Pix. Cuida de: expirar vencidos, nao duplicar pedido aberto do mesmo e-mail,
   * limites anti-spam e limite de usos do cupom. `antes` roda so quando um pedido novo vai mesmo ser criado (ex.: lead no CRM).
   */
  type NovoPedido = {
    kind: "new" | "renewal" | "addon"; tenantId: string | null; plan: any; planId: string | null; ciclo: Ciclo; itens: ItemPedido[]; nome: string; telefone: string; email: string; documento: string; empresa: string;
    priceCents: number; setupCents: number; discountCents: number; totalCents: number; promo: any | null; ip: string | null;
    consent?: { version: string }; antes?: () => Promise<string | null>;
    /** Primeiro pagamento no cartão (Stripe), dentro da tela; `recorrente` guarda o cartão para a mensalidade. */
    metodo?: "pix" | "cartao"; recorrente?: boolean;
  };
  type Aberto = { token: string; totalCents: number; pixPayload: string; status: string; expiresAt: string; automatico: boolean; cartao: boolean; taxaCents: number };
  const dtoPedido = (p: any): Aberto => ({ token: p.token, totalCents: p.total_cents + (p.pix_payload ? 0 : taxaDoCartaoCents(p.total_cents, taxaCartao)), taxaCents: p.pix_payload ? 0 : taxaDoCartaoCents(p.total_cents, taxaCartao), pixPayload: p.pix_payload, status: p.status, expiresAt: p.expires_at, automatico: !!cobrancaDoPedido(p), cartao: !p.pix_payload });
  /** Apaga a cobrança no Asaas de um pedido que não vale mais, para não ser paga por engano. */
  const apagarCobranca = async (o: any) => {
    const id = cobrancaDoPedido(o);
    if (id && pixDaCobranca) await pixDaCobranca.cancelar(id).catch((e: any) => console.error("[checkout] asaas cancelar:", e?.response?.data || e?.message));
  };

  async function abrirPedido(n: NovoPedido, cfg: NonNullable<Awaited<ReturnType<typeof config>>>): Promise<{ ok: true; pedido: Aberto; novo: boolean } | { ok: false; status: number; error: string }> {
    const agora = new Date().toISOString();
    // Pix vencido que ninguem pagou deixa de ocupar a vaga (pedidos 'awaiting_confirmation' nunca expiram sozinhos).
    await db!.from("checkout_orders").update({ status: "expired" }).eq("email", n.email).eq("kind", n.kind).eq("status", "pending").lt("expires_at", agora);

    // Chamada anonima: so quem informa o MESMO documento do pedido existente e tratado como o mesmo solicitante.
    // Qualquer outra situacao devolve resposta neutra (sem token, sem Pix, sem confirmar que o pedido existe).
    const neutro = { ok: false as const, status: 409, error: "Não foi possível gerar o Pix agora. Confira os dados informados ou fale com a gente pelo WhatsApp." };

    const { data: aguardando } = await db!.from("checkout_orders").select("*").eq("email", n.email).eq("kind", n.kind).eq("status", "awaiting_confirmation")
      .order("created_at", { ascending: false }).limit(1).maybeSingle();
    if (aguardando) return aguardando.documento === n.documento ? { ok: true, pedido: dtoPedido(aguardando), novo: false } : neutro;

    const { data: aberto } = await db!.from("checkout_orders").select("*").eq("email", n.email).eq("kind", n.kind).eq("status", "pending")
      .order("created_at", { ascending: false }).limit(1).maybeSingle();
    if (aberto) {
      if (aberto.documento !== n.documento) return neutro; // nunca cancela/substitui o pedido de outro solicitante
      const assinatura = (l: unknown) => itensGravados(l).map((i) => `${i.sku}x${i.qtd}`).sort().join(",");
      const cartaoAberto = !aberto.pix_payload;
      if (n.metodo !== "cartao" && !cartaoAberto && aberto.plan_code === n.plan.code && aberto.total_cents === n.totalCents && (aberto.ciclo ?? "monthly") === n.ciclo && assinatura(aberto.itens) === assinatura(n.itens)) return { ok: true, pedido: dtoPedido(aberto), novo: false };
      await db!.from("checkout_orders").update({ status: "canceled" }).eq("id", aberto.id).eq("status", "pending"); // mesmo solicitante mudou de plano/valor
      await apagarCobranca(aberto);
    }

    // Anti-spam: pedidos do mesmo IP+e-mail (24h) e por IP (1h). O limite por e-mail NAO e global: um terceiro nao bloqueia o e-mail alheio.
    const [porEmail, porIp] = await Promise.all([
      n.ip ? db!.from("checkout_orders").select("id", { count: "exact", head: true }).eq("email", n.email).eq("consent_ip", n.ip).gte("created_at", new Date(Date.now() - 24 * 3600_000).toISOString()) : Promise.resolve({ count: 0 }),
      n.ip ? db!.from("checkout_orders").select("id", { count: "exact", head: true }).eq("consent_ip", n.ip).gte("created_at", new Date(Date.now() - 3600_000).toISOString()) : Promise.resolve({ count: 0 }),
    ]);
    if ((porEmail.count ?? 0) >= 6 || (porIp.count ?? 0) >= 20) return { ok: false, status: 429, error: "Muitas tentativas em pouco tempo. Aguarde um pouco ou fale com a gente pelo WhatsApp." };

    // Cupom com limite: usos ja consumidos + pedidos que o seguram (pending ainda valido ou aguardando confirmacao) nao podem passar de max_uses.
    if (n.promo?.id && n.promo.max_uses != null) {
      const { count } = await db!.from("checkout_orders").select("id", { count: "exact", head: true }).eq("promo_id", n.promo.id)
        .or(`status.eq.awaiting_confirmation,and(status.eq.pending,expires_at.gt.${agora})`);
      if ((n.promo.uses || 0) + (count ?? 0) >= n.promo.max_uses) return { ok: false, status: 400, error: "Este cupom esgotou. Tente sem cupom ou fale com a gente." };
    }

    const leadId = n.antes ? await n.antes() : null;
    const token = randomBytes(18).toString("hex");
    let txid = `SPY${token.slice(0, 20).toUpperCase()}`;
    let pixPayload = pixBrCode({ key: cfg.pix_key, name: cfg.receiver_name, city: cfg.receiver_city, amountCents: n.totalCents, txid });
    // Com o Asaas ligado o Pix é dele. Se ele falhar, a venda não para: segue o Pix direto, com comprovante.
    let falhaNoCobrador = "";
    if (n.metodo === "cartao") {
      // Cartão não tem "Pix direto" de reserva: se o Stripe falhar, o pedido nem nasce e a pessoa pode tentar Pix.
      if (!pixDaCobranca?.cartao || n.totalCents < MINIMO_STRIPE_CENTS) return { ok: false, status: 400, error: "O cartão não está disponível agora. Pague pelo Pix." };
      try {
        const c = await pixDaCobranca.cartao.criar({ nome: n.nome, documento: n.documento, email: n.email, telefone: n.telefone, valorCents: n.totalCents + taxaDoCartaoCents(n.totalCents, taxaCartao), taxaCents: taxaDoCartaoCents(n.totalCents, taxaCartao), referencia: `ck:${token}`, planoCodigo: n.plan.code ? String(n.plan.code) : undefined, implantacaoCents: Number(n.setupCents) || 0, descricao: `SPY: ${n.plan.name} (${n.empresa})`, recorrente: !!n.recorrente });
        txid = `${PREFIXO_STRIPE}${c.id}`; pixPayload = "";
      } catch (e: any) {
        console.error("[checkout] cartão:", e?.message);
        return { ok: false, status: 502, error: "Não foi possível abrir o pagamento no cartão agora. Tente de novo ou pague pelo Pix." };
      }
    } else if (pixDaCobranca && n.totalCents >= (pixDaCobranca.nome === "stripe" ? MINIMO_STRIPE_CENTS : MINIMO_ASAAS_CENTS)) {
      try {
        const c = await pixDaCobranca.criar({ nome: n.nome, documento: n.documento, email: n.email, telefone: n.telefone, valorCents: n.totalCents, referencia: `ck:${token}`, planoCodigo: n.plan.code ? String(n.plan.code) : undefined, implantacaoCents: Number(n.setupCents) || 0, descricao: `SPY: ${n.plan.name} (${n.empresa})` });
        txid = `${pixDaCobranca.nome === "stripe" ? PREFIXO_STRIPE : PREFIXO_ASAAS}${c.id}`; pixPayload = c.copiaECola;
      } catch (e: any) {
        falhaNoCobrador = String(e?.response?.data?.errors?.[0]?.description || e?.message || "erro").slice(0, 200);
        console.error("[checkout] asaas:", e?.response?.data || e?.message);
      }
    }
    const expiresAt = new Date(Date.now() + 24 * 3600_000).toISOString();
    const { error } = await db!.from("checkout_orders").insert({
      token, kind: n.kind, tenant_id: n.tenantId, plan_id: n.planId, plan_code: n.plan.code, plan_name: n.plan.name, nome: n.nome, telefone: n.telefone, email: n.email, documento: n.documento, empresa: n.empresa,
      price_cents: n.priceCents, setup_cents: n.setupCents, discount_cents: n.discountCents, total_cents: n.totalCents,
      promo_id: n.promo?.id ?? null, promo_code: n.promo?.code ?? null, txid, pix_payload: pixPayload, lead_id: leadId, expires_at: expiresAt,
      consent_at: n.consent ? agora : null, consent_ip: n.ip, consent_version: n.consent?.version ?? null, ciclo: n.ciclo, itens: n.itens,
    });
    if (error) {
      await apagarCobranca({ txid });
      if (error.code === "23505") { // corrida: outro clique criou o pedido aberto neste instante
        const { data: outro } = await db!.from("checkout_orders").select("*").eq("email", n.email).eq("kind", n.kind).eq("status", "pending").limit(1).maybeSingle();
        if (outro) return outro.documento === n.documento ? { ok: true, pedido: dtoPedido(outro), novo: false } : neutro;
      }
      console.error("[checkout] order:", error.message);
      return { ok: false, status: 500, error: "Não foi possível gerar o Pix. Tente novamente." };
    }
    if (falhaNoCobrador) await avisarEquipe("checkout_atencao", "warning", `Checkout: o ${cobrador} não gerou o Pix (${n.empresa})`,
      `O pedido de ${n.nome} (${n.empresa}), de ${brl(n.totalCents)}, saiu com o Pix direto e precisa de conferência manual. Motivo informado: ${falhaNoCobrador}.`, [{ label: "Cliente", value: n.nome }, { label: "Empresa", value: n.empresa }], n.telefone);
    return { ok: true, pedido: dtoPedido({ token, total_cents: n.totalCents, pix_payload: pixPayload, status: "pending", expires_at: expiresAt, txid }), novo: true };
  }

  // ── Publico ────────────────────────────────────────────────────────────────
  // Prova social: só vendas reais (pedido pago, cliente novo, últimos 30 dias), sem dado pessoal. Sem vendas
  // Usado pelo checkout do treinamento (server/evento.ts).
  const baseDoEvento = { config, fulfill, avisarEquipe, authIdByEmail };

  // recentes devolve lista vazia e o popup do site/checkout simplesmente não aparece.
  let socialCache: { at: number; items: SocialProofItem[] } | null = null;
  router.get("/social-proof", pub, async (_req, res) => {
    res.setHeader("Cache-Control", "public, max-age=60");
    if (!db) return res.json({ items: [] });
    if (socialCache && Date.now() - socialCache.at < 60_000) return res.json({ items: socialCache.items });
    try {
      const since = new Date(Date.now() - 30 * 86_400_000).toISOString();
      const { data } = await db.from("checkout_orders").select("plan_name, paid_at")
        .eq("status", "paid").eq("kind", "new").gte("paid_at", since).order("paid_at", { ascending: false }).limit(8);
      const items = socialProofItems(data || []);
      socialCache = { at: Date.now(), items };
      res.json({ items });
    } catch {
      res.json({ items: [] });
    }
  });

  router.get("/plans", pub, async (_req, res) => {
    if (!db) return res.status(503).json({ error: "Indisponível." });
    const cfg = await config();
    const { data } = await db.from("subscription_plans")
      .select("code,name,price_cents,billing_interval,setup_price_cents,tagline,badge,features,highlight,sort_order")
      .eq("active", true).eq("show_on_site", true).order("sort_order").order("price_cents");
    const enabled = !!(cfg?.active && cfg.pix_key);
    if (cfg?.single_plan_code) {
      try { return res.json({ enabled, single: quoteJson(await finalQuote(cfg.single_plan_code)), plans: [], itens: [], descontoAnual: DESCONTO_ANUAL, recorrente: !!recorrente, pixAutomatico: !!pixDaCobranca, cartaoNoPedido: !!pixDaCobranca?.cartao, taxaCartao, pagina: lerPagina(cfg.pagina) }); } catch { /* cai na lista */ }
    }
    const plans = [];
    for (const p of data || []) {
      try { plans.push({ ...quoteJson(await quoteFor((p as any).code)), badge: (p as any).badge ?? null, highlight: !!(p as any).highlight }); } catch { /* plano sem cotação */ }
    }
    res.json({ enabled, single: null, plans, itens: await catalogo(), descontoAnual: DESCONTO_ANUAL, recorrente: !!recorrente, pixAutomatico: !!pixDaCobranca, cartaoNoPedido: !!pixDaCobranca?.cartao, taxaCartao, pagina: lerPagina(cfg?.pagina) });
  });

  router.post("/quote", pub, async (req, res) => {
    try { res.json(quoteJson(await finalQuote(req.body?.planCode, req.body?.promoCode, cicloValido(req.body?.ciclo), req.body?.itens))); }
    catch (e: any) { res.status(400).json({ error: e?.message || "Não foi possível calcular." }); }
  });

  router.post("/order", pubWrite, verificarRobo, async (req, res) => {
    if (!db) return res.status(503).json({ error: "Indisponível." });
    const b = req.body || {};
    const nome = String(b.nome || "").trim().slice(0, 120);
    const empresa = String(b.empresa || "").trim().slice(0, 160);
    const email = String(b.email || "").trim().toLowerCase().slice(0, 200);
    const telefone = String(b.telefone || "").trim().slice(0, 30);
    const documento = String(b.documento || "").replace(/\D/g, "");
    if (nome.length < 3) return res.status(400).json({ error: "Informe seu nome completo." });
    if (!EMAIL_RE.test(email)) return res.status(400).json({ error: "Informe um e-mail válido." });
    if (telefone.replace(/\D/g, "").length < 10) return res.status(400).json({ error: "Informe o telefone com DDD." });
    if (!documentoValido(documento)) return res.status(400).json({ error: "CPF ou CNPJ inválido." });
    if (empresa.length < 2) return res.status(400).json({ error: "Informe o nome da empresa." });
    if (b.consentimento !== true) return res.status(400).json({ error: "Para continuar, aceite o uso dos seus dados (política de privacidade)." });

    const cfg = await config();
    if (!cfg?.active || !cfg.pix_key) return res.status(503).json({ error: "O pagamento ainda não está disponível. Fale com a gente pelo WhatsApp." });

    let q: Quote;
    try { q = await finalQuote(b.planCode, b.promoCode, cicloValido(b.ciclo), b.itens); } catch (e: any) { return res.status(400).json({ error: e?.message || "Plano inválido." }); }
    if (q.totalCents < 100) return res.status(400).json({ error: "Valor inválido para pagamento via Pix." });

    // E-mail que ja tem acesso (cliente cancelado/suspenso voltando, ou segunda compra): o pedido e de RENOVACAO da empresa
    // que ja existe (um e-mail = uma empresa). Nada e revelado ao comprador: a resposta e igual a de um cliente novo.
    const { data: existente } = await db.from("users").select("*").ilike("email", likeEsc(email)).limit(1).maybeSingle();
    if (usuarioInativo(existente)) {
      await avisarEquipe("checkout_atencao", "warning", `Checkout: e-mail de usuário desativado (${empresa})`,
        `${nome} (${empresa}) tentou comprar com o e-mail ${email}, que pertence a um usuário desativado/excluído. Nenhum pedido foi criado; a reativação é feita só por um administrador.`,
        [{ label: "Cliente", value: nome }, { label: "E-mail", value: email }], telefone);
      return res.status(400).json({ error: "Não foi possível usar este e-mail no checkout. Fale com a gente pelo WhatsApp." });
    }
    if (existente && (existente.is_master || !existente.tenant_id)) return res.status(400).json({ error: "Não foi possível usar este e-mail no checkout. Fale com a gente pelo WhatsApp." });
    const kind = existente ? "renewal" : "new";

    const sellerTenant = process.env.SPY_FORM_TENANT_ID || process.env.AXIS_FORM_TENANT_ID;
    const r = await abrirPedido({
      kind, tenantId: existente?.tenant_id ?? null, plan: q.plan, planId: q.plan.id, nome, telefone, email, documento, empresa,
      priceCents: q.priceCents + (q.itensCents ?? 0), setupCents: q.setupCents, discountCents: q.discountCents, totalCents: q.totalCents, promo: q.promo, ip: clientIp(req), ciclo: q.ciclo ?? "monthly", itens: q.itens ?? [],
      consent: { version: String(b.politicaVersao || process.env.CHECKOUT_POLICY_VERSION || "2026-11").slice(0, 40) },
      metodo: b.metodo === "cartao" ? "cartao" : "pix", recorrente: b.recorrente === true && (q.ciclo ?? "monthly") === "monthly",
      // Lead no CRM de quem vende, ja na hora do cadastro (quem desistiu do Pix tambem vira lead para follow-up).
      antes: async () => {
        if (!sellerTenant) return null;
        try {
          // Mesmo telefone/e-mail ja no sistema = so atualiza o lead; novo entra na etapa "proposta enviada".
          return (await upsertLead(db, sellerTenant, {
            name: nome, email, phone: telefone, company: empresa, cnpj: documento, source: "Checkout S.P.Y.", priority: "Alta", scoreIA: 80,
            value: q.totalCents / 100, papel: "proposta",
            nota: `Checkout: plano ${resumoDoPedido({ plan_name: q.plan.name, ciclo: q.ciclo, itens: q.itens })}, total ${brl(q.totalCents)}${q.promo ? `, promoção ${q.promo.label || q.promo.code}` : ""}. Gerou o Pix mas ainda não enviou o comprovante: fazer follow-up.`,
          })).id;
        } catch (e: any) { console.error("[checkout] lead:", e?.message); return null; }
      },
    }, cfg);
    if ("error" in r) return res.status(r.status).json({ error: r.error });
    if (r.novo) {
      await avisarEquipe("novo_lead", "info", `Novo lead no checkout: ${nome}`, `${nome} (${empresa}) gerou o Pix de ${brl(q.totalCents)} no checkout${existente ? " (e-mail que já tem acesso: renovação/reativação)" : ""}.`,
        [{ label: "Nome do lead", value: nome }, { label: "Empresa", value: empresa }, { label: "Plano / valor", value: `${resumoDoPedido({ plan_name: q.plan.name, ciclo: q.ciclo, itens: q.itens })} · ${brl(q.totalCents)}` }], telefone,
        `${publicAppUrl}/app/admin?tab=plans&sub=checkout`);
    }
    res.json(r.pedido);
  });

  // Renovacao pelo proprio cliente logado: Pix do plano atual da empresa dele (sem cupom, sem implantacao).
  router.post("/renewal-order", pubWrite, requireUser, async (req: any, res) => {
    if (!db) return res.status(503).json({ error: "Indisponível." });
    const { data: me } = await db.from("users").select("name,email,tenant_id,is_master,is_tenant_admin,active").eq("id", req.user.id).maybeSingle();
    if (!me?.tenant_id || !EMAIL_RE.test(String(me.email || ""))) return res.status(403).json({ error: "Seu usuário não está ligado a uma empresa." });
    if (me.active === false || (!me.is_master && !me.is_tenant_admin)) return res.status(403).json({ error: "Somente o administrador da empresa pode renovar a assinatura." });
    const cfg = await config();
    if (!cfg?.active || !cfg.pix_key) return res.status(503).json({ error: "O pagamento ainda não está disponível. Fale com a gente pelo WhatsApp." });
    const [{ data: sub }, { data: tenant }, { data: emp }] = await Promise.all([
      db.from("tenant_subscriptions").select("gateway,ciclo,itens,plan:subscription_plans(*)").eq("tenant_id", me.tenant_id).maybeSingle(),
      db.from("tenants").select("name").eq("id", me.tenant_id).maybeSingle(),
      db.from("app_settings").select("value").eq("tenant_id", me.tenant_id).eq("key", "empresa_dados").maybeSingle(),
    ]);
    const gw = String((sub as any)?.gateway || "").toLowerCase();
    if (gw && gw !== "manual") return res.status(409).json({ error: "Sua assinatura é cobrada automaticamente. Não é necessário pagar por aqui; para alterar a cobrança, fale com a gente pelo WhatsApp." });
    const plan: any = Array.isArray((sub as any)?.plan) ? (sub as any).plan[0] : (sub as any)?.plan;
    if (!plan) return res.status(400).json({ error: "Sua empresa ainda não tem um plano para renovar. Fale com a gente pelo WhatsApp." });
    const ciclo = cicloValido((sub as any)?.ciclo);
    const itens = reprecificar(itensGravados((sub as any)?.itens), await catalogo());
    const ajusteDoPlano = await recorrencia.ajusteDoPlano(me.tenant_id); // diferença de uma subida de plano, cobrada junto da renovação
    const total = precoDoCiclo(Math.max(0, Number(plan.price_cents) || 0), ciclo) + somaItens(itens, ciclo).recorrente + ajusteDoPlano;
    if (total < 100) return res.status(400).json({ error: "O plano da sua empresa não é cobrado por Pix. Fale com a gente pelo WhatsApp." });
    const dados: any = emp?.value || {};
    const r = await abrirPedido({
      kind: "renewal", tenantId: me.tenant_id, plan, planId: plan.id, nome: String(me.name || "Cliente").slice(0, 120), telefone: String(dados.telefone || "").slice(0, 30),
      email: String(me.email).toLowerCase(), documento: String(dados.cnpj || "").replace(/\D/g, ""), empresa: String(tenant?.name || dados.nome || "Empresa").slice(0, 160),
      priceCents: total, setupCents: 0, discountCents: 0, totalCents: total, promo: null, ip: clientIp(req), ciclo, itens,
    }, cfg);
    if ("error" in r) return res.status(r.status).json({ error: r.error });
    res.json({ ...r.pedido, planName: plan.name, empresa: tenant?.name ?? null, ciclo, itens });
  });

  /** Compra de adicionais por uma empresa que já usa o SPY: só o administrador, com o preço calculado aqui. */
  async function cotarAdicionais(userId: string, pedidoItens: unknown) {
    const falha = (status: number, error: string) => ({ erro: { status, error } });
    const { data: me } = await db!.from("users").select("name,email,tenant_id,is_master,is_tenant_admin,active").eq("id", userId).maybeSingle();
    if (!me?.tenant_id || !EMAIL_RE.test(String(me.email || ""))) return falha(403, "Seu usuário não está ligado a uma empresa.");
    if (me.active === false || (!me.is_master && !me.is_tenant_admin)) return falha(403, "Somente o administrador da empresa pode contratar adicionais.");
    const [{ data: sub }, { data: tenant }] = await Promise.all([
      db!.from("tenant_subscriptions").select("status,gateway,ciclo,current_period_end,plan_id,plan:subscription_plans(*)").eq("tenant_id", me.tenant_id).maybeSingle(),
      db!.from("tenants").select("name,modules").eq("id", me.tenant_id).maybeSingle(),
    ]);
    const s: any = sub;
    const gw = String(s?.gateway || "").toLowerCase();
    if (gw && gw !== "manual" && !(gw === (recorrente?.nome ?? "asaas") && recorrente)) return falha(409, "Sua assinatura é cobrada automaticamente. Para incluir adicionais, fale com a gente pelo WhatsApp.");
    if (s && (["suspended", "canceled"].includes(s.status) || (s.current_period_end && new Date(s.current_period_end).getTime() < Date.now()))) {
      return falha(409, "Sua assinatura está vencida ou suspensa. Renove primeiro e depois inclua os adicionais.");
    }
    const lista = await catalogo();
    const itens = escolherItens(pedidoItens, lista).filter((i) => !jaAtivo(i.sku, (tenant as any)?.modules));
    const ciclo = cicloValido(s?.ciclo);
    const fim: string | null = s?.current_period_end ?? null;
    const linhas = itens.map((i) => ({ ...i, valorCents: proporcional(precoDoCiclo(i.mensalCents, ciclo) * i.qtd, fim, ciclo) }));
    const recorrenteCents = linhas.reduce((t, i) => t + i.valorCents, 0);
    const setupCents = somaItens(itens, ciclo).implantacao;
    const plan: any = Array.isArray(s?.plan) ? s.plan[0] : s?.plan;
    return {
      me, tenant: tenant as any, plan, planId: s?.plan_id ?? null, itens,
      cotacao: { ciclo, fim, temAssinatura: !!s, proporcional: !!fim, itens: linhas, recorrenteCents, setupCents, totalCents: recorrenteCents + setupCents,
        catalogo: lista, ativos: lista.filter((c) => jaAtivo(c.sku, (tenant as any)?.modules)).map((c) => c.sku), empresa: (tenant as any)?.name ?? "" },
    };
  }

  router.post("/addon-quote", pub, requireUser, async (req: any, res) => {
    if (!db) return res.status(503).json({ error: "Indisponível." });
    const r = await cotarAdicionais(req.user.id, req.body?.itens);
    if ("erro" in r) return res.status(r.erro!.status).json({ error: r.erro!.error });
    res.json(r.cotacao);
  });

  router.post("/addon-order", pubWrite, requireUser, async (req: any, res) => {
    if (!db) return res.status(503).json({ error: "Indisponível." });
    const cfg = await config();
    if (!cfg?.active || !cfg.pix_key) return res.status(503).json({ error: "O pagamento ainda não está disponível. Fale com a gente pelo WhatsApp." });
    const r = await cotarAdicionais(req.user.id, req.body?.itens);
    if ("erro" in r) return res.status(r.erro!.status).json({ error: r.erro!.error });
    const { me, tenant, plan, planId, itens, cotacao } = r as Extract<typeof r, { me: any }>;
    if (!itens.length) return res.status(400).json({ error: "Escolha pelo menos um adicional que a empresa ainda não tenha." });
    if (cotacao.totalCents < 100) return res.status(400).json({ error: "Valor baixo demais para o Pix. Fale com a gente pelo WhatsApp." });
    const { data: emp } = await db.from("app_settings").select("value").eq("tenant_id", me.tenant_id).eq("key", "empresa_dados").maybeSingle();
    const dados: any = (emp as any)?.value || {};
    const p = await abrirPedido({
      kind: "addon", tenantId: me.tenant_id, plan: { code: plan?.code ?? "adicional", name: plan?.name ?? "Adicionais" }, planId, nome: String(me.name || "Cliente").slice(0, 120),
      telefone: String(dados.telefone || "").slice(0, 30), email: String(me.email).toLowerCase(), documento: String(dados.cnpj || "").replace(/\D/g, ""), empresa: String(tenant?.name || dados.nome || "Empresa").slice(0, 160),
      priceCents: cotacao.recorrenteCents, setupCents: cotacao.setupCents, discountCents: 0, totalCents: cotacao.totalCents, promo: null, ip: clientIp(req), ciclo: cotacao.ciclo, itens,
    }, cfg);
    if ("error" in p) return res.status(p.status).json({ error: p.error });
    res.json({ ...p.pedido, planName: "Adicionais", empresa: tenant?.name ?? null, ciclo: cotacao.ciclo, itens });
  });

  router.get("/order/:token", pub, async (req, res) => {
    if (!db) return res.status(503).json({ error: "Indisponível." });
    const { data } = await db.from("checkout_orders").select("status,total_cents,plan_name,pix_payload,expires_at,nome,email,kind,acesso_email_ok,empresa,ciclo,itens,txid").eq("token", String(req.params.token).slice(0, 80)).maybeSingle();
    if (!data) return res.status(404).json({ error: "Pedido não encontrado." });
    // Só 'pending' expira sozinho; 'awaiting_confirmation' espera a conferência da equipe.
    const expirado = data.status === "pending" && new Date(data.expires_at).getTime() < Date.now();
    res.json({ status: expirado ? "expired" : data.status, totalCents: data.total_cents + (data.pix_payload ? 0 : taxaDoCartaoCents(data.total_cents, taxaCartao)), taxaCents: data.pix_payload ? 0 : taxaDoCartaoCents(data.total_cents, taxaCartao), planName: data.plan_name, pixPayload: data.pix_payload, cartao: !data.pix_payload, nome: data.nome, email: data.email, kind: data.kind, emailEnviado: data.acesso_email_ok ?? null, empresa: data.empresa, ciclo: data.ciclo ?? "monthly", itens: itensGravados(data.itens), automatico: !!cobrancaDoPedido(data) });
  });

  /** Formulário do cartão do primeiro pagamento: devolve o segredo da cobrança que ainda espera o cartão. */
  router.post("/order/:token/cartao", pubWrite, verificarRobo, async (req, res) => {
    if (!db) return res.status(503).json({ error: "Indisponível." });
    const { data: o } = await db.from("checkout_orders").select("status,total_cents,pix_payload,txid,expires_at").eq("token", String(req.params.token).slice(0, 80)).maybeSingle();
    if (!o || o.pix_payload || o.status !== "pending" || !pixDaCobranca?.cartao) return res.status(409).json({ error: "Este pedido não está aberto para pagamento no cartão." });
    if (new Date(o.expires_at).getTime() < Date.now()) return res.status(410).json({ error: "Este pedido expirou. Volte e refaça a compra." });
    try {
      const segredo = await pixDaCobranca.cartao.segredo(cobrancaDoPedido(o));
      if (!segredo) return res.status(409).json({ error: "Este pagamento não aceita mais o cartão. Refaça a compra." });
      res.json({ clientSecret: segredo, chavePublica: pixDaCobranca.cartao.chavePublica, valorCents: o.total_cents + taxaDoCartaoCents(o.total_cents, taxaCartao) });
    } catch (e: any) { console.error("[checkout] cartão segredo:", e?.message); res.status(502).json({ error: "Não foi possível abrir o formulário do cartão. Tente de novo." }); }
  });

  // ── Cobrança recorrente no cartão (Stripe ou Asaas) ─────────────────────────────────
  const falhaDaRecorrencia = (res: Response, e: any) => {
    if (!(e instanceof ErroDeRecorrencia)) console.error("[checkout] recorrência:", e?.message);
    res.status(e instanceof ErroDeRecorrencia ? e.status : 500).json({ error: e instanceof ErroDeRecorrencia ? e.message : "Não foi possível concluir. Tente de novo." });
  };

  /** Empresa do administrador logado; já responde o erro quando não pode. */
  async function empresaDoAdmin(req: any, res: Response): Promise<{ tenantId: string; nome: string } | null> {
    if (!db) { res.status(503).json({ error: "Indisponível." }); return null; }
    const { data: me } = await db.from("users").select("name,tenant_id,is_master,is_tenant_admin,active").eq("id", req.user.id).maybeSingle();
    if (!me?.tenant_id || me.active === false || (!me.is_master && !me.is_tenant_admin)) { res.status(403).json({ error: "Somente o administrador da empresa pode mudar a forma de pagamento." }); return null; }
    return { tenantId: me.tenant_id, nome: String(me.name || "") };
  }

  router.get("/recorrencia", pub, requireUser, async (req: any, res) => {
    const eu = await empresaDoAdmin(req, res);
    if (eu) await recorrencia.estado(eu.tenantId).then((e) => res.json(e)).catch((e) => falhaDaRecorrencia(res, e));
  });

  router.post("/recorrencia", pubWrite, requireUser, async (req: any, res) => {
    const eu = await empresaDoAdmin(req, res);
    if (eu) await recorrencia.iniciar(eu.tenantId, "/app/modulos").then((r) => res.json(r)).catch((e) => falhaDaRecorrencia(res, e));
  });

  // Portal do cliente no Stripe (faturas e troca de cartão), aberto a partir do SPY.
  router.post("/recorrencia/portal", pubWrite, requireUser, async (req: any, res) => {
    const eu = await empresaDoAdmin(req, res);
    if (eu) await recorrencia.abrirPortal(eu.tenantId, "/app/modulos").then((r) => res.json(r)).catch((e) => falhaDaRecorrencia(res, e));
  });

  // Tudo da cobrança aparece no SPY: histórico, recibo em PDF e troca de cartão. O Stripe só cobra.
  /** Portal do cliente: plano, situação, vencimento, forma de pagamento e Pix em aberto. Só o administrador da empresa. */
  router.get("/portal", pub, requireUser, async (req: any, res) => {
    const eu = await empresaDoAdmin(req, res);
    if (eu) await recorrencia.portal(eu.tenantId).then(async (p) => res.json({ ...p, cancelamento: await cancelamentoPedido(db!, eu.tenantId), dados: await lerDados(db!, eu.tenantId) })).catch((e) => falhaDaRecorrencia(res, e));
  });
  /** Dados de cobrança: quem aparece nos recibos e faturas. Só o administrador da empresa. */
  router.get("/portal/dados", pub, requireUser, async (req: any, res) => {
    const eu = await empresaDoAdmin(req, res);
    if (eu) res.json({ dados: await lerDados(db!, eu.tenantId) });
  });
  router.put("/portal/dados", pubWrite, requireUser, async (req: any, res) => {
    const eu = await empresaDoAdmin(req, res);
    if (!eu) return;
    const r = conferirDados(req.body);
    if ("erro" in r) return res.status(400).json({ error: r.erro });
    if (!(await gravarDados(db!, eu.tenantId, r.dados))) return res.status(500).json({ error: "Não foi possível salvar. Tente de novo." });
    res.json({ ok: true, dados: r.dados });
  });
  /** Cancelamento feito pelo cliente: o acesso segue até o fim do período pago e depois não renova. Pode ser desfeito antes disso. */
  router.get("/portal/cancelamento", pub, requireUser, async (req: any, res) => {
    const eu = await empresaDoAdmin(req, res);
    if (eu) res.json({ pedido: await cancelamentoPedido(db!, eu.tenantId) });
  });
  router.post("/portal/cancelamento", pubWrite, requireUser, async (req: any, res) => {
    const eu = await empresaDoAdmin(req, res);
    if (!eu) return;
    const motivo = (MOTIVOS_DE_CANCELAMENTO as readonly string[]).includes(String(req.body?.motivo)) ? String(req.body.motivo) : "";
    if (!motivo) return res.status(400).json({ error: "Escolha o motivo do cancelamento." });
    const detalhe = String(req.body?.detalhe || "").replace(/[\u0000-\u001f<>]/g, " ").trim().slice(0, 500);
    try {
      if (await cancelamentoPedido(db!, eu.tenantId)) return res.json({ ok: true });
      const { data: sub } = await db!.from("tenant_subscriptions").select("status,gateway,gateway_subscription_id,current_period_end,trial_ends_at").eq("tenant_id", eu.tenantId).maybeSingle();
      if (!sub || ["canceled", "suspended"].includes((sub as any).status)) return res.status(409).json({ error: "Sua assinatura já não está ativa." });
      if ((sub as any).gateway === (recorrente?.nome ?? "asaas") && (sub as any).gateway_subscription_id && recorrente) await recorrencia.cancelar(eu.tenantId, req.user.id); // para a cobrança automática
      const fim = ((sub as any).status === "trial" ? (sub as any).trial_ends_at : (sub as any).current_period_end) ?? null;
      await db!.from("billing_events").insert({ tenant_id: eu.tenantId, type: "gateway_webhook", gateway_ref: `cancelamento_pedido:${Date.now()}`, payload: { action: "cancelamento_pedido", motivo, detalhe, fim, by: req.user.id } });
      await avisarEquipe("checkout_atencao", "warning", "Cliente pediu o cancelamento", `${eu.nome} pediu o cancelamento da assinatura (motivo: ${motivo}). O acesso segue até o fim do período pago.${detalhe ? ` Comentário: ${detalhe}` : ""}`, [{ label: "Empresa (id)", value: eu.tenantId }]);
      res.json({ ok: true });
    } catch (e) { falhaDaRecorrencia(res, e); }
  });
  router.delete("/portal/cancelamento", pubWrite, requireUser, async (req: any, res) => {
    const eu = await empresaDoAdmin(req, res);
    if (!eu) return;
    if (!(await cancelamentoPedido(db!, eu.tenantId))) return res.json({ ok: true });
    await db!.from("billing_events").insert({ tenant_id: eu.tenantId, type: "gateway_webhook", gateway_ref: `cancelamento_desfeito:${Date.now()}`, payload: { action: "cancelamento_desfeito", by: req.user.id } });
    await avisarEquipe("checkout_atencao", "info", "Cliente desistiu do cancelamento", `${eu.nome} desfez o pedido de cancelamento da assinatura.`, [{ label: "Empresa (id)", value: eu.tenantId }]);
    res.json({ ok: true });
  });
  /** Troca de plano pelo cliente: lista com o que muda em cada opção, troca (sobe já, desce no fim do período) e desfaz a descida agendada. */
  router.get("/portal/planos", pub, requireUser, async (req: any, res) => {
    const eu = await empresaDoAdmin(req, res);
    if (eu) await recorrencia.planos(eu.tenantId).then((p) => res.json(p)).catch((e) => falhaDaRecorrencia(res, e));
  });
  router.post("/portal/plano", pubWrite, requireUser, async (req: any, res) => {
    const eu = await empresaDoAdmin(req, res);
    if (!eu) return;
    const codigo = String(req.body?.codigo || "").toLowerCase().slice(0, 60);
    if (!/^[a-z0-9_-]{1,60}$/.test(codigo)) return res.status(400).json({ error: "Escolha um plano." });
    try {
      if (await cancelamentoPedido(db!, eu.tenantId)) return res.status(409).json({ error: "Você pediu o cancelamento da assinatura. Mantenha a assinatura antes de trocar de plano." });
      const r = await recorrencia.trocarPlano(eu.tenantId, codigo, req.user.id);
      await avisarEquipe("checkout_atencao", "info", r.quando === "agora" ? "Cliente subiu de plano" : "Cliente agendou uma descida de plano",
        `${eu.nome} ${r.quando === "agora" ? `passou para o plano ${r.nome}${r.ajusteCents ? ` (ajuste de ${brl(r.ajusteCents)} na próxima cobrança)` : ""}` : `agendou a descida para o plano ${r.nome}, que vale no fim do período pago`}.`, [{ label: "Empresa (id)", value: eu.tenantId }]);
      res.json({ ok: true, ...r });
    } catch (e) { falhaDaRecorrencia(res, e); }
  });
  router.delete("/portal/plano/agendado", pubWrite, requireUser, async (req: any, res) => {
    const eu = await empresaDoAdmin(req, res);
    if (!eu) return;
    await recorrencia.desfazerTrocaAgendada(eu.tenantId, req.user.id).then(() => res.json({ ok: true })).catch((e) => falhaDaRecorrencia(res, e));
  });
  /** Fatura em PDF de um Pix em aberto, com QR Code e "copia e cola". */
  router.get("/portal/pix/:id/fatura.pdf", pub, requireUser, async (req: any, res) => {
    const eu = await empresaDoAdmin(req, res);
    if (!eu) return;
    const id = String(req.params.id);
    if (!/^[0-9a-f-]{36}$/i.test(id)) return res.status(404).json({ error: "Cobrança não encontrada." });
    try {
      const p: any = await recorrencia.portal(eu.tenantId);
      if (!p.aberto || p.aberto.id !== id) return res.status(404).json({ error: "Essa cobrança não está mais em aberto." });
      const ctx = await contextoDoDocumento(db!, eu.tenantId);
      const qrPng = await QRCode.toDataURL(p.aberto.copiaECola, { margin: 1, width: 360, errorCorrectionLevel: "M" });
      const pdf = gerarReciboPdf({ ...ctx, tipo: "FATURA", numero: numeroDoRecibo(id, "FAT"), plano: p.plano, valorCents: p.aberto.valorCents, pagoEm: new Date().toISOString(), forma: "Pix", referencia: p.aberto.id, pix: { qrPng, copiaECola: p.aberto.copiaECola, expiraEm: p.aberto.expiraEm } });
      res.setHeader("Content-Type", "application/pdf");
      res.setHeader("Content-Disposition", `attachment; filename="fatura-spy-pix.pdf"`);
      res.send(pdf);
    } catch (e: any) { console.error("[checkout] fatura pix:", e?.message); res.status(500).json({ error: "Não foi possível gerar a fatura agora." }); }
  });
  router.get("/recorrencia/pagamentos", pub, requireUser, async (req: any, res) => {
    const eu = await empresaDoAdmin(req, res);
    if (eu) await recorrencia.pagamentos(eu.tenantId).then((p) => res.json(p)).catch((e) => falhaDaRecorrencia(res, e));
  });

  router.get("/recorrencia/pagamentos/:id/recibo.pdf", pub, requireUser, async (req: any, res) => {
    const eu = await empresaDoAdmin(req, res);
    if (!eu) return;
    const id = String(req.params.id || "");
    if (!/^[0-9a-f-]{36}$/i.test(id)) return res.status(400).json({ error: "Pagamento inválido." });
    try {
      const d = await recorrencia.dadosDoRecibo(eu.tenantId, id);
      if (!d) return res.status(404).json({ error: "Recibo não encontrado." });
      res.setHeader("Content-Type", "application/pdf");
      res.setHeader("Content-Disposition", `attachment; filename="recibo-${numeroDoRecibo(d.referencia)}.pdf"`);
      res.setHeader("Cache-Control", "private, no-store");
      res.send(gerarReciboPdf({ numero: numeroDoRecibo(d.referencia), empresa: d.empresa, plano: d.plano, valorCents: d.valorCents, pagoEm: d.pagoEm, forma: d.forma, referencia: d.referencia, emitente: d.emitente, cliente: d.cliente }));
    } catch (e) { falhaDaRecorrencia(res, e); }
  });

  // Fatura em PDF de uma cobrança que o cartão não aprovou (em aberto).
  router.get("/recorrencia/pagamentos/:id/fatura.pdf", pub, requireUser, async (req: any, res) => {
    const eu = await empresaDoAdmin(req, res);
    if (!eu) return;
    const id = String(req.params.id || "");
    if (!/^[0-9a-f-]{36}$/i.test(id)) return res.status(400).json({ error: "Cobrança inválida." });
    try {
      const d = await recorrencia.dadosDoRecibo(eu.tenantId, id, "payment_overdue");
      if (!d) return res.status(404).json({ error: "Fatura não encontrada." });
      res.setHeader("Content-Type", "application/pdf");
      res.setHeader("Content-Disposition", `attachment; filename="fatura-${numeroDoRecibo(d.referencia, "FAT")}.pdf"`);
      res.setHeader("Cache-Control", "private, no-store");
      res.send(gerarReciboPdf({ tipo: "FATURA", numero: numeroDoRecibo(d.referencia, "FAT"), empresa: d.empresa, plano: d.plano, valorCents: d.valorCents, pagoEm: d.pagoEm, forma: d.forma, referencia: d.referencia, cartao: d.cartao, motivo: d.motivo, proximaTentativa: d.proximaTentativa, emitente: d.emitente, cliente: d.cliente }));
    } catch (e) { falhaDaRecorrencia(res, e); }
  });

  // Comprovante de reembolso em PDF.
  router.get("/recorrencia/pagamentos/:id/reembolso.pdf", pub, requireUser, async (req: any, res) => {
    const eu = await empresaDoAdmin(req, res);
    if (!eu) return;
    const id = String(req.params.id || "");
    if (!/^[0-9a-f-]{36}$/i.test(id)) return res.status(400).json({ error: "Reembolso inválido." });
    try {
      const d = await recorrencia.dadosDoRecibo(eu.tenantId, id, "refund");
      if (!d) return res.status(404).json({ error: "Comprovante não encontrado." });
      res.setHeader("Content-Type", "application/pdf");
      res.setHeader("Content-Disposition", `attachment; filename="reembolso-${numeroDoRecibo(d.referencia, "REE")}.pdf"`);
      res.setHeader("Cache-Control", "private, no-store");
      res.send(gerarReciboPdf({ tipo: "REEMBOLSO", numero: numeroDoRecibo(d.referencia, "REE"), empresa: d.empresa, plano: d.plano, valorCents: d.valorCents, pagoEm: d.pagoEm, forma: d.forma, referencia: d.referencia, cartao: d.cartao, pagamentoOriginal: d.pagamentoOriginal, emitente: d.emitente, cliente: d.cliente }));
    } catch (e) { falhaDaRecorrencia(res, e); }
  });

  router.post("/recorrencia/cartao", pubWrite, requireUser, async (req: any, res) => {
    const eu = await empresaDoAdmin(req, res);
    if (eu) await recorrencia.abrirTrocaDeCartao(eu.tenantId).then((r) => res.json(r)).catch((e) => falhaDaRecorrencia(res, e));
  });

  router.post("/recorrencia/cartao/concluir", pubWrite, requireUser, async (req: any, res) => {
    const eu = await empresaDoAdmin(req, res);
    if (!eu) return;
    if (!SETUP_INTENT.test(String(req.body?.setupIntentId || ""))) return res.status(400).json({ error: "Cartão inválido." });
    await recorrencia.concluirTrocaDeCartao(eu.tenantId, req.body.setupIntentId).then((r) => res.json(r)).catch((e) => falhaDaRecorrencia(res, e));
  });

  router.delete("/recorrencia", pubWrite, requireUser, async (req: any, res) => {
    const eu = await empresaDoAdmin(req, res);
    if (!eu) return;
    try {
      await recorrencia.cancelar(eu.tenantId, req.user.id);
      await avisarEquipe("checkout_atencao", "warning", "Cobrança automática cancelada", `${eu.nome} cancelou a cobrança automática no cartão. A empresa continua ativa até o fim do período pago; a próxima renovação é por Pix.`, [{ label: "Empresa (id)", value: eu.tenantId }]);
      res.json({ ok: true });
    } catch (e) { falhaDaRecorrencia(res, e); }
  });

  // Logo depois da compra, ainda sem login: o link do pedido (aleatório) permite cadastrar o cartão daquela empresa.
  router.post("/order/:token/recorrencia", pubWrite, verificarRobo, async (req, res) => {
    if (!db) return res.status(503).json({ error: "Indisponível." });
    const { data: o } = await db.from("checkout_orders").select("status,kind,tenant_id,fulfilled_at").eq("token", String(req.params.token).slice(0, 80)).maybeSingle();
    if (!o) return res.status(404).json({ error: "Pedido não encontrado." });
    if (o.status !== "paid" || !o.tenant_id || !o.fulfilled_at || o.kind === "addon") return res.status(409).json({ error: "O cartão é cadastrado depois que o pagamento é confirmado. Aguarde um instante e tente de novo." });
    await recorrencia.iniciar(o.tenant_id, "/checkout").then((r) => res.json(r)).catch((e) => falhaDaRecorrencia(res, e));
  });

  // Cartão digitado dentro do SPY (Stripe): a tela confirma o cartão e chama aqui para criar a assinatura.
  const SETUP_INTENT = /^seti_[A-Za-z0-9]{6,80}$/;
  router.post("/recorrencia/concluir", pubWrite, requireUser, async (req: any, res) => {
    const eu = await empresaDoAdmin(req, res);
    if (!eu) return;
    if (!SETUP_INTENT.test(String(req.body?.setupIntentId || ""))) return res.status(400).json({ error: "Cartão inválido." });
    await recorrencia.concluirCartao(eu.tenantId, req.body.setupIntentId).then((r) => res.json(r)).catch((e) => falhaDaRecorrencia(res, e));
  });
  router.post("/order/:token/recorrencia/concluir", pubWrite, verificarRobo, async (req, res) => {
    if (!db) return res.status(503).json({ error: "Indisponível." });
    if (!SETUP_INTENT.test(String(req.body?.setupIntentId || ""))) return res.status(400).json({ error: "Cartão inválido." });
    const { data: o } = await db.from("checkout_orders").select("status,kind,tenant_id,fulfilled_at").eq("token", String(req.params.token).slice(0, 80)).maybeSingle();
    if (!o?.tenant_id || o.status !== "paid" || !o.fulfilled_at || o.kind === "addon") return res.status(409).json({ error: "O cartão é cadastrado depois que o pagamento é confirmado." });
    await recorrencia.concluirCartao(o.tenant_id, req.body.setupIntentId).then((r) => res.json(r)).catch((e) => falhaDaRecorrencia(res, e));
  });

  // "Já paguei": guarda o comprovante, move o pedido para 'awaiting_confirmation' e avisa a equipe para conferir o Pix e confirmar.
  // A empresa so e criada na confirmacao (/admin/orders/:id/confirm) — exceto com CHECKOUT_AUTO_FULFILL=true.
  router.post("/order/:token/paid", pubWrite, verificarRobo, async (req, res) => {
    if (!db) return res.status(503).json({ error: "Indisponível." });
    const { data: o } = await db.from("checkout_orders").select("*").eq("token", String(req.params.token).slice(0, 80)).maybeSingle();
    if (!o) return res.status(404).json({ error: "Pedido não encontrado." });
    if (o.status === "paid" || o.status === "awaiting_confirmation") return res.json({ status: o.status });
    // Pix do Asaas sem comprovante: "já paguei" só pergunta ao Asaas se o dinheiro entrou.
    if (cobrancaDoPedido(o) && !req.body?.comprovante) {
      try {
        const r = await liberarSePago(o);
        return r.pago ? res.json({ status: r.status }) : res.status(409).json({ error: "O pagamento ainda não apareceu. Espere um instante e tente de novo." });
      } catch (e: any) {
        console.error("[checkout] asaas consultar:", e?.response?.data || e?.message);
        return res.status(502).json({ error: "Não foi possível conferir agora. Se você já pagou, o acesso é liberado sozinho em instantes." });
      }
    }
    if (o.status === "pending" && new Date(o.expires_at).getTime() < Date.now()) {
      await db.from("checkout_orders").update({ status: "expired" }).eq("id", o.id).eq("status", "pending");
      return res.status(410).json({ error: "Este Pix expirou. Volte e gere um novo. Se você já pagou, fale com a gente pelo WhatsApp." });
    }
    if (o.status !== "pending") return res.status(409).json({ error: "Este pedido não está mais aberto." });

    // Comprovante obrigatorio (imagem ou PDF, ate 3 MB), guardado em bucket privado; so o super admin ve, por link temporario.
    const c = req.body?.comprovante;
    const tipos: Record<string, string> = { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp", "application/pdf": "pdf" };
    if (!c || typeof c.data !== "string" || !tipos[c.type]) return res.status(400).json({ error: "Anexe o comprovante do Pix (foto ou PDF)." });
    const bytes = Buffer.from(c.data, "base64");
    if (bytes.length < 500) return res.status(400).json({ error: "Arquivo inválido. Anexe o comprovante do Pix." });
    if (bytes.length > 3 * 1024 * 1024) return res.status(400).json({ error: "O comprovante precisa ter até 3 MB." });
    const magic = bytes.subarray(0, 4).toString("hex");
    const okMagic = (c.type === "application/pdf" && bytes.subarray(0, 4).toString() === "%PDF") || (c.type === "image/png" && magic === "89504e47") ||
      (c.type === "image/jpeg" && magic.startsWith("ffd8ff")) || (c.type === "image/webp" && bytes.subarray(0, 4).toString() === "RIFF");
    if (!okMagic) return res.status(400).json({ error: "O arquivo não parece ser uma imagem ou PDF válido." });
    const path = `${o.id}/${Date.now()}.${tipos[c.type]}`;
    const up = await db.storage.from("checkout-comprovantes").upload(path, bytes, { contentType: c.type, upsert: false });
    if (up.error) { console.error("[checkout] comprovante:", up.error.message); return res.status(500).json({ error: "Não foi possível salvar o comprovante. Tente novamente." }); }

    const { data: movido } = await db.from("checkout_orders").update({ status: "awaiting_confirmation", informed_paid_at: new Date().toISOString(), comprovante_path: path })
      .eq("id", o.id).eq("status", "pending").select("id").maybeSingle();
    if (!movido) return res.json({ status: "awaiting_confirmation" }); // outro envio ganhou a corrida

    const resumo = [{ label: "Cliente", value: o.nome }, { label: "Empresa", value: o.empresa }, { label: "Plano / valor", value: `${resumoDoPedido(o)} · ${brl(o.total_cents)}` }, { label: "E-mail", value: o.email }];
    if (!AUTO_FULFILL()) {
      await avisarEquipe("checkout_comprovante", "warning", `Comprovante recebido — confira o Pix: ${o.empresa}`,
        `Comprovante recebido — confira o Pix de ${brl(o.total_cents)} de ${o.nome} (${o.empresa}) e confirme no painel (Planos › Checkout). O acesso só é liberado depois da sua confirmação.`, resumo, o.telefone);
      return res.json({ status: "awaiting_confirmation" });
    }

    // Modo automatico (opt-in): comprovante enviado = venda feita. Se algo impedir, o pedido segue aguardando confirmacao manual.
    const out: { body?: any } = {};
    const cap: any = { status: () => cap, json: (b: any) => { out.body = b; return cap; } };
    await fulfill({ ...o, comprovante_path: path, status: "awaiting_confirmation" }, null, cap);
    const vendido = out.body?.ok === true;
    if (!vendido) {
      await avisarEquipe("checkout_comprovante", "warning", `Comprovante recebido, liberar manualmente: ${o.empresa}`,
        `${o.nome} (${o.empresa}) enviou o comprovante de ${brl(o.total_cents)}, mas a liberação automática falhou (${String(out.body?.error || "erro")}). Confira o Pix e confirme em Planos › Checkout.`, resumo, o.telefone);
    }
    res.json({ status: vendido ? "paid" : "awaiting_confirmation" });
  });

  /**
   * Libera o pedido se o Asaas confirmar o pagamento. Nunca confia no aviso recebido: consulta a cobrança.
   * Falha de rede sobe (o Asaas reenvia o aviso); falha na liberação deixa o pedido para a equipe confirmar.
   */
  async function liberarSePago(o: any): Promise<{ pago: boolean; status: string; erro?: string }> {
    const id = cobrancaDoPedido(o);
    if (!id || !pixDaCobranca) return { pago: false, status: o.status };
    if (o.status === "paid") return { pago: true, status: "paid" };
    const p = await pixDaCobranca.consultar(id);
    if (p.deleted || !PAGO_NA_COBRANCA.has(String(p.status))) return { pago: false, status: o.status };
    const quem = [{ label: "Cliente", value: o.nome }, { label: "Empresa", value: o.empresa }, { label: "Plano / valor", value: `${resumoDoPedido(o)} · ${brl(o.total_cents)}` }, { label: `Cobrança no ${cobrador}`, value: id }];
    const chamar = async (titulo: string, texto: string) => avisarEquipe("checkout_atencao", "warning", titulo, texto, quem, o.telefone);
    if (p.externalReference !== `ck:${o.token}` || Math.round(Number(p.value) * 100) < o.total_cents) {
      await chamar(`Checkout: pagamento diferente do pedido (${o.empresa})`, `A cobrança ${id} foi paga, mas o valor ou a referência não batem com o pedido de ${brl(o.total_cents)}. Confira no ${cobrador} antes de liberar.`);
      return { pago: false, status: o.status, erro: `O pagamento no ${cobrador} não bate com o pedido.` };
    }
    if (o.status === "canceled") {
      await chamar(`Checkout: pagaram um pedido cancelado (${o.empresa})`, `${o.nome} pagou ${brl(o.total_cents)} em um pedido cancelado. Devolva o valor no ${cobrador} ou libere manualmente.`);
      return { pago: false, status: o.status, erro: "O pedido foi cancelado." };
    }
    const out: { body?: any } = {};
    const cap: any = { status: () => cap, json: (b: any) => { out.body = b; return cap; } };
    await fulfill(o, null, cap);
    if (out.body?.ok === true) {
      // Cartão com renovação automática: o cartão do primeiro pagamento vira a assinatura (cobra no fim do período pago).
      if (p.recorrente && !o.pix_payload) {
        try {
          const { data: novo } = await db!.from("checkout_orders").select("tenant_id").eq("id", o.id).maybeSingle();
          if (novo?.tenant_id) await recorrencia.concluirCartao(novo.tenant_id, id, `ck:${o.token}`);
        } catch (e: any) {
          console.error("[checkout] renovação automática:", e?.message);
          await chamar(`Checkout: cartão pago, mas a renovação automática não ligou (${o.empresa})`, `${o.nome} pagou ${brl(o.total_cents)} no cartão e pediu a renovação automática, mas ela não foi ligada (${String(e?.message || "erro")}). Peça para cadastrar o cartão no sistema, em Liberar módulos.`);
        }
      }
      return { pago: true, status: "paid" };
    }
    await db!.from("checkout_orders").update({ status: "awaiting_confirmation", informed_paid_at: new Date().toISOString() }).eq("id", o.id).in("status", ["pending", "expired"]);
    await chamar(`Pago no ${cobrador}, liberar manualmente: ${o.empresa}`, `O ${cobrador} confirmou ${brl(o.total_cents)} de ${o.nome}, mas a liberação falhou (${String(out.body?.error || "erro")}). Confirme em Planos › Checkout › Pedidos.`);
    return { pago: true, status: "awaiting_confirmation" };
  }

  /** Aviso do Asaas sobre um Pix do checkout (a rota do webhook fica em saas.ts). false = não é um pedido daqui. */
  async function receberDaCobranca(pagamento: any): Promise<boolean> {
    const ref = String(pagamento?.externalReference || "");
    if (!db || !ref.startsWith("ck:")) return false;
    const { data: o } = await db.from("checkout_orders").select("*").eq("token", ref.slice(3).slice(0, 80)).maybeSingle();
    if (o) await liberarSePago(o);
    return true;
  }

  /**
   * Venda do SPY já paga em outra plataforma: cria o pedido e libera pelo mesmo caminho do checkout.
   * O mesmo código de pagamento nunca libera duas vezes. O que não der certo fica em Pedidos para a equipe.
   */
  async function venderPorFora(v: { referencia: string; planoCode: string; ciclo: Ciclo; assinatura: boolean; nome: string; email: string; telefone: string; documento: string; valorCents: number }): Promise<{ status: "liberado" | "repetido" | "pendente"; erro?: string }> {
    if (!db) throw new Error("Indisponível.");
    const txid = `${PREFIXO_HEROSPARK}${v.referencia}`;
    const { data: ja } = await db.from("checkout_orders").select("id,status").eq("txid", txid).limit(1).maybeSingle();
    if (ja) return { status: ja.status === "paid" ? "repetido" : "pendente" };
    const quem = [{ label: "Cliente", value: v.nome }, { label: "E-mail", value: v.email }, { label: "Valor", value: brl(v.valorCents) }, { label: "Pagamento HeroSpark", value: v.referencia }];
    const pendente = async (erro: string) => {
      await avisarEquipe("checkout_atencao", "warning", `HeroSpark: venda paga sem acesso liberado (${v.nome})`, `${erro} Confira em Planos › Checkout › Pedidos.`, quem, v.telefone);
      return { status: "pendente" as const, erro };
    };
    const { data: plano } = await db.from("subscription_plans").select("*").eq("code", v.planoCode).eq("active", true).maybeSingle();
    if (!plano) return pendente(`O plano "${v.planoCode}" ligado ao produto não está ativo.`);
    const { data: existente } = await db.from("users").select("*").ilike("email", likeEsc(v.email)).limit(1).maybeSingle();
    if (usuarioInativo(existente) || (existente && (existente.is_master || !existente.tenant_id))) return pendente("O e-mail do comprador não pode receber acesso automático (desativado ou administrador).");
    const agora = new Date().toISOString();
    const pedido = {
      token: randomBytes(18).toString("hex"), status: "awaiting_confirmation", kind: existente ? "renewal" : "new", tenant_id: existente?.tenant_id ?? null,
      plan_id: plano.id, plan_code: plano.code, plan_name: plano.name, nome: v.nome, telefone: v.telefone, email: v.email, documento: v.documento, empresa: v.nome,
      price_cents: v.valorCents, setup_cents: 0, discount_cents: 0, total_cents: v.valorCents, txid, pix_payload: "", expires_at: new Date(Date.now() + 24 * 3600_000).toISOString(),
      informed_paid_at: agora, ciclo: v.ciclo, itens: [],
    };
    const { data: criado, error } = await db.from("checkout_orders").insert(pedido).select("*").maybeSingle();
    if (error || !criado) throw new Error(error?.message || "Não foi possível registrar o pedido.");
    const out: { body?: any } = {};
    const cap: any = { status: () => cap, json: (b: any) => { out.body = b; return cap; } };
    await fulfill(criado, null, cap);
    if (out.body?.ok !== true) return pendente(`A liberação automática falhou (${String(out.body?.error || "erro")}).`);
    // Assinatura cobrada pela HeroSpark: o SPY não manda cobrança por Pix para essa empresa.
    if (v.assinatura) await db.from("tenant_subscriptions").update({ gateway: "herospark" }).eq("tenant_id", out.body.tenantId);
    return { status: "liberado" };
  }

  // ── Cron (protegido por CRON_SECRET; o dono mapeia em vercel.json — ver supabase/migrations/20261108_cron_billing.sql.example) ──
  const sha = (v: string) => createHash("sha256").update(v).digest();
  function cronAuth(req: any, res: Response, next: NextFunction) {
    const secret = process.env.CRON_SECRET;
    if (!secret) return res.status(503).json({ error: "CRON_SECRET não configurado." });
    const h = String(req.headers["authorization"] || "");
    const got = h.startsWith("Bearer ") ? h.slice(7) : String(req.headers["x-cron-secret"] || "");
    if (!got || !timingSafeEqual(sha(got), sha(secret))) return res.status(401).json({ error: "Não autorizado." });
    next();
  }

  /** Avisos de vencimento: D-5 (faltam ate 5 dias), D0 (venceu ha menos de 3 dias) e D+3 (venceu ha 3 dias ou mais). Uma vez por tenant+tipo+vencimento. */
  async function enviarAvisosVencimento() {
    const DAY = 86_400_000;
    const now = Date.now();
    const de = new Date(now - 10 * DAY).toISOString();
    const ate = new Date(now + 5 * DAY).toISOString();
    const subs: any[] = [];
    const campos = "tenant_id,status,gateway,current_period_end,trial_ends_at,ciclo,itens,plan:subscription_plans(name,price_cents)";
    for (const [col, status] of [["current_period_end", ["active", "past_due"]], ["trial_ends_at", ["trial"]]] as const) {
      for (let from = 0; from < 5000; from += 1000) {
        const { data, error } = await db!.from("tenant_subscriptions").select(campos).in("status", status as unknown as string[]).gte(col, de).lte(col, ate).order("tenant_id").range(from, from + 999);
        if (error) throw new Error(error.message);
        subs.push(...(data || []));
        if ((data || []).length < 1000) break;
      }
    }
    // Cobranca automatica (gateway) cuida de si; aqui so as assinaturas manuais/Pix.
    const candidatos = subs.filter((s) => !s.gateway || s.gateway === "manual").map((s) => {
      const due = new Date(s.status === "trial" ? s.trial_ends_at : s.current_period_end).getTime();
      const diff = due - now;
      const kind = diff > 0 ? "d-5" : -diff < 3 * DAY ? "d0" : "d+3";
      return { s, due: new Date(due).toISOString(), kind };
    });
    let enviados = 0, jaEnviados = 0, semDestinatario = 0, falhas = 0;
    const inicio = Date.now();
    for (let i = 0; i < candidatos.length; i += 200) {
      const lote = candidatos.slice(i, i + 200);
      const ids = [...new Set(lote.map((c) => c.s.tenant_id))];
      const [{ data: feitos }, { data: admins }] = await Promise.all([
        db!.from("billing_notices").select("tenant_id,kind,period_end").in("tenant_id", ids),
        db!.from("users").select("tenant_id,email,name,created_at").in("tenant_id", ids).eq("is_tenant_admin", true).eq("active", true).order("created_at"),
      ]);
      const feito = new Set((feitos || []).map((f: any) => `${f.tenant_id}|${f.kind}|${new Date(f.period_end).getTime()}`));
      const admin = new Map<string, any>();
      for (const a of admins || []) if (!admin.has((a as any).tenant_id) && EMAIL_RE.test(String((a as any).email || ""))) admin.set((a as any).tenant_id, a);
      for (const c of lote) {
        if (Date.now() - inicio > 45_000) return { enviados, jaEnviados, semDestinatario, falhas, parcial: true };
        if (feito.has(`${c.s.tenant_id}|${c.kind}|${new Date(c.due).getTime()}`)) { jaEnviados++; continue; }
        const dest = admin.get(c.s.tenant_id);
        if (!dest) { semDestinatario++; continue; }
        // Reserva o aviso ANTES de enviar (chave unica = sem duplicar mesmo com duas execucoes ao mesmo tempo); se o envio falhar, libera.
        const { error: insErr } = await db!.from("billing_notices").insert({ tenant_id: c.s.tenant_id, kind: c.kind, period_end: c.due, to_email: dest.email });
        if (insErr) { if (insErr.code === "23505") jaEnviados++; else { falhas++; console.error("[checkout] billing_notices:", insErr.message); } continue; }
        const plano = Array.isArray(c.s.plan) ? c.s.plan[0] : c.s.plan;
        const venc = new Date(c.due).toLocaleDateString("pt-BR", { timeZone: "America/Sao_Paulo" });
        const copy = c.kind === "d-5" ? "cobranca_vence_em_breve" : c.kind === "d0" ? "cobranca_vence_hoje" : "cobranca_em_atraso";
        const titulo = c.kind === "d-5" ? `Sua assinatura do SPY vence em ${venc}` : c.kind === "d0" ? "Sua assinatura do SPY vence hoje" : "Pagamento da assinatura do SPY em atraso";
        try {
          const mail = notificationEmail({
            kind: c.kind === "d+3" ? "warning" : "info", copyKey: copy, title: titulo, description: titulo,
            details: [...(plano?.name ? [{ label: "Plano", value: plano.name }] : []), ...(plano?.price_cents ? [{ label: "Valor", value: brl(precoDoCiclo(plano.price_cents, cicloValido(c.s.ciclo)) + somaItens(itensGravados(c.s.itens), cicloValido(c.s.ciclo)).recorrente) }] : []), { label: "Vencimento", value: venc }],
            primaryButton: { label: "Renovar / pagar", url: `${publicAppUrl}/checkout?renovar=1` }, name: dest.name,
          });
          await sendPlatformEmail({ to: dest.email, ...mail });
          enviados++;
        } catch (e: any) {
          falhas++; console.error("[checkout] aviso de vencimento:", e?.message);
          await db!.from("billing_notices").delete().eq("tenant_id", c.s.tenant_id).eq("kind", c.kind).eq("period_end", c.due);
        }
      }
    }
    return { enviados, jaEnviados, semDestinatario, falhas, parcial: false };
  }

  router.all("/cron/renewal-notices", cronAuth, async (req, res) => {
    if (req.method !== "GET" && req.method !== "POST") return res.status(405).json({ error: "Método não permitido." });
    if (!db) return res.status(503).json({ error: "Indisponível." });
    try {
      const stripe = stripeDoServidor();
      // Cartão perto de vencer (só quem paga no cartão pelo Stripe); um problema aqui não atrapalha os avisos de vencimento.
      const cartoes = stripe ? await avisarCartoesVencendo({ db: db!, stripe, enviar: sendPlatformEmail, appUrl: publicAppUrl }).catch((e: any) => { console.error("[checkout] cartão vencendo:", e?.message); return null; }) : null;
      const trocas = await recorrencia.aplicarTrocasAgendadas().catch((e: any) => { console.error("[checkout] trocas agendadas:", e?.message); return null; });
      res.json({ ok: true, ...(await enviarAvisosVencimento()), cartoes, trocas });
    }
    catch (e: any) { console.error("[checkout] renewal-notices:", e?.message); res.status(500).json({ error: "Erro ao enviar os avisos de vencimento." }); }
  });

  // Regua de inadimplencia: mesmo efeito do billing_tick() agendado no banco (trial/ativo -> em atraso -> suspenso).
  router.all("/cron/billing-tick", cronAuth, async (req, res) => {
    if (req.method !== "GET" && req.method !== "POST") return res.status(405).json({ error: "Método não permitido." });
    if (!db) return res.status(503).json({ error: "Indisponível." });
    const { data, error } = await db.rpc("billing_tick");
    if (error) { console.error("[checkout] billing_tick:", error.message); return res.status(500).json({ error: "Erro ao executar a régua de cobrança." }); }
    // Pedido Pix aberto que ninguém pagou e já passou do prazo: deixa de ocupar a lista. 'awaiting_confirmation' (comprovante em
    // análise manual) NUNCA expira sozinho. Não derruba a rotina se falhar.
    let expirados = 0;
    try {
      const { data: exp } = await db.from("checkout_orders").update({ status: "expired" }).eq("status", "pending").lt("expires_at", new Date().toISOString()).select("id");
      expirados = exp?.length ?? 0;
    } catch (e: any) { console.error("[checkout] expirar pedidos:", e?.message); }
    res.json({ ok: true, changed: data, expirados });
  });

  // ── Administracao (super admin) ────────────────────────────────────────────
  router.get("/admin", requireUser, requireMaster, async (_req, res) => {
    if (!db) return res.status(503).json({ error: "Service role não configurada." });
    const [cfg, promos, orders] = await Promise.all([
      config(),
      db.from("checkout_promos").select("*").order("created_at", { ascending: false }),
      db.from("checkout_orders").select("id,status,plan_name,nome,empresa,email,telefone,documento,total_cents,discount_cents,promo_code,created_at,informed_paid_at,paid_at,error,tenant_id,comprovante_path,kind,fulfilled_at,agentes_ok,agentes_erro,acesso_email_ok,ciclo,itens,txid,token,consent_version")
        .order("created_at", { ascending: false }).limit(100),
    ]);
    const [planos, produtos] = await Promise.all([
      db.from("subscription_plans").select("id,code,name,tagline,badge,features,highlight,show_on_site,active,sort_order,price_cents,setup_price_cents,billing_interval,product_id").order("sort_order").order("price_cents"),
      produtosDosAdicionais(),
    ]);
    res.json({
      config: cfg, promos: promos.data || [], planos: planos.data || [],
      orders: (orders.data || []).map(({ txid, token, consent_version, ...o }: any) => ({
        ...o, automatica: !!cobrancaDoPedido({ txid }), cobrador, herospark: daHeroSpark({ txid }),
        // O código do pedido dá direito a criar o acesso: só sai nos links que a própria equipe gerou e ainda estão abertos.
        ...(consent_version === LINK_CADASTRO ? { linkDeCadastro: o.status === "awaiting_confirmation" ? `${publicAppUrl}/primeiro-acesso?pedido=${token}` : "" } : {}),
      })),
      itens: produtos.map((p) => ({ ...itemDeVenda(p), ativo: p.active === true, produtoId: p.id })), pagina: lerPagina(cfg?.pagina),
    });
  });

  router.post("/admin/link-cadastro", requireUser, requireMaster, async (req: any, res) => {
    if (!db) return res.status(503).json({ error: "Service role não configurada." });
    const b = req.body || {};
    const nome = String(b.nome || "").trim().slice(0, 120);
    const empresa = String(b.empresa || "").trim().slice(0, 160);
    const email = String(b.email || "").trim().toLowerCase().slice(0, 200);
    const telefone = String(b.telefone || "").trim().slice(0, 30);
    const valorCents = Math.round(Number(b.valorCents));
    if (nome.length < 3) return res.status(400).json({ error: "Informe o nome completo do cliente." });
    if (empresa.length < 2) return res.status(400).json({ error: "Informe o nome da empresa." });
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return res.status(400).json({ error: "Informe um e-mail válido." });
    if (telefone.replace(/\D/g, "").length < 10) return res.status(400).json({ error: "Informe o WhatsApp com DDD." });
    if (!Number.isFinite(valorCents) || valorCents < 0) return res.status(400).json({ error: "Informe o valor pago." });
    const { data: plano } = await db.from("subscription_plans").select("id,code,name").eq("code", String(b.planCode || "")).maybeSingle();
    if (!plano) return res.status(400).json({ error: "Escolha o plano." });
    const { data: usuario } = await db.from("users").select("id").ilike("email", likeEsc(email)).limit(1).maybeSingle();
    if (usuario || (await authIdByEmail(email))) return res.status(409).json({ error: "Este e-mail já tem acesso ao SPY. Para entrar, o cliente usa a tela de login (“Esqueci a senha”)." });

    // Um link aberto por e-mail: o anterior deixa de valer.
    await db.from("checkout_orders").update({ status: "canceled" }).eq("email", email).eq("consent_version", LINK_CADASTRO).eq("status", "awaiting_confirmation");
    const token = randomBytes(18).toString("hex");
    const agora = new Date().toISOString();
    const { error } = await db.from("checkout_orders").insert({
      token, kind: "new", status: "awaiting_confirmation", plan_id: plano.id, plan_code: plano.code, plan_name: plano.name, nome, telefone, email, documento: "", empresa,
      price_cents: valorCents, setup_cents: 0, discount_cents: 0, total_cents: valorCents, txid: `LINK${token.slice(0, 20).toUpperCase()}`, pix_payload: "",
      informed_paid_at: agora, expires_at: new Date(Date.now() + PRAZO_DO_LINK_MS).toISOString(), consent_version: LINK_CADASTRO, ciclo: "monthly", itens: [],
    });
    if (error) { console.error("[checkout] link de cadastro:", error.message); return res.status(500).json({ error: "Não foi possível gerar o link. Tente de novo." }); }
    console.log("[checkout] link de cadastro gerado por", req.user?.id);
    res.json({ url: `${publicAppUrl}/primeiro-acesso?pedido=${token}` });
  });

  router.put("/admin/config", requireUser, requireMaster, async (req, res) => {
    if (!db) return res.status(503).json({ error: "Service role não configurada." });
    const b = req.body || {};
    const row = {
      id: "main", active: b.active === true,
      pix_key: String(b.pixKey || "").trim().slice(0, 140),
      receiver_name: String(b.receiverName || "").trim().slice(0, 25),
      receiver_city: String(b.receiverCity || "").trim().slice(0, 15),
      notify_email: String(b.notifyEmail || "").trim().slice(0, 200),
      single_plan_code: String(b.singlePlanCode || "").trim().toLowerCase() || null,
      list_price_cents: Math.max(0, Math.round(Number(b.listSetupCents || 0) + Number(b.listMonthlyCents || 0)) || Math.round(Number(b.listPriceCents) || 0)),
      offer_cents: Number(b.offerCents) >= 100 ? Math.round(Number(b.offerCents)) : null,
      updated_at: new Date().toISOString(),
    };
    if (row.active && (!row.pix_key || !row.receiver_name || !row.receiver_city)) {
      return res.status(400).json({ error: "Para ativar, preencha a chave Pix, o nome e a cidade do recebedor." });
    }
    const novos = { list_setup_cents: Math.max(0, Math.round(Number(b.listSetupCents) || 0)) || null, list_monthly_cents: Math.max(0, Math.round(Number(b.listMonthlyCents) || 0)) || null };
    let { error } = await db.from("checkout_config").upsert({ ...row, ...novos }, { onConflict: "id" });
    // Banco ainda sem as colunas do detalhamento (SQL pendente): salva o resto normalmente.
    if (error && /list_setup_cents|list_monthly_cents/.test(error.message || "")) ({ error } = await db.from("checkout_config").upsert(row, { onConflict: "id" }));
    if (error) return res.status(400).json({ error: "Erro ao salvar." });
    res.json({ ok: true });
  });

  // ── Editor da página (super admin) ────────────────────────────────────────
  router.put("/admin/pagina", requireUser, requireMaster, async (req, res) => {
    if (!db) return res.status(503).json({ error: "Service role não configurada." });
    const pagina = juntarPagina(lerPagina((await config())?.pagina), req.body?.pagina);
    const { error } = await db.from("checkout_config").upsert({ id: "main", pagina: diferencasDaPagina(pagina), updated_at: new Date().toISOString() }, { onConflict: "id" });
    if (error) { console.error("[checkout] página:", error.message); return res.status(400).json({ error: "Erro ao salvar a página." }); }
    res.json({ ok: true, pagina });
  });

  /** Centavos válidos vindos do painel; null = recusar (nunca vira zero por engano). */
  const valorEmCentavos = (v: unknown, minimo: number) => (typeof v === "number" && Number.isInteger(v) && v >= minimo && v <= 100_000_000 ? v : null);
  const textoCurto = (v: unknown, max: number) => String(v ?? "").trim().slice(0, max);

  // Preço do plano vale na vitrine, no checkout e nas próximas renovações; o produto ligado acompanha.
  router.put("/admin/planos/:id", requireUser, requireMaster, async (req, res) => {
    if (!db) return res.status(503).json({ error: "Service role não configurada." });
    const b = req.body || {};
    const nome = textoCurto(b.nome, 80);
    const mensal = valorEmCentavos(b.priceCents, 100);
    const implantacao = valorEmCentavos(b.setupCents, 0);
    if (!nome) return res.status(400).json({ error: "Informe o nome do plano." });
    if (mensal === null) return res.status(400).json({ error: "Informe um preço válido, a partir de R$ 1,00." });
    if (implantacao === null) return res.status(400).json({ error: "Informe um valor de implantação válido (pode ser zero)." });
    const { data: plano } = await db.from("subscription_plans").select("id,product_id").eq("id", String(req.params.id)).maybeSingle();
    if (!plano) return res.status(404).json({ error: "Plano não encontrado." });
    if (plano.product_id) {
      const recusa = await aplicarImplantacao(db, plano.id, plano.product_id, implantacao);
      if (recusa) return res.status(recusa.status).json({ error: recusa.error });
      const { error } = await db.from("products").update({ price: mensal / 100, updated_at: new Date().toISOString() }).eq("id", plano.product_id);
      if (error) { console.error("[checkout] produto do plano:", error.message); return res.status(400).json({ error: "Não foi possível mudar o preço no produto do plano." }); }
    }
    const { error } = await db.from("subscription_plans").update({
      name: nome, tagline: textoCurto(b.tagline, 300), badge: textoCurto(b.badge, 40) || null,
      features: (Array.isArray(b.features) ? b.features : []).map((f: unknown) => textoCurto(f, 120)).filter(Boolean).slice(0, 30),
      price_cents: mensal, setup_price_cents: implantacao, highlight: b.highlight === true, show_on_site: b.showOnSite === true,
      sort_order: Math.min(9999, Math.max(0, Math.round(Number(b.sortOrder) || 0))), updated_at: new Date().toISOString(),
    }).eq("id", plano.id);
    if (error) { console.error("[checkout] plano:", error.message); return res.status(400).json({ error: "Erro ao salvar o plano." }); }
    // O Stripe acompanha o SPY: preço, nome e implantação do plano. Falha lá não desfaz o salvamento.
    await sincronizarPlanoPorId(db, stripeDoServidor(), plano.id).catch(() => {});
    res.json({ ok: true });
  });

  // Deixa o Stripe igual aos planos da vitrine (botão do master; serve também para a primeira carga e para corrigir diferenças).
  router.post("/admin/stripe/sincronizar-catalogo", requireUser, requireMaster, async (_req, res) => {
    if (!db) return res.status(503).json({ error: "Service role não configurada." });
    const stripe = stripeDoServidor();
    if (!stripe) return res.status(409).json({ error: "O Stripe não está ligado neste ambiente." });
    const r = await sincronizarTodosOsPlanos(db, stripe);
    // Adicionais e módulos do catálogo (um por SKU).
    const adicionais: Record<string, { ok: boolean; acoes: string[]; erro?: string }> = {};
    const vistos = new Set<string>();
    for (const p of await produtosDosAdicionais()) {
      if (vistos.has(p.sku)) continue;
      vistos.add(p.sku);
      adicionais[p.sku] = await sincronizarAdicionalNoStripe(stripe, {
        sku: String(p.sku), name: String(p.name), description: p.description, price_cents: Math.round(Number(p.price) * 100),
        implementation_cents: Math.round(Number(p.implementation_fee) * 100), active: p.active === true,
      });
    }
    const todos = [...Object.values(r.planos), ...Object.values(adicionais)];
    res.json({
      ok: todos.every((x) => x.ok), planos: r.planos, adicionais,
      resumo: { sincronizados: todos.filter((x) => x.ok).length, com_erro: todos.filter((x) => !x.ok).length, mudancas: todos.reduce((n, x) => n + x.acoes.length, 0) },
    });
  });

  router.put("/admin/itens/:sku", requireUser, requireMaster, async (req, res) => {
    if (!db) return res.status(503).json({ error: "Service role não configurada." });
    const b = req.body || {};
    const nome = textoCurto(b.nome, 80);
    const mensal = valorEmCentavos(b.mensalCents, 100);
    const implantacao = valorEmCentavos(b.implCents, 0);
    if (!nome) return res.status(400).json({ error: "Informe o nome do adicional." });
    if (mensal === null) return res.status(400).json({ error: "Informe um preço válido, a partir de R$ 1,00." });
    if (implantacao === null) return res.status(400).json({ error: "Informe um valor de implantação válido (pode ser zero)." });
    const produtos = (await produtosDosAdicionais()).filter((p) => p.sku === req.params.sku);
    if (!produtos.length) return res.status(404).json({ error: "Adicional não encontrado no catálogo." });
    for (const p of produtos) {
      const prefixo = String(p.name).match(PREFIXO_DO_PRODUTO)?.[0] ?? "";
      const { error } = await db.from("products").update({ name: `${prefixo}${nome}`, description: textoCurto(b.descricao, 400), price: mensal / 100, implementation_fee: implantacao / 100, updated_at: new Date().toISOString() }).eq("id", p.id);
      if (error) { console.error("[checkout] adicional:", error.message); return res.status(400).json({ error: "Erro ao salvar o adicional." }); }
    }
    // O Stripe acompanha o SPY: preço e implantação do adicional. Falha lá não desfaz o salvamento.
    const st = stripeDoServidor();
    if (st) {
      const r = await sincronizarAdicionalNoStripe(st, { sku: String(req.params.sku), name: nome, description: textoCurto(b.descricao, 400), price_cents: mensal, implementation_cents: implantacao, active: produtos[0].active !== false });
      if (!r.ok) console.warn("[catalogo-stripe] adicional não sincronizou:", r.erro);
    }
    res.json({ ok: true });
  });

  /** Data escolhida no painel vale até o fim daquele dia no horário de Brasília (lida como UTC, acabaria na véspera às 21h). */
  const fimDaValidade = (v: unknown) => (!v ? null : new Date(/^\d{4}-\d{2}-\d{2}$/.test(String(v)) ? `${v}T23:59:59-03:00` : String(v)).toISOString());

  router.post("/admin/promos", requireUser, requireMaster, async (req, res) => {
    if (!db) return res.status(503).json({ error: "Service role não configurada." });
    const b = req.body || {};
    const row = {
      code: String(b.code || "").trim().slice(0, 40) || null,
      label: String(b.label || "").trim().slice(0, 80),
      plan_code: String(b.planCode || "").trim().toLowerCase() || null,
      percent_off: Math.min(100, Math.max(0, Math.round(Number(b.percentOff) || 0))),
      amount_off_cents: Math.max(0, Math.round(Number(b.amountOffCents) || 0)),
      setup_waived: b.setupWaived === true,
      valid_until: fimDaValidade(b.validUntil),
      max_uses: Number(b.maxUses) > 0 ? Math.round(Number(b.maxUses)) : null,
      active: b.active !== false,
    };
    if (!row.percent_off && !row.amount_off_cents && !row.setup_waived) return res.status(400).json({ error: "Defina um desconto (%, valor ou isenção da implantação)." });
    const { data, error } = b.id
      ? await db.from("checkout_promos").update(row).eq("id", b.id).select().single()
      : await db.from("checkout_promos").insert(row).select().single();
    if (error) return res.status(400).json({ error: error.code === "23505" ? "Já existe uma promoção com esse cupom." : "Erro ao salvar a promoção." });
    res.json(data);
  });

  router.delete("/admin/promos/:id", requireUser, requireMaster, async (req, res) => {
    if (!db) return res.status(503).json({ error: "Service role não configurada." });
    const { error } = await db.from("checkout_promos").delete().eq("id", req.params.id);
    if (error) return res.status(400).json({ error: "Erro ao excluir." });
    res.json({ ok: true });
  });

  router.get("/admin/orders/:id/comprovante", requireUser, requireMaster, async (req, res) => {
    if (!db) return res.status(503).json({ error: "Service role não configurada." });
    const { data: o } = await db.from("checkout_orders").select("comprovante_path").eq("id", req.params.id).maybeSingle();
    if (!o?.comprovante_path) return res.status(404).json({ error: "Sem comprovante neste pedido." });
    const { data, error } = await db.storage.from("checkout-comprovantes").createSignedUrl(o.comprovante_path, 300);
    if (error || !data?.signedUrl) return res.status(500).json({ error: "Não foi possível abrir o comprovante." });
    res.json({ url: data.signedUrl });
  });

  router.post("/admin/orders/:id/cancel", requireUser, requireMaster, async (req, res) => {
    if (!db) return res.status(503).json({ error: "Service role não configurada." });
    const { data: o } = await db.from("checkout_orders").select("id,status,txid").eq("id", req.params.id).maybeSingle();
    const cobranca = cobrancaDoPedido(o);
    if (o && cobranca && pixDaCobranca && o.status !== "paid") {
      const p = await pixDaCobranca.consultar(cobranca).catch(() => null);
      if (p && PAGO_NA_COBRANCA.has(String(p.status))) return res.status(409).json({ error: `Este pedido já foi pago no ${cobrador}. Use “Verificar no ${cobrador}” para liberar, ou devolva o valor lá antes de cancelar.` });
    }
    const { error } = await db.from("checkout_orders").update({ status: "canceled" }).eq("id", req.params.id).neq("status", "paid");
    if (error) return res.status(400).json({ error: "Erro ao cancelar." });
    if (o && o.status !== "paid") await apagarCobranca(o);
    res.json({ ok: true });
  });

  router.post("/admin/orders/:id/verificar", requireUser, requireMaster, async (req, res) => {
    if (!db) return res.status(503).json({ error: "Service role não configurada." });
    const { data: o } = await db.from("checkout_orders").select("*").eq("id", req.params.id).maybeSingle();
    if (!o) return res.status(404).json({ error: "Pedido não encontrado." });
    if (!cobrancaDoPedido(o) || !pixDaCobranca) return res.status(409).json({ error: `Este pedido não foi cobrado pelo ${cobrador}, ou o ${cobrador} não está ligado no servidor.` });
    try {
      const r = await liberarSePago(o);
      if (!r.pago) return res.status(409).json({ error: r.erro || `O ${cobrador} ainda não registrou o pagamento.` });
      res.json({ ok: true, status: r.status });
    } catch (e: any) { console.error("[checkout] verificar:", e?.response?.data || e?.message); res.status(502).json({ error: `O ${cobrador} não respondeu. Tente de novo.` }); }
  });

  /** Para a tela dizer quem cobra, se está ligado e se a chave é aceita. Nunca devolve a chave. */
  router.get("/admin/cobranca", requireUser, requireMaster, async (_req, res) => {
    const stripe = !!process.env.STRIPE_SECRET_KEY?.trim() || !process.env.ASAAS_API_KEY;
    const base = stripe
      ? { provedor: "Stripe", chave: !!process.env.STRIPE_SECRET_KEY?.trim(), segredo: !!process.env.STRIPE_WEBHOOK_SECRET?.trim(), teste: stripeEmTeste(), webhook: `${publicAppUrl}/api/billing/webhook/stripe`, ligado: !!pixDaCobranca }
      : { provedor: "Asaas", chave: !!process.env.ASAAS_API_KEY, segredo: !!process.env.ASAAS_WEBHOOK_TOKEN, teste: process.env.ASAAS_ENV === "sandbox", webhook: `${publicAppUrl}/api/billing/webhook/asaas`, ligado: !!pixDaCobranca };
    if (!pixDaCobranca) return res.json({ ...base, aceita: null });
    try { await pixDaCobranca.testar(); res.json({ ...base, aceita: true }); }
    catch (e: any) { console.error("[checkout] teste da cobrança:", e?.response?.status || e?.statusCode || e?.message); res.json({ ...base, aceita: false }); }
  });

  /** Confirmacao pela equipe depois de conferir o Pix: e aqui que a empresa e criada (ou a assinatura renovada). Tambem retoma pedido 'paid' que travou no meio. */
  router.post("/admin/orders/:id/confirm", requireUser, requireMaster, async (req: any, res) => {
    if (!db) return res.status(503).json({ error: "Service role não configurada." });
    const { data: o } = await db.from("checkout_orders").select("*").eq("id", req.params.id).maybeSingle();
    if (!o) return res.status(404).json({ error: "Pedido não encontrado." });
    if (o.status === "paid") {
      if (o.fulfilled_at !== null) return res.json({ ok: true, jaConfirmado: true, tenantId: o.tenant_id });
      return fulfill(o, req.user.id, res, { recover: true }); // pago mas nao concluido: retoma de onde parou
    }
    if (o.status === "canceled") return res.status(409).json({ error: "Pedido cancelado." });
    return fulfill(o, req.user.id, res);
  });

  /** Aviso para a equipe usado por quem vende por fora (HeroSpark). */
  const chamarEquipe = (titulo: string, texto: string, detalhes: { label: string; value: string }[], telefone?: string) =>
    avisarEquipe("checkout_atencao", "warning", titulo, texto, detalhes, telefone);

  return Object.assign(router, { cartaoConcluido, receberDaCobranca, venderPorFora, chamarEquipe, baseDoEvento });
}

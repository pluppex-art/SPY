/**
 * Entradas públicas do Marketing (sem login):
 *  - Landing pages: script de rastreio servido por este mesmo sistema (/api/lp/tracker.js) que conta visitas, cliques e
 *    conversões da LP e cria o lead quando a pessoa preenche um formulário da página.
 *  - Formulários: POST /api/public/forms/:formId/submit — o lead cai na empresa dona do formulário (antes só existia o
 *    endpoint do site do próprio SPY).
 * Proteções: limite por IP, campo-isca (honeypot), validação de nome/e-mail/telefone, tamanhos máximos e nada de dado
 * de outra pessoa na resposta.
 */
import express, { type Express, type Request, type Response, type NextFunction, type RequestHandler } from "express";
import type { SupabaseClient } from "@supabase/supabase-js";
import { upsertLead, moverLeadParaEtapa, acharLead } from "./leadUpsert.js";
import { timingSafeEqual } from "node:crypto";
import { registrarAprovacaoConteudo } from "./aprovacaoConteudo.js";
import { CAMPOS_PADRAO, normalizarCampos, telefoneBrValido, validarRespostas } from "../src/lib/formularioCampos.js";
import { normalizarConteudoLP } from "../src/lib/paginaLP.js";
import { sanitizarUtm } from "../src/lib/canalAquisicao.js";
import { chaveDeOrigem } from "../src/lib/origemLead.js";
import { cronAutorizado } from "./cronAuth.js";

/** Subdomínio -> código de verificação de domínio do Meta (Business). */
const VERIFICACAO_META: Record<string, string> = {
  "negocioforadacurva.spycrm.com.br": "7uf2b1gzc3igjy79t8n9ocjz757394",
};
import { distribuirLead } from "./rodizioLeads.js";
import { cartaoDaPagina, LEITOR_DE_LINK } from "./cartaoDaPagina.js";
import { chaveDoEndereco } from "../src/lib/slugLP.js";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export interface ContatoPublico { nome: string; email: string; telefone: string }

/** Valida e normaliza o contato vindo de um formulário público. Exige nome e pelo menos telefone ou e-mail válidos. */
export function validarContatoPublico(b: any): { ok: true; contato: ContatoPublico } | { ok: false; erro: string } {
  const nome = String(b?.name ?? b?.nome ?? "").replace(/[\u0000-\u001f\u007f]/g, " ").trim().slice(0, 120);
  const email = String(b?.email ?? "").trim().toLowerCase().slice(0, 200);
  const telefone = String(b?.phone ?? b?.telefone ?? b?.whatsapp ?? "").replace(/\D/g, "").slice(0, 15);
  if (nome.length < 2) return { ok: false, erro: "Informe seu nome." };
  const emailOk = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email);
  const telOk = telefoneBrValido(telefone);
  if (email && !emailOk) return { ok: false, erro: "E-mail inválido." };
  if (telefone && !telOk) return { ok: false, erro: "Telefone inválido." };
  if (!email && !telefone) return { ok: false, erro: "Informe seu WhatsApp ou e-mail." };
  return { ok: true, contato: { nome, email, telefone } };
}

/** Campos extras do formulário (ex.: mensagem, interesse) viram a nota do lead — limitados e sem lixo. */
export function notaDosCampos(b: any, ignorar: string[] = []): string {
  const pular = new Set(["name", "nome", "email", "phone", "telefone", "whatsapp", "website", "id", "tipo", "url", ...ignorar]);
  const linhas: string[] = [];
  for (const [k, v] of Object.entries(b ?? {}).slice(0, 25)) {
    if (pular.has(k) || v == null || typeof v === "object") continue;
    const t = String(v).replace(/[\u0000-\u001f\u007f]/g, " ").trim().slice(0, 500);
    if (t) linhas.push(`${String(k).slice(0, 40)}: ${t}`);
  }
  return linhas.join("\n").slice(0, 3000);
}

export const SCRIPT_RASTREIO = `(function(){
var s=document.currentScript;if(!s||!s.src)return;
var m=s.src.match(/[?&]id=([0-9a-f-]{36})/i);if(!m)return;var id=m[1];
var base=s.src.split('/api/')[0];var url=base+'/api/public/lp-track';
function send(t,x){var o={id:id,tipo:t,url:location.href};if(x)for(var k in x)o[k]=x[k];var b=JSON.stringify(o);
try{if(navigator.sendBeacon&&navigator.sendBeacon(url,new Blob([b],{type:'text/plain'})))return}catch(e){}
try{fetch(url,{method:'POST',body:b,keepalive:true,mode:'no-cors',headers:{'Content-Type':'text/plain'}})}catch(e){}}
try{var k='spy_lp_'+id;if(!sessionStorage.getItem(k)){sessionStorage.setItem(k,'1');send('view')}}catch(e){send('view')}
document.addEventListener('click',function(e){var a=e.target&&e.target.closest&&e.target.closest('a,button,[data-spy-cta]');if(a)send('click')},true);
document.addEventListener('submit',function(e){var f=e.target;if(!f||!f.elements)return;var d={};
for(var i=0;i<f.elements.length;i++){var el=f.elements[i];if(!el.name||el.type==='password'||el.type==='hidden'||!el.value)continue;
var n=el.name.toLowerCase();if(/pass|senha|card|cartao|cvv/.test(n))continue;d[n]=String(el.value).slice(0,500);}
var q=new URLSearchParams(location.search);['utm_source','utm_medium','utm_campaign','utm_content','utm_term','gclid','fbclid'].forEach(function(k){var v=q.get(k);if(v)d[k]=v});send('conversion',d)},true);
window.spyConversion=function(d){send('conversion',d||{})};
})();`;

/** CORS aberto só para as entradas públicas (formulários e rastreio de LP rodam em outros domínios). */
export const corsPublicoMarketing: RequestHandler = (req: Request, res: Response, next: NextFunction) => {
  if (!/^\/api\/(public\/forms|public\/lp-track|public\/lp\/|lp\/)/.test(req.path)) return next();
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Access-Control-Allow-Methods", "GET, POST, OPTIONS");
  res.setHeader("Access-Control-Allow-Headers", "Content-Type");
  if (req.method === "OPTIONS") { res.sendStatus(204); return; }
  next();
};

interface Deps { supabaseService: SupabaseClient | null; limiter: RequestHandler; /** Limite mais folgado só para os beacons de visita/clique/conversão (um clique rápido não pode gastar a cota da conversão). */ trackLimiter?: RequestHandler }

/** Procura o primeiro valor de texto/número de uma das chaves (em qualquer nível do aviso). */
function achar(o: any, chaves: string[], prof = 0): string {
  if (!o || typeof o !== "object" || prof > 5) return "";
  for (const k of Object.keys(o)) if (chaves.includes(k.toLowerCase()) && (typeof o[k] === "string" || typeof o[k] === "number") && String(o[k]).trim()) return String(o[k]).trim();
  for (const k of Object.keys(o)) { if (o[k] && typeof o[k] === "object") { const r = achar(o[k], chaves, prof + 1); if (r) return r; } }
  return "";
}

/** Entende o aviso de plataformas de pagamento (Hotmart, Kiwify, Eduzz e parecidas) sem depender de um formato só. */
export function lerAvisoDePagamento(b: any): { tipo: "abandonou" | "aguardando" | "pagou" | "reembolsou" | null; email: string; telefone: string; nome: string; valor: number; bruto: string } {
  const bruto = achar(b, ["event", "evento", "webhook_event_type", "event_type", "status", "order_status", "type"]).slice(0, 60);
  const t = bruto.toLowerCase();
  const tipo = /refund|chargeback|cancel|reembols|estorn/.test(t) ? "reembolsou"
    : /abandon|shopping_cart|carrinho/.test(t) ? "abandonou"
    : /unpaid|not_paid|nao_pago|não pago|nao pago|waiting|pending|aguardando|pix_created|pix_gerado|pix gerado|billet_printed|boleto_gerado|boleto gerado/.test(t) ? "aguardando"
    : /approved|paid|complete|aprovad|pago|pagou|confirmad|realizad/.test(t) ? "pagou"
    : /billet|boleto|pix/.test(t) ? "aguardando" : null;
  const email = achar(b, ["email", "buyer_email", "customer_email"]).toLowerCase().slice(0, 200);
  const telefone = achar(b, ["phone", "telefone", "mobile", "checkout_phone", "phone_number", "whatsapp", "cel", "celular"]).replace(/[^\d+]/g, "").slice(0, 20);
  const nome = achar(b, ["full_name", "name", "nome", "buyer_name", "customer_name"]).replace(/[<>]/g, "").slice(0, 200);
  const v = Number(achar(b, ["value", "valor", "price", "amount", "charge_amount", "total"]).replace(",", "."));
  return { tipo: tipo as any, email, telefone, nome, valor: Number.isFinite(v) && v > 0 && v < 1e7 ? v : 0, bruto };
}

export function registerMarketingPublicRoutes(app: Express, { supabaseService: db, limiter, trackLimiter }: Deps) {
  // Aprovação de conteúdo pelo cliente (link público /aprovar/:token).
  registrarAprovacaoConteudo(app, db);

  const lerCorpo = (req: any): any => {
    const b = req.body;
    if (typeof b === "string") { try { return JSON.parse(b); } catch { return {}; } }
    return b && typeof b === "object" ? b : {};
  };

  app.get("/api/lp/tracker.js", (_req, res) => {
    res.setHeader("Content-Type", "application/javascript; charset=utf-8");
    res.setHeader("Cache-Control", "public, max-age=300");
    res.setHeader("Cross-Origin-Resource-Policy", "cross-origin");
    res.send(SCRIPT_RASTREIO);
  });

  /** Soma 1 num contador da LP sem perder contagens quando duas visitas chegam juntas (tenta de novo se o valor mudou). */
  const somar = async (id: string, campo: "views" | "clicks" | "conversions") => {
    for (let i = 0; i < 4; i++) {
      const { data: lp } = await db!.from("marketing_landing_pages").select("views,clicks,conversions").eq("id", id).is("deleted_at", null).maybeSingle();
      if (!lp) return;
      const novo = { views: lp.views ?? 0, clicks: lp.clicks ?? 0, conversions: lp.conversions ?? 0, [campo]: ((lp as any)[campo] ?? 0) + 1 } as Record<string, number>;
      const taxa = novo.views > 0 ? Math.round((novo.conversions / novo.views) * 1000) / 10 : 0;
      const upd = db!.from("marketing_landing_pages").update({ [campo]: novo[campo], conversion_rate: taxa }).eq("id", id);
      const lido = (lp as any)[campo];
      const { data: ok } = await (lido === null || lido === undefined ? upd.is(campo, null) : upd.eq(campo, lido)).select("id"); // coluna NULL nunca casa com "= 0"
      if (ok && ok.length) return;
    }
  };

  /** Funil e etapa que a página escolheu para os leads dela (undefined = padrão da empresa). */
  const funilDaPagina = (conteudo: any) => { const c = normalizarConteudoLP(conteudo); return c.funilId ? { id: c.funilId, etapa: c.funilEtapa } : undefined; };

  /** Grava o lead marcado com a página/formulário (aparece na lista de quem preencheu) e entrega a alguém da equipe. */
  const entrou = async (tenantId: string, formId: string, e: Parameters<typeof upsertLead>[2]) => {
    const lead = await upsertLead(db!, tenantId, { ...e, customFields: { ...e.customFields, [chaveDeOrigem({ form: formId })]: new Date().toISOString() } });
    await distribuirLead(db, tenantId, formId, lead.id);
  };

  /** Registro de cada visita (para a lista de visitas). Nunca atrapalha a página: se falhar, só não aparece na lista. */
  const registrarVisita = async (req: any, lp: any) => {
    try {
      const ua = String(req.headers?.["user-agent"] || "");
      const texto = (v: unknown) => String(v ?? "").replace(/[^\p{L}\p{N} ._-]/gu, "").slice(0, 80) || null;
      await db!.from("marketing_lp_visitas").insert({ tenant_id: lp.tenant_id, pagina_id: lp.id, aparelho: /Mobi|Android|iPhone|iPad/i.test(ua) ? "Celular" : "Computador", origem: texto(req.query.utm_source) || texto(req.query.ref), campanha: texto(req.query.utm_campaign) });
    } catch (e: any) { console.warn("[lp/visita]", e?.message); }
  };

  app.post("/api/public/lp-track", trackLimiter ?? limiter, express.text({ type: "*/*", limit: "16kb" }), async (req, res) => {
    res.status(204);
    try {
      if (!db) return res.send();
      const b = lerCorpo(req);
      const id = String(b.id ?? "");
      const tipo = String(b.tipo ?? "");
      if (!UUID.test(id) || !["view", "click", "conversion"].includes(tipo)) return res.send();
      const { data: lp } = await db.from("marketing_landing_pages").select("id,tenant_id,name,conteudo").eq("id", id).is("deleted_at", null).maybeSingle();
      if (!lp) return res.send();
      if (tipo !== "conversion") await somar(id, tipo === "view" ? "views" : "clicks");
      else {
        // Só conta conversão quando há um contato válido: qualquer outro envio na página (busca, login) não é conversão.
        const v = validarContatoPublico(b);
        if (v.ok === true && !b.website) {
          await somar(id, "conversions");
          await entrou(lp.tenant_id, `lp_${id}`, { name: v.contato.nome, email: v.contato.email, phone: v.contato.telefone, source: `Landing page: ${lp.name}`, papel: "entrada", publico: true, nota: notaDosCampos(b) || `Converteu na landing page "${lp.name}".`, customFields: { ...sanitizarUtm(b), pagina_origem: lp.name }, funil: funilDaPagina(lp.conteudo) });
        }
      }
    } catch (e: any) { console.warn("[lp-track]", e?.message); }
    res.send();
  });

  /**
   * Verificação de domínio do Meta (Business): a etiqueta tem de estar no <head> da página inicial DAQUELE subdomínio, e só dele
   * (não vai para o app inteiro, senão a empresa poderia verificar o domínio principal do SPY). A página inicial continua sendo
   * o app de sempre: o servidor lê o index.html publicado e só acrescenta a etiqueta. Cada subdomínio novo entra em VERIFICACAO_META.
   */
  app.get("/", async (req, res) => {
    const host = String(req.headers["x-forwarded-host"] || req.headers.host || "").toLowerCase().split(":")[0];
    const codigo = VERIFICACAO_META[host];
    if (!codigo) return res.status(404).end();
    const etiqueta = `<meta name="facebook-domain-verification" content="${codigo}" />`;
    res.set("Cache-Control", "public, max-age=0, must-revalidate").type("html");
    try {
      const r = await fetch(`https://${host}/index.html`, { signal: AbortSignal.timeout(5000) });
      const html = await r.text();
      if (!r.ok || !/<head[^>]*>/i.test(html)) throw new Error("index.html indisponível");
      return res.send(html.replace(/<head[^>]*>/i, (m) => `${m}\n    ${etiqueta}`));
    } catch {
      // Sem o app por baixo, ainda entrega a etiqueta para a verificação passar e leva a pessoa para o app.
      return res.send(`<!doctype html><html lang="pt-BR"><head><meta charset="UTF-8" />${etiqueta}<meta http-equiv="refresh" content="0;url=/index.html" /></head><body></body></html>`);
    }
  });

  /** Acha a página pelo id (/p/<id>) ou pelo endereço próprio ("empresa.pagina", de <empresa>.<domínio>/<página>). */
  const acharPagina = async (chave: string) => {
    if (UUID.test(chave)) return (await db!.from("marketing_landing_pages").select("*").eq("id", chave).is("deleted_at", null).maybeSingle()).data;
    const m = /^([a-z0-9][a-z0-9-]{1,38}[a-z0-9])\.([a-z0-9][a-z0-9-]{1,38}[a-z0-9])$/.exec(chave);
    if (!m) return null;
    const { data } = await db!.from("marketing_landing_pages").select("*").eq("conteudo->>empresaSlug", m[1]).eq("conteudo->>slug", m[2]).eq("hospedada", true).is("deleted_at", null).order("created_at", { ascending: true }).limit(1);
    return data?.[0] ?? null;
  };

  // Leitor de link (WhatsApp etc.) pedindo uma página de cliente: responde com o cartão da própria página.
  app.use((req, res, next) => {
    if ((req.method !== "GET" && req.method !== "HEAD") || !LEITOR_DE_LINK.test(String(req.headers["user-agent"] ?? ""))) return next();
    const host = String(req.headers["x-forwarded-host"] ?? req.headers.host ?? "").split(",")[0].split(":")[0].trim().toLowerCase();
    const porId = /^\/p\/([0-9a-f-]{36})\/?$/i.exec(req.path)?.[1] ?? "";
    const chave = (UUID.test(porId) ? porId : chaveDoEndereco(host, req.path)).toLowerCase();
    if (!chave) return next();
    void limiter(req, res, async () => {
      try {
        const lp: any = db ? await acharPagina(chave) : null;
        if (!lp || lp.hospedada !== true || lp.status !== "published") return void res.status(404).type("html").send("<!doctype html><title>Página não encontrada</title>");
        const { data: tn } = await db!.from("tenants").select("name").eq("id", lp.tenant_id).maybeSingle();
        const c = normalizarConteudoLP(lp.conteudo);
        res.set("Cache-Control", "no-store").type("html").send(cartaoDaPagina({ nome: lp.name, empresa: tn?.name || "", html: c.html, favicon: c.favicon }, `https://${host}`, req.path));
      } catch (e: any) { console.warn("[lp/cartao]", e?.message); res.status(500).end(); }
    });
  });

  /** Formulário da página controlado pelo sistema (campos e formato editados em Marketing › Formulários); null se a página usa o próprio. */
  const formularioDaPagina = async (lp: any) => {
    const c = normalizarConteudoLP(lp.conteudo);
    if (c.formSistema !== true) return null;
    const { data: f } = await db!.from("marketing_forms").select("campos,layout_mode,mensagem_sucesso,active").eq("id", `lp_${lp.id}`).eq("tenant_id", lp.tenant_id).maybeSingle();
    const campos = normalizarCampos(f?.campos);
    if (!f || f.active === false || !campos.length) return null;
    return { campos, passoAPasso: f.layout_mode === "passo_a_passo", mensagemSucesso: String(f.mensagem_sucesso || ""), botao: c.botaoTexto, botaoCor: c.botaoCor, nota: c.botaoNota };
  };

  /** Dados para desenhar um formulário hospedado no sistema (só o necessário para a pessoa preencher). */
  app.get("/api/public/forms/:formId/config", limiter, async (req, res) => {
    try {
      if (!db) return res.status(503).json({ error: "Indisponível no momento." });
      const formId = String(req.params.formId ?? "").slice(0, 80);
      const { data: form } = await db.from("marketing_forms").select("*").eq("id", formId).maybeSingle();
      if (!form || form.active === false || form.hospedado !== true) return res.status(404).json({ error: "Formulário não encontrado." });
      const campos = normalizarCampos(form.campos);
      const { data: tn } = await db.from("tenants").select("name").eq("id", form.tenant_id).maybeSingle();
      res.json({ nome: form.name, descricao: form.description || "", empresa: tn?.name || "", campos: campos.length ? campos : CAMPOS_PADRAO, passoAPasso: form.layout_mode === "passo_a_passo", mensagemSucesso: form.mensagem_sucesso || "Recebemos suas informações! Em breve entraremos em contato." });
    } catch (e: any) {
      console.error("[forms/config]", e?.message);
      res.status(500).json({ error: "Não foi possível abrir o formulário agora." });
    }
  });

  /** Landing page criada no sistema: dados para desenhar a página. `contar=1` registra uma visita (a página pede uma vez por sessão). */
  app.get("/api/public/lp/:id", limiter, async (req, res) => {
    try {
      if (!db) return res.status(503).json({ error: "Indisponível no momento." });
      const chave = String(req.params.id ?? "").toLowerCase();
      const lp: any = await acharPagina(chave);
      // Rascunho só abre em modo prévia e pelo código da página (que só quem a montou conhece), nunca pelo endereço público.
      const previaDeRascunho = req.query.previa === "1" && UUID.test(chave);
      if (!lp || lp.hospedada !== true || (lp.status !== "published" && !previaDeRascunho)) return res.status(404).json({ error: "Esta página não está no ar." });
      const id = lp.id as string;
      const { data: tn } = await db.from("tenants").select("name").eq("id", lp.tenant_id).maybeSingle();
      if (req.query.contar === "1") { await somar(id, "views"); await registrarVisita(req, lp); }
      const conteudo = normalizarConteudoLP(lp.conteudo);
      // Sem WhatsApp próprio, usa o da página indicada (assim o número é digitado uma vez só, na página principal).
      if (!conteudo.whatsapp && conteudo.whatsappDe) {
        const { data: origem } = await db.from("marketing_landing_pages").select("conteudo").eq("tenant_id", lp.tenant_id).eq("conteudo->>slug", conteudo.whatsappDe).is("deleted_at", null).limit(1);
        conteudo.whatsapp = normalizarConteudoLP(origem?.[0]?.conteudo).whatsapp;
      }
      const formulario = await formularioDaPagina(lp);
      // Na prévia, os links entre páginas ("/nome-da-pagina") levam para a prévia da página de destino.
      let irPara: Record<string, string> | undefined;
      if (previaDeRascunho) {
        const { data: irmas } = await db.from("marketing_landing_pages").select("id,conteudo->>slug").eq("tenant_id", lp.tenant_id).eq("hospedada", true).is("deleted_at", null).limit(200);
        irPara = Object.fromEntries((irmas ?? []).filter((p: any) => p.slug).map((p: any) => [p.slug, p.id]));
      }
      res.json({ id, nome: lp.name, empresa: tn?.name || "", ...conteudo, ...(irPara ? { irPara } : {}), ...(formulario?.mensagemSucesso ? { mensagemSucesso: formulario.mensagemSucesso } : {}), formulario });
    } catch (e: any) {
      console.error("[lp/config]", e?.message);
      res.status(500).json({ error: "Não foi possível abrir a página agora." });
    }
  });

  /**
   * Aviso da plataforma de pagamento (Hotmart, Kiwify, Eduzz…) para esta página: POST /api/public/lp/:id/webhook?token=…
   * O tipo do aviso (carrinho abandonado, Pix gerado, pago, reembolso) escolhe a regra da página: funil e etapa para onde o lead vai.
   * Aviso sem regra configurada é ignorado (responde 200 para a plataforma não reenviar).
   */
  app.post("/api/public/lp/:id/webhook", limiter, async (req, res) => {
    try {
      if (!db) return res.status(503).json({ error: "Indisponível" });
      const id = String(req.params.id);
      if (!/^[0-9a-f-]{36}$/i.test(id)) return res.status(404).json({ error: "Não encontrado" });
      const { data: lp } = await db.from("marketing_landing_pages").select("id,tenant_id,name,conteudo").eq("id", id).is("deleted_at", null).maybeSingle();
      const conteudo = lp ? normalizarConteudoLP(lp.conteudo) : null;
      const dado = Buffer.from(String(req.query.token ?? "")), certo = Buffer.from(conteudo?.webhookToken ?? "");
      if (!lp || !conteudo || !certo.length || dado.length !== certo.length || !timingSafeEqual(dado, certo)) return res.status(401).json({ error: "Chave inválida" });
      const aviso = lerAvisoDePagamento(req.body);
      if (!aviso.tipo) return res.json({ success: true, ignorado: "evento desconhecido" });
      const regra = conteudo.eventos[aviso.tipo];
      if (!regra) return res.json({ success: true, ignorado: "sem regra para este evento" });
      if (!aviso.email && !aviso.telefone) return res.json({ success: true, ignorado: "sem contato" });
      const chave = `pagamento_${id.slice(0, 8)}`;
      // Aviso atrasado de carrinho/Pix não puxa de volta quem já pagou.
      if (aviso.tipo === "abandonou" || aviso.tipo === "aguardando") {
        const l = await acharLead(db, lp.tenant_id, aviso.telefone, aviso.email);
        if (l?.customFields && typeof l.customFields === "object" && (l.customFields as any)[chave] === "pagou") return res.json({ success: true, ignorado: "já pagou" });
      }
      const r = await moverLeadParaEtapa(db, lp.tenant_id, {
        name: aviso.nome, email: aviso.email, phone: aviso.telefone, source: `Landing page: ${lp.name}`, funil: { id: regra.funilId, etapa: regra.etapa },
        nota: `Pagamento (${lp.name}): ${aviso.tipo === "abandonou" ? "entrou no checkout e não pagou" : aviso.tipo === "aguardando" ? "gerou Pix/boleto e ainda não pagou" : aviso.tipo === "pagou" ? "pagou" : "reembolso/cancelamento"}${aviso.bruto ? ` [${aviso.bruto}]` : ""}.`,
        value: aviso.tipo === "pagou" ? aviso.valor : undefined, marcas: { [chave]: aviso.tipo },
      });
      res.json({ success: true, movido: !!r });
    } catch (e: any) {
      console.error("[lp/webhook]", e?.message);
      res.status(500).json({ error: "Falha ao processar" });
    }
  });

  /**
   * Rotina do agendador (a cada poucos minutos): quem se inscreveu numa página e, passado o prazo da regra "Passou o prazo e não pagou",
   * ainda não pagou (nem pediu reembolso) vai para o funil e a etapa da regra (ex.: Repescagem). Só avança o card, nunca volta.
   */
  app.get("/api/cron/lp-sem-pagamento", async (req, res) => {
    try {
      if (!db || !(await cronAutorizado(req, db))) return res.status(401).json({ error: "unauthorized" });
      const { data: paginas } = await db.from("marketing_landing_pages").select("id,tenant_id,name,conteudo").eq("status", "published").is("deleted_at", null).limit(500);
      let movidos = 0;
      for (const lp of paginas ?? []) {
        const c = normalizarConteudoLP(lp.conteudo);
        const regra = c.eventos.semPagar;
        if (!regra) continue;
        const limite = Date.now() - (regra.horas ?? 24) * 3600_000, minimo = Date.now() - 30 * 86400_000;
        const chaveOrigem = chaveDeOrigem({ pagina: lp.id }), chavePag = `pagamento_${String(lp.id).slice(0, 8)}`;
        const { data: leads } = await db.from("leads").select("id,name,email,phone,customFields").eq("tenant_id", lp.tenant_id).is("deleted_at", null).not(`customFields->>${chaveOrigem}`, "is", null).limit(2000);
        for (const l of leads ?? []) {
          const cf: any = l.customFields && typeof l.customFields === "object" ? l.customFields : {};
          if (cf.copia_de) continue;
          const quando = Date.parse(String(cf[chaveOrigem] ?? ""));
          if (!Number.isFinite(quando) || quando > limite || quando < minimo) continue;
          if (["pagou", "reembolsou", "semPagar"].includes(String(cf[chavePag] ?? ""))) continue;
          const r = await moverLeadParaEtapa(db, lp.tenant_id, { name: String(l.name ?? ""), email: l.email || undefined, phone: l.phone || undefined, source: `Landing page: ${lp.name}`, funil: { id: regra.funilId, etapa: regra.etapa }, soAvanca: true, nota: `Passou o prazo de ${regra.horas ?? 24}h e ainda não pagou (${lp.name}).`, marcas: { [chavePag]: "semPagar" } });
          if (r?.movido) movidos++;
        }
      }
      res.json({ success: true, movidos });
    } catch (e: any) {
      console.error("[lp/sem-pagamento]", e?.message);
      res.status(500).json({ error: "Falha ao processar" });
    }
  });

  app.post("/api/public/lp/:id/submit", limiter, async (req, res) => {
    try {
      if (!db) return res.status(503).json({ error: "Indisponível no momento." });
      const b = lerCorpo(req);
      if (b.website) return res.json({ success: true });
      const chave = String(req.params.id ?? "").toLowerCase();
      const lp: any = await acharPagina(chave);
      const previaDeRascunho = (b.previa === true || b.previa === "1") && UUID.test(chave);
      if (!lp || lp.hospedada !== true || (lp.status !== "published" && !previaDeRascunho)) return res.status(404).json({ error: "Esta página não está no ar." });
      const id = lp.id as string;
      const conteudo = normalizarConteudoLP(lp.conteudo);
      // Página em HTML próprio: os campos são os que a página desenhou (nome, whatsapp, e-mail...); o resto vira a nota do lead.
      const formulario = conteudo.html ? await formularioDaPagina(lp) : null;
      const r = formulario
        ? validarRespostas(formulario.campos, b)
        : conteudo.html
        ? (() => { const v = validarContatoPublico(b); return v.ok === true ? { ok: true as const, contato: v.contato, nota: notaDosCampos(b) } : { ok: false as const, erro: v.erro }; })()
        : validarRespostas(conteudo.campos, b);
      if (r.ok === false) return res.status(400).json({ error: r.erro });
      // Modo prévia (?previa=1): confere o formulário e mostra o resultado, sem criar lead nem contar conversão.
      if (b.previa === true || b.previa === "1") return res.json({ success: true, previa: true });
      await entrou(lp.tenant_id, `lp_${id}`, { name: r.contato.nome, email: r.contato.email, phone: r.contato.telefone, source: `Landing page: ${lp.name}`, papel: "entrada", publico: true, nota: r.nota || `Converteu na landing page "${lp.name}".`, customFields: { ...sanitizarUtm(b), pagina_origem: lp.name }, funil: conteudo.funilId ? { id: conteudo.funilId, etapa: conteudo.funilEtapa } : undefined });
      await somar(id, "conversions");
      res.json({ success: true });
    } catch (e: any) {
      console.error("[lp/submit]", e?.message);
      res.status(500).json({ error: "Não foi possível enviar agora. Tente novamente em instantes." });
    }
  });

  app.post("/api/public/forms/:formId/submit", limiter, async (req, res) => {
    try {
      if (!db) return res.status(503).json({ error: "Indisponível no momento." });
      const b = lerCorpo(req);
      if (b.website) return res.json({ success: true }); // isca para robôs
      const formId = String(req.params.formId ?? "").slice(0, 80);
      const { data: form } = await db.from("marketing_forms").select("*").eq("id", formId).maybeSingle();
      if (!form || form.active === false) return res.status(404).json({ error: "Formulário não encontrado." });
      let contato: { nome: string; email: string; telefone: string }; let nota: string;
      if (form.hospedado === true) {
        // Formulário feito no sistema: valida contra os campos que a empresa montou.
        const campos = normalizarCampos(form.campos);
        const r = validarRespostas(campos.length ? campos : CAMPOS_PADRAO, b);
        if (r.ok === false) return res.status(400).json({ error: r.erro });
        contato = r.contato; nota = r.nota;
      } else {
        const v = validarContatoPublico(b);
        if (v.ok === false) return res.status(400).json({ error: v.erro });
        contato = v.contato; nota = notaDosCampos(b);
      }
      await entrou(form.tenant_id, form.id, { name: contato.nome, email: contato.email, phone: contato.telefone, source: form.source || `Formulário: ${form.name}`, papel: "entrada", publico: true, nota: nota || `Preencheu o formulário "${form.name}".`, customFields: { ...sanitizarUtm(b), pagina_origem: form.name } });
      res.json({ success: true });
    } catch (e: any) {
      console.error("[forms/submit]", e?.message);
      res.status(500).json({ error: "Não foi possível enviar agora. Tente novamente em instantes." });
    }
  });
}

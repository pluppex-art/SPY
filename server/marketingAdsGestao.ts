/**
 * Criar e gerir campanhas do Meta Ads pelo SPY, com o token da própria empresa (permissão ads_management).
 * A campanha nasce PAUSADA e só gasta quando a pessoa liga. Quem pode: quem tem o módulo Marketing (na empresa e no cargo).
 * Toda ação fica no registro de auditoria (sem o token). Os dados da conta e do token vêm sempre do banco, nunca do navegador.
 */
import type { Express } from "express";
import { modulosDoCargo } from "../src/lib/cargosUsuario.js";
import { criativoParaCopia, explicarErroGestao, montarPedidos, paraUnidadeMenor, situacaoDoAnuncio, urlTagsDaCampanha, validarForm, type FormCampanha } from "../src/lib/metaCampanha.js";
import { limparCacheMeta } from "./marketingAds.js";
import { logAudit } from "./googleCalendar.js";

const GRAPH = "https://graph.facebook.com/v22.0";
const ID = /^\d{1,25}$/;

interface Deps { requireUser: any; resolveRequestedTenantId: (req: any, res: any) => Promise<string | null>; supabaseService: any; limiter?: any }

async function graph(token: string, metodo: "GET" | "POST" | "DELETE", caminho: string, corpo?: Record<string, unknown>) {
  const r = await fetch(`${GRAPH}${caminho}`, {
    method: metodo,
    headers: { Authorization: `Bearer ${token}`, ...(corpo ? { "Content-Type": "application/json" } : {}) },
    body: corpo ? JSON.stringify(corpo) : undefined,
    signal: AbortSignal.timeout(25_000),
  });
  const j: any = await r.json().catch(() => ({}));
  return { ok: r.ok && !j?.error, j };
}

const emAndamento = new Set<string>(); // uma criação por vez por empresa: clique duplo não cria duas campanhas

export function registerMarketingAdsGestaoRoutes(app: Express, { requireUser, resolveRequestedTenantId, supabaseService, limiter }: Deps) {
  const guarda = limiter ? [limiter] : [];

  const liberar = async (req: any, res: any, tenantId: string): Promise<boolean> => {
    try {
      const { data: t } = await supabaseService.from("tenants").select("modules").eq("id", tenantId).is("deleted_at", null).maybeSingle();
      const { data: u } = await supabaseService.from("users").select("role, is_master, is_tenant_admin, tenant_id").eq("id", req.user.id).maybeSingle();
      const admin = !!u && (u.is_master === true || (u.is_tenant_admin === true && u.tenant_id === tenantId));
      if (u?.is_master !== true && t?.modules?.marketing !== true) { res.status(403).json({ error: "O módulo Marketing não está ativo nesta empresa." }); return false; }
      if (admin) return true;
      const { data: cargos } = await supabaseService.from("cargos").select("nome, modulos, restringir_aos_proprios_dados").eq("tenant_id", tenantId);
      const mods = modulosDoCargo({ role: u?.role }, cargos || []);
      if (mods && !mods.includes("marketing")) { res.status(403).json({ error: "Seu perfil não tem acesso ao Marketing." }); return false; }
      return true;
    } catch { res.status(500).json({ error: "Não foi possível conferir a permissão." }); return false; }
  };

  /** Conta e token da empresa (do banco). Responde e devolve null quando falta algo. */
  const credenciais = async (res: any, tenantId: string) => {
    const { data: s } = await supabaseService.from("app_settings").select("value").eq("tenant_id", tenantId).eq("key", "integracoes_meta_ads").maybeSingle();
    const conta = String(s?.value?.accountId ?? "").replace(/\D/g, "");
    const token = String(s?.value?.adsToken ?? "").trim();
    const pixelId = String(s?.value?.pixelId ?? "").replace(/\D/g, "");
    if (!conta || !token) { res.status(409).json({ error: "Conecte o Meta Ads em Integrações (ID da conta e token) antes de criar ou alterar campanhas." }); return null; }
    return { conta, token, pixelId };
  };

  /** O objeto (campanha, conjunto ou anúncio) é mesmo desta conta? O token pode enxergar outras contas. */
  const daConta = async (token: string, conta: string, id: string, campos = "") => {
    const r = await graph(token, "GET", `/${id}?fields=account_id${campos ? `,${campos}` : ""}`);
    if (!r.ok) return { erro: explicarErroGestao(r.j), obj: null };
    if (String(r.j?.account_id ?? "").replace(/\D/g, "") !== conta) return { erro: "Esta campanha não pertence à conta de anúncios conectada.", obj: null };
    return { erro: "", obj: r.j };
  };

  const registrar = (req: any, tenantId: string, acao: string, detalhes: Record<string, unknown>) =>
    void logAudit(supabaseService, { tenantId, actor: String(req.user?.id ?? "?"), action: `meta_ads_${acao}`, details: detalhes });

  /** Páginas do Facebook que a conta pode usar nos anúncios. */
  app.get("/api/marketing/meta-paginas", requireUser, ...guarda, async (req: any, res: any) => {
    if (!supabaseService) return res.status(503).json({ error: "Servidor sem acesso ao banco." });
    const tenantId = await resolveRequestedTenantId(req, res); if (!tenantId) return;
    if (!(await liberar(req, res, tenantId))) return;
    try {
      const c = await credenciais(res, tenantId); if (!c) return;
      const r = await graph(c.token, "GET", `/act_${c.conta}/promote_pages?fields=id,name&limit=50`);
      if (!r.ok) return res.status(502).json({ error: explicarErroGestao(r.j) });
      res.json({ paginas: (r.j?.data || []).map((p: any) => ({ id: String(p.id), nome: String(p.name || p.id) })), temPixel: !!c.pixelId });
    } catch (e: any) {
      console.error("[meta-paginas]", e?.message);
      res.status(502).json({ error: "Não foi possível falar com o Meta agora." });
    }
  });

  /** Cria campanha + conjunto + anúncio, tudo pausado. Se qualquer etapa falhar, apaga o que já criou. */
  app.post("/api/marketing/meta-criar", requireUser, ...guarda, async (req: any, res: any) => {
    if (!supabaseService) return res.status(503).json({ error: "Servidor sem acesso ao banco." });
    const tenantId = await resolveRequestedTenantId(req, res); if (!tenantId) return;
    if (!(await liberar(req, res, tenantId))) return;
    const f = (req.body?.campanha ?? {}) as FormCampanha;
    const imagem = String(req.body?.imagemBase64 ?? "").replace(/^data:image\/\w+;base64,/, "");
    if (emAndamento.has(tenantId)) return res.status(429).json({ error: "Já existe uma campanha sendo criada. Aguarde um instante." });
    emAndamento.add(tenantId);
    let campanhaId = "";
    let token = "";
    try {
      const c = await credenciais(res, tenantId); if (!c) return;
      token = c.token;
      const erros = validarForm(f, { temPixel: !!c.pixelId });
      if (!imagem || imagem.length < 100) erros.push("Escolha a imagem do anúncio.");
      if (imagem.length > 4_000_000) erros.push("A imagem é grande demais. Use uma de até 3 MB.");
      if (erros.length) return res.status(400).json({ error: erros[0], erros });

      const conta = await graph(c.token, "GET", `/act_${c.conta}?fields=currency,account_status`);
      if (!conta.ok) return res.status(502).json({ error: explicarErroGestao(conta.j) });
      if (Number(conta.j?.account_status) !== 1) return res.status(409).json({ error: "A conta de anúncios não está ativa no Meta (pagamento pendente ou em análise). Resolva no Gerenciador de Anúncios." });
      const moeda = String(conta.j?.currency || "BRL");

      const img = await graph(c.token, "POST", `/act_${c.conta}/adimages`, { bytes: imagem });
      const hash = img.ok ? String(Object.values<any>(img.j?.images || {})[0]?.hash || "") : "";
      if (!hash) return res.status(502).json({ error: img.ok ? "O Meta não aceitou a imagem. Use JPG ou PNG." : explicarErroGestao(img.j) });

      const p = montarPedidos(f, { moeda, pixelId: c.pixelId, imageHash: hash });
      const camp = await graph(c.token, "POST", `/act_${c.conta}/campaigns`, p.campanha);
      if (!camp.ok) return res.status(502).json({ error: explicarErroGestao(camp.j) });
      campanhaId = String(camp.j.id);

      const conj = await graph(c.token, "POST", `/act_${c.conta}/adsets`, { ...p.conjunto, campaign_id: campanhaId });
      if (!conj.ok) throw new Error(explicarErroGestao(conj.j));
      const cri = await graph(c.token, "POST", `/act_${c.conta}/adcreatives`, p.criativo);
      if (!cri.ok) throw new Error(explicarErroGestao(cri.j));
      const anu = await graph(c.token, "POST", `/act_${c.conta}/ads`, { ...p.anuncio, adset_id: String(conj.j.id), creative: { creative_id: String(cri.j.id) } });
      if (!anu.ok) throw new Error(explicarErroGestao(anu.j));

      limparCacheMeta(tenantId);
      registrar(req, tenantId, "criar", { campanhaId, nome: f.nome, objetivo: f.objetivo, orcamentoDiario: f.orcamentoDiario });
      res.json({ ok: true, campanhaId, conjuntoId: String(conj.j.id), anuncioId: String(anu.j.id), status: "PAUSED" });
    } catch (e: any) {
      // Não deixa campanha pela metade na conta do cliente.
      if (campanhaId && token) await graph(token, "DELETE", `/${campanhaId}`).catch(() => null);
      console.error("[meta-criar]", e?.message);
      limparCacheMeta(tenantId);
      res.status(502).json({ error: String(e?.message || "Não foi possível criar a campanha agora."), desfeito: !!campanhaId });
    } finally {
      emAndamento.delete(tenantId);
    }
  });

  /** Liga ou pausa uma campanha (ou conjunto/anúncio) da conta conectada. */
  app.post("/api/marketing/meta-status", requireUser, ...guarda, async (req: any, res: any) => {
    if (!supabaseService) return res.status(503).json({ error: "Servidor sem acesso ao banco." });
    const tenantId = await resolveRequestedTenantId(req, res); if (!tenantId) return;
    if (!(await liberar(req, res, tenantId))) return;
    const id = String(req.body?.id ?? ""), status = String(req.body?.status ?? "");
    if (!ID.test(id) || !["ACTIVE", "PAUSED"].includes(status)) return res.status(400).json({ error: "Pedido inválido." });
    try {
      const c = await credenciais(res, tenantId); if (!c) return;
      const o = await daConta(c.token, c.conta, id, "name"); if (o.erro) return res.status(o.obj ? 502 : 403).json({ error: o.erro });
      const r = await graph(c.token, "POST", `/${id}`, { status });
      if (!r.ok) return res.status(502).json({ error: explicarErroGestao(r.j) });
      limparCacheMeta(tenantId);
      registrar(req, tenantId, status === "ACTIVE" ? "ligar" : "pausar", { id, nome: o.obj?.name });
      res.json({ ok: true, status });
    } catch (e: any) {
      console.error("[meta-status]", e?.message);
      res.status(502).json({ error: "Não foi possível falar com o Meta agora." });
    }
  });

  /** Muda o orçamento por dia de uma campanha (só as que têm o orçamento na própria campanha). */
  app.post("/api/marketing/meta-orcamento", requireUser, ...guarda, async (req: any, res: any) => {
    if (!supabaseService) return res.status(503).json({ error: "Servidor sem acesso ao banco." });
    const tenantId = await resolveRequestedTenantId(req, res); if (!tenantId) return;
    if (!(await liberar(req, res, tenantId))) return;
    const id = String(req.body?.id ?? ""), valor = Number(req.body?.valor);
    if (!ID.test(id) || !(valor > 0) || valor > 100_000) return res.status(400).json({ error: "Informe um orçamento por dia válido." });
    try {
      const c = await credenciais(res, tenantId); if (!c) return;
      const o = await daConta(c.token, c.conta, id, "name,daily_budget"); if (o.erro) return res.status(o.obj ? 502 : 403).json({ error: o.erro });
      if (!o.obj?.daily_budget) return res.status(409).json({ error: "O orçamento desta campanha fica nos conjuntos de anúncios (ou é vitalício). Mude no Gerenciador de Anúncios." });
      const conta = await graph(c.token, "GET", `/act_${c.conta}?fields=currency`);
      const moeda = String(conta.j?.currency || "BRL");
      const r = await graph(c.token, "POST", `/${id}`, { daily_budget: paraUnidadeMenor(valor, moeda) });
      if (!r.ok) return res.status(502).json({ error: explicarErroGestao(r.j) });
      limparCacheMeta(tenantId);
      registrar(req, tenantId, "orcamento", { id, nome: o.obj?.name, valor });
      res.json({ ok: true });
    } catch (e: any) {
      console.error("[meta-orcamento]", e?.message);
      res.status(502).json({ error: "Não foi possível falar com o Meta agora." });
    }
  });

  /**
   * Põe o utm_campaign nos anúncios de uma campanha que já roda (é com ele que o SPY liga o lead à campanha).
   * Sem "aplicar" só mostra o que mudaria. Com "aplicar", cada anúncio de link ganha um criativo novo igual ao antigo, com os
   * parâmetros, e passa a usá-lo (o status do anúncio não muda). O que não for anúncio de link fica para a pessoa fazer no Meta.
   */
  app.post("/api/marketing/meta-utm", requireUser, ...guarda, async (req: any, res: any) => {
    if (!supabaseService) return res.status(503).json({ error: "Servidor sem acesso ao banco." });
    const tenantId = await resolveRequestedTenantId(req, res); if (!tenantId) return;
    if (!(await liberar(req, res, tenantId))) return;
    const id = String(req.body?.id ?? ""), aplicar = req.body?.aplicar === true;
    if (!ID.test(id)) return res.status(400).json({ error: "Pedido inválido." });
    if (aplicar && emAndamento.has(`utm:${tenantId}`)) return res.status(429).json({ error: "Já tem uma alteração em andamento. Aguarde terminar." });
    if (aplicar) emAndamento.add(`utm:${tenantId}`);
    try {
      const c = await credenciais(res, tenantId); if (!c) return;
      const o = await daConta(c.token, c.conta, id, "name"); if (o.erro) return res.status(o.obj ? 502 : 403).json({ error: o.erro });
      const lista = await graph(c.token, "GET", `/${id}/ads?fields=id,name,creative{id,name,url_tags,object_story_spec,asset_feed_spec,object_story_id,effective_object_story_id,degrees_of_freedom_spec}&limit=100`);
      if (!lista.ok) return res.status(502).json({ error: explicarErroGestao(lista.j) });
      const anuncios = (lista.j?.data || []).map((a: any) => ({ id: String(a.id), nome: String(a.name || a.id), criativo: a.creative, situacao: situacaoDoAnuncio(a.creative, { id, nome: String(o.obj?.name ?? "") }) }));
      const conta = (s: string) => anuncios.filter((a: any) => a.situacao === s).length;
      const tags = urlTagsDaCampanha(String(o.obj?.name ?? ""));
      const exemplo = (anuncios.find((a: any) => a.situacao === "trocar")?.criativo?.url_tags ?? "").match(/(?:^|&)utm_campaign=([^&]*)/)?.[1] ?? "";
      if (!aplicar) return res.json({ ok: true, previa: true, tags, total: anuncios.length, pode: conta("pode"), trocar: conta("trocar"), exemplo, jaTem: conta("ja_tem"), manual: conta("manual") });
      let aplicados = 0; const falhas: { nome: string; motivo: string }[] = [];
      for (const a of anuncios.filter((x: any) => x.situacao === "pode" || x.situacao === "trocar")) {
        const novo = await graph(c.token, "POST", `/act_${c.conta}/adcreatives`, { name: `${String(a.criativo?.name || a.nome).slice(0, 80)} · UTM`, ...criativoParaCopia(a.criativo), url_tags: urlTagsDaCampanha(String(o.obj?.name ?? ""), a.criativo?.url_tags, a.situacao === "trocar") });
        if (!novo.ok) { falhas.push({ nome: a.nome, motivo: explicarErroGestao(novo.j) }); continue; }
        const troca = await graph(c.token, "POST", `/${a.id}`, { creative: { creative_id: String(novo.j.id) } });
        if (!troca.ok) { falhas.push({ nome: a.nome, motivo: explicarErroGestao(troca.j) }); continue; }
        aplicados++;
      }
      limparCacheMeta(tenantId);
      registrar(req, tenantId, "utm", { id, nome: o.obj?.name, aplicados, falhas: falhas.length, manual: conta("manual"), jaTem: conta("ja_tem") });
      res.json({ ok: true, tags, aplicados, falhas, manual: conta("manual"), jaTem: conta("ja_tem") });
    } catch (e: any) {
      console.error("[meta-utm]", e?.message);
      res.status(502).json({ error: "Não foi possível falar com o Meta agora." });
    } finally { if (aplicar) emAndamento.delete(`utm:${tenantId}`); }
  });

  /** Copia uma campanha (com conjuntos e anúncios). A cópia nasce pausada. */
  app.post("/api/marketing/meta-duplicar", requireUser, ...guarda, async (req: any, res: any) => {
    if (!supabaseService) return res.status(503).json({ error: "Servidor sem acesso ao banco." });
    const tenantId = await resolveRequestedTenantId(req, res); if (!tenantId) return;
    if (!(await liberar(req, res, tenantId))) return;
    const id = String(req.body?.id ?? "");
    if (!ID.test(id)) return res.status(400).json({ error: "Pedido inválido." });
    try {
      const c = await credenciais(res, tenantId); if (!c) return;
      const o = await daConta(c.token, c.conta, id, "name"); if (o.erro) return res.status(o.obj ? 502 : 403).json({ error: o.erro });
      const r = await graph(c.token, "POST", `/${id}/copies`, { deep_copy: true, status_option: "PAUSED", rename_options: { rename_suffix: " - cópia" } });
      if (!r.ok) return res.status(502).json({ error: explicarErroGestao(r.j) });
      limparCacheMeta(tenantId);
      registrar(req, tenantId, "duplicar", { id, nome: o.obj?.name, copia: r.j?.copied_campaign_id });
      res.json({ ok: true, copiaId: String(r.j?.copied_campaign_id ?? "") });
    } catch (e: any) {
      console.error("[meta-duplicar]", e?.message);
      res.status(502).json({ error: "Não foi possível falar com o Meta agora." });
    }
  });

}

// Entrada da HeroSpark. Um endereço só (/api/herospark/webhook); a senha no cabeçalho diz de quem é o aviso:
//  - de uma empresa: o comprador vira (ou atualiza) um lead no funil dela;
//  - a senha da plataforma (venda do SPY): além do lead, o pagamento confirmado de um produto mapeado libera o acesso.
// A HeroSpark não assina os envios: quem protege é a senha, e o valor mínimo por produto na venda do SPY.
import { Router } from "express";
import type { NextFunction, Response } from "express";
import type { SupabaseClient } from "@supabase/supabase-js";
import { createHash, randomBytes, timingSafeEqual } from "crypto";
import rateLimit from "express-rate-limit";
import { CABECALHO_DA_SENHA, EVENTOS_HEROSPARK, lerAviso, lerVendaHeroSpark, type AvisoHeroSpark } from "../src/lib/herospark.js";
import { formatBRLCentavos } from "../src/lib/dinheiro.js";
import { upsertLead, type Papel } from "./leadUpsert.js";
import { registrarAviso } from "./avisosPagamento.js";
import { registrarErro } from "./errorLog.js";
import { atualizarPrecoPelaVenda } from "./precoPelaVenda.js";

export const CHAVE_HEROSPARK = "integracoes_herospark";

type Meio = (req: any, res: Response, next: NextFunction) => any;
export interface VendaExterna { referencia: string; planoCode: string; ciclo: "monthly" | "yearly"; assinatura: boolean; nome: string; email: string; telefone: string; documento: string; valorCents: number }
type Deps = {
  db: SupabaseClient | null;
  requireUser: Meio; requireMaster: Meio; requireTenantAdmin: Meio; empresaSelecionada: Meio;
  publicAppUrl: string;
  /** Empresa que vende o SPY (recebe os leads das vendas do SPY). */
  empresaVendedora: string;
  venderPorFora: (v: VendaExterna) => Promise<{ status: "liberado" | "repetido" | "pendente"; erro?: string }>;
  avisarEquipe: (titulo: string, texto: string, detalhes: { label: string; value: string }[], telefone?: string) => Promise<void>;
};

const novaSenha = () => `hs_${randomBytes(24).toString("hex")}`;
const iguais = (a: string, b: string) => timingSafeEqual(createHash("sha256").update(a).digest(), createHash("sha256").update(b).digest());

const PAPEL: Record<AvisoHeroSpark["evento"], Papel> = {
  pagamento_confirmado: "ganho", pix_gerado: "proposta", boleto_gerado: "proposta", cartao_recusado: "proposta",
  carrinho_abandonado: "entrada", estorno: "entrada", assinatura_cancelada: "entrada",
};
const NOTA: Record<AvisoHeroSpark["evento"], string> = {
  pagamento_confirmado: "compra paga", pix_gerado: "gerou o Pix e ainda não pagou", boleto_gerado: "gerou o boleto e ainda não pagou",
  carrinho_abandonado: "abandonou o carrinho", cartao_recusado: "teve o cartão recusado", estorno: "ESTORNO da compra", assinatura_cancelada: "ASSINATURA CANCELADA",
};

export function createHeroSparkRouter({ db, requireUser, requireMaster, requireTenantAdmin, empresaSelecionada, publicAppUrl, empresaVendedora, venderPorFora, avisarEquipe }: Deps) {
  const router = Router();
  const endereco = `${publicAppUrl}/api/herospark/webhook`;
  const limite = rateLimit({ windowMs: 60_000, limit: 120, standardHeaders: true, legacyHeaders: false });

  /** Põe o comprador no funil. O mesmo aviso repetido não anota duas vezes. */
  async function registrarNoFunil(tenantId: string, a: AvisoHeroSpark, funilPreferido?: string) {
    const quem = a.pagamentoId || `${a.email || a.telefone}:${a.produtoId}:${new Date().toISOString().slice(0, 10)}`;
    const marca = `hs-${createHash("sha256").update(`${tenantId}|${a.evento}|${quem}`).digest("hex").slice(0, 32)}`;
    const { data: ja } = await db!.from("lead_activities").select("id").eq("id", marca).maybeSingle();
    if (ja) return { repetido: true };
    const valor = a.valorCents ? ` de ${formatBRLCentavos(a.valorCents)}` : "";
    const nota = `HeroSpark: ${NOTA[a.evento]}${a.produto ? ` — ${a.produto}` : ""}${valor}${a.forma ? ` no ${a.forma}` : ""}.`;
    const so_anota = a.evento === "estorno" || a.evento === "assinatura_cancelada";
    const { id } = await upsertLead(db!, tenantId, {
      name: a.nome || a.email || a.telefone, email: a.email, phone: a.telefone, cnpj: a.documento, source: "HeroSpark", nota, papel: PAPEL[a.evento],
      value: a.valorCents && !so_anota ? a.valorCents / 100 : undefined, priority: a.evento === "carrinho_abandonado" ? "Média" : "Alta",
      customFields: a.utm, funilPreferido, publico: so_anota, // estorno e cancelamento só anotam: não mexem na etapa
    });
    const { error } = await db!.from("lead_activities").insert({ id: marca, tenant_id: tenantId, lead_id: id, type: "Sistema", title: "Aviso da HeroSpark", description: nota, seller: "HeroSpark", date: new Date().toISOString().slice(0, 10) });
    if (error && (error as any).code !== "23505") console.error("[herospark] histórico:", error.message);
    return { repetido: false };
  }

  async function venda() {
    const { data } = await db!.from("checkout_config").select("herospark").eq("id", "main").maybeSingle();
    return lerVendaHeroSpark((data as any)?.herospark);
  }

  router.post("/webhook", limite, async (req: any, res) => {
    if (!db) return res.status(503).json({ error: "Indisponível." });
    const senha = String(req.headers[CABECALHO_DA_SENHA] || req.query?.token || "").trim();
    if (senha.length < 24 || senha.length > 100) return res.status(401).json({ error: "Senha ausente ou inválida." });
    try {
      const plataforma = await venda();
      const daPlataforma = !!plataforma.token && iguais(senha, plataforma.token);
      let empresa: any = null;
      if (!daPlataforma) {
        const { data } = await db.from("app_settings").select("tenant_id,value").eq("key", CHAVE_HEROSPARK).eq("value->>token", senha).limit(1).maybeSingle();
        empresa = data;
        if (!empresa) return res.status(401).json({ error: "Senha ausente ou inválida." });
      }
      const a = lerAviso(req.body);
      if ("erro" in a) return res.status(400).json({ error: a.erro });

      const tenantId = daPlataforma ? empresaVendedora : String(empresa.tenant_id);
      const funil = await registrarNoFunil(tenantId, a, daPlataforma ? undefined : String(empresa.value?.funilId ?? "") || undefined);
      await registrarAviso(db, { tenantId, origem: "herospark", evento: a.evento, resultado: funil.repetido ? "repetido" : "registrado no funil", detalhe: funil.repetido ? "O mesmo aviso já tinha chegado antes." : `${NOTA[a.evento]}${a.produto ? ` — ${a.produto}` : ""}`, email: a.email, telefone: a.telefone });
      if (!daPlataforma) {
        if (a.evento === "pagamento_confirmado") await atualizarPrecoPelaVenda(db, tenantId, a);
        await db.from("app_settings").update({ value: { ...empresa.value, ultimo: { evento: a.evento, em: new Date().toISOString() } } }).eq("tenant_id", tenantId).eq("key", CHAVE_HEROSPARK);
        return res.json({ ok: true, ...funil });
      }

      const mapa = plataforma.ativo ? plataforma.produtos.find((p) => p.produto === a.produtoId) : undefined;
      if (!mapa) return res.json({ ok: true, ...funil, acesso: "sem produto mapeado" });
      const quem = [{ label: "Cliente", value: a.nome }, { label: "E-mail", value: a.email }, { label: "Produto", value: a.produto || a.produtoId }, { label: "Valor", value: formatBRLCentavos(a.valorCents) }, { label: "Pagamento HeroSpark", value: a.pagamentoId }];
      if (a.evento === "estorno" || a.evento === "assinatura_cancelada") {
        if (!funil.repetido) await avisarEquipe(`HeroSpark: ${NOTA[a.evento].toLowerCase()} (${a.nome || a.email})`, "O acesso não é bloqueado sozinho: confira e ajuste a empresa no painel.", quem, a.telefone);
        return res.json({ ok: true, ...funil });
      }
      if (a.evento !== "pagamento_confirmado") return res.json({ ok: true, ...funil });
      if (!a.pagamentoId || !a.email || !a.nome || a.valorCents <= 0 || a.valorCents < mapa.minimoCents) {
        await avisarEquipe(`HeroSpark: venda para conferir (${a.nome || a.email})`,
          a.valorCents < mapa.minimoCents ? `O valor pago é menor que o mínimo de ${formatBRLCentavos(mapa.minimoCents)} definido para o produto. O acesso não foi liberado.` : "Faltam dados no aviso (código do pagamento, nome, e-mail ou valor). O acesso não foi liberado.", quem, a.telefone);
        return res.json({ ok: true, acesso: "pendente" });
      }
      const r = await venderPorFora({ referencia: a.pagamentoId, planoCode: mapa.plano, ciclo: mapa.ciclo, assinatura: a.assinatura, nome: a.nome, email: a.email, telefone: a.telefone, documento: a.documento, valorCents: a.valorCents });
      res.json({ ok: true, acesso: r.status });
    } catch (e: any) {
      console.error("[herospark] aviso:", e?.message);
      void registrarErro(db, { origem: "servidor", mensagem: `[herospark] aviso: ${e?.message || e}`, stack: e?.stack, url: "POST /api/herospark/webhook" });
      res.status(500).json({ error: "Erro ao processar o aviso." });
    }
  });

  // ── Empresa: o próprio webhook ────────────────────────────────────────────
  const daEmpresa = [requireUser, requireTenantAdmin, empresaSelecionada];
  const ler = async (tenantId: string) => (await db!.from("app_settings").select("value").eq("tenant_id", tenantId).eq("key", CHAVE_HEROSPARK).maybeSingle()).data?.value as any;
  const tela = (v: any) => ({ endereco, cabecalho: CABECALHO_DA_SENHA, token: v?.token ?? "", ultimo: v?.ultimo ?? null });

  router.get("/empresa", ...daEmpresa, async (req: any, res) => {
    if (!db) return res.status(503).json({ error: "Indisponível." });
    res.json(tela(await ler(req.tenantId)));
  });
  /** Liga a integração ou troca a senha (a antiga para de valer na hora). */
  router.post("/empresa/senha", ...daEmpresa, async (req: any, res) => {
    if (!db) return res.status(503).json({ error: "Indisponível." });
    const value = { ...(await ler(req.tenantId)), token: novaSenha() };
    const { error } = await db.from("app_settings").upsert({ tenant_id: req.tenantId, key: CHAVE_HEROSPARK, value }, { onConflict: "tenant_id,key" });
    if (error) return res.status(400).json({ error: "Não foi possível gerar a senha." });
    res.json(tela(value));
  });
  router.delete("/empresa", ...daEmpresa, async (req: any, res) => {
    if (!db) return res.status(503).json({ error: "Indisponível." });
    const { error } = await db.from("app_settings").delete().eq("tenant_id", req.tenantId).eq("key", CHAVE_HEROSPARK);
    if (error) return res.status(400).json({ error: "Não foi possível desligar." });
    res.json(tela(null));
  });

  // ── Plataforma: venda do SPY (super admin) ────────────────────────────────
  const telaDaVenda = async (v: Awaited<ReturnType<typeof venda>>) => {
    const { data } = await db!.from("subscription_plans").select("code,name,price_cents").eq("active", true).order("sort_order");
    return { ...v, endereco, cabecalho: CABECALHO_DA_SENHA, planos: data || [], eventos: EVENTOS_HEROSPARK.length };
  };
  router.get("/admin", requireUser, requireMaster, async (_req, res) => {
    if (!db) return res.status(503).json({ error: "Service role não configurada." });
    res.json(await telaDaVenda(await venda()));
  });
  router.put("/admin", requireUser, requireMaster, async (req, res) => {
    if (!db) return res.status(503).json({ error: "Service role não configurada." });
    const atual = await venda();
    const b = req.body || {};
    const novo = lerVendaHeroSpark({ ativo: b.ativo ?? atual.ativo, produtos: b.produtos ?? atual.produtos, token: b.novaSenha || !atual.token ? novaSenha() : atual.token });
    const { error } = await db.from("checkout_config").upsert({ id: "main", herospark: novo, updated_at: new Date().toISOString() }, { onConflict: "id" });
    if (error) { console.error("[herospark] salvar:", error.message); return res.status(400).json({ error: "Erro ao salvar." }); }
    res.json(await telaDaVenda(novo));
  });

  return router;
}

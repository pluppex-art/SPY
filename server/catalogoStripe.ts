// Catálogo do Stripe = espelho dos planos do SPY.
// Cada plano da vitrine tem dois produtos com id fixo: "spy-plano-<código>" (mensalidade) e "spy-implantacao-<código>" (pago uma vez).
// O preço no Stripe nunca muda de valor (o Stripe não deixa): quando o valor muda no SPY, nasce um preço novo, vira o padrão
// e o antigo é arquivado. Assinaturas que já existem não são mexidas: cada uma guarda o valor com que foi criada.
import type Stripe from "stripe";
import type { SupabaseClient } from "@supabase/supabase-js";

export type PlanoDoCatalogo = {
  code: string;
  name: string;
  price_cents: number;
  setup_price_cents?: number | null;
  billing_interval?: string | null;
  show_on_site?: boolean | null;
  active?: boolean | null;
};

export type ResultadoDaSincronia = { ok: boolean; acoes: string[]; erro?: string };

const CODIGO_SEGURO = /^[a-z0-9-]{1,40}$/i;
export const idMensalidade = (codigo: string) => `spy-plano-${codigo.toLowerCase()}`;
export const idImplantacao = (codigo: string) => `spy-implantacao-${codigo.toLowerCase()}`;

const naoExiste = (e: any) => e?.statusCode === 404 || e?.code === "resource_missing";

/** Garante produto + preço padrão no valor pedido. Devolve o que foi feito, em frases curtas. */
async function garantirProduto(
  stripe: Stripe,
  o: { id: string; nome: string; descricao: string; ativo: boolean; centavos: number; intervalo?: "month" | "year"; metadata: Record<string, string> },
): Promise<string[]> {
  const acoes: string[] = [];
  const metadata = { ...o.metadata, origem: "spy" };

  let produto: Stripe.Product | null = null;
  try { produto = await stripe.products.retrieve(o.id); } catch (e) { if (!naoExiste(e)) throw e; }
  if (!produto) {
    produto = await stripe.products.create({ id: o.id, name: o.nome, description: o.descricao, active: o.ativo, metadata });
    acoes.push(`produto ${o.id} criado`);
  } else if (produto.name !== o.nome || (produto.description || "") !== o.descricao || produto.active !== o.ativo) {
    produto = await stripe.products.update(o.id, { name: o.nome, description: o.descricao, active: o.ativo, metadata });
    acoes.push(`produto ${o.id} atualizado`);
  }

  const lista = await stripe.prices.list({ product: o.id, limit: 100 });
  const combina = (p: Stripe.Price) =>
    p.currency === "brl" && p.unit_amount === o.centavos && (o.intervalo ? p.recurring?.interval === o.intervalo && (p.recurring?.interval_count ?? 1) === 1 : !p.recurring);
  let alvo = lista.data.find((p) => combina(p) && p.active) || lista.data.find(combina);
  if (!alvo) {
    alvo = await stripe.prices.create({
      product: o.id, currency: "brl", unit_amount: o.centavos,
      ...(o.intervalo ? { recurring: { interval: o.intervalo } } : {}), metadata,
    });
    acoes.push(`preço de ${(o.centavos / 100).toFixed(2)} criado em ${o.id}`);
  } else if (!alvo.active) {
    alvo = await stripe.prices.update(alvo.id, { active: true });
    acoes.push(`preço antigo de ${(o.centavos / 100).toFixed(2)} reativado em ${o.id}`);
  }

  const padrao = typeof produto.default_price === "string" ? produto.default_price : produto.default_price?.id;
  if (padrao !== alvo.id) {
    await stripe.products.update(o.id, { default_price: alvo.id });
    acoes.push(`preço padrão de ${o.id} trocado`);
  }
  // Os outros preços ativos saem de circulação (só depois de deixar de ser o padrão).
  for (const p of lista.data) {
    if (p.active && p.id !== alvo.id) {
      await stripe.prices.update(p.id, { active: false });
      acoes.push(`preço antigo ${(((p.unit_amount ?? 0)) / 100).toFixed(2)} arquivado em ${o.id}`);
    }
  }
  return acoes;
}

/** Deixa o Stripe igual ao plano. Só planos da vitrine entram (planos sob medida de uma empresa ficam de fora). Nunca lança. */
export async function sincronizarPlanoNoStripe(stripe: Stripe, plano: PlanoDoCatalogo): Promise<ResultadoDaSincronia> {
  try {
    const codigo = String(plano.code || "");
    if (!CODIGO_SEGURO.test(codigo)) return { ok: true, acoes: ["código de plano fora do padrão: não sincroniza"] };
    if (plano.show_on_site !== true) return { ok: true, acoes: ["plano fora da vitrine: não sincroniza"] };
    const ativo = plano.active !== false;
    const mensal = Math.round(Number(plano.price_cents) || 0);
    const impl = Math.round(Number(plano.setup_price_cents) || 0);
    const intervalo = plano.billing_interval === "yearly" ? "year" : "month";
    const nome = String(plano.name || codigo).trim().slice(0, 80);
    const acoes: string[] = [];
    if (mensal >= 50) {
      acoes.push(...await garantirProduto(stripe, {
        id: idMensalidade(codigo), nome: `SPY · Plano ${nome}`, descricao: `Mensalidade do SPY · Inteligência Comercial para ${nome}`,
        ativo, centavos: mensal, intervalo, metadata: { plan_code: codigo.toLowerCase(), tipo: "mensalidade" },
      }));
    }
    if (impl >= 50) {
      acoes.push(...await garantirProduto(stripe, {
        id: idImplantacao(codigo), nome: `SPY · Implantação ${nome}`, descricao: `Implantação do SPY · Inteligência Comercial (pagamento único) para ${nome}`,
        ativo, centavos: impl, metadata: { plan_code: codigo.toLowerCase(), tipo: "implantacao" },
      }));
    }
    return { ok: true, acoes };
  } catch (e: any) {
    return { ok: false, acoes: [], erro: String(e?.message || e).slice(0, 200) };
  }
}

export type AdicionalDoCatalogo = { sku: string; name: string; description?: string | null; price_cents: number; implementation_cents?: number | null; active?: boolean | null };
const SKU_SEGURO = /^[a-z0-9-]{1,50}$/i;
export const idAdicional = (sku: string) => sku.toLowerCase();
export const idImplantacaoDoAdicional = (sku: string) => `spy-implantacao-${sku.toLowerCase().replace(/^spy-/, "")}`;

/** Adicionais e módulos (SKU "SPY-ADD-…" / "SPY-MOD-…"): mesmo espelho dos planos, com mensalidade e implantação. */
export async function sincronizarAdicionalNoStripe(stripe: Stripe, item: AdicionalDoCatalogo): Promise<ResultadoDaSincronia> {
  try {
    const sku = String(item.sku || "");
    if (!SKU_SEGURO.test(sku)) return { ok: true, acoes: ["SKU fora do padrão: não sincroniza"] };
    const ativo = item.active !== false;
    const mensal = Math.round(Number(item.price_cents) || 0);
    const impl = Math.round(Number(item.implementation_cents) || 0);
    const nome = String(item.name || sku).replace(/^(S\.P\.Y\.|SPY) \| /, "").trim().slice(0, 80);
    const descricao = String(item.description || "").trim().slice(0, 400);
    const acoes: string[] = [];
    if (mensal >= 50) {
      acoes.push(...await garantirProduto(stripe, {
        id: idAdicional(sku), nome: `SPY · ${nome}`, descricao: descricao || `${nome} · mensalidade do SPY`,
        ativo, centavos: mensal, intervalo: "month", metadata: { sku: sku.toUpperCase(), tipo: "adicional_mensalidade" },
      }));
    }
    if (impl >= 50) {
      acoes.push(...await garantirProduto(stripe, {
        id: idImplantacaoDoAdicional(sku), nome: `SPY · Implantação · ${nome}`, descricao: `Implantação de ${nome} (pagamento único)`,
        ativo, centavos: impl, metadata: { sku: sku.toUpperCase(), tipo: "adicional_implantacao" },
      }));
    }
    return { ok: true, acoes };
  } catch (e: any) {
    return { ok: false, acoes: [], erro: String(e?.message || e).slice(0, 200) };
  }
}

/** Lê o plano salvo e sincroniza. Pensado para rodar logo depois de salvar: falha do Stripe não pode derrubar o salvamento. */
export async function sincronizarPlanoPorId(db: SupabaseClient, stripe: Stripe | null, planoId: string): Promise<ResultadoDaSincronia> {
  if (!stripe) return { ok: true, acoes: ["Stripe desligado neste ambiente"] };
  const { data } = await db.from("subscription_plans")
    .select("code,name,price_cents,setup_price_cents,billing_interval,show_on_site,active").eq("id", planoId).maybeSingle();
  if (!data) return { ok: false, acoes: [], erro: "plano não encontrado" };
  const r = await sincronizarPlanoNoStripe(stripe, data as PlanoDoCatalogo);
  if (!r.ok) console.warn("[catalogo-stripe] não sincronizou:", r.erro);
  else if (r.acoes.length) console.log("[catalogo-stripe]", (data as any).code, r.acoes.join("; "));
  return r;
}

/** Sincroniza todos os planos da vitrine (botão do master e primeira carga). */
export async function sincronizarTodosOsPlanos(db: SupabaseClient, stripe: Stripe | null): Promise<{ planos: Record<string, ResultadoDaSincronia> }> {
  const planos: Record<string, ResultadoDaSincronia> = {};
  if (!stripe) return { planos };
  const { data } = await db.from("subscription_plans")
    .select("code,name,price_cents,setup_price_cents,billing_interval,show_on_site,active").eq("show_on_site", true);
  for (const p of (data || []) as PlanoDoCatalogo[]) planos[p.code] = await sincronizarPlanoNoStripe(stripe, p);
  return { planos };
}

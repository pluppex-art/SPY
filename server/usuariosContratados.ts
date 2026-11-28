/**
 * Quantas pessoas o cliente CONTRATOU para usar o sistema, para o chatbot não perguntar: primeiro o checkout
 * (limite do plano mais usuários extras comprados) e, na venda feita pela equipe, a proposta do negócio ganho
 * (cada produto de plano diz quantos usuários inclui). Sem nada disso, devolve null e o bot pergunta.
 */
import { phoneKey } from "../src/lib/funnelIds.js";
import { WON_LEAD_STATUSES } from "../src/lib/leadStatus.js";

type Db = any;
/** Itens vendidos à parte que somam usuários (mesma regra do limite no banco, spy_plan_limit). */
const EXTRAS = new Set(["SPY-ADD-USUARIO", "SPY-ADD-AURORA"]);
const inteiro = (v: unknown): number => { const n = Math.floor(Number(v)); return Number.isFinite(n) && n > 0 ? n : 0; };

export interface PedidoComPlano { plan_id?: string | null; itens?: unknown; tenant_id?: string | null; fulfilled_at?: string | null }

export async function usuariosDoCheckout(db: Db, pedido: PedidoComPlano | null | undefined): Promise<number | null> {
  if (!pedido) return null;
  try {
    // Compra concluída: o limite em vigor na empresa já soma o que foi comprado depois.
    if (pedido.tenant_id && pedido.fulfilled_at) {
      const { data } = await db.rpc("spy_plan_limit", { p_tenant: pedido.tenant_id, p_key: "users" });
      if (inteiro(data)) return inteiro(data);
    }
    if (!pedido.plan_id) return null;
    const { data: plano } = await db.from("subscription_plans").select("limits").eq("id", pedido.plan_id).maybeSingle();
    const doPlano = inteiro(plano?.limits?.users);
    if (!doPlano) return null;
    const extras = (Array.isArray(pedido.itens) ? pedido.itens : []).filter((i: any) => EXTRAS.has(i?.sku)).reduce((s: number, i: any) => s + inteiro(i.qtd), 0);
    return doPlano + extras;
  } catch { return null; }
}

export async function usuariosDoNegocioGanho(db: Db, tenantId: string, phone: string, leadId?: string | null): Promise<number | null> {
  try {
    let leads: string[] = leadId ? [leadId] : [];
    if (!leads.length) {
      const key = phoneKey(phone);
      if (key.length < 8) return null;
      const { data } = await db.from("leads").select("id, phone, phone_digits").eq("tenant_id", tenantId).in("status", [...WON_LEAD_STATUSES]).ilike("phone_digits", `%${key.slice(-8)}`).limit(20);
      leads = (data || []).filter((l: any) => phoneKey(l.phone_digits || l.phone) === key).map((l: any) => l.id);
    }
    if (!leads.length) return null;
    const { data: propostas } = await db.from("proposals").select("id, status, created_at").eq("tenant_id", tenantId).in("lead_id", leads).order("created_at", { ascending: false }).limit(20);
    const proposta = (propostas || []).find((p: any) => p.status === "Aceita") ?? (propostas || [])[0];
    if (!proposta) return null;
    const { data: itens } = await db.from("proposal_items").select("product_id, quantidade").eq("proposal_id", proposta.id);
    const ids = [...new Set((itens || []).map((i: any) => i.product_id).filter(Boolean))];
    if (!ids.length) return null;
    const { data: produtos } = await db.from("products").select("id, sku, type_attributes").eq("tenant_id", tenantId).in("id", ids);
    const porId = new Map((produtos || []).map((p: any) => [p.id, p]));
    let doPlano = 0, extras = 0;
    for (const i of itens || []) {
      const p: any = porId.get(i.product_id);
      const quantidade = inteiro(i.quantidade) || 1;
      if (EXTRAS.has(p?.sku)) extras += quantidade;
      else doPlano += inteiro(p?.type_attributes?.usuarios) * quantidade;
    }
    return doPlano ? doPlano + extras : null; // só adicional, sem plano na proposta, não diz o total
  } catch { return null; }
}

export async function usuariosContratados(db: Db, a: { tenantId: string; phone: string; pedido?: PedidoComPlano | null; leadId?: string | null }): Promise<number | null> {
  return (await usuariosDoCheckout(db, a.pedido)) ?? (await usuariosDoNegocioGanho(db, a.tenantId, a.phone, a.leadId));
}

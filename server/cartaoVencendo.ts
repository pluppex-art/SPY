// Aviso de cartão vencendo: a mensalidade no cartão (Stripe) falharia sozinha no mês em que o cartão vence.
// Roda uma vez por dia (junto dos avisos de vencimento) e manda UM e-mail por cartão e por validade ao administrador da empresa.
// A bandeira, o final e a validade vêm do Stripe na hora (o SPY não guarda dados do cartão).
import type Stripe from "stripe";
import { notificationEmail } from "./emailTemplates.js";

const DIA = 86_400_000;
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const BANDEIRAS: Record<string, string> = { visa: "Visa", mastercard: "Mastercard", amex: "American Express", elo: "Elo", hipercard: "Hipercard", diners: "Diners", discover: "Discover", jcb: "JCB", unionpay: "UnionPay" };

export interface DepsCartaoVencendo {
  db: any;
  stripe: Stripe;
  enviar: (mail: { to: string; subject: string; html?: string; text?: string }) => Promise<unknown>;
  appUrl: string;
  /** Quantos dias antes do fim do mês de validade o aviso começa (padrão 30). */
  antecedenciaDias?: number;
  agora?: () => number;
}

/** Último instante em que o cartão ainda vale: fim do mês de validade (horário de Brasília aproximado em UTC-3). */
export const fimDaValidade = (mes: number, ano: number) => Date.UTC(ano, mes, 1, 3, 0, 0) - 1;

export async function avisarCartoesVencendo(d: DepsCartaoVencendo) {
  const agora = (d.agora ?? Date.now)();
  const janela = (d.antecedenciaDias ?? 30) * DIA;
  const r = { verificados: 0, enviados: 0, jaAvisados: 0, semDestinatario: 0, falhas: 0, parcial: false };
  const { data: subs, error } = await d.db.from("tenant_subscriptions").select("tenant_id,gateway_subscription_id,status,plan:subscription_plans(name)")
    .eq("gateway", "stripe").in("status", ["active", "past_due", "trial"]).order("tenant_id").limit(1000);
  if (error) throw new Error(error.message);
  const inicio = Date.now();
  for (const s of ((subs as any[]) || []).filter((x) => x.gateway_subscription_id)) {
    if (Date.now() - inicio > 40_000) { r.parcial = true; break; }
    try {
      const a: any = await d.stripe.subscriptions.retrieve(String(s.gateway_subscription_id), { expand: ["default_payment_method"] });
      const pm = a?.default_payment_method;
      const cartao = pm && typeof pm === "object" ? pm.card : null;
      if (!cartao?.exp_month || !cartao?.exp_year) continue;
      r.verificados++;
      const fim = fimDaValidade(Number(cartao.exp_month), Number(cartao.exp_year));
      if (fim - agora > janela) continue; // ainda longe
      if (agora - fim > 10 * DIA) continue; // venceu há muito tempo: a cobrança recusada já avisa
      const validade = `${String(cartao.exp_month).padStart(2, "0")}/${cartao.exp_year}`;
      const ref = `cartao_vencendo:${pm.id}:${validade}`;
      const { data: ja } = await d.db.from("billing_events").select("id").eq("tenant_id", s.tenant_id).eq("gateway_ref", ref).maybeSingle();
      if (ja) { r.jaAvisados++; continue; }
      const { data: admins } = await d.db.from("users").select("name,email,created_at").eq("tenant_id", s.tenant_id).eq("is_tenant_admin", true).eq("active", true).order("created_at").limit(5);
      const adm: any = ((admins as any[]) || []).find((u) => EMAIL.test(String(u.email || "")));
      if (!adm) { r.semDestinatario++; continue; }
      const vencido = fim < agora;
      const marca = BANDEIRAS[String(cartao.brand || "").toLowerCase()] || "Cartão";
      const plano = Array.isArray(s.plan) ? s.plan[0]?.name : s.plan?.name;
      const mail = notificationEmail({
        kind: "warning", title: vencido ? "O cartão da sua mensalidade do SPY venceu" : "O cartão da sua mensalidade do SPY vence em breve",
        description: `${vencido ? "O cartão" : "O cartão"} ${marca} com final ${cartao.last4} ${vencido ? "venceu em" : "vence em"} ${validade}. Para a mensalidade${plano ? ` (${plano})` : ""} não ser recusada, troque o cartão por um válido. Leva menos de um minuto.`,
        details: [{ label: "Cartão", value: `${marca} •••• ${cartao.last4}` }, { label: "Validade", value: validade }],
        primaryButton: { label: "Trocar cartão", url: `${d.appUrl.replace(/\/+$/, "")}/app/modulos` }, name: String(adm.name || ""),
      });
      // Reserva antes de enviar (não duplica com duas execuções juntas); se o envio falhar, libera para a próxima rodada.
      const { error: e1 } = await d.db.from("billing_events").insert({ tenant_id: s.tenant_id, type: "gateway_webhook", gateway_ref: ref, payload: { action: "aviso_cartao_vencendo", validade } });
      if (e1) { r.falhas++; continue; }
      try { await d.enviar({ to: adm.email, ...mail }); r.enviados++; }
      catch (e: any) {
        r.falhas++; console.error("[cartaoVencendo] e-mail:", e?.message);
        await d.db.from("billing_events").delete().eq("tenant_id", s.tenant_id).eq("gateway_ref", ref);
      }
    } catch (e: any) { r.falhas++; console.error("[cartaoVencendo] assinatura:", e?.message); }
  }
  return r;
}

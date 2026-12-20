import { test } from "node:test";
import assert from "node:assert/strict";
import { avisarCartoesVencendo, fimDaValidade } from "../../server/cartaoVencendo.js";
import { banco } from "./bancoDeMentira.js";

const AGORA = Date.UTC(2026, 11, 20, 15, 0, 0); // 20/12/2026
function cenario() {
  return {
    tenant_subscriptions: [
      { tenant_id: "a", gateway: "stripe", gateway_subscription_id: "sub_a", status: "active", plan: { name: "5 usuários" } },
      { tenant_id: "b", gateway: "stripe", gateway_subscription_id: "sub_b", status: "active", plan: { name: "1 usuário" } },
      { tenant_id: "c", gateway: "stripe", gateway_subscription_id: "sub_c", status: "active", plan: { name: "3 usuários" } },
      { tenant_id: "d", gateway: "manual", gateway_subscription_id: null, status: "active", plan: { name: "x" } },
    ],
    users: [
      { tenant_id: "a", name: "Ana", email: "ana@exemplo.com", is_tenant_admin: true, active: true, created_at: "2026-01-01" },
      { tenant_id: "b", name: "Beto", email: "beto@exemplo.com", is_tenant_admin: true, active: true, created_at: "2026-01-01" },
      { tenant_id: "c", name: "Caio", email: "invalido", is_tenant_admin: true, active: true, created_at: "2026-01-01" },
    ],
    billing_events: [],
  } as Record<string, any[]>;
}
const cartoes: Record<string, any> = {
  sub_a: { id: "pm_a", card: { brand: "visa", last4: "4242", exp_month: 12, exp_year: 2026 } }, // vence neste mês
  sub_b: { id: "pm_b", card: { brand: "mastercard", last4: "1111", exp_month: 12, exp_year: 2030 } }, // longe
  sub_c: { id: "pm_c", card: { brand: "elo", last4: "9999", exp_month: 12, exp_year: 2026 } }, // perto, mas sem e-mail válido
};
const stripe: any = { subscriptions: { retrieve: async (id: string) => ({ id, default_payment_method: cartoes[id] }) } };

test("cartão vencendo: avisa só quem vence na janela, uma vez por cartão e validade", async () => {
  const t = cenario(); const enviados: any[] = [];
  const dep = { db: banco(t), stripe, appUrl: "https://www.spycrm.com.br", agora: () => AGORA, enviar: async (m: any) => { enviados.push(m); } };
  const r = await avisarCartoesVencendo(dep);
  assert.deepEqual([r.verificados, r.enviados, r.semDestinatario, r.falhas], [3, 1, 1, 0]);
  assert.equal(enviados[0].to, "ana@exemplo.com");
  assert.match(String(enviados[0].html), /Visa/);
  assert.match(String(enviados[0].html), /4242/);
  assert.match(String(enviados[0].html), /12\/2026/);
  assert.match(String(enviados[0].html), /Trocar cartão/);
  assert.equal(JSON.stringify(t.billing_events).includes("4242"), false); // nada do cartão fica gravado
  // no dia seguinte não repete; com cartão novo (outra validade) avisaria de novo
  const r2 = await avisarCartoesVencendo({ ...dep, agora: () => AGORA + 86_400_000 });
  assert.deepEqual([r2.enviados, r2.jaAvisados], [0, 1]);
});

test("cartão vencendo: e-mail que falha libera para a próxima rodada; cartão vencido há muito tempo não avisa", async () => {
  const t = cenario(); let cair = true; const enviados: any[] = [];
  const dep = { db: banco(t), stripe, appUrl: "https://www.spycrm.com.br", agora: () => AGORA, enviar: async (m: any) => { if (cair) throw new Error("smtp fora"); enviados.push(m); } };
  const r = await avisarCartoesVencendo(dep);
  assert.equal(r.falhas, 1);
  assert.equal(t.billing_events.length, 0);
  cair = false;
  assert.equal((await avisarCartoesVencendo(dep)).enviados, 1);
  // venceu há 40 dias: a cobrança recusada já avisa, não manda este
  const velho = await avisarCartoesVencendo({ ...dep, agora: () => fimDaValidade(12, 2026) + 40 * 86_400_000 });
  assert.equal(velho.enviados, 0);
});

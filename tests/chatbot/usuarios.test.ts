import { test } from "node:test";
import assert from "node:assert/strict";
import { usuariosContratados, usuariosDoCheckout, usuariosDoNegocioGanho } from "../../server/usuariosContratados.js";
import { buildContextVars } from "../../server/chatbotSave.js";

const SPY = "27ef95ee-84dd-499e-9f25-cd9baecb5fe4";

function banco(t: Record<string, any[]>, rpc?: number) {
  const from = (nome: string) => {
    const f: ((r: any) => boolean)[] = [];
    const linhas = () => (t[nome] ?? []).filter((r) => f.every((x) => x(r)));
    const q: any = {
      select: () => q, order: () => q, limit: () => q,
      eq: (k: string, v: any) => { f.push((r) => r[k] === v); return q; }, in: (k: string, v: any[]) => { f.push((r) => v.includes(r[k])); return q; },
      ilike: (k: string, v: string) => { f.push((r) => String(r[k] ?? "").endsWith(v.replace(/%/g, ""))); return q; },
      maybeSingle: async () => ({ data: linhas()[0] ?? null, error: null }), then: (ok: any) => Promise.resolve({ data: linhas(), error: null }).then(ok),
    };
    return q;
  };
  return { from, rpc: async () => ({ data: rpc ?? null, error: null }) };
}

const planos = { subscription_plans: [{ id: "p3", limits: { users: 3 } }] };

test("checkout: limite do plano mais os usuários extras; compra concluída usa o limite em vigor", async () => {
  const itens = [{ sku: "SPY-ADD-USUARIO", qtd: 2 }, { sku: "SPY-ADD-AURORA", qtd: 1 }, { sku: "SPY-ADD-RADAR", qtd: 5 }];
  assert.equal(await usuariosDoCheckout(banco(planos), { plan_id: "p3", itens }), 6);
  assert.equal(await usuariosDoCheckout(banco(planos), { plan_id: "p3", itens: [] }), 3);
  assert.equal(await usuariosDoCheckout(banco(planos, 8), { plan_id: "p3", tenant_id: "T", fulfilled_at: "x" }), 8);
  assert.equal(await usuariosDoCheckout(banco({}), { plan_id: "nao" }), null);
  assert.equal(await usuariosDoCheckout(banco({}), null), null);
});

const venda = (itens: any[]) => ({
  leads: [{ id: "l1", tenant_id: SPY, status: "Fechado", phone_digits: "5563999998888" }, { id: "l2", tenant_id: SPY, status: "Novo", phone_digits: "5563999998888" }],
  proposals: [{ id: "pr1", tenant_id: SPY, lead_id: "l1", status: "Aceita", created_at: "1" }],
  proposal_items: itens.map((i) => ({ proposal_id: "pr1", ...i })),
  products: [{ id: "plano5", tenant_id: SPY, sku: "SPY-PLANO-5", type_attributes: { usuarios: "5" } }, { id: "extra", tenant_id: SPY, sku: "SPY-ADD-USUARIO", type_attributes: {} }, { id: "impl", tenant_id: SPY, sku: "IMPL", type_attributes: {} }],
});

test("negócio ganho: usuários do produto de plano mais os adicionais; implantação não conta", async () => {
  const db = banco(venda([{ product_id: "plano5", quantidade: 1 }, { product_id: "extra", quantidade: 2 }, { product_id: "impl", quantidade: 1 }]));
  assert.equal(await usuariosDoNegocioGanho(db, SPY, "(63) 99999-8888"), 7);
  assert.equal(await usuariosDoNegocioGanho(db, SPY, "(11) 90000-0000"), null);
  assert.equal(await usuariosDoNegocioGanho(banco(venda([{ product_id: "extra", quantidade: 2 }])), SPY, "63999998888"), null);
  assert.equal(await usuariosContratados(db, { tenantId: SPY, phone: "63999998888", pedido: null }), 7);
});

test("o chatbot recebe a quantidade contratada; cliente do chatbot de outra empresa não recebe", async () => {
  const tabelas = { ...venda([{ product_id: "plano5", quantidade: 1 }]), implementations: [], clientes: [], cliente_contatos: [], checkout_orders: [] };
  const vars = await buildContextVars(banco(tabelas), SPY, "Bot", "5563999998888");
  assert.equal(vars.qtd_usuarios, "5");
  assert.match(vars.aviso_usuarios, /são 5 usuários/);
  assert.equal((await buildContextVars(banco(tabelas), "outra", "Bot", "5563999998888")).qtd_usuarios, undefined);
});

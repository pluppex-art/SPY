import { test } from "node:test";
import assert from "node:assert/strict";
import { sincronizarPlanoNoStripe, type PlanoDoCatalogo } from "../../server/catalogoStripe.js";

/** Stripe de mentira, só com o que o catálogo usa: produtos e preços na memória. */
function stripeDeMentira() {
  const produtos = new Map<string, any>();
  const precos: any[] = [];
  let n = 0;
  const falta = () => Object.assign(new Error("No such product"), { statusCode: 404, code: "resource_missing" });
  const stripe: any = {
    products: {
      retrieve: async (id: string) => { const p = produtos.get(id); if (!p) throw falta(); return p; },
      create: async (d: any) => { const p = { default_price: null, ...d }; produtos.set(d.id, p); return p; },
      update: async (id: string, d: any) => { const p = { ...produtos.get(id), ...d }; produtos.set(id, p); return p; },
    },
    prices: {
      list: async ({ product }: any) => ({ data: precos.filter((p) => p.product === product) }),
      create: async (d: any) => { const p = { id: `price_${++n}`, active: true, ...d }; precos.push(p); return p; },
      update: async (id: string, d: any) => { const p = precos.find((x) => x.id === id); Object.assign(p, d); return p; },
    },
  };
  return { stripe, produtos, precos };
}

const plano = (o: Partial<PlanoDoCatalogo> = {}): PlanoDoCatalogo => ({
  code: "start", name: "3 usuários", price_cents: 59100, setup_price_cents: 300000, billing_interval: "monthly", show_on_site: true, active: true, ...o,
});
const ativos = (precos: any[], produto: string) => precos.filter((p) => p.product === produto && p.active);

test("catálogo: cria mensalidade e implantação do zero e deixa o preço padrão", async () => {
  const { stripe, produtos, precos } = stripeDeMentira();
  const r = await sincronizarPlanoNoStripe(stripe, plano());
  assert.equal(r.ok, true);
  const mensal = ativos(precos, "spy-plano-start"), impl = ativos(precos, "spy-implantacao-start");
  assert.deepEqual([mensal.length, mensal[0].unit_amount, mensal[0].recurring.interval], [1, 59100, "month"]);
  assert.deepEqual([impl.length, impl[0].unit_amount, impl[0].recurring], [1, 300000, undefined]);
  assert.equal(produtos.get("spy-plano-start").default_price, mensal[0].id);
  assert.equal(produtos.get("spy-implantacao-start").default_price, impl[0].id);
});

test("catálogo: rodar de novo sem mudança não cria nada", async () => {
  const { stripe, precos } = stripeDeMentira();
  await sincronizarPlanoNoStripe(stripe, plano());
  const antes = precos.length;
  const r = await sincronizarPlanoNoStripe(stripe, plano());
  assert.deepEqual([precos.length, r.acoes.length], [antes, 0]);
});

test("catálogo: mudar o valor cria preço novo, vira o padrão e arquiva o antigo", async () => {
  const { stripe, produtos, precos } = stripeDeMentira();
  await sincronizarPlanoNoStripe(stripe, plano());
  const velho = ativos(precos, "spy-plano-start")[0];
  await sincronizarPlanoNoStripe(stripe, plano({ price_cents: 64900 }));
  const ativo = ativos(precos, "spy-plano-start");
  assert.deepEqual([ativo.length, ativo[0].unit_amount], [1, 64900]);
  assert.equal(produtos.get("spy-plano-start").default_price, ativo[0].id);
  assert.equal(precos.find((p) => p.id === velho.id).active, false);
});

test("catálogo: voltar ao valor antigo reativa o preço em vez de duplicar", async () => {
  const { stripe, precos } = stripeDeMentira();
  await sincronizarPlanoNoStripe(stripe, plano());
  await sincronizarPlanoNoStripe(stripe, plano({ price_cents: 64900 }));
  const total = precos.length;
  await sincronizarPlanoNoStripe(stripe, plano({ price_cents: 59100 }));
  assert.equal(precos.length, total);
  assert.deepEqual(ativos(precos, "spy-plano-start").map((p) => p.unit_amount), [59100]);
});

test("catálogo: mudar só a implantação não mexe na mensalidade", async () => {
  const { stripe, precos } = stripeDeMentira();
  await sincronizarPlanoNoStripe(stripe, plano());
  const mensal = ativos(precos, "spy-plano-start")[0].id;
  await sincronizarPlanoNoStripe(stripe, plano({ setup_price_cents: 450000 }));
  assert.equal(ativos(precos, "spy-plano-start")[0].id, mensal);
  assert.deepEqual(ativos(precos, "spy-implantacao-start").map((p) => p.unit_amount), [450000]);
});

test("catálogo: plano desativado arquiva o produto; plano fora da vitrine e código estranho não sincronizam", async () => {
  const { stripe, produtos } = stripeDeMentira();
  await sincronizarPlanoNoStripe(stripe, plano());
  await sincronizarPlanoNoStripe(stripe, plano({ active: false }));
  assert.equal(produtos.get("spy-plano-start").active, false);
  const fora = stripeDeMentira();
  await sincronizarPlanoNoStripe(fora.stripe, plano({ show_on_site: false }));
  await sincronizarPlanoNoStripe(fora.stripe, plano({ code: "ent-../x" }));
  assert.equal(fora.produtos.size, 0);
});

test("catálogo: erro do Stripe volta como resultado, sem lançar", async () => {
  const { stripe } = stripeDeMentira();
  stripe.products.retrieve = async () => { throw new Error("rede caiu"); };
  const r = await sincronizarPlanoNoStripe(stripe, plano());
  assert.deepEqual([r.ok, r.erro], [false, "rede caiu"]);
});

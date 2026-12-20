import { test } from "node:test";
import assert from "node:assert/strict";
import express from "express";
import Stripe from "stripe";
import { createCheckoutRouter } from "../../server/checkout.js";
import { createSaas } from "../../server/saas.js";
import { avisoDoStripe, marcaDoCatalogo, stripeCartaoDoPedido, stripeCartaoNoSite, stripePix, stripeRecorrencia, stripeDoServidor, stripeEmTeste } from "../../server/stripe.js";
import { pixDoAmbiente, recorrenciaDoAmbiente } from "../../server/cobranca.js";
import { banco } from "./bancoDeMentira.js";
import { TAXA_CARTAO_PADRAO, taxaCartaoDoAmbiente, taxaDoCartaoCents } from "../../src/lib/taxaCartao.js";

const FIM = new Date(Date.now() + 20 * 86_400_000).toISOString();
const evento = (type: string, object: any) => ({ id: `evt_${type.replace(/\W/g, "_")}`, type, data: { object } }) as any;

/** Stripe de mentira: guarda o que recebeu e devolve o que o teste preparou. */
function stripeDeMentira() {
  const chamadas: any[] = [];
  const eventos = new Map<string, any>();
  const assinaturas = new Map<string, any>();
  const cheio: any = {
    chamadas, eventos, assinaturas,
    webhooks: new Stripe("sk_test_x").webhooks,
    events: { retrieve: async (id: string) => { const e = eventos.get(id); if (!e) throw Object.assign(new Error("No such event"), { statusCode: 404, code: "resource_missing" }); return e; } },
    paymentIntents: {
      create: async (p: any) => { chamadas.push(["pi", p]); return { id: "pi_1", status: "requires_action", next_action: { pix_display_qr_code: { data: "000201-copia-e-cola" } } }; },
      retrieve: async (id: string) => ({ id, status: "succeeded", amount: 1000, amount_received: 1000, metadata: { ref: "ck:tok" } }),
      cancel: async (id: string) => { chamadas.push(["pi-cancel", id]); },
    },
    balance: { retrieve: async () => ({}) },
    customers: { create: async (p: any) => { chamadas.push(["cliente", p]); return { id: "cus_9" }; } },
    setupIntents: {
      create: async (p: any) => { chamadas.push(["seti", p]); return { id: "seti_novo123", client_secret: "seti_novo123_secret_x" }; },
      retrieve: async (id: string) => cheio.setups.get(id) ?? (() => { throw new Error("no si"); })(),
    },
    products: { create: async (p: any, o: any) => { chamadas.push(["produto", p, o]); return { id: "prod_9" }; } },
    setups: new Map<string, any>(),
    checkout: { sessions: { create: async (p: any) => { chamadas.push(["sessao", p]); return { id: "cs_1", url: "https://checkout.stripe.com/c/pay/cs_1" }; } } },
    subscriptions: {
      create: async (p: any, o: any) => { chamadas.push(["assinar", p, o]); return { id: "sub_site" }; },
      retrieve: async (id: string) => assinaturas.get(id) ?? (() => { throw new Error("no sub"); })(),
      cancel: async (id: string) => { chamadas.push(["cancelar", id]); },
      update: async (id: string, p: any) => { chamadas.push(["atualizar", id, p]); },
    },
  };
  return cheio;
}

test("sem a chave do Stripe nada liga; com ela, o Stripe passa na frente do Asaas", () => {
  assert.equal(stripeDoServidor({}), null);
  assert.equal(pixDoAmbiente({}), null);
  assert.equal(recorrenciaDoAmbiente({}), null);
  assert.equal(pixDoAmbiente({ STRIPE_SECRET_KEY: "sk_test_x", ASAAS_API_KEY: "k", ASAAS_WEBHOOK_TOKEN: "t" })?.nome, "stripe");
  assert.equal(recorrenciaDoAmbiente({ STRIPE_SECRET_KEY: "sk_test_x" })?.nome, "stripe");
  assert.equal(recorrenciaDoAmbiente({ ASAAS_API_KEY: "k", ASAAS_WEBHOOK_TOKEN: "t" })?.nome ?? "asaas", "asaas");
  assert.equal(stripeEmTeste({ STRIPE_SECRET_KEY: "sk_test_x" }), true);
  assert.equal(stripeEmTeste({ STRIPE_SECRET_KEY: "sk_live_x" }), false);
});

test("Pix: cria no Stripe em reais, devolve o copia e cola e reconhece o pagamento", async () => {
  const st = stripeDeMentira(); const pix = stripePix(st);
  const c = await pix.criar({ nome: "Ana", documento: "123", email: "a@b.com", telefone: "6399", valorCents: 98500, referencia: "ck:tok", descricao: "SPY" });
  assert.deepEqual([c.id, c.copiaECola], ["pi_1", "000201-copia-e-cola"]);
  const p = st.chamadas[0][1];
  assert.deepEqual([p.amount, p.currency, p.allowed_payment_method_types, p.confirm, p.metadata.ref], [98500, "brl", ["pix"], true, "ck:tok"]);
  assert.deepEqual(await pix.consultar("pi_1"), { id: "pi_1", status: "RECEIVED", value: 10, externalReference: "ck:tok", deleted: false, recorrente: false });
  await pix.cancelar("pi_1"); await pix.testar();
  assert.deepEqual(st.chamadas.at(-1), ["pi-cancel", "pi_1"]);
});

test("cartão: a página do Stripe cobra a mensalidade em reais só depois do período já pago", async () => {
  const st = stripeDeMentira(); const rec = stripeRecorrencia(st);
  const antes = Math.floor(Date.now() / 1000);
  const r = await rec.criarCheckout({
    externalReference: "cli", callback: { successUrl: "https://x/ok", cancelUrl: "https://x/volta" },
    items: [{ name: "Assinatura SPY", description: "Mensalidade", value: 1084.9 }],
    subscription: { cycle: "MONTHLY", nextDueDate: new Intl.DateTimeFormat("en-CA", { timeZone: "America/Sao_Paulo" }).format(new Date(FIM)) },
  });
  assert.deepEqual(r, { id: "cs_1", link: "https://checkout.stripe.com/c/pay/cs_1" });
  const p = st.chamadas[0][1];
  assert.deepEqual([p.mode, p.allowed_payment_method_types, p.client_reference_id, p.subscription_data.metadata.tenantId], ["subscription", ["card"], "cli", "cli"]);
  assert.deepEqual([p.line_items[0].price_data.unit_amount, p.line_items[0].price_data.currency, p.line_items[0].price_data.recurring], [108490, "brl", { interval: "month" }]);
  assert.ok(p.subscription_data.trial_end > antes + 19 * 86400 && p.subscription_data.trial_end < antes + 21 * 86400);
  // Vencendo amanhã, o Stripe não aceita menos de 48 horas: a data sobe para o mínimo dele.
  await rec.criarCheckout({ externalReference: "cli", callback: { successUrl: "a", cancelUrl: "b" }, items: [{ value: 10 }], subscription: { nextDueDate: new Intl.DateTimeFormat("en-CA", { timeZone: "America/Sao_Paulo" }).format(new Date(Date.now() + 86_400_000)) } });
  assert.ok(st.chamadas[1][1].subscription_data.trial_end >= antes + 48 * 3600);
});

test("cartão: ler, cancelar e mudar o valor da assinatura", async () => {
  const st = stripeDeMentira(); const rec = stripeRecorrencia(st);
  st.assinaturas.set("sub_1", { id: "sub_1", customer: "cus_1", status: "active", metadata: { tenantId: "cli" }, items: { data: [{ id: "si_1", price: { product: "prod_1" } }] } });
  assert.deepEqual(await rec.assinatura("sub_1"), { id: "sub_1", customer: "cus_1", checkoutSession: null, externalReference: "cli", deleted: false });
  await rec.atualizarValor("sub_1", 99900);
  const u = st.chamadas.at(-1);
  assert.deepEqual([u[1], u[2].proration_behavior, u[2].items[0].id, u[2].items[0].price_data.unit_amount, u[2].items[0].price_data.product], ["sub_1", "none", "si_1", 99900, "prod_1"]);
  await rec.cancelar("sub_1");
  assert.deepEqual(st.chamadas.at(-1), ["cancelar", "sub_1"]);
});

test("eventos do Stripe viram avisos de cobrança; o que não interessa é ignorado", () => {
  assert.deepEqual(avisoDoStripe(evento("payment_intent.succeeded", { id: "pi_1", amount: 1000, amount_received: 1000, metadata: { ref: "ck:tok" } })), { evt: "PAYMENT_RECEIVED", pay: { id: "pi_1", externalReference: "ck:tok", value: 10 } });
  assert.equal(avisoDoStripe(evento("payment_intent.succeeded", { id: "pi_2", invoice: "in_1", metadata: {} })), null); // cobrança de assinatura
  assert.equal(avisoDoStripe(evento("payment_intent.succeeded", { id: "pi_3", metadata: { ref: "outra" } })), null);
  assert.deepEqual(avisoDoStripe(evento("checkout.session.completed", { mode: "subscription", subscription: "sub_1" })), { evt: "SUBSCRIPTION_CREATED", pay: {}, subId: "sub_1" });
  assert.equal(avisoDoStripe(evento("checkout.session.completed", { mode: "payment" })), null);
  assert.deepEqual(avisoDoStripe(evento("invoice.paid", { id: "in_1", subscription: "sub_1", amount_paid: 108490 })), { evt: "PAYMENT_RECEIVED", pay: { id: "in_1", value: 1084.9 }, subId: "sub_1" });
  assert.deepEqual(avisoDoStripe(evento("invoice.paid", { id: "in_2", parent: { subscription_details: { subscription: "sub_1" } }, amount_paid: 500 }))?.subId, "sub_1"); // versão nova da API
  assert.equal(avisoDoStripe(evento("invoice.paid", { id: "in_3", subscription: "sub_1", amount_paid: 0 })), null); // fatura zerada do período de teste
  assert.equal(avisoDoStripe(evento("invoice.payment_failed", { id: "in_4", subscription: "sub_1", amount_due: 500 }))?.evt, "PAYMENT_OVERDUE");
  assert.deepEqual(avisoDoStripe(evento("customer.subscription.deleted", { id: "sub_1" })), { evt: "SUBSCRIPTION_DELETED", pay: {}, subId: "sub_1" });
  assert.equal(avisoDoStripe(evento("charge.succeeded", {})), null);
});

function cenario() {
  return {
    subscription_plans: [{ id: "p5", code: "autopilot", name: "5 usuários", price_cents: 98500, billing_interval: "monthly", active: true, product_id: "prod5" }],
    products: [{ id: "prod5", tenant_id: "dono", sku: "PLANO", price: 985, active: true }],
    checkout_config: [{ id: "main", active: true, pix_key: "pix@exemplo.com", receiver_name: "SPY", receiver_city: "PALMAS", notify_email: "" }],
    users: [{ id: "adm", name: "Ana", email: "ana@exemplo.com", tenant_id: "cli", is_tenant_admin: true, is_master: false, active: true }],
    tenants: [{ id: "cli", name: "Cliente", modules: {} }],
    tenant_subscriptions: [{ id: "s1", tenant_id: "cli", status: "active", gateway: "manual", gateway_subscription_id: null, ciclo: "monthly", current_period_end: FIM, plan_id: "p5", itens: [] }],
    checkout_orders: [], app_settings: [], billing_events: [],
  } as Record<string, any[]>;
}

async function subir(t: Record<string, any[]>, st: any, pagamentoDoCheckout?: (p: any) => Promise<boolean>, chavePublica = "") {
  const db = banco(t);
  const requireUser = (req: any, _res: any, next: any) => { req.user = { id: "adm" }; next(); };
  const livre = (_r: any, _s: any, next: any) => next();
  const app = express();
  app.use(express.json({ verify: (r: any, _res, buf) => { r.rawBody = buf; } }));
  const recorrencia = stripeRecorrencia(st, chavePublica);
  let roteador: any;
  app.use("/api/checkout", (roteador = createCheckoutRouter({ requireUser, requireMaster: livre, supabaseService: db, provisionPlan: async () => ({ planCode: "x", status: "active" }), publicAppUrl: "https://exemplo.com", recorrente: recorrencia, cobrancaPix: stripePix(st) })));
  const saas = createSaas({ requireUser, requireMaster: livre, supabase: db, supabaseService: db, supabaseUrl: "http://x", supabaseKey: "x", createUserClient: () => db, recorrente: recorrencia, stripe: st, pagamentoDoCheckout, cartaoConcluido: (t2: string, si: string) => roteador.cartaoConcluido(t2, si) });
  app.use("/api/billing", saas.billingRouter);
  const server = app.listen(0);
  const base = `http://127.0.0.1:${(server.address() as any).port}/api`;
  const chamar = async (metodo: string, caminho: string, corpo?: any, headers: Record<string, string> = {}) => {
    const r = await fetch(base + caminho, { method: metodo, headers: { "Content-Type": "application/json", ...headers }, body: corpo ? JSON.stringify(corpo) : undefined });
    return { status: r.status, corpo: (await r.json()) as any };
  };
  const aviso = (e: any) => { st.eventos.set(e.id, e); return chamar("POST", "/billing/webhook/stripe", { id: e.id }); };
  return { chamar, aviso, fechar: () => server.close() };
}

test("webhook: liga a empresa no cartão, anda um mês por pagamento e cancelar não bloqueia quem pagou", async () => {
  const t = cenario(); const st = stripeDeMentira(); const s = await subir(t, st);
  const sub = t.tenant_subscriptions[0];
  st.assinaturas.set("sub_1", { id: "sub_1", customer: "cus_1", status: "trialing", metadata: { tenantId: "cli" }, items: { data: [] } });
  st.assinaturas.set("sub_alheia", { id: "sub_alheia", customer: "cus_9", status: "active", metadata: { tenantId: "outra" }, items: { data: [] } });
  try {
    assert.equal((await s.chamar("POST", "/checkout/recorrencia", {})).status, 200); // abre a página do Stripe
    assert.equal(st.chamadas[0][0], "sessao");
    await s.aviso(evento("checkout.session.completed", { mode: "subscription", subscription: "sub_alheia" }));
    assert.equal(sub.gateway, "manual"); // assinatura de outra empresa não liga nada
    const r = await s.aviso({ ...evento("checkout.session.completed", { mode: "subscription", subscription: "sub_1" }), id: "evt_cs_ok" });
    assert.equal(r.status, 200);
    assert.deepEqual([sub.gateway, sub.gateway_subscription_id, sub.current_period_end], ["stripe", "sub_1", FIM]);

    const pago = { ...evento("invoice.paid", { id: "in_1", subscription: "sub_1", amount_paid: 98500 }), id: "evt_pago" };
    await s.aviso(pago);
    const mais1 = new Date(sub.current_period_end).getTime();
    assert.ok(mais1 > new Date(FIM).getTime() + 27 * 86400_000 && mais1 < new Date(FIM).getTime() + 32 * 86400_000);
    await s.aviso(pago); // o Stripe reenvia: não anda de novo
    assert.equal(new Date(sub.current_period_end).getTime(), mais1);
    await s.aviso({ ...evento("invoice.paid", { id: "in_0", subscription: "sub_1", amount_paid: 0 }), id: "evt_zero" });
    assert.equal(new Date(sub.current_period_end).getTime(), mais1);

    await s.aviso({ ...evento("invoice.payment_failed", { id: "in_2", subscription: "sub_1", amount_due: 98500 }), id: "evt_falha" });
    assert.equal(sub.status, "past_due");

    await s.aviso({ ...evento("customer.subscription.deleted", { id: "sub_1" }), id: "evt_fim" });
    assert.deepEqual([sub.gateway, sub.gateway_subscription_id], ["manual", null]); // pagou até o fim do período: segue ativo
  } finally { s.fechar(); }
});

test("webhook: o Pix do checkout chega ao pedido pela referência; o que o Stripe não conhece é recusado", async () => {
  const t = cenario(); const st = stripeDeMentira(); const recebidos: any[] = [];
  const s = await subir(t, st, async (p) => { recebidos.push(p); return true; });
  try {
    const r = await s.aviso({ ...evento("payment_intent.succeeded", { id: "pi_1", amount: 1000, amount_received: 1000, metadata: { ref: "ck:tok" } }), id: "evt_pix" });
    assert.deepEqual([r.status, r.corpo.checkout], [200, true]);
    assert.equal(recebidos[0].externalReference, "ck:tok");
    assert.equal((await s.chamar("POST", "/billing/webhook/stripe", { id: "evt_inventado" })).status, 400); // não existe no Stripe
    assert.equal((await s.chamar("POST", "/billing/webhook/stripe", { id: "'; drop table" })).status, 400);
    assert.equal((await s.chamar("POST", "/billing/webhook/stripe", {})).status, 400);
    assert.equal((await s.aviso({ ...evento("charge.succeeded", {}), id: "evt_outro" })).corpo.ignored, "charge.succeeded");
  } finally { s.fechar(); }
});

test("webhook: com a chave de assinatura configurada, corpo sem assinatura válida é recusado", async () => {
  const st = stripeDeMentira(); const s = await subir(cenario(), st);
  process.env.STRIPE_WEBHOOK_SECRET = "whsec_teste";
  try {
    const corpo = JSON.stringify({ id: "evt_pago" });
    st.eventos.set("evt_pago", { ...evento("charge.succeeded", {}), id: "evt_pago" });
    const sem = await s.chamar("POST", "/billing/webhook/stripe", { id: "evt_pago" });
    assert.equal(sem.status, 400);
    const cab = st.webhooks.generateTestHeaderString({ payload: corpo, secret: "whsec_teste" });
    const com = await s.chamar("POST", "/billing/webhook/stripe", { id: "evt_pago" }, { "stripe-signature": cab });
    assert.equal(com.status, 200);
  } finally { delete process.env.STRIPE_WEBHOOK_SECRET; s.fechar(); }
});

test("cartão dentro da tela: abre o formulário, confere o cartão no Stripe e cria a assinatura uma vez só", async () => {
  const t = cenario(); const st = stripeDeMentira(); const s = await subir(t, st, undefined, "pk_test_abc");
  const sub = t.tenant_subscriptions[0];
  try {
    const r = await s.chamar("POST", "/checkout/recorrencia", {});
    assert.deepEqual([r.status, r.corpo.clientSecret, r.corpo.chavePublica, r.corpo.valorCents, typeof r.corpo.primeiraCobranca], [200, "seti_novo123_secret_x", "pk_test_abc", 98500 + taxaDoCartaoCents(98500, TAXA_CARTAO_PADRAO), "string"]);
    assert.equal(r.corpo.url, undefined);
    const aberto = st.chamadas.find((c: any) => c[0] === "seti")[1];
    assert.deepEqual([aberto.usage, aberto.allowed_payment_method_types, aberto.metadata], ["off_session", ["card"], { tenantId: "cli", origem: "spy-recorrencia" }]);

    assert.equal((await s.chamar("POST", "/checkout/recorrencia/concluir", { setupIntentId: "qualquer" })).status, 400);
    // cartão que o Stripe não confirmou, ou que nasceu para outra empresa: nada é criado
    st.setups.set("seti_naoconfirmado1", { id: "seti_naoconfirmado1", status: "requires_payment_method", metadata: { tenantId: "cli", origem: "spy-recorrencia" } });
    assert.equal((await s.chamar("POST", "/checkout/recorrencia/concluir", { setupIntentId: "seti_naoconfirmado1" })).status, 502);
    st.setups.set("seti_deoutra1", { id: "seti_deoutra1", status: "succeeded", customer: "cus_9", payment_method: "pm_1", metadata: { tenantId: "outra", origem: "spy-recorrencia" } });
    assert.equal((await s.chamar("POST", "/checkout/recorrencia/concluir", { setupIntentId: "seti_deoutra1" })).status, 502);
    assert.equal(st.chamadas.some((c: any) => c[0] === "assinar"), false);
    assert.equal(sub.gateway, "manual");

    st.setups.set("seti_novo123", { id: "seti_novo123", status: "succeeded", customer: "cus_9", payment_method: "pm_1", metadata: { tenantId: "cli", origem: "spy-recorrencia" } });
    assert.equal((await s.chamar("POST", "/checkout/recorrencia/concluir", { setupIntentId: "seti_novo123" })).status, 200);
    assert.deepEqual([sub.gateway, sub.gateway_subscription_id, sub.gateway_customer_id], ["stripe", "sub_site", "cus_9"]);
    const a = st.chamadas.find((c: any) => c[0] === "assinar");
    assert.deepEqual([a[1].customer, a[1].default_payment_method, a[1].items[0].price_data.unit_amount, a[1].items[0].price_data.product, a[1].metadata.tenantId, a[2].idempotencyKey], ["cus_9", "pm_1", 102635, "prod_9", "cli", "spy-sub-seti_novo123"]);
    assert.ok(a[1].trial_end > Math.floor(Date.now() / 1000) + 19 * 86400); // primeira cobrança só no fim do período já pago

    // O aviso do Stripe chega depois da tela: não cria outra assinatura.
    const antes = st.chamadas.filter((c: any) => c[0] === "assinar").length;
    const aviso = await s.aviso({ ...evento("setup_intent.succeeded", { id: "seti_novo123", metadata: { tenantId: "cli", origem: "spy-recorrencia" } }), id: "evt_seti_ok" });
    assert.equal(aviso.status, 200);
    assert.equal(st.chamadas.filter((c: any) => c[0] === "assinar").length, antes);
  } finally { s.fechar(); }
});

test("cartão dentro da tela: se a tela fechar antes, o aviso do Stripe cria a assinatura; cartão de outra origem é ignorado", async () => {
  const t = cenario(); const st = stripeDeMentira(); const s = await subir(t, st, undefined, "pk_test_abc");
  try {
    st.setups.set("seti_aviso01", { id: "seti_aviso01", status: "succeeded", customer: "cus_9", payment_method: "pm_1", metadata: { tenantId: "cli", origem: "spy-recorrencia" } });
    const r = await s.aviso({ ...evento("setup_intent.succeeded", { id: "seti_aviso01", metadata: { tenantId: "cli", origem: "spy-recorrencia" } }), id: "evt_seti_aviso" });
    assert.deepEqual([r.status, r.corpo.cartao], [200, true]);
    assert.deepEqual([t.tenant_subscriptions[0].gateway, t.tenant_subscriptions[0].gateway_subscription_id], ["stripe", "sub_site"]);
    const outro = await s.aviso({ ...evento("setup_intent.succeeded", { id: "seti_x", metadata: {} }), id: "evt_seti_outro" });
    assert.equal(outro.corpo.ignored, "setup_intent.succeeded");
  } finally { s.fechar(); }
});

test("sem chave pública, o cartão segue na página do Stripe (como antes)", async () => {
  const t = cenario(); const st = stripeDeMentira(); const s = await subir(t, st);
  try {
    const r = await s.chamar("POST", "/checkout/recorrencia", {});
    assert.deepEqual([r.status, r.corpo.url, r.corpo.clientSecret], [200, "https://checkout.stripe.com/c/pay/cs_1", undefined]);
  } finally { s.fechar(); }
});

test("cartão no primeiro pagamento: cria a cobrança só de cartão, guarda o cartão se a pessoa quiser renovar e só entrega o segredo enquanto espera o cartão", async () => {
  const st = stripeDeMentira();
  assert.equal(stripePix(st).cartao, undefined); // sem chave pública, nada de cartão na tela
  const cartao = stripePix(st, "pk_test_abc").cartao!;
  const base = { nome: "Ana", documento: "123", email: "a@b.com", telefone: "6399", valorCents: 98500, referencia: "ck:tok", descricao: "SPY" };
  assert.deepEqual(await cartao.criar({ ...base, recorrente: true }), { id: "pi_1" });
  const com = st.chamadas.at(-1)[1];
  assert.deepEqual([com.amount, com.allowed_payment_method_types, com.customer, com.setup_future_usage, com.metadata], [98500, ["card"], "cus_9", "off_session", { ref: "ck:tok", documento: "123", recorrente: "1" }]);
  await cartao.criar({ ...base, recorrente: false });
  const sem = st.chamadas.at(-1)[1];
  assert.deepEqual([sem.setup_future_usage, sem.metadata.recorrente], [undefined, "0"]);

  st.paymentIntents.retrieve = async (id: string) => ({ id, status: "requires_payment_method", client_secret: "pi_1_secret_x" });
  assert.equal(await cartao.segredo("pi_1"), "pi_1_secret_x");
  st.paymentIntents.retrieve = async (id: string) => ({ id, status: "succeeded", client_secret: "pi_1_secret_x" });
  assert.equal(await cartao.segredo("pi_1"), null);
});

test("renovação automática depois do primeiro pagamento no cartão: só vale cobrança paga, deste pedido e com renovação pedida", async () => {
  const st = stripeDeMentira(); const site = stripeCartaoNoSite(st, "pk_test_abc");
  const dados = { tenantId: "cli", valorCents: 98500, primeiraCobranca: "2027-01-15", descricao: "Mensalidade" };
  const pago = (meta: any, status = "succeeded") => { st.paymentIntents.retrieve = async (id: string) => ({ id, status, customer: "cus_9", payment_method: "pm_1", metadata: meta }); };
  pago({ ref: "ck:tok", recorrente: "1" }, "requires_payment_method");
  await assert.rejects(site.ativar("pi_1", { ...dados, referencia: "ck:tok" })); // não pago
  pago({ ref: "ck:outro", recorrente: "1" });
  await assert.rejects(site.ativar("pi_1", { ...dados, referencia: "ck:tok" })); // de outro pedido
  pago({ ref: "ck:tok", recorrente: "0" });
  await assert.rejects(site.ativar("pi_1", { ...dados, referencia: "ck:tok" })); // não pediu renovação
  await assert.rejects(site.ativar("pi_1", dados)); // sem referência do pedido
  assert.equal(st.chamadas.some((c: any) => c[0] === "assinar"), false);
  pago({ ref: "ck:tok", recorrente: "1" });
  assert.deepEqual(await site.ativar("pi_1", { ...dados, referencia: "ck:tok" }), { subscriptionId: "sub_site", customerId: "cus_9" });
  const a = st.chamadas.find((c: any) => c[0] === "assinar");
  assert.deepEqual([a[1].customer, a[1].default_payment_method, a[1].items[0].price_data.unit_amount, a[2].idempotencyKey], ["cus_9", "pm_1", 98500, "spy-sub-pi_1"]);
});

test("taxa do cartão: o que sobra depois da taxa do Stripe é o valor cheio; Pix e valor zero não pagam taxa", () => {
  assert.deepEqual(TAXA_CARTAO_PADRAO, { percentual: 3.99, fixaCents: 39 });
  // conferido contra o Stripe de teste: R$ 3.197,00 pagos no cartão cobraram R$ 127,95 de taxa; o líquido não pode ficar abaixo do valor cheio
  for (const base of [19700, 98500, 548500, 319700, 100]) {
    const total = base + taxaDoCartaoCents(base, TAXA_CARTAO_PADRAO);
    const liquido = total - Math.round(total * 0.0399 + 39);
    assert.ok(liquido >= base - 1 && liquido <= base + 2, `base ${base}: líquido ${liquido}`);
  }
  assert.equal(taxaDoCartaoCents(98500, TAXA_CARTAO_PADRAO), 4135);
  assert.equal(taxaDoCartaoCents(0, TAXA_CARTAO_PADRAO), 0);
  assert.equal(taxaDoCartaoCents(98500, { percentual: 0, fixaCents: 39 }), 0); // percentual 0 desliga o repasse
  assert.deepEqual(taxaCartaoDoAmbiente({}), TAXA_CARTAO_PADRAO);
  assert.deepEqual(taxaCartaoDoAmbiente({ TAXA_CARTAO_PERCENTUAL: "4,5", TAXA_CARTAO_FIXA_CENTS: "50" }), { percentual: 4.5, fixaCents: 50 });
  assert.deepEqual(taxaCartaoDoAmbiente({ TAXA_CARTAO_PERCENTUAL: "abc", TAXA_CARTAO_FIXA_CENTS: "-1" }), TAXA_CARTAO_PADRAO);
});

test("cartão no primeiro pagamento leva a taxa no valor e avisa no Stripe", async () => {
  const st = stripeDeMentira();
  const taxa = taxaDoCartaoCents(548500, TAXA_CARTAO_PADRAO);
  await stripePix(st, "pk_test_abc").cartao!.criar({ nome: "Ana", documento: "123", email: "a@b.com", telefone: "6399", valorCents: 548500 + taxa, taxaCents: taxa, referencia: "ck:tok", descricao: "SPY", recorrente: false });
  const p = st.chamadas.at(-1)[1];
  assert.deepEqual([p.amount, p.metadata.taxa_cartao_cents, p.description], [548500 + taxa, String(taxa), "SPY · inclui taxa do cartão"]);
});

test("marca a cobrança com o produto do plano e da implantação do catálogo", () => {
  assert.deepEqual(marcaDoCatalogo({ planoCodigo: "Start", implantacaoCents: 300000 }), {
    plano: "start", produto_mensalidade: "spy-plano-start", produto_implantacao: "spy-implantacao-start", implantacao_cents: "300000",
  });
  assert.deepEqual(marcaDoCatalogo({ planoCodigo: "individual", implantacaoCents: 0 }), { plano: "individual", produto_mensalidade: "spy-plano-individual" });
  // código estranho ou ausente não vira id de produto
  assert.deepEqual(marcaDoCatalogo({ planoCodigo: "a b/../c" }), {});
  assert.deepEqual(marcaDoCatalogo({}), {});
});

test("stripe: portal do cliente abre a sessão do cliente e volta para o endereço pedido", async () => {
  const pedidos: any[] = [];
  const st: any = { billingPortal: { sessions: { create: async (p: any) => { pedidos.push(p); return { url: "https://billing.stripe.com/p/session/x" }; } } } };
  const url = await stripeRecorrencia(st).portal!("cus_77", "https://www.spycrm.com.br/app/modulos");
  assert.equal(url, "https://billing.stripe.com/p/session/x");
  assert.deepEqual(pedidos, [{ customer: "cus_77", return_url: "https://www.spycrm.com.br/app/modulos" }]);
});

test("stripe: trocar cartão só vale para cartão confirmado, nascido desta troca e do cliente da empresa", async () => {
  const feitos: any[] = [];
  const seti: any = { status: "succeeded", metadata: { origem: "spy-troca-cartao", tenantId: "cli" }, customer: "cus_1", payment_method: "pm_novo" };
  const st: any = {
    setupIntents: { create: async (p: any) => { feitos.push(["seti", p]); return { client_secret: "seti_1_secret" }; }, retrieve: async () => seti },
    customers: { update: async (id: string, p: any) => { feitos.push(["cliente", id, p]); } },
    subscriptions: { update: async (id: string, p: any) => { feitos.push(["assinatura", id, p]); } },
  };
  const c = stripeCartaoNoSite(st, "pk_test_x");
  assert.equal((await c.trocarAbrir!({ tenantId: "cli", clienteId: "cus_1" })).clientSecret, "seti_1_secret");
  assert.equal(feitos[0][1].customer, "cus_1");
  const alvo = { tenantId: "cli", clienteId: "cus_1", assinaturaId: "sub_1" };
  await assert.rejects(c.trocarConcluir!("seti_x", { ...alvo, tenantId: "outra" }));
  await assert.rejects(c.trocarConcluir!("seti_x", { ...alvo, clienteId: "cus_2" }));
  seti.metadata.origem = "spy-recorrencia";
  await assert.rejects(c.trocarConcluir!("seti_x", alvo));
  seti.metadata.origem = "spy-troca-cartao";
  await c.trocarConcluir!("seti_x", alvo);
  assert.deepEqual(feitos.slice(1), [["cliente", "cus_1", { invoice_settings: { default_payment_method: "pm_novo" } }], ["assinatura", "sub_1", { default_payment_method: "pm_novo" }]]);
});

test("stripe: cobrança do cartão no checkout não pede recibo ao Stripe (o recibo é do SPY)", async () => {
  const pedidos: any[] = [];
  const st: any = { customers: { create: async () => ({ id: "cus_1" }) }, paymentIntents: { create: async (p: any) => { pedidos.push(p); return { id: "pi_1" }; } } };
  await stripeCartaoDoPedido(st, "pk_test_x").criar({ nome: "Ana", email: "ana@exemplo.com", telefone: "", referencia: "ck:1", documento: "", valorCents: 19700, taxaCents: 0, descricao: "SPY", recorrente: true } as any);
  assert.equal(pedidos[0].receipt_email, undefined);
});

test("stripe: motivo da recusa em português simples e detalhe lido do pagamento da fatura", async () => {
  const { motivoDaRecusa, detalheDaRecusa, detalheDoReembolso, rotuloDoCartao } = await import("../../server/stripe.js");
  assert.equal(motivoDaRecusa("card_declined", "insufficient_funds"), "Saldo ou limite insuficiente");
  assert.equal(motivoDaRecusa("expired_card"), "Cartão vencido");
  assert.equal(motivoDaRecusa("card_declined", "do_not_honor"), "O banco não autorizou a cobrança");
  assert.equal(motivoDaRecusa(), "O banco não autorizou a cobrança");
  assert.equal(rotuloDoCartao({ brand: "visa", last4: "4242" }), "Visa •••• 4242");
  assert.equal(rotuloDoCartao(null), "");
  const st: any = { paymentIntents: { retrieve: async () => ({ last_payment_error: { code: "card_declined", decline_code: "insufficient_funds", payment_method: { card: { brand: "mastercard", last4: "1111" } } } }) } };
  assert.deepEqual(await detalheDaRecusa(st, { payment_intent: "pi_1", next_payment_attempt: 1797000000 }), { motivo: "Saldo ou limite insuficiente", cartao: "Mastercard •••• 1111", proxima: new Date(1797000000 * 1000).toISOString() });
  const quebrado: any = { paymentIntents: { retrieve: async () => { throw new Error("fora do ar"); } } };
  assert.equal(await detalheDaRecusa(quebrado, { payment_intent: "pi_1" }), null); // sem detalhe, o aviso sai só com o essencial
  assert.deepEqual(detalheDoReembolso({ created: 1796000000, payment_method_details: { card: { brand: "elo", last4: "9999" } } }), { cartao: "Elo •••• 9999", pagoEm: new Date(1796000000 * 1000).toISOString() });
});

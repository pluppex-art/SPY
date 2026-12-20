import { test } from "node:test";
import assert from "node:assert/strict";
import express from "express";
import { createCheckoutRouter } from "../../server/checkout.js";
import { createSaas } from "../../server/saas.js";
import { asaasBase, asaasDoAmbiente, createRecorrencia, type CobrancaRecorrente } from "../../server/recorrencia.js";
import { banco } from "./bancoDeMentira.js";

const FIM = new Date(Date.now() + 20 * 86_400_000).toISOString();
function cenario() {
  return {
    subscription_plans: [{ id: "p5", code: "autopilot", name: "5 usuários", price_cents: 98500, billing_interval: "monthly", active: true, product_id: "prod5" }],
    products: [{ id: "prod5", tenant_id: "dono", sku: "PLANO", price: 985, active: true }, { sku: "SPY-ADD-RADAR", name: "S.P.Y. | Radar", price: 99.9, implementation_fee: 150, tenant_id: "dono", active: true }],
    checkout_config: [{ id: "main", active: true, pix_key: "pix@exemplo.com", receiver_name: "SPY", receiver_city: "PALMAS", notify_email: "" }],
    users: [{ id: "adm", name: "Ana", email: "ana@exemplo.com", tenant_id: "cli", is_tenant_admin: true, is_master: false, active: true }, { id: "col", name: "Caio", tenant_id: "cli", is_tenant_admin: false, is_master: false, active: true }],
    tenants: [{ id: "cli", name: "Cliente", modules: {} }],
    tenant_subscriptions: [{ id: "s1", tenant_id: "cli", status: "active", gateway: "manual", gateway_subscription_id: null, ciclo: "monthly", current_period_end: FIM, plan_id: "p5", itens: [{ sku: "SPY-ADD-RADAR", nome: "Radar", qtd: 1, mensalCents: 1, implCents: 0 }] }],
    checkout_orders: [{ id: "o1", token: "tok", status: "pending", kind: "new", tenant_id: "cli", fulfilled_at: null }],
    app_settings: [], billing_events: [],
  } as Record<string, any[]>;
}

function recorrenteDeMentira() {
  const chamadas: any[] = [];
  const api: CobrancaRecorrente & { chamadas: any[]; falhar: boolean } = {
    chamadas, falhar: false,
    async criarCheckout(c) { chamadas.push(["checkout", c]); return { id: `chk_${chamadas.length}`, link: "https://asaas.com/checkoutSession/show?id=x" }; },
    async assinatura(id) { return { id, customer: "cus_1", checkoutSession: id === "sub_alheia" ? "outro" : "chk_1" }; },
    async cancelar(id) { if (api.falhar) throw new Error("fora do ar"); chamadas.push(["cancelar", id]); },
    async atualizarValor(id, v) { chamadas.push(["valor", id, v]); },
  };
  return api;
}

async function subir(t: Record<string, any[]>, recorrente: CobrancaRecorrente | null) {
  const db = banco(t);
  const requireUser = (req: any, _res: any, next: any) => { req.user = { id: String(req.headers["x-usuario"] || "adm") }; next(); };
  const livre = (_r: any, _s: any, next: any) => next();
  const app = express();
  app.use(express.json());
  app.use("/api/checkout", createCheckoutRouter({ requireUser, requireMaster: livre, supabaseService: db, provisionPlan: async (...a: any[]) => { (globalThis as any).__planos?.push(a); return { planCode: "x", status: "active" }; }, publicAppUrl: "https://exemplo.com", recorrente }));
  const saas = createSaas({ requireUser, requireMaster: livre, supabase: db, supabaseService: db, supabaseUrl: "http://x", supabaseKey: "x", createUserClient: () => db, recorrente });
  app.use("/api/billing", saas.billingRouter);
  const server = app.listen(0);
  const base = `http://127.0.0.1:${(server.address() as any).port}/api`;
  const chamar = async (metodo: string, caminho: string, corpo?: any, headers: Record<string, string> = {}) => {
    const r = await fetch(base + caminho, { method: metodo, headers: { "Content-Type": "application/json", ...headers }, body: corpo ? JSON.stringify(corpo) : undefined });
    return { status: r.status, corpo: (await r.json()) as any };
  };
  const aviso = (event: string, extra: any) => chamar("POST", "/billing/webhook/asaas", { event, ...extra }, { "asaas-access-token": "segredo" });
  return { chamar, aviso, base, fechar: () => { server.closeAllConnections?.(); server.close(); } };
}

process.env.ASAAS_WEBHOOK_TOKEN = "segredo";

test("sem chave e token a recorrência não existe", async () => {
  assert.equal(asaasDoAmbiente({}), null);
  assert.equal(asaasDoAmbiente({ ASAAS_API_KEY: "k" }), null);
  assert.ok(asaasDoAmbiente({ ASAAS_API_KEY: "k", ASAAS_WEBHOOK_TOKEN: "t" }));
  assert.equal(asaasBase({ ASAAS_ENV: "sandbox" }), "https://api-sandbox.asaas.com/v3");
  const s = await subir(cenario(), null);
  try {
    assert.equal((await s.chamar("GET", "/checkout/recorrencia")).corpo.disponivel, false);
    assert.equal((await s.chamar("POST", "/checkout/recorrencia", {})).status, 503);
    assert.equal((await s.chamar("GET", "/checkout/plans")).corpo.recorrente, false);
  } finally { s.fechar(); }
});

test("ligar: só o administrador; valor atual do catálogo; primeira cobrança no fim do período pago", async () => {
  const t = cenario(); const a = recorrenteDeMentira(); const s = await subir(t, a);
  try {
    assert.equal((await s.chamar("POST", "/checkout/recorrencia", {}, { "x-usuario": "col" })).status, 403);
    const r = await s.chamar("POST", "/checkout/recorrencia", {});
    assert.equal(r.status, 200);
    const c = a.chamadas[0][1];
    assert.deepEqual([c.billingTypes, c.chargeTypes, c.items[0].value, c.subscription.cycle], [["CREDIT_CARD"], ["RECURRENT"], 1084.9, "MONTHLY"]);
    assert.equal(c.subscription.nextDueDate, new Intl.DateTimeFormat("en-CA", { timeZone: "America/Sao_Paulo" }).format(new Date(FIM)));
    assert.deepEqual(t.app_settings[0].value.checkouts, ["chk_1"]);
    assert.equal(t.tenant_subscriptions[0].gateway, "manual"); // só muda quando o Asaas avisar
    t.tenant_subscriptions[0].ciclo = "yearly";
    assert.equal((await s.chamar("POST", "/checkout/recorrencia", {})).status, 409);
  } finally { s.fechar(); }
});

test("link do pedido: só depois do pagamento confirmado e concluído", async () => {
  const t = cenario(); const s = await subir(t, recorrenteDeMentira());
  try {
    assert.equal((await s.chamar("POST", "/checkout/order/tok/recorrencia", {})).status, 409);
    Object.assign(t.checkout_orders[0], { status: "paid", fulfilled_at: new Date().toISOString() });
    assert.equal((await s.chamar("POST", "/checkout/order/tok/recorrencia", {})).status, 200);
  } finally { s.fechar(); }
});

test("avisos do Asaas: liga a empresa, anda um mês por pagamento e cancelar não bloqueia quem pagou", async () => {
  const t = cenario(); const a = recorrenteDeMentira(); const s = await subir(t, a);
  const sub = t.tenant_subscriptions[0];
  try {
    await s.chamar("POST", "/checkout/recorrencia", {});
    await s.aviso("SUBSCRIPTION_CREATED", { subscription: { id: "sub_alheia" } });
    assert.equal(sub.gateway, "manual"); // assinatura que não nasceu aqui é ignorada
    await s.aviso("SUBSCRIPTION_CREATED", { subscription: { id: "sub_1" } });
    assert.deepEqual([sub.gateway, sub.gateway_subscription_id, sub.current_period_end], ["asaas", "sub_1", FIM]);
    assert.equal(t.app_settings.length, 1);

    const pagamento = { payment: { id: "pay_1", subscription: "sub_1", value: 1084.9 } };
    await s.aviso("PAYMENT_CONFIRMED", pagamento);
    const depois = sub.current_period_end;
    assert.ok(new Date(depois).getTime() - new Date(FIM).getTime() > 27 * 86_400_000);
    assert.equal((await s.aviso("PAYMENT_RECEIVED", pagamento)).corpo.duplicate, true);
    assert.equal(sub.current_period_end, depois);

    await s.aviso("SUBSCRIPTION_DELETED", { subscription: { id: "sub_1" } });
    assert.deepEqual([sub.gateway, sub.status, sub.current_period_end], ["manual", "active", depois]);
  } finally { s.fechar(); }
});

test("segunda assinatura é cancelada; cancelar pelo sistema desliga e volta atrás se o Asaas falhar", async () => {
  const t = cenario(); const a = recorrenteDeMentira(); const s = await subir(t, a);
  const sub = t.tenant_subscriptions[0];
  try {
    await s.chamar("POST", "/checkout/recorrencia", {});
    await s.aviso("SUBSCRIPTION_CREATED", { subscription: { id: "sub_1" } });
    await s.aviso("SUBSCRIPTION_CREATED", { subscription: { id: "sub_2" } });
    assert.equal(sub.gateway_subscription_id, "sub_1");
    assert.deepEqual(a.chamadas.at(-1), ["cancelar", "sub_2"]);

    a.falhar = true;
    assert.equal((await s.chamar("DELETE", "/checkout/recorrencia")).status, 502);
    assert.deepEqual([sub.gateway, sub.gateway_subscription_id], ["asaas", "sub_1"]);
    a.falhar = false;
    assert.equal((await s.chamar("DELETE", "/checkout/recorrencia")).status, 200);
    assert.deepEqual([sub.gateway, sub.gateway_subscription_id, sub.status], ["manual", null, "active"]);
  } finally { s.fechar(); }
});

test("quem paga no cartão compra adicional e o valor da assinatura acompanha", async () => {
  const t = cenario(); const a = recorrenteDeMentira(); const s = await subir(t, a);
  Object.assign(t.tenant_subscriptions[0], { gateway: "asaas", gateway_subscription_id: "sub_1", itens: [] });
  Object.assign(t.checkout_orders[0], { kind: "addon", total_cents: 20000, itens: [{ sku: "SPY-ADD-RADAR", nome: "Radar", qtd: 1, mensalCents: 9990, implCents: 15000 }] });
  try {
    assert.equal((await s.chamar("POST", "/checkout/addon-quote", { itens: [] })).status, 200);
    assert.equal((await s.chamar("POST", "/checkout/admin/orders/o1/confirm", {})).status, 200);
    assert.deepEqual(a.chamadas.at(-1), ["valor", "sub_1", 108490]);
  } finally { s.fechar(); }
});

test("portal do cliente: só o administrador, só com cartão ligado e cliente conhecido; volta para o SPY", async () => {
  const t = cenario(); const a = recorrenteDeMentira();
  a.portal = async (cliente, voltar) => { a.chamadas.push(["portal", cliente, voltar]); return `https://portal.exemplo/${cliente}`; };
  const s = await subir(t, a);
  try {
    // sem cobrança automática ligada: não há o que abrir
    assert.equal((await s.chamar("POST", "/checkout/recorrencia/portal", {})).status, 409);
    assert.equal((await s.chamar("GET", "/checkout/recorrencia")).corpo.portal, false);
    Object.assign(t.tenant_subscriptions[0], { gateway: "asaas", gateway_subscription_id: "sub_1", gateway_customer_id: "cus_1", itens: [] });
    assert.equal((await s.chamar("GET", "/checkout/recorrencia")).corpo.portal, true);
    assert.equal((await s.chamar("POST", "/checkout/recorrencia/portal", {}, { "x-usuario": "col" })).status, 403);
    const r = await s.chamar("POST", "/checkout/recorrencia/portal", {});
    assert.deepEqual([r.status, r.corpo.url], [200, "https://portal.exemplo/cus_1"]);
    assert.match(String(a.chamadas.at(-1)[2]), /\/app\/modulos$/);
    // falha do provedor não vaza detalhe
    a.portal = async () => { throw new Error("segredo interno"); };
    const f = await s.chamar("POST", "/checkout/recorrencia/portal", {});
    assert.deepEqual([f.status, JSON.stringify(f.corpo).includes("segredo interno")], [502, false]);
  } finally { s.fechar(); }
});

test("portal do cliente: sem portal no provedor a rota diz que não está disponível", async () => {
  const t = cenario(); const s = await subir(t, recorrenteDeMentira());
  try {
    Object.assign(t.tenant_subscriptions[0], { gateway: "asaas", gateway_subscription_id: "sub_1", gateway_customer_id: "cus_1", itens: [] });
    assert.equal((await s.chamar("GET", "/checkout/recorrencia")).corpo.portal, false);
    assert.equal((await s.chamar("POST", "/checkout/recorrencia/portal", {})).status, 503);
  } finally { s.fechar(); }
});

test("pagamentos e recibo: só os da própria empresa, só os confirmados, PDF de verdade", async () => {
  const t = cenario(); const a = recorrenteDeMentira();
  Object.assign(t.tenant_subscriptions[0], { gateway: "asaas", gateway_subscription_id: "sub_1", gateway_customer_id: "cus_1", itens: [] });
  const ID1 = "11111111-1111-4111-8111-111111111111", ID2 = "22222222-2222-4222-8222-222222222222", ID3 = "33333333-3333-4333-8333-333333333333";
  t.billing_events.push(
    { id: ID1, tenant_id: "cli", type: "payment_confirmed", amount_cents: 98500, created_at: "2026-12-01T12:00:00Z", gateway_ref: "x", payload: { paymentId: "in_abc12345" } },
    { id: ID2, tenant_id: "cli", type: "payment_overdue", amount_cents: 98500, created_at: "2026-11-01T12:00:00Z", gateway_ref: "y", payload: {} },
    { id: ID3, tenant_id: "outra", type: "payment_confirmed", amount_cents: 100, created_at: "2026-12-02T12:00:00Z", gateway_ref: "z", payload: {} },
  );
  const s = await subir(t, a);
  try {
    const lista = await s.chamar("GET", "/checkout/recorrencia/pagamentos");
    assert.deepEqual(lista.corpo.map((p: any) => [p.id, p.pago, p.valorCents]), [[ID1, true, 98500], [ID2, false, 98500]]);
    assert.equal((await s.chamar("GET", "/checkout/recorrencia/pagamentos", undefined, { "x-usuario": "col" })).status, 403);
    assert.equal((await s.chamar("GET", `/checkout/recorrencia/pagamentos/${ID3}/recibo.pdf`)).status, 404); // de outra empresa
    assert.equal((await s.chamar("GET", `/checkout/recorrencia/pagamentos/${ID2}/recibo.pdf`)).status, 404); // não aprovado
    assert.equal((await s.chamar("GET", "/checkout/recorrencia/pagamentos/abc/recibo.pdf")).status, 400);
  } finally { s.fechar(); }
});

test("recibo: PDF começa com %PDF e traz o número a partir do pagamento", async () => {
  const { gerarReciboPdf, numeroDoRecibo } = await import("../../server/reciboDaAssinatura.js");
  assert.equal(numeroDoRecibo("in_abc12345"), "SPY-ABC12345");
  const pdf = gerarReciboPdf({ numero: "SPY-ABC12345", empresa: "Cliente", plano: "5 usuários", valorCents: 98500, pagoEm: "2026-12-01T12:00:00Z", forma: "Cartão de crédito", referencia: "in_abc12345" });
  assert.equal(pdf.subarray(0, 4).toString(), "%PDF");
});

test("trocar cartão: só com cartão ligado; abre e conclui pelo provedor; falha não vaza detalhe", async () => {
  const t = cenario(); const a = recorrenteDeMentira();
  const cartao: any = {
    chavePublica: "pk_test_x", chamadas: [] as any[], abrir: async () => ({ clientSecret: "x" }), ativar: async () => ({ subscriptionId: "s", customerId: "c" }),
    trocarAbrir: async (c: any) => { cartao.chamadas.push(["abrir", c]); return { clientSecret: "seti_1_secret_x" }; },
    trocarConcluir: async (id: string, c: any) => { cartao.chamadas.push(["concluir", id, c]); },
  };
  a.cartaoNoSite = cartao;
  const s = await subir(t, a);
  try {
    assert.equal((await s.chamar("POST", "/checkout/recorrencia/cartao", {})).status, 409); // sem cartão ligado
    Object.assign(t.tenant_subscriptions[0], { gateway: "asaas", gateway_subscription_id: "sub_1", gateway_customer_id: "cus_1", itens: [] });
    assert.equal((await s.chamar("POST", "/checkout/recorrencia/cartao", {}, { "x-usuario": "col" })).status, 403);
    const r = await s.chamar("POST", "/checkout/recorrencia/cartao", {});
    assert.deepEqual([r.status, r.corpo.clientSecret, r.corpo.chavePublica], [200, "seti_1_secret_x", "pk_test_x"]);
    assert.deepEqual(cartao.chamadas[0], ["abrir", { tenantId: "cli", clienteId: "cus_1" }]);
    assert.equal((await s.chamar("POST", "/checkout/recorrencia/cartao/concluir", { setupIntentId: "invalido" })).status, 400);
    const ok = await s.chamar("POST", "/checkout/recorrencia/cartao/concluir", { setupIntentId: "seti_abc123456" });
    assert.equal(ok.status, 200);
    assert.deepEqual(cartao.chamadas[1], ["concluir", "seti_abc123456", { tenantId: "cli", clienteId: "cus_1", assinaturaId: "sub_1" }]);
    cartao.trocarConcluir = async () => { throw new Error("segredo interno"); };
    const f = await s.chamar("POST", "/checkout/recorrencia/cartao/concluir", { setupIntentId: "seti_abc123456" });
    assert.deepEqual([f.status, JSON.stringify(f.corpo).includes("segredo interno")], [502, false]);
  } finally { s.fechar(); }
});

test("pagamento recusado: avisa o administrador com botão de trocar cartão, uma vez por fatura; recibo no pago", async () => {
  const t = cenario(); const a = recorrenteDeMentira();
  Object.assign(t.tenant_subscriptions[0], { gateway: "asaas", gateway_subscription_id: "sub_1", itens: [] });
  const enviados: any[] = [];
  const db = banco(t);
  const livre = (_r: any, _s: any, next: any) => next();
  const saas = createSaas({ requireUser: livre, requireMaster: livre, supabase: db, supabaseService: db, supabaseUrl: "http://x", supabaseKey: "x", createUserClient: () => db, recorrente: a, enviarEmail: async (m) => { enviados.push(m); } });
  const app = express(); app.use(express.json()); app.use("/api/billing", saas.billingRouter);
  const server = app.listen(0); const base = `http://127.0.0.1:${(server.address() as any).port}/api`;
  const aviso = (event: string, payment: any) => fetch(`${base}/billing/webhook/asaas`, { method: "POST", headers: { "Content-Type": "application/json", "asaas-access-token": "segredo" }, body: JSON.stringify({ event, payment }) }).then((r) => r.status);
  const esperar = () => new Promise((r) => setTimeout(r, 50));
  try {
    assert.equal(await aviso("PAYMENT_OVERDUE", { id: "in_1", subscription: "sub_1", value: 985, recusa: { motivo: "Saldo ou limite insuficiente", cartao: "Mastercard •••• 1111", proxima: "2026-12-23T12:00:00Z" } }), 200);
    await esperar();
    assert.equal(enviados.length, 1);
    assert.equal(enviados[0].to, "ana@exemplo.com");
    assert.match(String(enviados[0].html), /Trocar cartão/);
    assert.match(String(enviados[0].html), /985,00/);
    assert.match(String(enviados[0].html), /Saldo ou limite insuficiente/);
    assert.match(String(enviados[0].html), /Mastercard •••• 1111/);
    assert.match(String(enviados[0].html), /FAT-IN1/);
    const pdfs = enviados[0].attachments.filter((x: any) => x.contentType === "application/pdf");
    assert.deepEqual(pdfs.map((x: any) => [x.content.subarray(0, 4).toString(), /^fatura-FAT-.*\.pdf$/.test(x.filename)]), [["%PDF", true]]);
    assert.ok(enviados[0].attachments.some((x: any) => x.cid === "logo-white@spy"), "a logo do SPY precisa continuar no e-mail com o PDF");
    assert.match(String(enviados[0].html), /cid:logo-white@spy/);
    // o Stripe repete o aviso a cada nova tentativa da mesma fatura: não manda de novo
    await aviso("PAYMENT_OVERDUE", { id: "in_1", subscription: "sub_1", value: 985 });
    await esperar();
    assert.equal(enviados.length, 1);
    // fatura nova, novo aviso
    await aviso("PAYMENT_OVERDUE", { id: "in_2", subscription: "sub_1", value: 985 });
    await esperar();
    assert.equal(enviados.length, 2);
    // pagamento confirmado manda o recibo, e e-mail que falha não derruba o aviso
    const ok = await aviso("PAYMENT_CONFIRMED", { id: "in_3", subscription: "sub_1", value: 985 });
    await esperar();
    assert.equal(ok, 200);
    assert.match(String(enviados[2].subject), /Pagamento confirmado/);
    assert.ok(enviados[2].attachments.some((x: any) => /^recibo-SPY-.*\.pdf$/.test(x.filename)));
    assert.ok(enviados[2].attachments.some((x: any) => x.cid === "logo-white@spy"));
  } finally { server.close(); }
});

test("fatura em PDF: só de cobrança não aprovada da própria empresa; recibo continua só do pago", async () => {
  const t = cenario(); const a = recorrenteDeMentira();
  Object.assign(t.tenant_subscriptions[0], { gateway: "asaas", gateway_subscription_id: "sub_1", gateway_customer_id: "cus_1", itens: [] });
  const PAGO = "11111111-1111-4111-8111-111111111111", RECUSADO = "22222222-2222-4222-8222-222222222222", ALHEIO = "33333333-3333-4333-8333-333333333333";
  t.billing_events.push(
    { id: PAGO, tenant_id: "cli", type: "payment_confirmed", amount_cents: 98500, created_at: "2026-12-01T12:00:00Z", gateway_ref: "a", payload: {} },
    { id: RECUSADO, tenant_id: "cli", type: "payment_overdue", amount_cents: 98500, created_at: "2026-12-05T12:00:00Z", gateway_ref: "b", payload: { paymentId: "in_9" } },
    { id: ALHEIO, tenant_id: "outra", type: "payment_overdue", amount_cents: 100, created_at: "2026-12-05T12:00:00Z", gateway_ref: "c", payload: {} },
  );
  const s = await subir(t, a);
  try {
    assert.equal((await s.chamar("GET", `/checkout/recorrencia/pagamentos/${PAGO}/fatura.pdf`)).status, 404);
    assert.equal((await s.chamar("GET", `/checkout/recorrencia/pagamentos/${ALHEIO}/fatura.pdf`)).status, 404);
    assert.equal((await s.chamar("GET", `/checkout/recorrencia/pagamentos/${RECUSADO}/recibo.pdf`)).status, 404);
    assert.equal((await s.chamar("GET", `/checkout/recorrencia/pagamentos/${RECUSADO}/fatura.pdf`, undefined, { "x-usuario": "col" })).status, 403);
    assert.equal((await s.chamar("GET", "/checkout/recorrencia/pagamentos/abc/fatura.pdf")).status, 400);
    const ok = await fetch(`${s.base}/checkout/recorrencia/pagamentos/${RECUSADO}/fatura.pdf`);
    assert.deepEqual([ok.status, ok.headers.get("content-type"), Buffer.from(await ok.arrayBuffer()).subarray(0, 4).toString()], [200, "application/pdf", "%PDF"]);
  } finally { s.fechar(); }
  const { gerarReciboPdf } = await import("../../server/reciboDaAssinatura.js");
  const f = gerarReciboPdf({ tipo: "FATURA", numero: "FAT-1", empresa: "X", plano: "5 usuários", valorCents: 98500, pagoEm: "2026-12-05T12:00:00Z", forma: "Cartão de crédito", referencia: "in_9" });
  assert.equal(f.subarray(0, 4).toString(), "%PDF");
});

test("reembolso no Stripe: registra no histórico, avisa o administrador uma vez por valor e não mexe no acesso", async () => {
  const t = cenario(); const a = recorrenteDeMentira();
  Object.assign(t.tenant_subscriptions[0], { gateway: "stripe", gateway_subscription_id: "sub_1", gateway_customer_id: "cus_1", itens: [] });
  const enviados: any[] = [];
  const db = banco(t);
  const livre = (_r: any, _s: any, next: any) => next();
  const charge = (extra: any = {}) => ({ id: "ch_1", customer: "cus_1", amount: 98500, amount_refunded: 98500, created: 1796000000, payment_method_details: { card: { brand: "visa", last4: "4242" } }, ...extra });
  const eventos: Record<string, any> = { evt_1: { id: "evt_1", type: "charge.refunded", data: { object: charge() } }, evt_2: { id: "evt_2", type: "charge.refunded", data: { object: charge({ customer: "cus_x" }) } } };
  const stripe: any = { events: { retrieve: async (id: string) => eventos[id] }, webhooks: { constructEvent: () => ({}) } };
  const saas = createSaas({ requireUser: livre, requireMaster: livre, supabase: db, supabaseService: db, supabaseUrl: "http://x", supabaseKey: "x", createUserClient: () => db, recorrente: a, stripe, enviarEmail: async (m) => { enviados.push(m); } });
  const app = express(); app.use(express.json()); app.use("/api/billing", saas.billingRouter);
  const server = app.listen(0); const base = `http://127.0.0.1:${(server.address() as any).port}/api`;
  const aviso = (id: string) => fetch(`${base}/billing/webhook/stripe`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ id }) }).then((r) => r.json());
  const esperar = () => new Promise((r) => setTimeout(r, 50));
  try {
    const r1 = await aviso("evt_1"); await esperar();
        assert.equal(r1.reembolso, true);
    assert.equal(enviados.length, 1);
    assert.equal(enviados[0].to, "ana@exemplo.com");
    assert.match(String(enviados[0].subject), /Reembolso confirmado/);
    assert.match(String(enviados[0].html), /985,00/);
    const pdf = (enviados[0].attachments || []).filter((x: any) => x.contentType === "application/pdf");
    assert.deepEqual(pdf.map((x: any) => [x.content.subarray(0, 4).toString(), /^reembolso-REE-CH1\.pdf$/.test(x.filename)]), [["%PDF", true]]); // comprovante em anexo
    assert.match(String(enviados[0].html), /Visa •••• 4242/);
    assert.match(String(enviados[0].html), /REE-CH1/);
    assert.ok(enviados[0].attachments.some((x: any) => x.cid === "logo-white@spy"));
    assert.deepEqual(t.billing_events.map((e: any) => [e.type, e.amount_cents]), [["refund", 98500]]);
    assert.equal(t.tenant_subscriptions[0].status, "active"); // acesso intacto
    assert.equal((await aviso("evt_1")).duplicate, true); await esperar();
    assert.equal(enviados.length, 1);
    assert.equal((await aviso("evt_2")).ignored, "cliente desconhecido");
  } finally { server.closeAllConnections?.(); server.close(); }
  t.billing_events[0].id = "44444444-4444-4444-8444-444444444444"; // o banco de mentira não gera UUID
  const s = await subir(t, a);
  try {
    const lista = await s.chamar("GET", "/checkout/recorrencia/pagamentos");
    assert.deepEqual(lista.corpo.map((p: any) => [p.situacao, p.valorCents]), [["reembolsado", 98500]]);
    const comp = await fetch(`${s.base}/checkout/recorrencia/pagamentos/${lista.corpo[0].id}/reembolso.pdf`);
    assert.deepEqual([comp.status, comp.headers.get("content-type"), Buffer.from(await comp.arrayBuffer()).subarray(0, 4).toString()], [200, "application/pdf", "%PDF"]);
    assert.equal((await s.chamar("GET", `/checkout/recorrencia/pagamentos/${lista.corpo[0].id}/recibo.pdf`)).status, 404); // reembolso não é recibo
  } finally { s.fechar(); }
});

test("portal do cliente: resumo, Pix em aberto da própria empresa e fatura em PDF com QR Code", async () => {
  const t = cenario();
  const OP = "44444444-4444-4444-8444-444444444444", OUTRA = "55555555-5555-4555-8555-555555555555";
  const futuro = new Date(Date.now() + 3600_000).toISOString();
  t.checkout_orders.push(
    { id: OP, token: "tk1", status: "pending", kind: "renewal", tenant_id: "cli", total_cents: 98600, pix_payload: "00020126580014br.gov.bcb.pix0136pix@exemplo.com5204000053039865406986.005802BR5905SPY6006PALMAS62070503***6304ABCD", expires_at: futuro, created_at: new Date().toISOString(), txid: "STRIPE:pi_1" },
    { id: OUTRA, token: "tk2", status: "pending", kind: "renewal", tenant_id: "outra", total_cents: 5000, pix_payload: "pixalheio", expires_at: futuro, created_at: new Date().toISOString(), txid: "x" },
  );
  const s = await subir(t, null); // sem Stripe: quem paga por Pix também tem portal
  try {
    const r = await s.chamar("GET", "/checkout/portal");
    assert.equal(r.status, 200);
    assert.equal(r.corpo.temAssinatura, true);
    assert.equal(r.corpo.plano, "5 usuários");
    assert.equal(r.corpo.forma, "pix");
    assert.equal(r.corpo.podePagarPorPix, true);
    assert.equal(r.corpo.aberto.id, OP);
    assert.equal(r.corpo.aberto.automatico, true);
    assert.equal(r.corpo.aberto.valorCents, 98600);
    assert.equal((await s.chamar("GET", "/checkout/portal", undefined, { "x-usuario": "col" })).status, 403);
    const pdf = await fetch(`${s.base}/checkout/portal/pix/${OP}/fatura.pdf`);
    assert.equal(pdf.status, 200);
    const bytes = Buffer.from(await pdf.arrayBuffer());
    assert.equal(bytes.subarray(0, 4).toString(), "%PDF");
    assert.ok(bytes.length > 5000);
    assert.equal((await s.chamar("GET", `/checkout/portal/pix/${OUTRA}/fatura.pdf`)).status, 404); // de outra empresa
    assert.equal((await s.chamar("GET", "/checkout/portal/pix/abc/fatura.pdf")).status, 404);
  } finally { s.fechar(); }
});

test("dados de cobrança: só o administrador, CPF/CNPJ e e-mail conferidos, dados limpos", async () => {
  const t = cenario();
  const s = await subir(t, null);
  try {
    const bom = { nome: "Empresa Exemplo LTDA", documento: "11.222.333/0001-81", email: "Fin@Exemplo.com", telefone: "(63) 99999-0000", cep: "77000-000", endereco: "Quadra 104 Sul", numero: "10", cidade: "Palmas", uf: "to" };
    assert.equal((await s.chamar("PUT", "/checkout/portal/dados", bom, { "x-usuario": "col" })).status, 403);
    assert.equal((await s.chamar("PUT", "/checkout/portal/dados", { ...bom, documento: "11.222.333/0001-82" })).status, 400); // dígito errado
    assert.equal((await s.chamar("PUT", "/checkout/portal/dados", { ...bom, email: "sem-arroba" })).status, 400);
    const ok = await s.chamar("PUT", "/checkout/portal/dados", bom);
    assert.equal(ok.status, 200);
    assert.equal(ok.corpo.dados.documento, "11222333000181");
    assert.equal(ok.corpo.dados.email, "fin@exemplo.com");
    assert.equal(ok.corpo.dados.uf, "TO");
    assert.equal((await s.chamar("GET", "/checkout/portal")).corpo.dados.nome, "Empresa Exemplo LTDA");
  } finally { s.fechar(); }
});

test("cancelamento pelo cliente: só o administrador, motivo obrigatório, acesso segue e dá para desfazer", async () => {
  const t = cenario();
  const s = await subir(t, null);
  try {
    assert.equal((await s.chamar("POST", "/checkout/portal/cancelamento", { motivo: "bobagem" })).status, 400);
    assert.equal((await s.chamar("POST", "/checkout/portal/cancelamento", { motivo: "preco" }, { "x-usuario": "col" })).status, 403);
    assert.equal((await s.chamar("POST", "/checkout/portal/cancelamento", { motivo: "preco", detalhe: "Caro agora" })).status, 200);
    const p = await s.chamar("GET", "/checkout/portal");
    assert.equal(p.corpo.cancelamento.motivo, "preco");
    assert.equal(t.tenant_subscriptions[0].status, "active"); // o acesso não muda: vale até o fim do período
    assert.equal((await s.chamar("POST", "/checkout/portal/cancelamento", { motivo: "preco" })).status, 200); // repetir não duplica
    assert.equal(t.billing_events.filter((e) => e.payload?.action === "cancelamento_pedido").length, 1);
    assert.equal((await s.chamar("DELETE", "/checkout/portal/cancelamento")).status, 200);
    assert.equal((await s.chamar("GET", "/checkout/portal")).corpo.cancelamento, null);
  } finally { s.fechar(); }
});

function comPlanos(t: Record<string, any[]>) {
  t.subscription_plans = [
    { id: "p1", code: "individual", name: "1 usuário", price_cents: 19700, billing_interval: "monthly", active: true, show_on_site: true, sort_order: 1, limits: { users: 1 } },
    { id: "p5", code: "autopilot", name: "5 usuários", price_cents: 98500, billing_interval: "monthly", active: true, show_on_site: true, sort_order: 3, limits: { users: 5 }, product_id: "prod5" },
    { id: "p10", code: "autonomous", name: "10 usuários", price_cents: 197000, billing_interval: "monthly", active: true, show_on_site: true, sort_order: 4, limits: { users: 10 } },
  ];
  t.tenant_subscriptions[0].itens = [];
  return t;
}

test("troca de plano: subir vale já e a diferença proporcional fica para a próxima cobrança; descer só com vagas e no fim do período", async () => {
  const t = comPlanos(cenario());
  (globalThis as any).__planos = [];
  const s = await subir(t, null);
  try {
    assert.equal((await s.chamar("GET", "/checkout/portal/planos", undefined, { "x-usuario": "col" })).status, 403);
    const v = (await s.chamar("GET", "/checkout/portal/planos")).corpo;
    assert.equal(v.podeTrocar, true);
    const por = Object.fromEntries(v.lista.map((p: any) => [p.code, p]));
    assert.equal(por.autopilot.direcao, "atual");
    assert.equal(por.autonomous.direcao, "subir");
    assert.ok(por.autonomous.ajusteCents > 64000 && por.autonomous.ajusteCents < 66500, `ajuste ${por.autonomous.ajusteCents}`); // ~20 de 30 dias da diferença de R$ 985
    assert.equal(por.individual.direcao, "descer");
    assert.match(por.individual.impedimento, /2 usuários ativos/); // 2 usuários e o plano de 1 só permite 1

    assert.equal((await s.chamar("POST", "/checkout/portal/plano", { codigo: "autopilot" })).status, 409); // já é o plano
    assert.equal((await s.chamar("POST", "/checkout/portal/plano", { codigo: "individual" })).status, 409); // sem vaga
    assert.equal((await s.chamar("POST", "/checkout/portal/plano", { codigo: "x y" })).status, 400);
    const r = await s.chamar("POST", "/checkout/portal/plano", { codigo: "autonomous" });
    assert.equal(r.status, 200);
    assert.equal(r.corpo.quando, "agora");
    assert.deepEqual((globalThis as any).__planos.map((a: any[]) => [a[1], a[3]]), [["p10", { manterSituacao: true }]]);
    const depois = (await s.chamar("GET", "/checkout/portal/planos")).corpo;
    assert.ok(depois.ajuste.cents > 64000); // ficou para a próxima cobrança
  } finally { s.fechar(); delete (globalThis as any).__planos; }
});

test("descer de plano: fica agendado, pode ser desfeito e a rotina diária aplica quando o período está acabando", async () => {
  const t = comPlanos(cenario());
  t.users.find((u) => u.id === "col")!.active = false; // sobra 1 usuário ativo
  const s = await subir(t, null);
  try {
    const r = await s.chamar("POST", "/checkout/portal/plano", { codigo: "individual" });
    assert.equal(r.status, 200);
    assert.equal(r.corpo.quando, "depois");
    assert.equal(t.tenant_subscriptions[0].plan_id, "p5"); // nada muda agora
    assert.equal((await s.chamar("GET", "/checkout/portal/planos")).corpo.agendada.codigo, "individual");
    assert.equal((await s.chamar("DELETE", "/checkout/portal/plano/agendado")).status, 200);
    assert.equal((await s.chamar("GET", "/checkout/portal/planos")).corpo.agendada, null);
    assert.equal((await s.chamar("POST", "/checkout/portal/plano", { codigo: "individual" })).status, 200);
  } finally { s.fechar(); }
  const chamadas: any[] = [];
  const rec = createRecorrencia({ db: banco(t) as any, recorrente: null, publicAppUrl: "https://exemplo.com", catalogo: async () => [], aplicarPlano: async (...a) => { chamadas.push(a); } });
  assert.equal(await rec.aplicarTrocasAgendadas(), 0); // faltam 20 dias: ainda não
  t.tenant_subscriptions[0].current_period_end = new Date(Date.now() + 6 * 3600_000).toISOString();
  assert.equal(await rec.aplicarTrocasAgendadas(), 1);
  assert.deepEqual(chamadas.map((a) => [a[0], a[1]]), [["cli", "p1"]]);
  assert.equal(t.app_settings.filter((l) => l.key === "troca_de_plano_agendada").length, 0);
  assert.equal(await rec.aplicarTrocasAgendadas(), 0); // não aplica duas vezes
});

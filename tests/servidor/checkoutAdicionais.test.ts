import { test } from "node:test";
import assert from "node:assert/strict";
import express from "express";
import { createCheckoutRouter } from "../../server/checkout.js";
import { escolherItens, itensDosPassos, jaAtivo, precoDoCiclo, proporcional, skuDoModulo, unirItens, ITENS_SPY, SOBRE_O_MODULO } from "../../src/lib/catalogoSpy.js";

/** Banco de mentira com o suficiente do supabase-js para o checkout: filtros, insert, update e maybeSingle. */
function banco(tabelas: Record<string, any[]>) {
  let seq = 0;
  const consulta = (nome: string) => {
    const filtros: ((r: any) => boolean)[] = [];
    let patch: any = null, novas: any[] | null = null, limite = Infinity;
    const linhas = () => (tabelas[nome] ||= []);
    const rodar = () => {
      if (novas) { const comId = novas.map((r) => ({ id: `${nome}-${++seq}`, created_at: new Date().toISOString(), status: nome === "checkout_orders" ? "pending" : r.status, ...r })); linhas().push(...comId); return comId; }
      const achadas = linhas().filter((r) => filtros.every((f) => f(r))).slice(0, limite);
      if (patch) achadas.forEach((r) => Object.assign(r, patch));
      return achadas;
    };
    const q: any = {
      select: () => q, order: () => q, or: () => q, gte: () => q, lte: () => q, range: () => q,
      limit: (n: number) => { limite = n; return q; },
      eq: (c: string, v: any) => { filtros.push((r) => r[c] === v); return q; },
      neq: (c: string, v: any) => { filtros.push((r) => r[c] !== v); return q; },
      in: (c: string, v: any[]) => { filtros.push((r) => v.includes(r[c])); return q; },
      is: (c: string, v: any) => { filtros.push((r) => (r[c] ?? null) === v); return q; },
      lt: (c: string, v: any) => { filtros.push((r) => r[c] < v); return q; },
      ilike: (c: string, v: string) => { filtros.push((r) => String(r[c]).toLowerCase() === v.toLowerCase()); return q; },
      contains: (c: string, v: any) => { filtros.push((r) => Object.entries(v).every(([k, x]) => r[c]?.[k] === x)); return q; },
      insert: (r: any) => { novas = Array.isArray(r) ? r : [r]; return q; },
      update: (p: any) => { patch = p; return q; },
      upsert: (r: any) => { const achada = linhas().find((x) => x.id === r.id); if (achada) Object.assign(achada, r); else linhas().push({ ...r }); return q; },
      maybeSingle: async () => ({ data: rodar()[0] ?? null, error: null }),
      single: async () => ({ data: rodar()[0] ?? null, error: null }),
      then: (ok: any, no: any) => Promise.resolve({ data: rodar(), error: null, count: 0 }).then(ok, no),
    };
    return q;
  };
  return { from: consulta, rpc: async () => ({ data: null, error: null }) } as any;
}

const DONO = "dono";
const produto = (sku: string, price: number, impl: number) => ({ sku, name: `S.P.Y. | ${sku}`, description: "", price, implementation_fee: impl, tenant_id: DONO, active: true });
function cenario() {
  const daquiA15Dias = new Date(Date.now() + 15 * 86_400_000).toISOString();
  const t: Record<string, any[]> = {
    subscription_plans: [{ id: "p5", code: "autopilot", name: "5 usuários", price_cents: 98500, setup_price_cents: 450000, billing_interval: "monthly", active: true, product_id: "prod5", features: [] }],
    products: [{ id: "prod5", tenant_id: DONO, sku: "PLANO", price: 985, active: true }, produto("SPY-ADD-RADAR", 99.9, 150), produto("SPY-ADD-USUARIO", 197, 0), produto("SPY-MOD-FINANCEIRO", 149.9, 900), { ...produto("SPY-MOD-BI", 1, 0), tenant_id: "outra-empresa" }],
    checkout_config: [{ id: "main", active: true, pix_key: "pix@exemplo.com", receiver_name: "SPY", receiver_city: "PALMAS", notify_email: "", single_plan_code: null }],
    checkout_promos: [],
    checkout_orders: [],
    users: [{ id: "adm", name: "Ana", email: "ana@exemplo.com", tenant_id: "cli", is_tenant_admin: true, is_master: false, active: true }, { id: "col", name: "Caio", email: "caio@exemplo.com", tenant_id: "cli", is_tenant_admin: false, is_master: false, active: true }],
    tenants: [{ id: "cli", name: "Cliente", modules: { crm: true, financeiro: true } }],
    tenant_subscriptions: [{ tenant_id: "cli", status: "active", gateway: "manual", ciclo: "monthly", current_period_end: daquiA15Dias, plan_id: "p5", plan: { code: "autopilot", name: "5 usuários" }, itens: [{ sku: "SPY-ADD-USUARIO", nome: "Usuário", qtd: 1, mensalCents: 19700, implCents: 0 }] }],
    billing_events: [], app_settings: [],
  };
  return t;
}

async function subir(t: Record<string, any[]>, cobrancaPix: any = null) {
  const app = express();
  app.use(express.json());
  const router = createCheckoutRouter({
    requireUser: (req: any, _res: any, next: any) => { req.user = { id: String(req.headers["x-usuario"] || "adm") }; next(); },
    requireMaster: (_r: any, _s: any, next: any) => next(),
    supabaseService: banco(t), provisionPlan: async () => ({ planCode: "x", status: "active" }), publicAppUrl: "https://exemplo.com", cobrancaPix,
  });
  app.use("/api/checkout", router);
  const server = app.listen(0);
  const base = `http://127.0.0.1:${(server.address() as any).port}/api/checkout`;
  const post = async (caminho: string, corpo: any, usuario = "adm") => {
    const r = await fetch(base + caminho, { method: "POST", headers: { "Content-Type": "application/json", "x-usuario": usuario }, body: JSON.stringify(corpo) });
    return { status: r.status, corpo: (await r.json()) as any };
  };
  const put = async (caminho: string, corpo: any) => {
    const r = await fetch(base + caminho, { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify(corpo) });
    return { status: r.status, corpo: (await r.json()) as any };
  };
  const get = async (caminho: string) => (await (await fetch(base + caminho)).json()) as any;
  return { post, put, get, receberDaCobranca: router.receberDaCobranca, venderPorFora: router.venderPorFora, fechar: () => server.close() };
}

test("contas: anual com 20% de desconto, proporcional e soma sem remover nada", () => {
  assert.equal(precoDoCiclo(98500, "yearly"), 945600);
  assert.equal(precoDoCiclo(98500, "monthly"), 98500);
  const agora = Date.parse("2026-11-01T00:00:00Z");
  assert.equal(proporcional(30000, "2026-11-16T00:00:00Z", "monthly", agora), 15000);
  assert.equal(proporcional(30000, null, "monthly", agora), 30000);
  assert.equal(proporcional(30000, "2027-06-01T00:00:00Z", "monthly", agora), 30000);
  const item = (sku: string, qtd: number) => ({ sku, nome: sku, qtd, mensalCents: 100, implCents: 0 });
  assert.deepEqual(unirItens([item("SPY-ADD-USUARIO", 2), item("SPY-ADD-RADAR", 1)], [item("SPY-ADD-USUARIO", 1)], "somar").map((i) => [i.sku, i.qtd]), [["SPY-ADD-USUARIO", 3], ["SPY-ADD-RADAR", 1]]);
});

test("itens: preço é sempre o do catálogo; desconhecido é ignorado; módulo não repete", () => {
  const cat = [{ sku: "SPY-ADD-RADAR", nome: "Radar", descricao: "", mensalCents: 9990, implCents: 15000 }];
  assert.deepEqual(escolherItens([{ sku: "SPY-ADD-RADAR", qtd: 7, mensalCents: 1 }, { sku: "__proto__", qtd: 1 }, { sku: "OUTRO", qtd: 1 }], cat), [{ sku: "SPY-ADD-RADAR", nome: "Radar", qtd: 1, mensalCents: 9990, implCents: 15000 }]);
  assert.equal(jaAtivo("SPY-ADD-RADAR", { radar: true }), false);
  assert.equal(jaAtivo("SPY-ADD-RADAR", { radar: true, radar_grupos: true }), true);
  assert.equal(jaAtivo("SPY-ADD-USUARIO", { agente_secreto: true, aurora: true }), false);
  for (const sku of Object.keys(ITENS_SPY)) { assert.ok(SOBRE_O_MODULO[sku], sku); for (const m of ITENS_SPY[sku].modulos) assert.ok(skuDoModulo(m), m); }
  assert.equal(skuDoModulo("financeiro"), "SPY-MOD-FINANCEIRO");
  assert.equal(skuDoModulo("dev"), null);
});

test("checkout público: anual com adicional é calculado no servidor e gravado no pedido", async () => {
  const t = cenario(); const s = await subir(t);
  try {
    const itens = [{ sku: "SPY-ADD-RADAR", qtd: 1, mensalCents: 1 }, { sku: "SPY-MOD-BI", qtd: 1 }];
    const q = await s.post("/quote", { planCode: "autopilot", ciclo: "yearly", itens });
    assert.equal(q.status, 200);
    assert.deepEqual([q.corpo.priceCents, q.corpo.itensCents, q.corpo.setupCents, q.corpo.totalCents, q.corpo.itens.length], [945600, 95904, 465000, 1506504, 1]); // BI de outra empresa não entra
    const o = await s.post("/order", { planCode: "autopilot", ciclo: "yearly", itens, nome: "Novo Cliente", empresa: "Nova", email: "novo@exemplo.com", telefone: "63999999999", documento: "11144477735", consentimento: true, totalCents: 100 });
    assert.equal(o.status, 200);
    const p = t.checkout_orders[0];
    assert.deepEqual([p.total_cents, p.price_cents, p.ciclo, p.itens[0].sku, p.kind], [1506504, 1041504, "yearly", "SPY-ADD-RADAR", "new"]);
  } finally { s.fechar(); }
});

test("adicionais: só o administrador; cobra proporcional; libera uma vez sem mexer no vencimento", async () => {
  const t = cenario(); const s = await subir(t);
  try {
    assert.equal((await s.post("/addon-order", { itens: [{ sku: "SPY-ADD-RADAR", qtd: 1 }] }, "col")).status, 403);
    assert.equal((await s.post("/addon-order", { itens: [{ sku: "SPY-MOD-FINANCEIRO", qtd: 1 }] })).status, 400); // já tem
    const itens = [{ sku: "SPY-ADD-RADAR", qtd: 1 }, { sku: "SPY-ADD-USUARIO", qtd: 2 }];
    const o = await s.post("/addon-order", { itens });
    assert.equal(o.status, 200);
    const p = t.checkout_orders[0];
    assert.equal(p.kind, "addon");
    assert.ok(p.total_cents > 15000 + 24000 && p.total_cents < 15000 + 25300, `metade do mês + implantação: ${p.total_cents}`);
    assert.equal(t.tenants[0].modules.radar, undefined); // nada liberado antes do pagamento

    const fim = t.tenant_subscriptions[0].current_period_end;
    assert.equal((await s.post(`/admin/orders/${p.id}/confirm`, {})).status, 200);
    await s.post(`/admin/orders/${p.id}/confirm`, {});
    assert.deepEqual([t.tenants[0].modules.radar, t.tenants[0].modules.radar_grupos, t.tenants[0].modules.financeiro], [true, true, true]);
    assert.deepEqual(t.tenant_subscriptions[0].itens.map((i: any) => [i.sku, i.qtd]), [["SPY-ADD-USUARIO", 3], ["SPY-ADD-RADAR", 1]]);
    assert.equal(t.tenant_subscriptions[0].current_period_end, fim);
    assert.equal(t.billing_events.length, 1);
    assert.ok(p.fulfilled_at);
  } finally { s.fechar(); }
});

test("adicionais: assinatura vencida precisa renovar antes", async () => {
  const t = cenario(); t.tenant_subscriptions[0].status = "suspended"; const s = await subir(t);
  try { assert.equal((await s.post("/addon-quote", { itens: [] })).status, 409); } finally { s.fechar(); }
});

test("checkout novo: usuário adicional junto dos planos; nos adicionais, só Radar e Júlia", () => {
  const catalogo = Object.keys(ITENS_SPY).map((sku) => ({ sku }));
  const { doPlano, adicionais } = itensDosPassos(catalogo);
  assert.deepEqual(doPlano.map((i) => i.sku), ["SPY-ADD-USUARIO"]);
  assert.deepEqual(adicionais.map((i) => i.sku), ["SPY-ADD-RADAR", "SPY-ADD-JULIA"]);
});

test("checkout novo: item marcado no link aparece nos adicionais e o usuário adicional não se repete", () => {
  const catalogo = Object.keys(ITENS_SPY).map((sku) => ({ sku }));
  const { adicionais } = itensDosPassos(catalogo, ["SPY-MOD-FINANCEIRO", "SPY-ADD-USUARIO"]);
  assert.deepEqual(adicionais.map((i) => i.sku), ["SPY-ADD-RADAR", "SPY-ADD-JULIA", "SPY-MOD-FINANCEIRO"]);
});

test("editor: textos e lugares são gravados no checkout e chegam à página pública", async () => {
  const t = cenario(); const s = await subir(t);
  try {
    assert.equal((await s.put("/admin/pagina", { pagina: { textos: { titulo: "Assine" } } })).status, 200);
    assert.equal((await s.put("/admin/pagina", { pagina: { lugares: { "SPY-MOD-FINANCEIRO": "lista" } } })).status, 200);
    assert.deepEqual(t.checkout_config[0].pagina, { textos: { titulo: "Assine" }, lugares: { "SPY-MOD-FINANCEIRO": "lista" } });
    assert.equal(t.checkout_config[0].pix_key, "pix@exemplo.com");
    const r = await s.get("/plans");
    assert.equal(r.pagina.textos.titulo, "Assine");
    assert.equal(r.pagina.lugares["SPY-MOD-FINANCEIRO"], "lista");
  } finally { s.fechar(); }
});

test("editor: preço do plano muda no plano e no produto; valor inválido não grava", async () => {
  const t = cenario(); const s = await subir(t);
  try {
    for (const priceCents of [0, -1, "985", null, 99]) assert.equal((await s.put("/admin/planos/p5", { nome: "5 usuários", priceCents, setupCents: 0 })).status, 400, String(priceCents));
    assert.equal(t.subscription_plans[0].price_cents, 98500);
    const r = await s.put("/admin/planos/p5", { nome: "Time", tagline: "x", features: ["CRM", " "], priceCents: 100000, setupCents: 200000, showOnSite: true, highlight: true, sortOrder: 2 });
    assert.equal(r.status, 200);
    const p = t.subscription_plans[0];
    assert.deepEqual([p.name, p.price_cents, p.setup_price_cents, p.features, p.show_on_site], ["Time", 100000, 200000, ["CRM"], true]);
    assert.equal(t.products.find((x) => x.id === "prod5")!.price, 1000);
  } finally { s.fechar(); }
});

test("editor: implantação muda no produto ligado ao plano; se outro plano usa o mesmo, recusa", async () => {
  const t = cenario();
  t.products.find((x) => x.id === "prod5")!.linked_product_ids = ["impl5"];
  t.products.push({ id: "impl5", tenant_id: DONO, sku: "IMPL", category: "Implantação", price: 4500 });
  const s = await subir(t);
  try {
    const corpo = { nome: "5 usuários", priceCents: 98500, setupCents: 500000 };
    assert.equal((await s.put("/admin/planos/p5", corpo)).status, 200);
    assert.deepEqual([t.products.find((x) => x.id === "impl5")!.price, t.subscription_plans[0].setup_price_cents], [5000, 500000]);
    t.subscription_plans.push({ id: "p10", name: "10 usuários", product_id: "prod10", active: true });
    t.products.push({ id: "prod10", tenant_id: DONO, price: 1970, linked_product_ids: ["impl5"] });
    const r = await s.put("/admin/planos/p5", { ...corpo, setupCents: 100000 });
    assert.equal(r.status, 409);
    assert.match(r.corpo.error, /10 usuários/);
    assert.equal(t.products.find((x) => x.id === "impl5")!.price, 5000);
    // sem mudar a implantação, o resto salva normalmente
    assert.equal((await s.put("/admin/planos/p5", { ...corpo, nome: "Cinco" })).status, 200);
  } finally { s.fechar(); }
});

test("editor: adicional muda no produto da empresa dona, mantendo o prefixo; SKU de fora é recusado", async () => {
  const t = cenario(); t.products.forEach((p, i) => { p.id ||= `item${i}`; });
  const s = await subir(t);
  try {
    assert.equal((await s.put("/admin/itens/PLANO", { nome: "x", mensalCents: 1000, implCents: 0 })).status, 404);
    assert.equal((await s.put("/admin/itens/SPY-ADD-RADAR", { nome: "x", mensalCents: 0, implCents: 0 })).status, 400);
    assert.equal((await s.put("/admin/itens/SPY-ADD-RADAR", { nome: "Radar novo", descricao: "Busca", mensalCents: 12990, implCents: 0 })).status, 200);
    const p = t.products.find((x) => x.sku === "SPY-ADD-RADAR")!;
    assert.deepEqual([p.name, p.description, p.price, p.implementation_fee], ["S.P.Y. | Radar novo", "Busca", 129.9, 0]);
    assert.equal(t.products.find((x) => x.sku === "SPY-MOD-BI")!.price, 1); // produto de outra empresa não muda
  } finally { s.fechar(); }
});

test("cupom: a data de validade vale até o fim do dia em Brasília; data completa passa como está", async () => {
  const t = cenario(); const s = await subir(t);
  try {
    assert.equal((await s.post("/admin/promos", { code: "LANCAMENTO", amountOffCents: 100000, validUntil: "2026-12-31" })).status, 200);
    assert.equal(t.checkout_promos[0].valid_until, "2027-01-01T02:59:59.000Z");
    assert.equal((await s.post("/admin/promos", { code: "OUTRO", percentOff: 10, validUntil: "2026-12-31T12:00:00.000Z" })).status, 200);
    assert.equal(t.checkout_promos[1].valid_until, "2026-12-31T12:00:00.000Z");
  } finally { s.fechar(); }
});

/** Asaas de mentira: guarda o que foi criado e cancelado; o teste muda o estado do pagamento. */
function recorrenteDeMentira(falha = false) {
  const a = {
    criadas: [] as any[], canceladas: [] as string[], pagamento: { status: "PENDING", value: 0 } as any,
    async criar(c: any) { if (falha) throw new Error("fora do ar"); a.criadas.push(c); a.pagamento = { status: "PENDING", value: c.valorCents / 100, externalReference: c.referencia }; return { id: `pay_${a.criadas.length}`, copiaECola: "00020101-pix-do-asaas" }; },
    async consultar(id: string) { return { id, ...a.pagamento }; },
    async cancelar(id: string) { a.canceladas.push(id); },
    async testar() {},
  };
  return a;
}
const compra = { planCode: "autopilot", nome: "Ana Cliente", empresa: "Cliente", email: "ana@exemplo.com", telefone: "63999999999", documento: "11144477735", consentimento: true };

test("asaas: o Pix do pedido é o da cobrança, com o valor calculado no servidor", async () => {
  const t = cenario(); const a = recorrenteDeMentira(); const s = await subir(t, a);
  try {
    const r = await s.post("/order", { ...compra, totalCents: 1 });
    assert.equal(r.status, 200);
    assert.deepEqual([r.corpo.automatico, r.corpo.pixPayload], [true, "00020101-pix-do-asaas"]);
    const p = t.checkout_orders[0];
    assert.deepEqual([p.txid, a.criadas[0].valorCents, a.criadas[0].referencia], ["ASAAS:pay_1", p.total_cents, `ck:${p.token}`]);
    assert.equal((await s.get(`/order/${p.token}`)).automatico, true);
  } finally { s.fechar(); }
});

test("asaas fora do ar: a venda segue com o Pix direto e comprovante", async () => {
  const t = cenario(); const s = await subir(t, recorrenteDeMentira(true));
  try {
    const r = await s.post("/order", compra);
    assert.equal(r.status, 200);
    assert.equal(r.corpo.automatico, false);
    assert.match(r.corpo.pixPayload, /br\.gov\.bcb\.pix/);
    assert.equal((await s.post(`/order/${r.corpo.token}/paid`, {})).status, 400);
  } finally { s.fechar(); }
});

test("asaas: só libera com o pagamento confirmado na consulta e no valor certo; repetido não libera duas vezes", async () => {
  const t = cenario(); const a = recorrenteDeMentira(); const s = await subir(t, a);
  try {
    const { corpo } = await s.post("/order", compra);
    const aviso = { externalReference: `ck:${corpo.token}`, status: "RECEIVED" };
    // o aviso diz "recebido", mas a consulta diz pendente
    assert.equal(await s.receberDaCobranca(aviso), true);
    assert.equal(t.checkout_orders[0].status, "pending");
    assert.equal((await s.post(`/order/${corpo.token}/paid`, {})).status, 409);
    a.pagamento = { ...a.pagamento, status: "RECEIVED", value: 1 };
    await s.receberDaCobranca(aviso);
    assert.equal(t.checkout_orders[0].status, "pending");
    a.pagamento.value = corpo.totalCents / 100;
    await s.receberDaCobranca(aviso);
    await s.receberDaCobranca(aviso);
    assert.equal(t.checkout_orders[0].status, "paid");
    assert.ok(t.checkout_orders[0].fulfilled_at);
    assert.equal(t.billing_events.filter((e) => e.type === "payment_confirmed").length, 1);
    assert.equal(await s.receberDaCobranca({ externalReference: "outra-coisa" }), false);
  } finally { s.fechar(); }
});

test("asaas: pedido pago não é cancelado; pedido aberto cancelado apaga a cobrança", async () => {
  const t = cenario(); const a = recorrenteDeMentira(); const s = await subir(t, a);
  try {
    await s.post("/order", compra);
    const id = t.checkout_orders[0].id ?? (t.checkout_orders[0].id = "o1");
    a.pagamento.status = "CONFIRMED";
    assert.equal((await s.post(`/admin/orders/${id}/cancel`, {})).status, 409);
    a.pagamento.status = "PENDING";
    assert.equal((await s.post(`/admin/orders/${id}/cancel`, {})).status, 200);
    assert.deepEqual(a.canceladas, ["pay_1"]);
  } finally { s.fechar(); }
});


test("venda por fora (HeroSpark): libera uma vez só e assinatura não recebe cobrança por Pix", async () => {
  const t = cenario(); const s = await subir(t);
  try {
    const venda = { referencia: "hs-1", planoCode: "autopilot", ciclo: "monthly" as const, assinatura: true, nome: "Ana", email: "ana@exemplo.com", telefone: "63999999999", documento: "", valorCents: 98500 };
    assert.equal((await s.venderPorFora(venda)).status, "liberado");
    assert.equal((await s.venderPorFora(venda)).status, "repetido");
    assert.equal(t.checkout_orders.length, 1);
    assert.deepEqual([t.checkout_orders[0].status, t.checkout_orders[0].txid, t.checkout_orders[0].kind], ["paid", "HEROSPARK:hs-1", "renewal"]);
    assert.equal(t.tenant_subscriptions[0].gateway, "herospark");
    assert.equal((await s.venderPorFora({ ...venda, referencia: "hs-2", planoCode: "nao-existe" })).status, "pendente");
  } finally { s.fechar(); }
});

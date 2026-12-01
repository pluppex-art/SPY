import { test } from "node:test";
import assert from "node:assert/strict";
import express from "express";
import { createHeroSparkRouter, type VendaExterna } from "../../server/herospark.js";
import { EVENTOS_HEROSPARK, corpoDoWebhook, lerAviso, lerVendaHeroSpark } from "../../src/lib/herospark.js";

test("corpo do webhook vira JSON válido quando a HeroSpark preenche as variáveis", () => {
  for (const e of EVENTOS_HEROSPARK) {
    const preenchido = JSON.parse(corpoDoWebhook(e.id).replace(/\{\{[^}]+\}\}/g, "123"));
    assert.equal(preenchido.evento, e.id);
    assert.equal(preenchido.valor_centavos, "123");
  }
});

test("leitura do aviso: centavos, variável não preenchida conta como vazia, exige contato", () => {
  const a = lerAviso({ evento: "pagamento_confirmado", pagamento_id: "p1", valor_centavos: "", oferta_centavos: "15000", forma: "pix", nome: "Ana", email: "ANA@exemplo.com", documento: "111.444.777-35", utm_source: "{{ utm_source }}" });
  assert.ok(!("erro" in a));
  assert.deepEqual([a.valorCents, a.email, a.forma, a.documento, a.utm], [15000, "ana@exemplo.com", "Pix", "11144477735", {}]);
  assert.ok("erro" in lerAviso({ evento: "pagamento_confirmado", nome: "x" }));
  assert.ok("erro" in lerAviso({ evento: "inventado", email: "a@b.co" }));
  assert.equal(lerVendaHeroSpark({ produtos: [{ produto: "", plano: "x" }, { produto: "9", plano: "Autopilot", minimoCents: -1 }] }).produtos[0].plano, "autopilot");
});

/** Banco de mentira com o que a entrada da HeroSpark usa (inclusive filtro em campo JSON). */
function banco(t: Record<string, any[]>) {
  const consulta = (nome: string) => {
    const filtros: ((r: any) => boolean)[] = [];
    let patch: any = null, novas: any[] | null = null, apagar = false;
    const linhas = () => (t[nome] ||= []);
    const valor = (r: any, c: string) => { const [col, campo] = c.split("->>"); return campo ? r[col]?.[campo] : r[col]; };
    const rodar = () => {
      if (novas) { linhas().push(...novas.map((r) => ({ ...r }))); return novas; }
      const achadas = linhas().filter((r) => filtros.every((f) => f(r)));
      if (apagar) t[nome] = linhas().filter((r) => !achadas.includes(r));
      if (patch) achadas.forEach((r) => Object.assign(r, patch));
      return achadas;
    };
    const q: any = {
      select: () => q, order: () => q, limit: () => q, like: () => q,
      eq: (c: string, v: any) => { filtros.push((r) => valor(r, c) === v); return q; },
      is: (c: string, v: any) => { filtros.push((r) => (r[c] ?? null) === v); return q; },
      in: (c: string, v: any[]) => { filtros.push((r) => v.includes(r[c])); return q; },
      ilike: (c: string, v: string) => { filtros.push((r) => String(r[c] ?? "").toLowerCase() === v.toLowerCase()); return q; },
      insert: (r: any) => { novas = Array.isArray(r) ? r : [r]; return q; },
      update: (p: any) => { patch = p; return q; },
      delete: () => { apagar = true; return q; },
      upsert: (r: any) => { const achada = linhas().find((x) => (r.id ? x.id === r.id : x.tenant_id === r.tenant_id && x.key === r.key)); if (achada) Object.assign(achada, r); else linhas().push({ ...r }); return q; },
      maybeSingle: async () => ({ data: rodar()[0] ?? null, error: null }),
      then: (ok: any, no: any) => Promise.resolve({ data: rodar(), error: null }).then(ok, no),
    };
    return q;
  };
  return { from: consulta } as any;
}

const SENHA_EMPRESA = `hs_${"a".repeat(48)}`;
const SENHA_SPY = `hs_${"b".repeat(48)}`;
async function subir() {
  const t: Record<string, any[]> = {
    app_settings: [{ tenant_id: "loja", key: "integracoes_herospark", value: { token: SENHA_EMPRESA } }],
    checkout_config: [{ id: "main", herospark: { ativo: true, token: SENHA_SPY, produtos: [{ produto: "77", plano: "autopilot", ciclo: "monthly", minimoCents: 98500 }] } }],
    crm_funis: ["loja", "spy"].map((id) => ({ id: `f-${id}`, tenant_id: id, tipo: "comercial", etapas: ["Novo Lead", "Proposta", "Ganho"], ativo: true })),
    leads: [], lead_activities: [], lead_contatos: [], subscription_plans: [{ code: "autopilot", name: "5 usuários", price_cents: 98500, active: true }],
  };
  const vendas: VendaExterna[] = [], avisos: string[] = [];
  const app = express();
  app.use(express.json());
  const passa = (req: any, _res: any, next: any) => { req.tenantId = "loja"; next(); };
  app.use("/api/herospark", createHeroSparkRouter({
    db: banco(t), requireUser: passa, requireMaster: passa, requireTenantAdmin: passa, empresaSelecionada: passa, publicAppUrl: "https://exemplo.com", empresaVendedora: "spy",
    venderPorFora: async (v) => { vendas.push(v); return { status: "liberado" }; },
    avisarEquipe: async (titulo) => { avisos.push(titulo); },
  }));
  const server = app.listen(0);
  const base = `http://127.0.0.1:${(server.address() as any).port}/api/herospark`;
  const chamar = async (metodo: string, caminho: string, corpo?: any, senha?: string) => {
    const r = await fetch(base + caminho, { method: metodo, headers: { "Content-Type": "application/json", ...(senha ? { "x-spy-token": senha } : {}) }, body: corpo ? JSON.stringify(corpo) : undefined });
    return { status: r.status, corpo: (await r.json()) as any };
  };
  return { t, vendas, avisos, chamar, fechar: () => server.close() };
}
const compra = { evento: "pagamento_confirmado", pagamento_id: "pay1", valor_centavos: "98500", produto_id: "77", produto: "SPY 5", nome: "Ana", email: "ana@exemplo.com", telefone: "63999999999" };

test("empresa: compra vira lead ganho no funil dela, sem repetir; senha errada é recusada", async () => {
  const s = await subir();
  try {
    assert.equal((await s.chamar("POST", "/webhook", compra)).status, 401);
    assert.equal((await s.chamar("POST", "/webhook", compra, `hs_${"z".repeat(48)}`)).status, 401);
    assert.equal(s.t.leads.length, 0);
    const r = await s.chamar("POST", "/webhook", compra, SENHA_EMPRESA);
    assert.equal(r.status, 200);
    assert.deepEqual([s.t.leads.length, s.t.leads[0].tenant_id, s.t.leads[0].status, s.t.leads[0].value, s.t.leads[0].source], [1, "loja", "Fechado", 985, "HeroSpark"]);
    assert.equal((await s.chamar("POST", "/webhook", compra, SENHA_EMPRESA)).corpo.repetido, true);
    assert.equal(s.t.lead_activities.length, 1);
    assert.equal(s.vendas.length, 0); // senha de empresa nunca libera acesso ao SPY
    assert.equal(s.t.app_settings[0].value.ultimo.evento, "pagamento_confirmado");
    await s.chamar("POST", "/webhook", { evento: "carrinho_abandonado", produto_id: "77", email: "novo@exemplo.com" }, SENHA_EMPRESA);
    assert.equal(s.t.leads[1].status, "Novo");
  } finally { s.fechar(); }
});

test("venda do SPY: libera só produto mapeado, no valor mínimo; estorno só avisa", async () => {
  const s = await subir();
  try {
    await s.chamar("POST", "/webhook", { ...compra, pagamento_id: "barato", valor_centavos: "100" }, SENHA_SPY);
    assert.equal(s.vendas.length, 0);
    assert.match(s.avisos[0], /conferir/);
    await s.chamar("POST", "/webhook", { ...compra, produto_id: "outro", pagamento_id: "x" }, SENHA_SPY);
    assert.equal(s.vendas.length, 0);
    const r = await s.chamar("POST", "/webhook", compra, SENHA_SPY);
    assert.equal(r.corpo.acesso, "liberado");
    assert.deepEqual([s.vendas[0].planoCode, s.vendas[0].referencia, s.vendas[0].valorCents], ["autopilot", "pay1", 98500]);
    assert.equal(s.t.leads[0].tenant_id, "spy");
    await s.chamar("POST", "/webhook", { ...compra, evento: "estorno" }, SENHA_SPY);
    assert.equal(s.vendas.length, 1);
    assert.match(s.avisos.at(-1)!, /estorno/i);
  } finally { s.fechar(); }
});

test("senhas: a empresa gera a sua; a do SPY nasce ao salvar e só troca quando pedido", async () => {
  const s = await subir();
  try {
    const nova = await s.chamar("POST", "/empresa/senha");
    assert.notEqual(nova.corpo.token, SENHA_EMPRESA);
    assert.equal((await s.chamar("POST", "/webhook", compra, SENHA_EMPRESA)).status, 401);
    assert.equal((await s.chamar("PUT", "/admin", { ativo: false })).corpo.token, SENHA_SPY);
    assert.notEqual((await s.chamar("PUT", "/admin", { novaSenha: true })).corpo.token, SENHA_SPY);
  } finally { s.fechar(); }
});

test("botão na HeroSpark: só link dela, só liga com todos os planos, leva campanha e cupom", async () => {
  const { lerPagina, modoHeroSpark, linkDeCompra, linkDaHeroSpark } = await import("../../src/lib/paginaDoCheckout.js");
  for (const ruim of ["http://pay.herospark.com/x", "https://herospark.com.golpe.com/x", "https://x@pay.herospark.com/x", "javascript:alert(1)", "abc"]) assert.equal(linkDaHeroSpark(ruim), "", ruim);
  const h = lerPagina({ herospark: { ativo: true, links: { start: { mensal: "https://pay.herospark.com/start-1" }, autopilot: { mensal: "https://golpe.com", anual: "https://pay.herospark.com/ano-2" } } } }).herospark;
  assert.deepEqual(modoHeroSpark(h, ["start", "autopilot"]), { ligado: false, anual: false });
  assert.deepEqual(modoHeroSpark(h, ["start"]), { ligado: true, anual: false });
  assert.equal(modoHeroSpark({ ...h, ativo: false }, ["start"]).ligado, false);
  assert.equal(linkDeCompra(h, "start", false, new URLSearchParams("utm_source=ig&cupom=LANCAMENTO&plano=start")), "https://pay.herospark.com/start-1?utm_source=ig&coupon=LANCAMENTO");
  assert.equal(linkDeCompra(h, "start", true, new URLSearchParams()), "");
});

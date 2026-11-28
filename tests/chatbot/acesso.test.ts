import { test } from "node:test";
import assert from "node:assert/strict";
import { linkDeAcesso } from "../../server/acessoDoCliente.js";
import { avisarAcesso, registerChatbotSaveRoutes } from "../../server/chatbotSave.js";
import { primeirosPassos, type SituacaoDaEmpresa } from "../../src/lib/primeirosPassos.js";

const SPY = "27ef95ee-84dd-499e-9f25-cd9baecb5fe4";
const BASE = "https://www.spycrm.com.br";

function banco(tabelas: Record<string, any[]>, links: string[] = []) {
  const from = (nome: string) => {
    const t = (tabelas[nome] ??= []);
    const filtros: [string, any][] = []; let patch: any = null;
    const linhas = () => t.filter((r) => filtros.every(([k, v]) => r[k] === v));
    const q: any = {
      select: () => q, order: () => q, limit: () => q, is: () => q, eq: (k: string, v: any) => { filtros.push([k, v]); return q; },
      update: (p: any) => { patch = p; return q; }, insert: () => q,
      maybeSingle: async () => ({ data: linhas()[0] ?? null, error: null }),
      then: (ok: any) => { if (patch) linhas().forEach((r) => Object.assign(r, patch)); return Promise.resolve({ data: linhas(), error: null }).then(ok); },
    };
    return q;
  };
  return { from, tabelas, auth: { admin: { generateLink: async ({ email }: any) => { links.push(email); return { data: { properties: { hashed_token: "codigo-1", action_link: "https://supabase/x" } } }; } } } };
}

test("o link abre a tela do SPY com o código (a prévia do WhatsApp não gasta o acesso)", async () => {
  assert.equal(await linkDeAcesso(banco({}), BASE, "a@x.com"), `${BASE}/redefinir-senha?token_hash=codigo-1&type=recovery`);
});

async function avisar(resultado: any, tabelas: Record<string, any[]> = {}) {
  const textos: string[] = []; const links: string[] = [];
  const db = banco(tabelas, links);
  const r = await avisarAcesso({ db, baseUrl: BASE, enviar: async (t) => { textos.push(t); } }, resultado, { tenantId: SPY, implementationId: "i1", phone: "5563999998888" });
  return { r, textos, links, db };
}

test("ambiente novo: manda o link e os primeiros passos; falha vira aviso de que a equipe conclui", async () => {
  const ok = await avisar({ status: "created", accessUrl: `${BASE}/redefinir-senha?token_hash=abc`, accessEmail: "ana@sol.com" });
  assert.equal(ok.r, "link");
  assert.match(ok.textos[0], /token_hash=abc/);
  assert.match(ok.textos[0], /ana@sol\.com/);
  assert.match(ok.textos[0], /Primeiros passos/);
  for (const reason of ["dados_incompletos", "email_ja_cadastrado", "erro_ao_criar_empresa"]) {
    const f = await avisar({ status: reason === "dados_incompletos" ? "skipped" : "failed", reason });
    assert.equal(f.r, "equipe", reason);
    assert.doesNotMatch(f.textos[0], /token_hash|já tem acesso/);
  }
  assert.equal((await avisar({ status: "skipped", reason: "empresa_sem_permissao" })).textos.length, 0);
});

const checkout = (over: any = {}) => ({
  checkout_orders: [{ telefone: "(63) 99999-8888", email: "ana@sol.com", tenant_id: "T-CLIENTE", fulfilled_at: "2026-11-28", kind: "new", created_user_id: "u9", ...over }],
  users: [{ id: "u9", tenant_id: "T-CLIENTE" }],
  implementations: [{ id: "i1", tenant_id: SPY, linked_tenant_id: "T-CLIENTE", data: { resp_nome: "Ana" } }],
});

test("quem comprou no checkout recebe o link uma única vez", async () => {
  const jaVinculada = { status: "skipped", reason: "ja_vinculada" };
  const a = await avisar(jaVinculada, checkout());
  assert.deepEqual([a.r, a.links], ["link", ["ana@sol.com"]]);
  assert.ok(a.db.tabelas.implementations[0].data._acesso_enviado);
  assert.equal(a.db.tabelas.implementations[0].data.resp_nome, "Ana");
  const de_novo = await avisarAcesso({ db: a.db, baseUrl: BASE, enviar: async () => { throw new Error("nao deveria enviar"); } }, jaVinculada as any, { tenantId: SPY, implementationId: "i1", phone: "5563999998888" });
  assert.equal(de_novo, "nada");
});

test("segurança: renovação ou usuário de outra empresa nunca geram link, só o endereço de entrada", async () => {
  for (const over of [{ kind: "renewal" }, { created_user_id: null }]) {
    const r = await avisar({ status: "skipped", reason: "ja_vinculada" }, checkout(over));
    assert.deepEqual([r.r, r.links], ["entrada", []]);
    assert.match(r.textos[0], /\/login/);
  }
  const outro = checkout(); outro.users = [{ id: "u9", tenant_id: "OUTRA" }];
  assert.deepEqual((await avisar({ status: "skipped", reason: "ja_vinculada" }, outro)).links, []);
  const naoPago = await avisar({ status: "skipped", reason: "ja_vinculada" }, checkout({ fulfilled_at: null }));
  assert.equal(naoPago.r, "nada");
});

test("rota: envia o acesso pelo WhatsApp do chatbot e nunca devolve o link na resposta", async () => {
  const enviados: [string, string, string][] = [];
  const db = banco({
    whatsapp_instances: [{ name: "chatbot-x", tenant_id: SPY, webhook_secret: "seg" }], chatbots: [{ tenant_id: SPY, whatsapp_session: "chatbot-x", name: "Bot" }],
    tenants: [{ id: SPY, modules: { chatbot: true } }], implementations: [{ id: "i1", tenant_id: SPY, cliente_id: "c1", status: "Em andamento", data: { resp_whatsapp: "5563999998888" }, updated_at: "u" }],
  });
  let handler: any;
  registerChatbotSaveRoutes({ post: (p: string, ...h: any[]) => { if (p === "/api/chatbot/save-data") handler = h[h.length - 1]; } } as any, {
    limiter: (_: any, __: any, n: any) => n(), supabaseService: db,
    provision: async () => ({ status: "created", tenantId: "novo", accessUrl: "https://app/redefinir-senha?token_hash=segredo", accessEmail: "ana@sol.com" }),
    whatsapp: { baseUrl: BASE, enviar: async (s, p, t) => { enviados.push([s, p, t]); } },
  });
  let saida: any; const res: any = { status: () => res, json: (b: any) => (saida = b) };
  await handler({ headers: { "x-webhook-secret": "seg" }, body: { session: "chatbot-x", target: "implementation", phone: "5563999998888", provision: true, map: [{ field: "cnpj", variable: "cnpj" }], vars: {} } }, res);
  assert.deepEqual([enviados[0][0], enviados[0][1]], ["chatbot-x", "5563999998888"]);
  assert.match(enviados[0][2], /token_hash=segredo/);
  assert.equal(saida.acesso, "link");
  assert.doesNotMatch(JSON.stringify(saida), /segredo|ana@sol/);
});

const nova: SituacaoDaEmpresa = { temDadosDaEmpresa: true, pessoas: 1, funis: 1, produtos: 0, clientes: 0, temAgenteDeVendas: true, temAgenteInterno: false, sessoes: [] };

test("primeiros passos: marca o que já está feito e leva ao Agente Secreto na ordem", () => {
  const p = primeirosPassos(nova);
  assert.deepEqual(p.map((x) => x.id), ["empresa", "equipe", "funil", "produtos", "sessao", "conectar", "cliente"]);
  assert.deepEqual(p.filter((x) => x.feito).map((x) => x.id), ["empresa", "funil"]);
  const pronta = primeirosPassos({ ...nova, pessoas: 3, produtos: 2, clientes: 5, sessoes: ["CONNECTED"] });
  assert.ok(pronta.every((x) => x.feito));
  assert.equal(primeirosPassos({ ...nova, sessoes: ["DISCONNECTED"] }).find((x) => x.id === "conectar")!.feito, false);
  const sem = primeirosPassos({ ...nova, temAgenteDeVendas: false });
  assert.ok(sem.some((x) => x.id === "agente" && !x.feito) && !sem.some((x) => x.id === "sessao"));
});

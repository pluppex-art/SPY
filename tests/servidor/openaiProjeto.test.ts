import test from "node:test";
import assert from "node:assert/strict";
import { criarProjeto, mudarLimite, limiteValido, LIMITE_PADRAO_USD } from "../../server/openaiProjeto.js";

function bancoFalso(inicial: any = null) {
  let valor = inicial;
  const db: any = { from: () => ({
    select: () => ({ eq: () => ({ eq: () => ({ maybeSingle: async () => ({ data: valor ? { value: valor } : null }) }) }) }),
    upsert: async (linha: any) => { valor = linha.value; return { error: null }; },
  }) };
  return { db, atual: () => valor };
}
const resposta = (corpo: any, status = 200) => new Response(JSON.stringify(corpo), { status });

test("limite aceita 1 a 10000 e rejeita o resto", () => {
  assert.equal(limiteValido("51"), 51);
  assert.equal(limiteValido("51,5"), 51.5);
  assert.equal(limiteValido(0), null);
  assert.equal(limiteValido(10001), null);
  assert.equal(limiteValido("abc"), null);
  assert.equal(LIMITE_PADRAO_USD, 51);
});

test("cria o projeto com o limite padrão de US$ 51 e grava só identificadores", async () => {
  const { db, atual } = bancoFalso();
  let corpo: any, cab: any;
  const fetchImpl = (async (_u: any, init: any) => { corpo = JSON.parse(init.body); cab = init.headers; return resposta({ ok: true, project_id: "proj_1", service_account_id: "svc_1", key_id: "key_1", credential_id: "c1", credential_name: "OpenAI - Acme" }); }) as any;
  const r = await criarProjeto(db, { tenantId: "t1", empresa: "Acme" }, { fetchImpl, segredo: "s" });
  assert.equal(r.criado, true);
  assert.equal(corpo.limite_usd, 51);
  assert.equal(cab["X-Webhook-Secret"], "s");
  assert.equal(atual().project_id, "proj_1");
  assert.ok(!JSON.stringify(atual()).includes("sk-"));
});

test("empresa que já tem projeto não cria outro", async () => {
  const { db } = bancoFalso({ project_id: "proj_x", limite_usd: 51 });
  const fetchImpl = (async () => { throw new Error("não devia chamar"); }) as any;
  const r = await criarProjeto(db, { tenantId: "t1", empresa: "Acme" }, { fetchImpl, segredo: "s" });
  assert.equal(r.criado, false);
});

test("falha do n8n não grava nada", async () => {
  const { db, atual } = bancoFalso();
  const fetchImpl = (async () => resposta({ message: "Error in workflow" }, 500)) as any;
  await assert.rejects(criarProjeto(db, { tenantId: "t1", empresa: "Acme" }, { fetchImpl, segredo: "s" }), /n8n não concluiu/);
  assert.equal(atual(), null);
});

test("muda o limite na OpenAI e no cadastro", async () => {
  const { db, atual } = bancoFalso({ project_id: "proj_1", key_id: "key_1", limite_usd: 51 });
  let corpo: any;
  const fetchImpl = (async (_u: any, init: any) => { corpo = JSON.parse(init.body); return resposta({ ok: true }); }) as any;
  const n = await mudarLimite(db, { tenantId: "t1", limiteUsd: 80 }, { fetchImpl, segredo: "s" });
  assert.deepEqual([corpo.project_id, corpo.key_id, corpo.limite_usd], ["proj_1", "key_1", 80]);
  assert.equal(n.limite_usd, 80);
  assert.equal(atual().limite_usd, 80);
});

test("sem projeto não dá para mudar o limite", async () => {
  const { db } = bancoFalso();
  await assert.rejects(mudarLimite(db, { tenantId: "t1", limiteUsd: 80 }, { segredo: "s" }), /não tem projeto/);
});

import { ligarNaAurora } from "../../server/openaiProjeto.js";
test("ligarNaAurora: sem credencial recusa; com credencial chama o n8n com aplicar", async () => {
  const mk = (v: any) => ({ from: () => ({ select: () => ({ eq: () => ({ eq: () => ({ maybeSingle: async () => ({ data: v ? { value: v } : null }) }) }) }) }) });
  await assert.rejects(() => ligarNaAurora(mk(null), { tenantId: "t", empresa: "X", aplicar: false }, { segredo: "s" }), /credencial/);
  let corpo: any = null;
  const fetchImpl = (async (_u: string, o: any) => { corpo = JSON.parse(o.body); return new Response(JSON.stringify({ ok: true, aplicado: false, encontrados: ["[X] Aurora Core"] })); }) as any;
  const r = await ligarNaAurora(mk({ project_id: "p", credential_id: "c1", credential_name: "OpenAI - X", limite_usd: 51, criado_em: "" }), { tenantId: "t", empresa: "X", aplicar: false }, { segredo: "s", fetchImpl });
  assert.equal(corpo.credential_id, "c1"); assert.equal(corpo.aplicar, false); assert.deepEqual(r.encontrados, ["[X] Aurora Core"]);
});

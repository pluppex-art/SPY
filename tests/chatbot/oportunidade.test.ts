import { test } from "node:test";
import assert from "node:assert/strict";
import { oportunidadesDaImplantacao } from "../../src/lib/oportunidadeImplantacao.js";

const ids = (s: Parameters<typeof oportunidadesDaImplantacao>[0]) => oportunidadesDaImplantacao(s).map((o) => o.id);

test("mais gente do que usuários vira oferta, com os números", () => {
  const [o] = oportunidadesDaImplantacao({ pessoas: "20", usuarios: "5" });
  assert.equal(o.id, "usuarios");
  assert.match(o.porque, /20 pessoas na empresa e 5 usuários no sistema: 15 pessoas ficam de fora/);
  assert.match(oportunidadesDaImplantacao({ pessoas: 2, usuarios: 1 })[0].porque, /1 usuário no sistema: 1 pessoa fica de fora/);
});

test("sem ambiente não afirma nada sobre os agentes; sem os números não inventa", () => {
  assert.deepEqual(ids({ pessoas: "5", usuarios: "5" }), []);
  assert.deepEqual(ids({ pessoas: "12" }), []);
  assert.deepEqual(ids({ usuarios: "3" }), []);
  assert.deepEqual(ids({}), []);
});

test("com ambiente, mostra só os Agentes Secretos que faltam", () => {
  assert.deepEqual(ids({ pessoas: 8, usuarios: 8, modulos: { agente_secreto: true } }), ["agente_interno"]);
  assert.deepEqual(ids({ pessoas: 8, usuarios: 3, modulos: {} }), ["usuarios", "agente_vendas", "agente_interno"]);
  assert.deepEqual(ids({ pessoas: 8, usuarios: 8, modulos: { agente_secreto: true, agente_interno: true } }), []);
  assert.deepEqual(ids({ pessoas: 1, usuarios: 1, modulos: { agente_secreto: true } }), []);
});

import { anotarOportunidade } from "../../server/oportunidadeNoHistorico.js";

function banco(t: Record<string, any[]>) {
  const from = (nome: string) => {
    const linhasDe = (t[nome] ??= []);
    const f: ((r: any) => boolean)[] = []; let patch: any = null;
    const linhas = () => linhasDe.filter((r) => f.every((x) => x(r)));
    const q: any = {
      select: () => q, order: () => q, limit: () => q,
      eq: (k: string, v: any) => { f.push((r) => r[k] === v); return q; }, ilike: (k: string, v: string) => { f.push((r) => String(r[k] ?? "").endsWith(v.replace(/%/g, ""))); return q; },
      insert: async (r: any) => { linhasDe.push(r); return { error: null }; }, update: (p: any) => { patch = p; return q; },
      maybeSingle: async () => ({ data: linhas()[0] ? structuredClone(linhas()[0]) : null, error: null }),
      then: (ok: any) => { if (patch) linhas().forEach((r) => Object.assign(r, patch)); return Promise.resolve({ data: linhas(), error: null }).then(ok); },
    };
    return q;
  };
  return { from, t };
}
const alvo = { tenantId: "SPY", implementationId: "i1", phone: "5563999998888" };
const quando = new Date("2026-11-28T15:00:00Z");
const base = (data: any, leads: any[] = []) => ({
  implementations: [{ id: "i1", tenant_id: "SPY", cliente_id: "c1", lead_id: null, linked_tenant_id: "T", data, internal_notes: "antes" }],
  tenants: [{ id: "T", modules: { agente_secreto: true } }], leads,
});

test("histórico: anota no negócio do cliente o que pode ser vendido, uma vez só e sem contar como contato", async () => {
  const db = banco(base({ qtd_colaboradores: "20", qtd_usuarios: "5" }, [{ id: "l1", tenant_id: "SPY", clientId: "c1" }]));
  assert.equal(await anotarOportunidade(db, alvo, quando), "historico");
  const [a] = db.t.lead_activities;
  assert.deepEqual([a.lead_id, a.tenant_id, a.type, a.date], ["l1", "SPY", "Sistema", "28/11/2026"]);
  assert.match(a.title, /^Pode ser vendido: Usuários adicionais, Assessor Secreto Interno \(20 pessoas na empresa e 5 usuários/);
  assert.equal(db.t.implementations[0].internal_notes, "antes");
  assert.equal(db.t.implementations[0].data.qtd_usuarios, "5");
  assert.equal(await anotarOportunidade(db, alvo, quando), "nada");
  assert.equal(db.t.lead_activities.length, 1);
});

test("histórico: acha o negócio pelo WhatsApp; sem negócio vai para as notas, sem criar cartão", async () => {
  const porFone = banco(base({ qtd_colaboradores: "8", qtd_usuarios: "3" }, [{ id: "l9", tenant_id: "SPY", phone_digits: "5563999998888" }]));
  assert.equal(await anotarOportunidade(porFone, alvo, quando), "historico");
  assert.equal(porFone.t.lead_activities[0].lead_id, "l9");
  const sem = banco(base({ qtd_colaboradores: "8", qtd_usuarios: "3" }));
  assert.equal(await anotarOportunidade(sem, alvo, quando), "notas");
  assert.equal(sem.t.leads.length, 0);
  assert.match(sem.t.implementations[0].internal_notes, /^antes\n\[28\/11\/2026\] Pode ser vendido: /);
});

test("histórico: nada a vender, nada é anotado", async () => {
  const db = banco({ ...base({ qtd_colaboradores: "5", qtd_usuarios: "5" }, [{ id: "l1", tenant_id: "SPY", clientId: "c1" }]), tenants: [{ id: "T", modules: { agente_secreto: true, agente_interno: true } }] });
  assert.equal(await anotarOportunidade(db, alvo, quando), "nada");
  assert.equal(db.t.lead_activities?.length ?? 0, 0);
});

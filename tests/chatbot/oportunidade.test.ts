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

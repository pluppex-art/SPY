import { test } from "node:test";
import assert from "node:assert/strict";
import { ehGestor, rotaSempreCompleta, visaoDe } from "../../src/lib/visaoDosDados.js";

const cargos = [{ nome: "Gerente Comercial", nivel: "Tático" }, { nome: "Vendedor", nivel: "Operacional", restringir_aos_proprios_dados: true }, { nome: "Analista", nivel: "Operacional" }];

test("gestor: admin, direção e gerência; vendedor e analista não", () => {
  assert.equal(ehGestor({ isTenantAdmin: true }, cargos), true);
  assert.equal(ehGestor({ role: "Gerente Comercial" }, cargos), true);
  assert.equal(ehGestor({ role: "Vendedor" }, cargos), false);
  assert.equal(ehGestor({ role: "Analista" }, cargos), false);
  assert.equal(ehGestor({ isMaster: true, tenantId: "a" }, cargos, "b"), false);
});

test("padrão é só os meus; Financeiro e Configurações mostram tudo", () => {
  assert.equal(visaoDe({}), "meus");
  assert.equal(visaoDe({ preferences: { visao_dados: "todos" } }), "todos");
  assert.equal(rotaSempreCompleta("/app/financeiro/receitas"), true);
  assert.equal(rotaSempreCompleta("/app/crm/pipeline"), false);
});

import { test } from "node:test";
import assert from "node:assert/strict";
import { etiquetaIndicacao } from "../../src/lib/etiquetaIndicacao";

test("lê a etiqueta de indicação do lead", () => {
  assert.deepEqual(etiquetaIndicacao({ indicacao: { nome: " Fred ", cadastrada: true } }), { nome: "Fred", cadastrada: true });
  assert.deepEqual(etiquetaIndicacao({ indicacao: { nome: "Márcio" } }), { nome: "Márcio", cadastrada: false });
});

test("sem nome não há etiqueta", () => {
  for (const cf of [null, undefined, {}, { indicacao: null }, { indicacao: { nome: "  " } }]) assert.equal(etiquetaIndicacao(cf), null);
});

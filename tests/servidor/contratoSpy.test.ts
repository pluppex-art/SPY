import { test } from "node:test";
import assert from "node:assert/strict";
import { gerarContratoSpy, lerDadosContrato } from "../../server/modelos/contratoSpy.js";
import { CLAUSULAS } from "../../server/modelos/textoContratoSpy.js";

const contratante = { razaoSocial: "Loja Exemplo LTDA" };

test("texto: 12 cláusulas; só valor, objeto, implementação e vigência são livres para o vendedor", () => {
  assert.deepEqual(CLAUSULAS.map((c) => c.id), Array.from({ length: 12 }, (_, i) => String(i + 1)));
  assert.deepEqual(CLAUSULAS.filter((c) => c.editavel).map((c) => c.id), ["1", "2", "3", "9"]);
});

test("cláusula travada só muda para administrador; texto igual não conta como alteração", () => {
  assert.equal(lerDadosContrato({ contratante, clausulas: { "12": "Foro de outra cidade" } }, false).ok, false);
  assert.equal(lerDadosContrato({ contratante, clausulas: { "12": "Foro de outra cidade" } }, true).ok, true);
  assert.deepEqual(lerDadosContrato({ contratante, clausulas: { "12": CLAUSULAS[11].texto } }, false).dados.clausulas, {});
  assert.equal(lerDadosContrato({ contratante: {} }, false).ok, false);
});

test("gera o PDF com um campo de assinatura para cada pessoa, dentro da página", async () => {
  const { dados } = lerDadosContrato({ contratante, data: "2026-12-08" }, false);
  const pessoas = ["a", "b", "c", "d"].map((n) => ({ nome: n, email: `${n}@x.com` }));
  const { bytes, campos } = await gerarContratoSpy(dados, pessoas);
  assert.equal(Buffer.from(bytes.subarray(0, 5)).toString(), "%PDF-");
  assert.equal(campos.length, 4);
  for (const [c] of campos) assert.ok(c.positionX >= 0 && c.positionX + c.width <= 100 && c.positionY >= 0 && c.positionY + c.height <= 100);
});

test("valores: o padrão repete o texto do jurídico; mudar recalcula total e extenso", async () => {
  const { aplicarValores, reais, VALORES_PADRAO } = await import("../../src/lib/valoresContrato.js");
  for (const c of CLAUSULAS) assert.equal(aplicarValores(c.id, c.texto, VALORES_PADRAO), c.texto);
  // as frases do padrão precisam existir no texto, senão a troca não faz nada
  for (const id of ["1", "2", "3", "9"]) assert.notEqual(aplicarValores(id, CLAUSULAS[+id - 1].texto, { ...VALORES_PADRAO, usuarios: 3, meses: 6 }), CLAUSULAS[+id - 1].texto);
  const c3 = aplicarValores("3", CLAUSULAS[2].texto, { ...VALORES_PADRAO, mensalidade: 591, meses: 6, implementacao: 1500.5, vencimento: 5 });
  assert.ok(c3.includes("R$ 3.546,00 (três mil, quinhentos e quarenta e seis reais)"));
  assert.ok(c3.includes("6 (seis) parcelas mensais de R$ 591,00 (quinhentos e noventa e um reais)"));
  assert.ok(c3.includes("R$ 1.500,50 (mil e quinhentos reais e cinquenta centavos)"));
  assert.ok(c3.includes("no dia 5 de cada mês"));
  assert.equal(reais(100100), "R$ 100.100,00 (cem mil e cem reais)");
});

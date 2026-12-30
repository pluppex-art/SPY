import { test } from "node:test";
import assert from "node:assert/strict";
import { dinheiroDaVenda, motivoDoFechamento } from "../../src/lib/caixaDinheiro.js";

test("dinheiro puro conta o total da venda", () => {
  assert.equal(dinheiroDaVenda("Dinheiro", 50), 50);
});
test("misto conta só a parte em dinheiro (caso do teste real: 40 de 100)", () => {
  assert.equal(dinheiroDaVenda("Misto (Dinheiro: R$ 40 + Pix: R$ 30 + Cartão: R$ 30)", 100), 40);
});
test("misto sem dinheiro não entra na gaveta", () => {
  assert.equal(dinheiroDaVenda("Misto (Pix: R$ 60 + Cartão: R$ 40)", 100), 0);
});
test("misto aceita decimais com ponto e com vírgula", () => {
  assert.equal(dinheiroDaVenda("Misto (Dinheiro: R$ 40.5 + Pix: R$ 59.5)", 100), 40.5);
  assert.equal(dinheiroDaVenda("Misto (Dinheiro: R$ 40,5 + Pix: R$ 59,5)", 100), 40.5);
  assert.equal(dinheiroDaVenda("Misto (Dinheiro: R$ 1.234,50)", 1234.5), 1234.5);
});
test("a parte em dinheiro nunca passa do total da venda", () => {
  assert.equal(dinheiroDaVenda("Misto (Dinheiro: R$ 500)", 100), 100);
});
test("Pix, cartão, crediário e vazio valem zero", () => {
  for (const f of ["Pix", "Cartão Crédito (3x - Visa)", "Cartão Débito (Elo)", "Crediário / A Prazo (30 dias)", "", null, undefined]) {
    assert.equal(dinheiroDaVenda(f as any, 100), 0, String(f));
  }
});
test("motivo do fechamento guarda esperado, contado e diferença", () => {
  assert.match(motivoDoFechamento(40, 40), /esperado R\$ 40,00 · contado R\$ 40,00 · sem diferença/);
  assert.match(motivoDoFechamento(40, 45.5), /sobra R\$ 5,50/);
  assert.match(motivoDoFechamento(40, 35), /falta R\$ 5,00/);
  assert.match(motivoDoFechamento(40, null), /não informado/);
});

import assert from "node:assert/strict";
import test from "node:test";
import { escreverNumero, lerNumero } from "../src/lib/numeroVivo";
import { telaDoCaminho } from "../src/hooks/useEntradaDaTela";

test("número vivo: o último quadro é exatamente o texto original", () => {
  for (const texto of ["R$ 203.270,00", "-R$ 4.200,00", "R$ 0,00", "58,8%", "100%", "12", "2024", "1.234", "R$ 1,5 mil", "7 dias"]) {
    const lido = lerNumero(texto);
    assert.ok(lido, texto);
    assert.equal(escreverNumero(lido, lido.valor).replace(/ /g, " "), texto);
  }
});

test("número vivo: o que não é um número só fica parado", () => {
  for (const texto of ["", "—", "30/11", "2h 30min", "12/20", "3 de 10", "1.5", "R$ 10 a R$ 20", "Sem dados", "(11) 99999-0000"]) {
    assert.equal(lerNumero(texto), null, texto);
  }
  assert.equal(lerNumero(1.5), null);
  assert.equal(lerNumero(Number.NaN), null);
});

test("entrada da tela: identificador no endereço não conta como outra tela", () => {
  assert.equal(telaDoCaminho("/app/chat/mensageria/42"), telaDoCaminho("/app/chat/mensageria"));
  assert.equal(telaDoCaminho("/app/crm/leads/3f2a1b4c-1111-4222-8333-123456789abc"), "app/crm/leads");
  assert.notEqual(telaDoCaminho("/app/financeiro/receita"), telaDoCaminho("/app/financeiro/despesa"));
});

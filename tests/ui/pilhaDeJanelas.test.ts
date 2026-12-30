import { test } from "node:test";
import assert from "node:assert/strict";
import { abrirJanela, ehJanelaDeCima, fecharJanela, janelasAbertas } from "../../src/lib/pilhaDeJanelas";

test("com duas janelas, só a de cima responde ao Esc", () => {
  assert.equal(abrirJanela("a"), true);   // primeira: trava a rolagem
  assert.equal(abrirJanela("b"), false);  // segunda: não mexe na rolagem
  assert.equal(ehJanelaDeCima("a"), false);
  assert.equal(ehJanelaDeCima("b"), true);
  assert.equal(fecharJanela("b"), false); // ainda sobrou a de baixo
  assert.equal(ehJanelaDeCima("a"), true);
  assert.equal(fecharJanela("a"), true);  // última: libera a rolagem
  assert.equal(janelasAbertas(), 0);
});

test("fechar na ordem inversa ou abrir a mesma janela duas vezes não bagunça a pilha", () => {
  abrirJanela("x"); abrirJanela("y"); abrirJanela("y");
  assert.equal(janelasAbertas(), 2);
  assert.equal(fecharJanela("x"), false); // fechou a de baixo primeiro
  assert.equal(ehJanelaDeCima("y"), true);
  assert.equal(fecharJanela("y"), true);
  assert.equal(fecharJanela("inexistente"), true);
});

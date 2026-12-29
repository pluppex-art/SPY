import { test } from "node:test";
import assert from "node:assert/strict";
import { corrigirFunil, funilParaUrl } from "../../src/lib/funilEscolhido";

const comercial = [{ id: "base" }, { id: "info" }];
const todos = [...comercial, { id: "sdr1" }];

test("funil pedido pelo menu não é trocado pelo primeiro da lista", () => {
  assert.equal(corrigirFunil("info", comercial, todos, "info"), "info");
  assert.equal(corrigirFunil("sdr1", comercial, todos, "sdr1"), "sdr1");
  assert.equal(corrigirFunil("", comercial, todos, null), "base");
  assert.equal(corrigirFunil("apagado", comercial, todos, "apagado"), "base");
  assert.equal(corrigirFunil("__todos__", comercial, todos, null), "__todos__");
});

test("endereço acompanha o seletor, sem passar por cima do clique no menu", () => {
  assert.equal(funilParaUrl("base", "info", "info"), "base"); // escolheu no seletor
  assert.equal(funilParaUrl("info", "info", "base"), null); // clicou no menu: a tela ainda vai mudar
  assert.equal(funilParaUrl("info", "info", null), "info"); // link sem funil: marca o que está na tela
  assert.equal(funilParaUrl("", "", "info"), null);
});

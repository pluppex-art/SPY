import { test } from "node:test";
import assert from "node:assert/strict";
import { saiDoGanho } from "../../src/lib/etiquetaGanho.js";

test("só barra quando um ganho tenta virar outra coisa", () => {
  assert.equal(saiDoGanho({ status: "Fechado" }, { status: "Em Aberto" }), true);
  assert.equal(saiDoGanho({ status: "Ganho" }, { status: "Desqualificado" }), true);
  assert.equal(saiDoGanho({ status: "Fechado" }, { status: "Ganho" }), false);
  assert.equal(saiDoGanho({ status: "Fechado" }, {}), false);
  assert.equal(saiDoGanho({ status: "Novo" }, { status: "Perdido" }), false);
});

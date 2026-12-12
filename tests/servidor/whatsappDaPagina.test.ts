import test from "node:test";
import assert from "node:assert/strict";
import { whatsappValido, normalizarConteudoLP } from "../../src/lib/paginaLP";

test("aceita telefone com ou sem máscara e coloca o 55", () => {
  assert.equal(whatsappValido("(63) 99999-0000"), "5563999990000");
  assert.equal(whatsappValido("+55 63 3212-3456"), "556332123456");
  assert.equal(whatsappValido("5563999990000"), "5563999990000");
});

test("recusa número incompleto ou vazio", () => {
  assert.equal(whatsappValido("999990000"), "");
  assert.equal(whatsappValido(""), "");
  assert.equal(whatsappValido(undefined), "");
  assert.equal(normalizarConteudoLP({ whatsapp: "abc" }).whatsapp, "");
});

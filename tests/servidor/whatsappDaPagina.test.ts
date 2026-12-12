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

import { montarDocumento } from "../../src/lib/paginaHtml";

test("os scripts injetados nas páginas continuam válidos (um erro de sintaxe derrubaria todas as páginas)", () => {
  const doc = montarDocumento("<html><body><a href='https://wa.me/5500000000000'>x</a></body></html>", { whatsapp: "5563999990000", formulario: { campos: [{ id: "nome", tipo: "texto", label: "Nome", obrigatorio: true }], passoAPasso: false } });
  const scripts = [...doc.matchAll(/<script>([\s\S]*?)<\/script>/g)].map((m) => m[1]);
  assert.ok(scripts.length >= 3);
  for (const s of scripts) assert.doesNotThrow(() => new Function(s));
});

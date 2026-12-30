import { test } from "node:test";
import assert from "node:assert/strict";
import { CSS_IMPRESSAO_CUPOM, ID_AREA_CUPOM } from "../../src/lib/imprimirCupom.js";

test("a impressão define bobina de 80 mm e esconde o resto da página", () => {
  assert.match(CSS_IMPRESSAO_CUPOM, /@page\s*\{\s*size:\s*80mm 297mm/);
  assert.match(CSS_IMPRESSAO_CUPOM, new RegExp(`body > \\*:not\\(#${ID_AREA_CUPOM}\\)\\s*\\{\\s*display:\\s*none`));
});
test("a área do cupom só aparece no papel, nunca na tela", () => {
  assert.match(CSS_IMPRESSAO_CUPOM, new RegExp(`@media screen \\{ #${ID_AREA_CUPOM} \\{ display: none`));
});
test("o cupom sai sem borda, sombra e fundo de tela", () => {
  assert.match(CSS_IMPRESSAO_CUPOM, /box-shadow: none/);
  assert.match(CSS_IMPRESSAO_CUPOM, /border: 0/);
});

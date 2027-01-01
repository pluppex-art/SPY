import { test } from "node:test";
import assert from "node:assert/strict";
import { caminhoInternoValido, lerComandoAbrir, lerComandoMenu, montarTela, origemDaAuroraValida } from "../../src/lib/pontenteAurora";

test("só as origens da Aurora são aceitas", () => {
  assert.equal(origemDaAuroraValida("https://aurora.spycrm.com.br"), true);
  assert.equal(origemDaAuroraValida("https://aurora.spycrm.com.br.evil.com"), false);
  assert.equal(origemDaAuroraValida("https://evil.com"), false);
});
test("caminho interno: aceita /app e recusa endereço externo e truques", () => {
  assert.equal(caminhoInternoValido("/app/crm/pipeline"), true);
  assert.equal(caminhoInternoValido("/app"), true);
  assert.equal(caminhoInternoValido("//evil.com"), false);
  assert.equal(caminhoInternoValido("https://evil.com/app"), false);
  assert.equal(caminhoInternoValido("/login"), false);
  assert.equal(caminhoInternoValido("/app/\\evil"), false);
  assert.equal(caminhoInternoValido(42), false);
});
test("comando abrir exige origem, marca e caminho válidos", () => {
  const ok = { spyAurora: 1, tipo: "abrir", caminho: "/app/financeiro" };
  assert.equal(lerComandoAbrir("https://aurora.spycrm.com.br", ok), "/app/financeiro");
  assert.equal(lerComandoAbrir("https://evil.com", ok), null);
  assert.equal(lerComandoAbrir("https://aurora.spycrm.com.br", { ...ok, tipo: "outro" }), null);
  assert.equal(lerComandoAbrir("https://aurora.spycrm.com.br", { ...ok, caminho: "//x" }), null);
  assert.equal(lerComandoAbrir("https://aurora.spycrm.com.br", null), null);
});
test("a tela enviada carrega só marca, caminho e módulo", () => {
  assert.deepEqual(montarTela("/app/financeiro", "financeiro"), { spyAurora: 1, tipo: "tela", caminho: "/app/financeiro", modulo: "financeiro" });
});

test("comando menu exige origem e marca válidas", () => {
  assert.equal(lerComandoMenu("https://aurora.spycrm.com.br", { spyAurora: 1, tipo: "menu" }), true);
  assert.equal(lerComandoMenu("https://evil.com", { spyAurora: 1, tipo: "menu" }), false);
  assert.equal(lerComandoMenu("https://aurora.spycrm.com.br", { spyAurora: 1, tipo: "abrir" }), false);
  assert.equal(lerComandoMenu("https://aurora.spycrm.com.br", null), false);
});

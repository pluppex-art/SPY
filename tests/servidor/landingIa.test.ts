import test from "node:test";
import assert from "node:assert/strict";
import { limparHtmlGerado, lpIaLiberada } from "../../server/landingIa.js";
import { montarDocumento } from "../../src/lib/paginaHtml.js";
import { normalizarConteudoLP } from "../../src/lib/paginaLP.js";

test("criação por IA: liberada só para as empresas da lista", () => {
  assert.equal(lpIaLiberada("85917b01-b7c6-4ca6-95cb-6afe8393f72f", ""), true);
  assert.equal(lpIaLiberada("27ef95ee-84dd-499e-9f25-cd9baecb5fe4", ""), true);
  assert.equal(lpIaLiberada("outra-empresa", ""), false);
  assert.equal(lpIaLiberada("outra-empresa", "outra-empresa, x"), true);
});

test("HTML da IA perde script, evento e link perigoso, mas mantém o formulário", () => {
  const sujo = `<form><input name="nome" onfocus="x()"><a href="javascript:alert(1)">a</a><script>roubar()</script><button type="submit">Ok</button></form><iframe src="https://evil.com"></iframe>`;
  const limpo = limparHtmlGerado(sujo);
  assert.ok(!/script|onfocus|javascript:|evil/i.test(limpo));
  assert.ok(/<form/.test(limpo) && /name="nome"/.test(limpo));
});

test("a ponte entra antes do </body> e a página sem <html> ganha moldura", () => {
  assert.match(montarDocumento("<html><body><form></form></body></html>"), /<script>[\s\S]*<\/script><\/body>/);
  assert.match(montarDocumento("<form></form>"), /^<!DOCTYPE html>/);
});

test("conteúdo em HTML é normalizado e limitado", () => {
  const c = normalizarConteudoLP({ html: "x".repeat(400_000), htmlObrigado: 5 });
  assert.equal(c.html.length, 300_000);
  assert.equal(c.htmlObrigado, "");
});

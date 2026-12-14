import test from "node:test";
import assert from "node:assert/strict";
import { linksDaCasa, temFormulario } from "../../src/lib/paginaHtml";

test("acha as páginas do mesmo site para onde os botões levam", () => {
  const html = '<a class="btn" href="/nova-profissao-inscricao">Vaga</a><a href="/nova-profissao-inscricao/">de novo</a><a href="#faq">x</a><a href="https://x.com/a">y</a><a href="/lp/nova-profissao/agenda.ics">z</a><link rel="stylesheet" href="/estilo">';
  assert.deepEqual(linksDaCasa(html), ["nova-profissao-inscricao"]);
  assert.equal(temFormulario(html), false);
  assert.equal(temFormulario('<form class="f">'), true);
});

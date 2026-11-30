import { test } from "node:test";
import assert from "node:assert/strict";
import { PAGINA_PADRAO, diferencasDaPagina, juntarPagina, lerPagina } from "../../src/lib/paginaDoCheckout.js";
import { itensDosPassos, ITENS_SPY } from "../../src/lib/catalogoSpy.js";

test("página: sem nada gravado é o padrão, e o padrão não grava nada", () => {
  assert.deepEqual(lerPagina(undefined), PAGINA_PADRAO);
  assert.deepEqual(lerPagina("lixo"), PAGINA_PADRAO);
  assert.deepEqual(diferencasDaPagina(PAGINA_PADRAO), {});
});

test("página: grava só o que mudou; texto vazio volta ao original; lista de perguntas vazia é escolha", () => {
  const p = lerPagina({ textos: { titulo: "  Assine hoje ", subtitulo: "", inventado: "x" }, perguntas: [], mostrar: { cupom: false }, lugares: { "SPY-ADD-CLOSER": "lista", "SPY-ADD-RADAR": "qualquer", "NAO-EXISTE": "plano" } });
  assert.equal(p.textos.titulo, "Assine hoje");
  assert.equal(p.textos.subtitulo, PAGINA_PADRAO.textos.subtitulo);
  assert.equal(p.lugares["SPY-ADD-RADAR"], "destaque");
  assert.deepEqual(diferencasDaPagina(p), { textos: { titulo: "Assine hoje" }, perguntas: [], mostrar: { cupom: false }, lugares: { "SPY-ADD-CLOSER": "lista" } });
  assert.deepEqual(lerPagina(diferencasDaPagina(p)), p);
});

test("página: salvar um pedaço não apaga o resto", () => {
  const antes = lerPagina({ textos: { titulo: "A" }, lugares: { "SPY-ADD-CLOSER": "lista" } });
  const depois = juntarPagina(antes, { lugares: { "SPY-ADD-JULIA": "oculto" } });
  assert.equal(depois.textos.titulo, "A");
  assert.deepEqual([depois.lugares["SPY-ADD-CLOSER"], depois.lugares["SPY-ADD-JULIA"]], ["lista", "oculto"]);
  assert.equal(juntarPagina(depois, { textos: { titulo: "" } }).textos.titulo, PAGINA_PADRAO.textos.titulo);
});

test("adicionais: a escolha do painel manda no checkout, com os destaques na frente", () => {
  const catalogo = Object.keys(ITENS_SPY).map((sku) => ({ sku }));
  const lugares = juntarPagina(PAGINA_PADRAO, { lugares: { "SPY-ADD-USUARIO": "lista", "SPY-ADD-RADAR": "oculto", "SPY-ADD-CS": "destaque" } }).lugares;
  const r = itensDosPassos(catalogo, [], lugares);
  assert.deepEqual(r.doPlano, []);
  assert.deepEqual(r.adicionais.map((i) => i.sku), ["SPY-ADD-JULIA", "SPY-ADD-CS", "SPY-ADD-USUARIO"]);
  assert.deepEqual(r.destaques, ["SPY-ADD-JULIA", "SPY-ADD-CS"]);
});

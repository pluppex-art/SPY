import test from "node:test";
import assert from "node:assert/strict";
import { fatiarEmPaginas } from "../../src/lib/paginasDoPdf";

test("não corta um cartão: a página termina antes dele", () => {
  assert.deepEqual(fatiarEmPaginas(1500, 1000, [{ topo: 900, base: 1200 }]), [[0, 900], [900, 1500]]);
});

test("a primeira página é menor por causa do cabeçalho", () => {
  assert.deepEqual(fatiarEmPaginas(1500, 1000, [], 800), [[0, 800], [800, 1500]]);
});

test("recua em cadeia quando o recuo cai dentro de outro cartão", () => {
  const blocos = [{ topo: 950, base: 1100 }, { topo: 700, base: 980 }];
  assert.deepEqual(fatiarEmPaginas(1400, 1000, blocos)[0], [0, 700]);
});

test("bloco maior que a página é cortado, sem travar", () => {
  assert.deepEqual(fatiarEmPaginas(2500, 1000, [{ topo: 0, base: 2500 }]), [[0, 1000], [1000, 2000], [2000, 2500]]);
});

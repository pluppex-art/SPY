import { test } from "node:test";
import assert from "node:assert/strict";
import { lerComprovantes } from "../../src/lib/comprovantes.js";

test("sem comprovantes devolve lista vazia", () => {
  for (const v of [null, undefined, {}, { comprovantes: "x" }, { comprovantes: [null] }]) assert.deepEqual(lerComprovantes(v), []);
});

test("lê valor, data, pagador e caminho do arquivo", () => {
  const [c] = lerComprovantes({ comprovantes: [{ valor: 399.9, quando: "30/11/2026 13:59", pagador: " maria ", path: "t/comprovantes/a.pdf" }] });
  assert.deepEqual(c, { indice: 0, valor: 399.9, quando: "30/11/2026 13:59", pagador: "maria", caminho: "t/comprovantes/a.pdf", estornado: false });
});

test("registro sem arquivo, sem valor e estornado", () => {
  const [c] = lerComprovantes({ comprovantes: [{ valor: null, path: "-", estornado: true, criado_em: "data ruim" }] });
  assert.deepEqual(c, { indice: 0, valor: null, quando: "", pagador: "", caminho: "", estornado: true });
});

import { test } from "node:test";
import assert from "node:assert/strict";
import { gerarContratoSpy, lerDadosContrato } from "../../server/modelos/contratoSpy.js";
import { CLAUSULAS } from "../../server/modelos/textoContratoSpy.js";

const contratante = { razaoSocial: "Loja Exemplo LTDA" };

test("texto: 12 cláusulas; só valor, objeto, implementação e vigência são livres para o vendedor", () => {
  assert.deepEqual(CLAUSULAS.map((c) => c.id), Array.from({ length: 12 }, (_, i) => String(i + 1)));
  assert.deepEqual(CLAUSULAS.filter((c) => c.editavel).map((c) => c.id), ["1", "2", "3", "9"]);
});

test("cláusula travada só muda para administrador; texto igual não conta como alteração", () => {
  assert.equal(lerDadosContrato({ contratante, clausulas: { "12": "Foro de outra cidade" } }, false).ok, false);
  assert.equal(lerDadosContrato({ contratante, clausulas: { "12": "Foro de outra cidade" } }, true).ok, true);
  assert.deepEqual(lerDadosContrato({ contratante, clausulas: { "12": CLAUSULAS[11].texto } }, false).dados.clausulas, {});
  assert.equal(lerDadosContrato({ contratante: {} }, false).ok, false);
});

test("gera o PDF com um campo de assinatura para cada pessoa, dentro da página", async () => {
  const { dados } = lerDadosContrato({ contratante, data: "2026-12-08" }, false);
  const pessoas = ["a", "b", "c", "d"].map((n) => ({ nome: n, email: `${n}@x.com` }));
  const { bytes, campos } = await gerarContratoSpy(dados, pessoas);
  assert.equal(Buffer.from(bytes.subarray(0, 5)).toString(), "%PDF-");
  assert.equal(campos.length, 4);
  for (const [c] of campos) assert.ok(c.positionX >= 0 && c.positionX + c.width <= 100 && c.positionY >= 0 && c.positionY + c.height <= 100);
});

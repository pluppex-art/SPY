import { test } from "node:test";
import assert from "node:assert/strict";
import { comContatoPessoal, ehContatoPessoal } from "../../src/lib/contatoPessoal";

test("só conta como pessoal quando marcado de verdade", () => {
  assert.equal(ehContatoPessoal(null), false);
  assert.equal(ehContatoPessoal({}), false);
  assert.equal(ehContatoPessoal({ contato_pessoal: "true" }), false);
  assert.equal(ehContatoPessoal({ contato_pessoal: true }), true);
});

test("marcar e desmarcar preserva os outros campos", () => {
  const base = { comprovantes: [{ valor: 1 }], cidade: "Palmas" };
  const marcado = comContatoPessoal(base, true);
  assert.deepEqual(marcado, { ...base, contato_pessoal: true });
  assert.equal(ehContatoPessoal(comContatoPessoal(marcado, false)), false);
  assert.deepEqual(base, { comprovantes: [{ valor: 1 }], cidade: "Palmas" });
});

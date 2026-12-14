import test from "node:test";
import assert from "node:assert/strict";
import { comUsuarios, usuariosDoLead } from "../../src/lib/usuariosDoLead";

test("lê o número e de onde veio", () => {
  assert.deepEqual(usuariosDoLead({ qtd_usuarios: 5, qtd_usuarios_origem: "assessor" }), { qtd: 5, peloAssessor: true });
  assert.equal(usuariosDoLead({}), null);
  assert.equal(usuariosDoLead(null), null);
});

test("digitado tira a marca do assessor e mantém os outros campos; vazio apaga", () => {
  const antes = { comprovantes: [1], qtd_usuarios: 5, qtd_usuarios_origem: "assessor" };
  assert.deepEqual(comUsuarios(antes, "3"), { comprovantes: [1], qtd_usuarios: 3 });
  assert.deepEqual(comUsuarios(antes, ""), { comprovantes: [1] });
});

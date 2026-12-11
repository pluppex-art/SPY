import { test } from "node:test";
import assert from "node:assert/strict";
import { municipiosDaUf } from "../../src/lib/municipios.js";

test("lista as cidades do estado com o código do IBGE, em ordem alfabética", async () => {
  const go = await municipiosDaUf("go");
  assert.equal(go.length, 246);
  assert.deepEqual(go.find((m) => m.nome === "Goiânia"), { id: "5208707", nome: "Goiânia" });
  assert.deepEqual(go.map((m) => m.nome), [...go.map((m) => m.nome)].sort((a, b) => a.localeCompare(b, "pt-BR")));
});

test("cobre os 27 estados e devolve vazio para sigla desconhecida", async () => {
  const ufs = "AC AL AP AM BA CE DF ES GO MA MT MS MG PA PB PR PE PI RJ RN RO RR SC SP SE TO RS".split(" ");
  for (const uf of ufs) assert.ok((await municipiosDaUf(uf)).length > 0, uf);
  assert.deepEqual(await municipiosDaUf("XX"), []);
});

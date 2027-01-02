import { test } from "node:test";
import assert from "node:assert/strict";
import { resolverEtapa, nomeDaEtapa } from "../../server/leadMoverEtapa";

const funis = [
  { id: "base", etapas: ["Novo", "Contato", { name: "Proposta" }, { nome: "Ganho" }] },
  { id: "funil-2", etapas: ["A", "B"] },
];

test("resolve funil e índice válidos", () => {
  assert.deepEqual(resolverEtapa(funis, "base-2"), { funilId: "base", indice: 2, nome: "Proposta" });
  assert.deepEqual(resolverEtapa(funis, "base-3"), { funilId: "base", indice: 3, nome: "Ganho" });
});

test("funil com hífen no id usa o último hífen como separador", () => {
  assert.deepEqual(resolverEtapa(funis, "funil-2-1"), { funilId: "funil-2", indice: 1, nome: "B" });
});

test("recusa funil inexistente, índice fora da lista e formato inválido", () => {
  assert.equal(resolverEtapa(funis, "outro-0"), null);
  assert.equal(resolverEtapa(funis, "base-4"), null);
  assert.equal(resolverEtapa(funis, "base--1"), null);
  assert.equal(resolverEtapa(funis, "base-x"), null);
  assert.equal(resolverEtapa(funis, "base"), null);
  assert.equal(resolverEtapa(funis, "-1"), null);
  assert.equal(resolverEtapa(funis, 5), null);
  assert.equal(resolverEtapa(funis, undefined), null);
});

test("funil sem etapas em formato de lista não resolve", () => {
  assert.equal(resolverEtapa([{ id: "x", etapas: null }], "x-0"), null);
});

test("nome da etapa aceita texto e objeto", () => {
  assert.equal(nomeDaEtapa("Novo"), "Novo");
  assert.equal(nomeDaEtapa({ name: "A" }), "A");
  assert.equal(nomeDaEtapa({ nome: "B" }), "B");
  assert.equal(nomeDaEtapa(null), "");
});

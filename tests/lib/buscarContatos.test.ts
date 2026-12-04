import { test } from "node:test";
import assert from "node:assert/strict";
import { buscarContatos } from "../../src/lib/indicacoes";

const clientes = [{ id: "c1", name: "João Silva", phone: "+55 (62) 99999-1111", email: "joao@ex.com", company: "Padaria" }];
const leads = [{ id: "l1", name: "Joao S.", phone: "62999991111" }, { id: "l2", name: "Maria", mobile_wa: "5511988887777", company: "Ótica Joia" }];

test("indicado: acha quem já está no SPY, sem repetir a mesma pessoa", () => {
  const r = buscarContatos(clientes, leads, "joa");
  assert.deepEqual(r.map((c) => c.chave), ["Cliente:c1"]);
  assert.equal(r[0].telefone, "62999991111");
  assert.deepEqual(buscarContatos(clientes, leads, "otica").map((c) => c.chave), ["Lead:l2"]);
  assert.deepEqual(buscarContatos(clientes, leads, "8888-7777").map((c) => c.chave), ["Lead:l2"]);
  assert.deepEqual(buscarContatos(clientes, leads, "j"), []);
  assert.deepEqual(buscarContatos([], [], "ninguém"), []);
});

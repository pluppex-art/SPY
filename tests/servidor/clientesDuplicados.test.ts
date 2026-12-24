import { test } from "node:test";
import assert from "node:assert/strict";
import { acharDuplicado, agruparDuplicados } from "../../src/lib/clientesDuplicados.ts";

const c = (id: string, phone: string, name = id) => ({ id, phone, name });
const achou = (lista: any[], phone: string) => acharDuplicado(lista, { phone })?.cliente.id ?? null;

test("mesmo número com DDD diferente é outro cliente; com ou sem 55 e 9 é o mesmo", () => {
  assert.equal(achou([c("sp", "(11) 99999-8888")], "(63) 99999-8888"), null);
  assert.equal(achou([c("to", "63 9999-8888")], "+55 63 99999-8888"), "to");
  assert.equal(agruparDuplicados([c("sp", "11999998888"), c("to", "63999998888")]).length, 0);
});

test("número sem DDD só se junta quando há um único DDD possível", () => {
  assert.equal(achou([c("to", "63999998888")], "99999-8888"), "to");
  assert.equal(achou([c("semddd", "999998888")], "63999998888"), "semddd");
  assert.equal(achou([c("sp", "11999998888"), c("to", "63999998888")], "999998888"), null);
  assert.equal(agruparDuplicados([c("sp", "11999998888"), c("to", "63999998888"), c("x", "999998888")]).length, 0);
  assert.equal(agruparDuplicados([c("to", "63999998888"), c("x", "999998888")])[0].itens.length, 2);
});

import test from "node:test";
import assert from "node:assert/strict";
import { statusEfetivo, vencimentoIso } from "../../src/lib/statusFinanceiro.js";

test("a vencer com vencimento passado vira atrasado; pago e futuro ficam", () => {
  assert.equal(statusEfetivo("A Vencer", "2026-12-01", "2026-12-29"), "Atrasado");
  assert.equal(statusEfetivo("Pendente", "2026-12-28", "2026-12-29"), "Atrasado");
  assert.equal(statusEfetivo("A Vencer", "2026-12-29", "2026-12-29"), "A Vencer");
  assert.equal(statusEfetivo("A Vencer", "2027-01-05", "2026-12-29"), "A Vencer");
  assert.equal(statusEfetivo("Pago", "2026-01-01", "2026-12-29"), "Pago");
  assert.equal(statusEfetivo("A Vencer", "", "2026-12-29"), "A Vencer");
});

test("lê o vencimento da data normalizada ou de dd/mm/aaaa", () => {
  assert.equal(vencimentoIso({ date_normalized: "2026-12-01" }), "2026-12-01");
  assert.equal(vencimentoIso({ date: "05/01/2027" }), "2027-01-05");
  assert.equal(vencimentoIso({ date: "texto" }), "");
});

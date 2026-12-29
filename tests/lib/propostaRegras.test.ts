import test from "node:test";
import assert from "node:assert/strict";
import { faltaCobrarNoPagamento, formaPagamentoPadrao, leadTemPropostaQueConta } from "../../src/lib/propostaRegras.js";

test("sem item recorrente o padrão é pagamento único", () => {
  assert.equal(formaPagamentoPadrao(0), "unico");
  assert.equal(formaPagamentoPadrao(197), "entrada_recorrencia");
});

test("entrada + recorrência sem item recorrente deixa o resto sem cobrança (caso R$ 197, entrada 26,8%)", () => {
  const entrada = 197 * 0.268;
  const falta = faltaCobrarNoPagamento("entrada_recorrencia", 0, 197, entrada);
  assert.ok(Math.abs(falta - 144.2) < 0.01);
});

test("pagamento único ou com item recorrente não acusa falta", () => {
  assert.equal(faltaCobrarNoPagamento("unico", 0, 197, 197), 0);
  assert.equal(faltaCobrarNoPagamento("entrada_recorrencia", 100, 300, 52.8 + 100 * 12), 0);
});

test("rascunho não conta como proposta; enviada conta", () => {
  assert.equal(leadTemPropostaQueConta("L1", [{ lead_id: "L1", status: "Rascunho" }]), false);
  assert.equal(leadTemPropostaQueConta("L1", [{ lead_id: "L1", status: "Cancelada" }, { lead_id: "L2", status: "Enviada" }]), false);
  assert.equal(leadTemPropostaQueConta("L1", [{ lead_id: "L1", status: "Rascunho" }, { lead_id: "L1", status: "Enviada" }]), true);
});

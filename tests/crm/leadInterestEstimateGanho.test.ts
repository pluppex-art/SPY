import test from "node:test";
import assert from "node:assert/strict";
import { leadInterestEstimate } from "../../src/components/ui/lead-details/LeadDetailsModal.helpers";

const produtos = [{ id: "a", price: 100 }, { id: "b", price: 250.5 }];
const interesse = { customFields: { produtosInteresseIds: ["a", "b"] } };

test("estimativa pelos produtos de interesse não troca o valor pago de uma venda ganha", () => {
  assert.equal(leadInterestEstimate({ id: "1", status: "Fechado", value: 300, ...interesse }, [], produtos), null);
  assert.equal(leadInterestEstimate({ id: "2", status: "Fechado", value: 0, ...interesse }, [], produtos), 350.5);
  assert.equal(leadInterestEstimate({ id: "3", status: "Novo", value: 300, ...interesse }, [], produtos), 350.5);
});

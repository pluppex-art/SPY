import { test } from "node:test";
import assert from "node:assert/strict";
import { notaDoLead } from "../../src/lib/notaDoLead";

test("venda ganha mostra 100 mesmo que o agente tenha recalculado a nota para baixo", () => {
  assert.equal(notaDoLead({ status: "Fechado", scoreIA: 10, score_ia: 92 }), 100);
  assert.equal(notaDoLead({ status: "Ganho", scoreIA: 50 }), 100);
});

test("lead em aberto ou perdido mantém a própria nota", () => {
  assert.equal(notaDoLead({ status: "Em Aberto", scoreIA: 35, score_ia: 90 }), 35);
  assert.equal(notaDoLead({ status: "Perdido", scoreIA: 10 }), 10);
  assert.equal(notaDoLead({ status: "Novo", scoreIA: null, score_ia: 74 }), 74);
  assert.equal(notaDoLead({ status: "Novo" }), 50);
});

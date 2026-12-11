import { test } from "node:test";
import assert from "node:assert/strict";
import { limitesDoMes, mesValido, resumirConsumo } from "../../server/consumoIa.js";

test("separa por quem gastou e agrupa pelo dia de Brasília", () => {
  const r = resumirConsumo("2026-12", [
    { created_at: "2026-12-02T02:00:00Z", workflow_name: "Aurora", source: "count_tokens", total_tokens: 100 }, // ainda é dia 1º no Brasil
    { created_at: "2026-12-02T15:00:00Z", workflow_name: "Agente Secreto", source: "estimado_chars", total_tokens: 3000 },
    { created_at: "2026-12-02T16:00:00Z", workflow_name: "spy-server", source: "spy-server", total_tokens: 50 },
    { created_at: "2026-12-02T17:00:00Z", workflow_name: "CFO AI", source: "count_tokens", total_tokens: null },
  ]);
  assert.deepEqual(r.total, { respostas: 4, tokens: 3150 });
  assert.deepEqual(r.porQuem.aurora, { respostas: 1, tokens: 100 });
  assert.deepEqual(r.porQuem.agente_secreto, { respostas: 1, tokens: 3000 });
  assert.deepEqual(r.porQuem.sistema, { respostas: 1, tokens: 50 });
  assert.deepEqual(r.porQuem.outros, { respostas: 1, tokens: 0 });
  assert.deepEqual(r.porDia.map((d) => [d.dia, d.respostas, d.aurora.respostas]), [["2026-12-02", 3, 0], ["2026-12-01", 1, 1]]);
});

test("mês pedido e limites no horário de Brasília", () => {
  assert.equal(mesValido("2026-11"), "2026-11");
  assert.equal(mesValido("2026-13", new Date("2027-01-01T01:00:00Z")), "2026-12");
  assert.deepEqual(limitesDoMes("2026-12"), { de: "2026-12-01T03:00:00.000Z", ate: "2027-01-01T03:00:00.000Z" });
});

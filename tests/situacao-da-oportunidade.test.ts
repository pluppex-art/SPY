import test from "node:test";
import assert from "node:assert/strict";
import { situacaoDe } from "../src/pages/dashboard/revenueInsights.js";

test("lead quente aparece em vermelho sem contar como em risco nem prioritário", () => {
  const quente = situacaoDe({ scoreIA: 90, timeIdle: 1 });
  assert.equal(quente.label, "Quente");
  assert.equal(quente.tone, "destructive");
  assert.equal(quente.emRisco, false);
  assert.equal(quente.prioritaria, false);
});

test("contagens seguem o tempo parado", () => {
  assert.deepEqual(
    [1, 5, 6, 10, 11].map((timeIdle) => {
      const s = situacaoDe({ scoreIA: 90, timeIdle });
      return [s.label, s.emRisco, s.prioritaria];
    }),
    [
      ["Quente", false, false],
      ["Quente", false, false],
      ["Em risco", false, true],
      ["Em risco", false, true],
      ["Estagnada", true, true],
    ],
  );
});

import { test } from "node:test";
import assert from "node:assert/strict";
import { prazoInicialSemComprar } from "../../src/lib/semComprar";

test("abre em 30 dias quando há histórico; em empresa nova, no maior prazo que já mostra alguém", () => {
  assert.equal(prazoInicialSemComprar([2, 45, 200]), 30);
  assert.equal(prazoInicialSemComprar([4, 4, 11]), 7);
  assert.equal(prazoInicialSemComprar([4, 5]), 3);
  assert.equal(prazoInicialSemComprar([0, 1]), 30);
  assert.equal(prazoInicialSemComprar([]), 30);
});

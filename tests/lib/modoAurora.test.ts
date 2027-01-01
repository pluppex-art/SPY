import { test } from "node:test";
import assert from "node:assert/strict";
import { calcularModoAurora } from "../../src/lib/modoAurora";

test("liga com embed=aurora dentro de moldura", () => {
  assert.equal(calcularModoAurora({ search: "?embed=aurora", dentroDeMoldura: true, guardado: null }), true);
});
test("aberto direto no navegador nunca liga, mesmo com o endereço ou a sessão guardada", () => {
  assert.equal(calcularModoAurora({ search: "?embed=aurora", dentroDeMoldura: false, guardado: "1" }), false);
});
test("continua ligado depois de navegar (endereço sem embed, sessão guardada)", () => {
  assert.equal(calcularModoAurora({ search: "", dentroDeMoldura: true, guardado: "1" }), true);
});
test("outro valor de embed ou nada guardado não liga", () => {
  assert.equal(calcularModoAurora({ search: "?embed=outro", dentroDeMoldura: true, guardado: null }), false);
  assert.equal(calcularModoAurora({ search: "", dentroDeMoldura: true, guardado: null }), false);
});

import { test } from "node:test";
import assert from "node:assert/strict";
import { saiDoGanho } from "../../src/lib/etiquetaGanho.js";

test("só barra quando um ganho tenta virar outra coisa", () => {
  assert.equal(saiDoGanho({ status: "Fechado" }, { status: "Em Aberto" }), true);
  assert.equal(saiDoGanho({ status: "Ganho" }, { status: "Desqualificado" }), true);
  assert.equal(saiDoGanho({ status: "Fechado" }, { status: "Ganho" }), false);
  assert.equal(saiDoGanho({ status: "Fechado" }, {}), false);
  assert.equal(saiDoGanho({ status: "Novo" }, { status: "Perdido" }), false);
});

test("mudar só de etapa para fora da coluna Ganho também conta como sair", () => {
  const papel = (id: string) => (id === "f-8" ? "Fechado" : id === "f-9" ? "Perdido" : undefined);
  assert.equal(saiDoGanho({ status: "Fechado" }, { stageId: "f-7" }, papel), true);
  assert.equal(saiDoGanho({ status: "Fechado" }, { stageId: "f-9" }, papel), true);
  assert.equal(saiDoGanho({ status: "Fechado" }, { stageId: "f-8" }, papel), false);
  assert.equal(saiDoGanho({ status: "Fechado" }, { stageId: "f-7" }), false);
  assert.equal(saiDoGanho({ status: "Novo" }, { stageId: "f-7" }, papel), false);
});

test("justificativa precisa de texto de verdade", async () => {
  const { justificativaValida, marcaSaidaGanho } = await import("../../src/lib/etiquetaGanho.js");
  assert.equal(justificativaValida("  "), false);
  assert.equal(justificativaValida("curto"), false);
  assert.equal(justificativaValida("Ganho lançado por engano"), true);
  const m = marcaSaidaGanho("  Lançado por engano ", "Ana");
  assert.equal(m.motivo, "Lançado por engano");
  assert.equal(m.tipo, "manual");
  assert.ok(!Number.isNaN(Date.parse(m.em)));
});

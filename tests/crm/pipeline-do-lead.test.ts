import { test } from "node:test";
import assert from "node:assert/strict";
import { pipelineDoNovoLead } from "../../src/lib/pipelineDoLead.js";

test("com funil de SDR, cargo de SDR vai para a pré-venda", () => {
  assert.equal(pipelineDoNovoLead("SDR", true), "sdr");
  assert.equal(pipelineDoNovoLead("SDR / Closer / Vendedor", true), "sdr");
});

test("sem funil de SDR, o lead nunca vai para a pré-venda (senão some da tela)", () => {
  assert.equal(pipelineDoNovoLead("SDR", false), "comercial");
  assert.equal(pipelineDoNovoLead("Administrador / Diretor Comercial / Líder de SDR / Closer", false), "comercial");
});

test("outros cargos, ou sem cargo, vão para o comercial", () => {
  assert.equal(pipelineDoNovoLead("Closer", true), "comercial");
  assert.equal(pipelineDoNovoLead("", true), "comercial");
  assert.equal(pipelineDoNovoLead(undefined, true), "comercial");
});

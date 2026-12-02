import test from "node:test";
import assert from "node:assert/strict";
import { estadoDoAviso, corDoEstado, ACAO_DO_ESTADO } from "../src/lib/estadoDoAviso.ts";

test("cada acontecimento novo escolhe a expressão certa do Agente Secreto", () => {
  assert.equal(estadoDoAviso("Pagamento Recebido"), "pagamento");
  assert.equal(estadoDoAviso("Meta Próxima (90%+)", "success"), "meta");
  assert.equal(estadoDoAviso("Proposta Visualizada"), "proposta");
  assert.equal(estadoDoAviso("Reunião Confirmada / Sincronizada"), "agendado");
  assert.equal(estadoDoAviso("Reunião agendada"), "agendado");
  assert.equal(estadoDoAviso("Acesso suspenso"), "bloqueado");
  assert.equal(estadoDoAviso("Áudio recebido"), "ouvindo");
});

test("os avisos antigos continuam como estavam", () => {
  assert.equal(estadoDoAviso("Reunião começando"), "alerta");
  assert.equal(estadoDoAviso("Reunião com o João"), "piscadinha");
  assert.equal(estadoDoAviso("Cliente levantou a mão"), "levantou");
  assert.equal(estadoDoAviso("Qualquer coisa", "success"), "venda");
});

test("todo estado novo tem cor e texto de ação", () => {
  for (const e of ["proposta", "agendado", "meta", "pagamento", "ouvindo", "bloqueado"] as const) {
    assert.ok(corDoEstado(e));
    assert.ok(ACAO_DO_ESTADO[e]);
  }
});

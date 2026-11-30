import { test } from "node:test";
import assert from "node:assert/strict";
import { estadoDoAviso, temperaturaDoLead } from "../../src/lib/estadoDoAviso";

test("cada aviso do sistema ganha a expressão certa do agente", () => {
  assert.equal(estadoDoAviso("Cliente levantou a mão", "warning"), "levantou");
  assert.equal(estadoDoAviso("Aurora chamou o cliente", "info"), "repescagem");
  assert.equal(estadoDoAviso("Cliente pediu para não ser chamado", "warning"), "parceiro");
  assert.equal(estadoDoAviso("Cliente esperando resposta", "warning"), "alerta");
  assert.equal(estadoDoAviso("SLA de primeiro contato estourado", "warning"), "alerta");
  assert.equal(estadoDoAviso("Novo Cliente na Base", "success"), "venda");
  assert.equal(estadoDoAviso("Nova Tarefa", "info"), "parceiro");
  assert.equal(estadoDoAviso("Algo deu errado", "error"), "alerta");
});

test("temperatura do lead usa as mesmas faixas da barra do cartão no funil", () => {
  assert.equal(temperaturaDoLead(40)?.nivel, "frio");
  assert.equal(temperaturaDoLead(50)?.nivel, "frio");
  assert.equal(temperaturaDoLead("51")?.nivel, "morno");
  assert.equal(temperaturaDoLead(70)?.nivel, "morno");
  assert.equal(temperaturaDoLead(71)?.nivel, "quente");
  assert.equal(temperaturaDoLead(undefined), null);
  assert.equal(temperaturaDoLead(null), null);
  assert.equal(temperaturaDoLead("abc"), null);
  assert.equal(temperaturaDoLead(140)?.rotulo, "Quente · 100%");
});

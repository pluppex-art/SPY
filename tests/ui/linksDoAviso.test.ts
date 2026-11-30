import { test } from "node:test";
import assert from "node:assert/strict";
import { acaoDoAviso, destinoDoAviso, linkDoCompromisso } from "../../src/lib/linksDoAviso";
import { estadoDoAviso } from "../../src/lib/estadoDoAviso";

test("tarefa e reunião abrem nos detalhes do lead; sem lead, na página geral", () => {
  assert.equal(linkDoCompromisso("tarefa", "L1", "T1"), "/app/crm/pipeline?leadId=L1&aba=tarefas&item=T1");
  assert.equal(linkDoCompromisso("reuniao", "L1"), "/app/crm/pipeline?leadId=L1&aba=tarefas");
  assert.equal(linkDoCompromisso("tarefa", null, "T1"), "/app/tarefas");
  assert.equal(linkDoCompromisso("reuniao", ""), "/app/agenda");
});

test("avisos antigos de tarefa também caem na aba certa, sem mexer nos outros", () => {
  assert.equal(destinoDoAviso("Nova Tarefa", "/app/crm/pipeline?leadId=L1"), "/app/crm/pipeline?leadId=L1&aba=tarefas");
  assert.equal(destinoDoAviso("Reunião agendada", "/app/crm/pipeline?leadId=L1&aba=tarefas&item=R"), "/app/crm/pipeline?leadId=L1&aba=tarefas&item=R");
  assert.equal(destinoDoAviso("Nova Tarefa", null), "/app/tarefas");
  assert.equal(destinoDoAviso("Cliente esperando resposta", "/app/crm/pipeline?leadId=L1"), "/app/crm/pipeline?leadId=L1");
  assert.equal(destinoDoAviso("Novo contrato para fazer", null), null);
});

test("o botão e a cara do agente acompanham o assunto", () => {
  assert.equal(acaoDoAviso("Tarefa vence em breve"), "Ver tarefa");
  assert.equal(acaoDoAviso("Reunião começando"), "Ver reunião");
  assert.equal(acaoDoAviso("Venda realizada!"), undefined);
  assert.equal(estadoDoAviso("Reunião começando", "warning"), "alerta");
  assert.equal(estadoDoAviso("Tarefa vence em breve", "warning"), "alerta");
  assert.equal(estadoDoAviso("Reunião agendada", "info"), "piscadinha");
  assert.equal(estadoDoAviso("Nova Tarefa", "info"), "piscadinha");
});

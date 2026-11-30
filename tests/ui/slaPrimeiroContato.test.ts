import { test } from "node:test";
import assert from "node:assert/strict";
import { situacaoDoSla, teveContatoComOLead, textoDoSla } from "../../src/lib/slaPrimeiroContato";

const regras = [{ priority: "Alta", limitHours: 2, alertBeforeMinutes: 30, active: true }, { priority: "Média", limitHours: 8, alertBeforeMinutes: 60, active: false }];
const chegou = "2026-11-30T09:00:00-03:00";
const em = (minutos: number) => new Date(chegou).getTime() + minutos * 60000;
const ver = (minutos: number, extra: object = {}) => situacaoDoSla({ regras, prioridade: "Alta", status: "Novo", criadoEm: chegou, teveContato: false, agora: em(minutos), ...extra });

test("SLA passa de no prazo para perto de vencer e depois estourado", () => {
  assert.deepEqual(ver(10), { fase: "prazo", minutos: 110 });
  assert.deepEqual(ver(90), { fase: "perto", minutos: 30 });
  assert.deepEqual(ver(120), { fase: "perto", minutos: 0 });
  assert.deepEqual(ver(300), { fase: "estourado", minutos: 180 });
  assert.equal(textoDoSla(ver(300)!), "Atrasado há 3 h");
  assert.equal(textoDoSla(ver(95)!), "Faltam 25 min");
  assert.equal(textoDoSla(ver(120.5)!), "Estourou agora");
});

test("lead atendido, encerrado, sem regra ativa ou antigo demais", () => {
  assert.equal(ver(300, { teveContato: true })?.fase, "atendido");
  assert.equal(ver(300, { status: "Fechado" }), null);
  assert.equal(ver(300, { status: "Perdido" }), null);
  assert.equal(ver(300, { prioridade: "Média" }), null);
  assert.equal(ver(300, { prioridade: "Baixa" }), null);
  assert.equal(ver(300, { regras: undefined }), null);
  assert.equal(ver(31 * 24 * 60), null);
  assert.equal(ver(300, { criadoEm: null }), null);
});

test("atividade, reunião ou tarefa do próprio lead contam como contato", () => {
  assert.equal(teveContatoComOLead("a", [{ leadId: "a" }], [], []), true);
  assert.equal(teveContatoComOLead("a", [], [{ lead_id: "a" }], []), true);
  assert.equal(teveContatoComOLead("a", [], [], [{ lead_id: "a" }]), true);
  assert.equal(teveContatoComOLead("a", [{ leadId: "b" }], undefined, []), false);
});

test("o instante zero é uma data válida (a prévia da configuração conta a partir dele)", () => {
  assert.deepEqual(situacaoDoSla({ regras, prioridade: "Alta", criadoEm: 0, teveContato: false, agora: 60000 }), { fase: "prazo", minutos: 119 });
});

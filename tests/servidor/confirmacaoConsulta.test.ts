import test from "node:test";
import assert from "node:assert/strict";
import { inicioDaConsulta, lembretesDevidos, lerResposta, mesmoTelefone, consultaDaResposta, montarLembrete, dentroDoHorario, type Consulta } from "../../server/confirmacaoConsulta.ts";

const BR = (iso: string) => Date.parse(iso + "-03:00");
const consulta = (o: Partial<Consulta> = {}): Consulta => ({ id: "a1", tenant_id: "t", patient: "Viviane Lima", phone: "11987654321", date: "2026-12-23", time: "14:20", status: "Aguardando", dr_name: "Dr. Marcos", confirmacao_status: null, ...o });

test("início da consulta em horário de Brasília", () => {
  assert.equal(inicioDaConsulta("2026-12-23", "14:20"), BR("2026-12-23T14:20:00"));
  assert.equal(inicioDaConsulta("2026-12-23", "9:05"), BR("2026-12-23T09:05:00"));
  assert.equal(inicioDaConsulta("", "14:20"), null);
  assert.equal(inicioDaConsulta("2026-12-23", "25:00"), null);
  assert.equal(inicioDaConsulta("2026-12-23", "tarde"), null);
});

test("só envia entre 8h e 20h", () => {
  assert.equal(dentroDoHorario(BR("2026-12-22T07:59:00")), false);
  assert.equal(dentroDoHorario(BR("2026-12-22T08:00:00")), true);
  assert.equal(dentroDoHorario(BR("2026-12-22T19:59:00")), true);
  assert.equal(dentroDoHorario(BR("2026-12-22T20:00:00")), false);
});

test("lembrete de 24 h sai entre 24 h e 4 h antes, uma vez", () => {
  const c = consulta();
  const l = (agora: string, enviados: string[] = []) => lembretesDevidos([c], new Set(enviados), BR(agora)).map((x) => x.tipo);
  assert.deepEqual(l("2026-12-22T15:00:00"), ["24h"]);
  assert.deepEqual(l("2026-12-22T12:00:00"), []); // faltam mais de 24 h
  assert.deepEqual(l("2026-12-23T11:00:00"), []); // faltam 3 h20: tarde para o de "amanhã", cedo para o de 2 h
  assert.deepEqual(l("2026-12-22T14:00:00", ["a1|24h"]), []);
});

test("lembrete de 2 h: não manda a quem já confirmou nem em cima da hora", () => {
  assert.deepEqual(lembretesDevidos([consulta()], new Set(["a1|24h"]), BR("2026-12-23T12:30:00")).map((x) => x.tipo), ["2h"]);
  assert.deepEqual(lembretesDevidos([consulta({ confirmacao_status: "confirmada" })], new Set(["a1|24h"]), BR("2026-12-23T12:30:00")), []);
  assert.deepEqual(lembretesDevidos([consulta()], new Set(), BR("2026-12-23T14:05:00")), []); // faltam 15 min
});

test("não manda para consulta cancelada, finalizada, sem telefone ou fora do horário", () => {
  const agora = BR("2026-12-22T15:00:00");
  assert.deepEqual(lembretesDevidos([consulta({ status: "Finalizado" })], new Set(), agora), []);
  assert.deepEqual(lembretesDevidos([consulta({ status: "Em Atendimento" })], new Set(), agora), []);
  assert.deepEqual(lembretesDevidos([consulta({ confirmacao_status: "cancelada_paciente" })], new Set(), agora), []);
  assert.deepEqual(lembretesDevidos([consulta({ phone: "" })], new Set(), agora), []);
  assert.deepEqual(lembretesDevidos([consulta({ phone: "123" })], new Set(), agora), []);
  assert.deepEqual(lembretesDevidos([consulta()], new Set(), BR("2026-12-22T21:00:00")), []);
});

test("lê respostas curtas e nunca adivinha", () => {
  for (const t of ["1", " 1 ", "Sim", "sim!", "Confirmo", "confirmado", "OK", "ok.", "Vou sim", "Estarei lá"]) assert.equal(lerResposta(t), "confirmar", t);
  for (const t of ["2", "Não", "nao vou poder", "Não vou poder ir", "Preciso remarcar", "cancelar", "Não posso"]) assert.equal(lerResposta(t), "cancelar", t);
  for (const t of ["", "Oi", "quanto custa a consulta?", "1 hora antes posso ir?", "Sim, mas queria saber o valor do exame de sangue completo", "talvez", "12", "3"]) assert.equal(lerResposta(t), null, t);
});

test("mesmo telefone: com ou sem 55, com ou sem o 9 extra, e DDD diferente não casa", () => {
  assert.equal(mesmoTelefone("11987654321", "5511987654321"), true);
  assert.equal(mesmoTelefone("(11) 98765-4321", "551187654321"), true);
  assert.equal(mesmoTelefone("11987654321", "21987654321"), false);
  assert.equal(mesmoTelefone("11987654321", "11987654322"), false);
  assert.equal(mesmoTelefone("", "11987654321"), false);
});

test("a resposta vale para a consulta mais próxima do paciente que escreveu", () => {
  const agora = BR("2026-12-22T15:00:00");
  const pend = [
    consulta({ id: "longe", date: "2026-12-30" }),
    consulta({ id: "perto", date: "2026-12-23" }),
    consulta({ id: "outra", date: "2026-12-23", phone: "21999990000" }),
    consulta({ id: "passada", date: "2026-12-20" }),
  ];
  assert.equal(consultaDaResposta(pend, "5511987654321", agora)?.id, "perto");
  assert.equal(consultaDaResposta(pend, "5521999990000", agora)?.id, "outra");
  assert.equal(consultaDaResposta(pend, "5531911112222", agora), null);
});

test("texto do lembrete", () => {
  const agora = BR("2026-12-22T15:00:00");
  const t24 = montarLembrete(consulta(), "Centro da Plástica", "24h", agora);
  assert.match(t24, /Olá, Viviane!/);
  assert.match(t24, /quarta-feira \(23\/12\) às 14:20/);
  assert.match(t24, /Dr\. Marcos/);
  assert.match(t24, /Responda \*1\* para confirmar.*\*2\*/s);
  const t2 = montarLembrete(consulta(), "", "2h", BR("2026-12-23T12:30:00"));
  assert.match(t2, /hoje às 14:20/);
  assert.doesNotMatch(t2, / na \s/);
  assert.match(montarLembrete(consulta({ patient: null, dr_name: null }), "", "24h", agora), /^Olá! Sua consulta está marcada/);
});

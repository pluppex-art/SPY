import { test } from "node:test";
import assert from "node:assert/strict";
import { inatividadeDoLead, minutosNoExpediente, notaDaTela, posicaoNoFunil, probabilidadeDeGanho } from "../../src/lib/inteligenciaDoLead.js";
import { temperaturaDaNota, temperaturaDoLead } from "../../src/lib/estadoDoAviso.js";
import { calculateLeadScore } from "../../src/lib/leadScore.js";
import { momentoDeChegada, teveContatoComOLead } from "../../src/lib/slaPrimeiroContato.js";

const H = 3_600_000;
const AGORA = Date.parse("2026-11-30T15:00:00-03:00");
const iso = (horasAtras: number) => new Date(AGORA - horasAtras * H).toISOString();
const regras = [{ priority: "Média", limitHours: 8, alertBeforeMinutes: 60, active: true }, { priority: "Baixa", limitHours: 24, alertBeforeMinutes: 60, active: false }];
const lead = { id: "L", status: "Novo", priority: "Média", date: iso(30).slice(0, 10), created_at: iso(30) };

test("a temperatura sempre acompanha a nota (os dois casos da tela: 42 e 25 são frios)", () => {
  for (const [n, t] of [[25, "frio"], [42, "frio"], [50, "frio"], [51, "morno"], [70, "morno"], [71, "quente"]] as const) {
    assert.equal(temperaturaDaNota(n), t, String(n));
    assert.equal(temperaturaDoLead(n)!.nivel, t);
  }
  assert.equal(temperaturaDaNota(10, "Fechado"), "quente");
  const c = calculateLeadScore({ status: "Novo" });
  assert.equal(c.temperature.toLowerCase(), temperaturaDaNota(c.score));
});

test("nota da tela: avaliado vale o gravado; nunca avaliado vale a conta pela etapa; ganho é 100", () => {
  assert.equal(notaDaTela({ status: "Novo", scoreIA: 25, temperature: "Warm" }), 25);
  assert.equal(notaDaTela({ status: "Novo", scoreIA: 50, temperature: "frio" }), 50);
  const semAvaliar = { status: "Novo", scoreIA: 50, temperature: "Warm" };
  assert.equal(notaDaTela(semAvaliar, "Negociação"), calculateLeadScore(semAvaliar, "Negociação").score);
  assert.ok(notaDaTela(semAvaliar, "Negociação") > notaDaTela(semAvaliar, "Entrada de lead"));
  assert.equal(notaDaTela({ status: "Fechado", scoreIA: 10 }), 100);
});

test("probabilidade segue a nota e a etapa", () => {
  const etapas = ["Entrada de lead", "Qualificação", "Oferta feita", "Fechamento", "Venda ganha", "Venda perdida"].map((name, i) => ({ id: String(i), name }));
  assert.deepEqual([posicaoNoFunil(etapas, "0"), posicaoNoFunil(etapas, "3"), posicaoNoFunil(etapas, "4"), posicaoNoFunil(etapas, "x")], [0, 1, null, null]);
  assert.equal(probabilidadeDeGanho(42, "Novo", 1), 71);
  assert.equal(probabilidadeDeGanho(42, "Novo", 0), 21);
  assert.equal(probabilidadeDeGanho(42, "Novo", null), 42);
  assert.equal(probabilidadeDeGanho(100, "Novo", 1), 95);
  assert.equal(probabilidadeDeGanho(10, "Fechado", null), 100);
  assert.equal(probabilidadeDeGanho(90, "Perdido", 1), 0);
});

test("inatividade: sem contato conta da chegada e cobra o SLA da prioridade", () => {
  const r = inatividadeDoLead({ lead, atividades: [{ leadId: "L", type: "Sistema", created_at: iso(1) }], regras, agora: AGORA });
  assert.deepEqual([r.texto, r.situacao], ["30 h", "estourado"]);
  assert.match(r.detalhe, /Sem nenhum contato · SLA estourado há 22 h/);
  assert.deepEqual([r.frase, r.sla], ["Sem contato há 30 h", "SLA estourado há 22 h"]);
  assert.equal(teveContatoComOLead("L", [{ leadId: "L", type: "Sistema" }], [], []), false);
});

test("inatividade: conta do último contato, avisa perto do prazo e respeita SLA desligado", () => {
  const contato = (h: number) => [{ leadId: "L", type: "Ligação", created_at: iso(h) }, { leadId: "outro", type: "Ligação", created_at: iso(0) }];
  assert.deepEqual(inatividadeDoLead({ lead, atividades: contato(2), regras, agora: AGORA }).situacao, "ok");
  const perto = inatividadeDoLead({ lead, atividades: contato(7.5), regras, agora: AGORA });
  assert.deepEqual([perto.situacao, perto.texto], ["perto", "7 h"]);
  assert.equal(inatividadeDoLead({ lead: { ...lead, priority: "Baixa" }, atividades: contato(100), regras, agora: AGORA }).situacao, "neutro");
  assert.equal(inatividadeDoLead({ lead: { ...lead, status: "Perdido" }, atividades: contato(100), regras, agora: AGORA }).situacao, "neutro");
});

test("inatividade: cliente esperando resposta vem primeiro", () => {
  const atividades = [{ leadId: "L", type: "WhatsApp", title: "Mensagem do cliente", description: "qual o preço?", created_at: iso(10) }];
  const r = inatividadeDoLead({ lead, atividades, regras, agora: AGORA });
  assert.deepEqual([r.texto, r.situacao], ["10 h", "estourado"]);
  assert.match(r.detalhe, /Cliente esperando resposta/);
  assert.equal(r.frase, "Esperando há 10 h");
});

test("prazo de resposta só conta dentro do expediente", () => {
  const c = { inicio: "08:00", fim: "18:00", dias: [1, 2, 3, 4, 5, 6] };
  const em = (d: string) => new Date(d).getTime(); // horário local
  assert.equal(minutosNoExpediente(em("2026-11-28T17:50:00"), em("2026-11-30T08:05:00"), c), 15); // sábado → domingo fora → segunda
  assert.equal(minutosNoExpediente(em("2026-11-30T20:00:00"), em("2026-11-30T23:00:00"), c), 0);
});

test("chegada: usa a hora do cadastro quando é do mesmo dia", () => {
  assert.equal(momentoDeChegada({ date: "2026-11-30", created_at: "2026-11-30T14:00:00Z" }), "2026-11-30T14:00:00Z");
  assert.equal(momentoDeChegada({ date: "2025-01-10", created_at: "2026-11-30T14:00:00Z" }), "2025-01-10");
});

test("atividades separadas por negócio", async () => {
  const { agruparPorLead } = await import("../../src/lib/ultimoContato.js");
  const m = agruparPorLead([{ leadId: "a" }, { lead_id: "b" }, { leadId: "a" }, {}]);
  assert.deepEqual([m.get("a")!.length, m.get("b")!.length, m.size], [2, 1, 2]);
});

test("relógio do SLA corre de frente para trás: faltam, vence agora, atrasado", () => {
  const contato = (h: number) => [{ leadId: "L", type: "Ligação", created_at: iso(h) }];
  const ok = inatividadeDoLead({ lead, atividades: contato(2), regras, agora: AGORA });
  assert.equal(ok.relogio, "Faltam 6 h");
  assert.equal(ok.restaMinutos, 360);
  const perto = inatividadeDoLead({ lead, atividades: contato(7.5), regras, agora: AGORA });
  assert.equal(perto.relogio, "Faltam 30 min");
  const vence = inatividadeDoLead({ lead, atividades: contato(8), regras, agora: AGORA });
  assert.equal(vence.relogio, "Vence agora");
  const atrasado = inatividadeDoLead({ lead, atividades: contato(10), regras, agora: AGORA });
  assert.equal(atrasado.relogio, "Atrasado há 2 h");
  assert.ok((atrasado.restaMinutos ?? 0) < 0);
  // o tempo parado continua igual (a frase e o texto não mudaram)
  assert.equal(atrasado.texto, "10 h");
});

test("relógio: sem SLA ligado ou negócio encerrado não há relógio", () => {
  const contato = [{ leadId: "L", type: "Ligação", created_at: iso(3) }];
  assert.equal(inatividadeDoLead({ lead: { ...lead, priority: "Baixa" }, atividades: contato, regras, agora: AGORA }).relogio, undefined);
  assert.equal(inatividadeDoLead({ lead: { ...lead, status: "Perdido" }, atividades: contato, regras, agora: AGORA }).relogio, undefined);
});

test("relógio: cliente esperando resposta usa o prazo da resposta, só no expediente", () => {
  const atividades = [{ leadId: "L", type: "WhatsApp", title: "Mensagem do cliente", description: "qual o preço?", created_at: iso(10) }];
  const r = inatividadeDoLead({ lead, atividades, regras, agora: AGORA });
  assert.match(String(r.relogio), /^Atrasado há /);
});

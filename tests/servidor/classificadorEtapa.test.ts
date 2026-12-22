// Roda milhares de cenários escritos por nós contra o classificador de etapa e confere:
// - o evento esperado aparece, os proibidos não aparecem
// - conversas inteiras levam ao movimento certo no funil (ou à dúvida, ou a não mexer)
import test from "node:test";
import assert from "node:assert/strict";
import { decidirEtapa, detectarEventos, normalizar, tipoDaEtapa } from "../../server/classificadorEtapa.js";
import { gerarCenarios } from "./cenariosEtapa.js";

const cenarios = gerarCenarios();

test("gera milhares de cenarios", () => {
  assert.ok(cenarios.length >= 2000, `so ${cenarios.length}`);
  console.log(`cenarios gerados: ${cenarios.length}`);
});

test("cada cenario: evento esperado aparece e proibidos nao", () => {
  const falhas: string[] = [];
  const porEvento: Record<string, { ok: number; total: number }> = {};
  for (const c of cenarios) {
    const msgs = [...(c.contexto ?? []), { autor: c.autor, texto: c.texto }];
    const idxAlvo = msgs.length - 1;
    const evs = detectarEventos(msgs).filter((s) => s.indice === idxAlvo).map((s) => s.evento);
    const chave = c.esperado ?? "neutro";
    porEvento[chave] ??= { ok: 0, total: 0 };
    porEvento[chave].total++;
    let ok = true;
    if (c.esperado && !evs.includes(c.esperado)) ok = false;
    if (c.proibidos.some((p) => evs.includes(p))) ok = false;
    if (ok) porEvento[chave].ok++;
    else falhas.push(`[${chave}] "${c.texto}" -> ${JSON.stringify(evs)}`);
  }
  const total = cenarios.length;
  const acertos = total - falhas.length;
  console.log(`acerto: ${acertos}/${total} (${((acertos / total) * 100).toFixed(1)}%)`);
  for (const [k, v] of Object.entries(porEvento)) console.log(`  ${k}: ${v.ok}/${v.total}`);
  if (falhas.length) console.log(falhas.slice(0, 60).join("\n"));
  assert.ok(acertos / total >= 0.97, `acerto baixo: ${acertos}/${total}`);
});

const FUNIL = ["Novo lead", "Qualificação", "Reunião agendada", "Proposta enviada", "Negociação", "Contrato", "Ganho", "Perdido"];

test("tipoDaEtapa entende nomes comuns", () => {
  const esperado = ["entrada", "qualificacao", "reuniao", "proposta", "negociacao", "contrato", "ganho", "perdido"];
  assert.deepEqual(FUNIL.map(tipoDaEtapa), esperado);
  assert.equal(tipoDaEtapa("Follow-up"), "followup");
  assert.equal(tipoDaEtapa("Desqualificado"), "perdido");
});

test("normalizar tira acento, caixa e abreviacao", () => {
  assert.equal(normalizar("VC TEM Orçamento?!"), "voce tem orcamento");
  assert.equal(normalizar("1.500 reais"), "1500 reais");
});

test("conversa: cliente pede reuniao -> avanca para Reuniao", () => {
  const d = decidirEtapa({ etapas: FUNIL, idxAtual: 0, msgs: [{ autor: "cliente", texto: "Oi, queria marcar uma reunião para amanhã" }] });
  assert.equal(d.decisao, "avancar");
  assert.equal(d.idxNovo, 2);
});

test("conversa: proposta enviada pelo vendedor -> Proposta", () => {
  const d = decidirEtapa({ etapas: FUNIL, idxAtual: 1, msgs: [{ autor: "cliente", texto: "pode me mandar o orçamento?" }, { autor: "vendedor", texto: "Segue a proposta em anexo" }] });
  assert.equal(d.decisao, "avancar");
  assert.equal(d.idxNovo, 3);
});

test("nunca volta etapa", () => {
  const d = decidirEtapa({ etapas: FUNIL, idxAtual: 4, msgs: [{ autor: "cliente", texto: "quanto custa?" }] });
  assert.notEqual(d.decisao, "avancar");
});

test("pagamento vira sugestao de ganho, nao movimento automatico", () => {
  const d = decidirEtapa({ etapas: FUNIL, idxAtual: 5, msgs: [{ autor: "cliente", texto: "Paguei agora, segue o comprovante" }] });
  assert.equal(d.decisao, "sugerir_ganho");
});

test("recusa vira sugestao de perda, nunca automatica", () => {
  const d = decidirEtapa({ etapas: FUNIL, idxAtual: 1, msgs: [{ autor: "cliente", texto: "Não tenho interesse, obrigado" }] });
  assert.equal(d.decisao, "sugerir_perda");
});

test("conversa vazia ou so papo furado nao mexe", () => {
  assert.equal(decidirEtapa({ etapas: FUNIL, idxAtual: 0, msgs: [] }).decisao, "manter");
  assert.equal(decidirEtapa({ etapas: FUNIL, idxAtual: 0, msgs: [{ autor: "cliente", texto: "bom dia" }] }).decisao, "manter");
});

test("funil sem etapa do tipo -> duvida (vai para a IA)", () => {
  const d = decidirEtapa({ etapas: ["Novo", "Ganho", "Perdido"], idxAtual: 0, msgs: [{ autor: "cliente", texto: "quero marcar uma reuniao" }] });
  assert.equal(d.decisao, "duvida");
});

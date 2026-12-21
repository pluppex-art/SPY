import { test } from "node:test";
import assert from "node:assert/strict";
import {
  urlDoServidorSegura, paraE164, interpretarEventoDeChamada, atividadeDaChamada, corpoDaLigacao, duracaoLegivel,
  registrarChamadaEncerrada,
} from "../../server/voipbin.js";

test("endereço do servidor: só https público", () => {
  assert.equal(urlDoServidorSegura("https://api.voipbin.net/v1.0/"), "https://api.voipbin.net/v1.0");
  for (const ruim of ["http://api.voipbin.net", "https://localhost/x", "https://10.0.0.5", "https://192.168.1.2", "https://172.20.0.1",
    "https://127.0.0.1", "https://169.254.169.254/latest", "https://[::1]/", "https://user:pw@api.voipbin.net", "ftp://x.com", "lixo", ""]) {
    assert.equal(urlDoServidorSegura(ruim), null, ruim);
  }
  assert.equal(urlDoServidorSegura("https://8.8.8.8/v1.0"), "https://8.8.8.8/v1.0");
});

test("telefone do lead vira E.164", () => {
  assert.equal(paraE164("(11) 98765-4321"), "+5511987654321");
  assert.equal(paraE164("5511987654321"), "+5511987654321");
  assert.equal(paraE164("12"), "");
  assert.equal(paraE164(null), "");
});

const hangup = (extra: any = {}, dados: any = {}) => ({
  type: "call_hangup",
  data: {
    id: "c1", status: "hangup", direction: "incoming", hangup_reason: "normal",
    source: { type: "tel", target: "+5511987654321" }, destination: { type: "tel", target: "+551130000000" },
    tm_create: "2026-12-21T12:00:00Z", tm_ringing: "2026-12-21T12:00:02Z", tm_progressing: "2026-12-21T12:00:10Z", tm_hangup: "2026-12-21T12:02:15Z",
    ...dados,
  },
  ...extra,
});

test("evento de chamada: entrada usa quem ligou; saída usa o chamado", () => {
  const e = interpretarEventoDeChamada(hangup())!;
  assert.equal(e.direcao, "entrada");
  assert.equal(e.numeroDeFora, "+5511987654321");
  assert.equal(e.falouSegundos, 125);
  assert.equal(e.tocouSegundos, 8);
  const s = interpretarEventoDeChamada(hangup({}, { direction: "outgoing" }))!;
  assert.equal(s.direcao, "saida");
  assert.equal(s.numeroDeFora, "+551130000000");
});

test("evento que não é de chamada ou sem id é ignorado", () => {
  assert.equal(interpretarEventoDeChamada({ type: "recording_completed", data: { id: "x" } }), null);
  assert.equal(interpretarEventoDeChamada({ type: "call_hangup", data: {} }), null);
  assert.equal(interpretarEventoDeChamada(null), null);
  assert.equal(interpretarEventoDeChamada("texto"), null);
});

test("texto da anotação: atendida e não atendida", () => {
  assert.match(atividadeDaChamada(interpretarEventoDeChamada(hangup())!).title, /recebida — conversa de 2min 05s/);
  const nao = interpretarEventoDeChamada(hangup({}, { direction: "outgoing", tm_progressing: "", hangup_reason: "noanswer" }))!;
  assert.match(atividadeDaChamada(nao).title, /realizada — sem conversa \(não atendeu\)/);
  assert.equal(duracaoLegivel(59), "59s");
});

test("corpo da ligação segue o contrato do VoIPBin", () => {
  const b = corpoDaLigacao({ sourceNumber: "+551130000000", flowId: "f" }, "+5511987654321", { spy_lead_id: "L1" });
  assert.deepEqual(b.source, { type: "tel", target: "+551130000000" });
  assert.deepEqual(b.destinations, [{ type: "tel", target: "+5511987654321" }]);
  assert.equal(b.flow_id, "f");
  assert.deepEqual(b.variables, { spy_lead_id: "L1" });
});

// Banco de mentira: só o que a função usa.
function dbFalso(leads: any[]) {
  const gravados: any[] = [];
  const consulta = (tabela: string) => {
    const q: any = {
      select: () => q, eq: () => q, is: () => q, ilike: () => q, order: () => q, limit: async () => ({ data: leads }),
      upsert: async (row: any) => { gravados.push({ tabela, row }); return { error: null }; },
    };
    return q;
  };
  return { db: { from: consulta }, gravados };
}

test("grava a ligação encerrada no lead certo, com id fixo (reenvio não duplica)", async () => {
  const { db, gravados } = dbFalso([{ id: "L9", phone: "(11) 98765-4321", phone_digits: "11987654321" }]);
  const c = interpretarEventoDeChamada(hangup())!;
  assert.equal(await registrarChamadaEncerrada(db, "T1", c), "gravada");
  assert.equal(gravados[0].tabela, "lead_activities");
  assert.equal(gravados[0].row.id, "voipbin-c1");
  assert.equal(gravados[0].row.lead_id, "L9");
  assert.equal(gravados[0].row.type, "Ligação");
});

test("sem lead com esse telefone: não cria nada; chamada em andamento: ignora", async () => {
  const { db, gravados } = dbFalso([{ id: "L1", phone: "11911112222", phone_digits: "11911112222" }]);
  assert.equal(await registrarChamadaEncerrada(db, "T1", interpretarEventoDeChamada(hangup())!), "sem-lead");
  const andamento = interpretarEventoDeChamada({ type: "call_updated", data: { id: "c2", status: "ringing", direction: "incoming", source: { target: "+5511987654321" } } })!;
  assert.equal(await registrarChamadaEncerrada(db, "T1", andamento), "ignorada");
  assert.equal(gravados.length, 0);
});

import { avaliarTesteDeConexao } from "../../server/voipbin.js";

test("teste de conexão: cada falha diz o que conferir", () => {
  const ok = { result: [{ number: "+551130000000" }, { number: "+551140000000" }] };
  assert.equal(avaliarTesteDeConexao(200, ok, "+551130000000").ok, true);
  assert.equal(avaliarTesteDeConexao(200, ok, "+559999999999").etapa, "numero");
  assert.equal(avaliarTesteDeConexao(401, null, "+551130000000").etapa, "chave");
  assert.equal(avaliarTesteDeConexao(403, null, "+551130000000").etapa, "chave");
  assert.equal(avaliarTesteDeConexao(502, null, "+551130000000").etapa, "servidor");
  assert.equal(avaliarTesteDeConexao(200, { qualquer: "coisa" }, "+551130000000").etapa, "servidor");
});

import { validarPedidoDeLigacao } from "../../server/voipbin.js";

test("pedido da página pública: só telefone brasileiro com nome", () => {
  assert.deepEqual(validarPedidoDeLigacao({ nome: " Ana ", telefone: "(11) 98765-4321" }), { ok: true, nome: "Ana", telefone: "(11) 98765-4321", e164: "+5511987654321" });
  assert.equal(validarPedidoDeLigacao({ nome: "", telefone: "11987654321" }).ok, false);
  assert.equal(validarPedidoDeLigacao({ nome: "Ana", telefone: "+1 202 555 0100" }).ok, false); // internacional: não liga
  assert.equal(validarPedidoDeLigacao({ nome: "Ana", telefone: "123" }).ok, false);
  assert.equal(validarPedidoDeLigacao(null).ok, false);
});

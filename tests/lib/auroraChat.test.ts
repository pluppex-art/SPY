import test from "node:test";
import assert from "node:assert/strict";
import { primeiroNome, saudacaoDaAurora, trechosDaResposta } from "../../src/lib/auroraChat";
import { urlDoChatDaAurora } from "../../server/auroraWebhook";

test("cumprimenta quem está logado pelo primeiro nome", () => {
  assert.equal(primeiroNome("FREDERICO SILVA"), "Frederico");
  assert.equal(primeiroNome("  ângela maria "), "Ângela");
  assert.equal(primeiroNome("pessoa@exemplo.com"), "");
  assert.match(saudacaoDaAurora("ANNA CRISTINY"), /^Olá, Anna! Sou a Aurora\./);
  assert.match(saudacaoDaAurora(undefined), /^Olá! Sou a Aurora\./);
});

test("mostra o negrito das respostas sem os asteriscos", () => {
  assert.deepEqual(trechosDaResposta("Você tem *3 tarefas* e **R$ 10**."), [
    { texto: "Você tem ", negrito: false }, { texto: "3 tarefas", negrito: true }, { texto: " e ", negrito: false },
    { texto: "R$ 10", negrito: true }, { texto: ".", negrito: false },
  ]);
  assert.deepEqual(trechosDaResposta("## Resumo"), [{ texto: "Resumo", negrito: true }]);
});

test("asterisco solto continua como está", () => {
  for (const s of ["* item um\n* item dois", "2 * 3 * 4", "nota* no rodapé"]) assert.deepEqual(trechosDaResposta(s), [{ texto: s, negrito: false }]);
});

test("endereço do chat vem da variável nova ou do mesmo servidor da antiga", () => {
  assert.equal(urlDoChatDaAurora({ AURORA_SPY_WEBHOOK_URL: "https://a.exemplo/x" }), "https://a.exemplo/x");
  assert.equal(urlDoChatDaAurora({ AURORA_WEBHOOK_URL: "https://n8n.exemplo/webhook/abc/chat" }), "https://n8n.exemplo/webhook/aurora-spy-chat");
  assert.equal(urlDoChatDaAurora({ AURORA_WEBHOOK_URL: "nao e endereco" }), null);
  assert.equal(urlDoChatDaAurora({}), null);
});

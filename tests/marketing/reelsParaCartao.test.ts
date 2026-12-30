import test from "node:test";
import assert from "node:assert/strict";
import { cartaoDoReel, partesDoArquivo, separarNovos, idDoCartao, SEM_DESTAQUE } from "../../src/lib/reelsParaCartao";

const T = "11111111-2222-3333-4444-555555555555";
const roteiro = { arquivo: "10-spy-o-time", falas: [["V", "Eu atendia e fazia *planilha.*", "Eu atendia e fazia planilha."], ["V", "Sozinho é *plantão.*"]] as any };

test("reels: título e nome saem do nome do arquivo", () => {
  assert.deepEqual(partesDoArquivo("10-spy-o-time"), { numero: "10", nome: "spy o time" });
  assert.deepEqual(partesDoArquivo("sem-numero"), { numero: "", nome: "sem numero" });
  assert.equal(cartaoDoReel(roteiro, { tenantId: T })!.title, "Reel 10 — Spy o time");
});

test("reels: roteiro sem asteriscos, gancho é a primeira fala, vai para a coluna Roteiro", () => {
  const c = cartaoDoReel(roteiro, { tenantId: T })!;
  assert.equal(c.extras.script, "Eu atendia e fazia planilha.\n\nSozinho é plantão.");
  assert.equal(c.extras.gancho, "Eu atendia e fazia planilha.");
  assert.equal(c.extras.paraQuem, "pessoal");
  assert.equal(c.status, "roteiro");
  assert.equal(c.platform, "Instagram");
});

test("reels: vídeo já renderizado vai para revisão", () => {
  assert.equal(cartaoDoReel(roteiro, { tenantId: T, renderizado: true })!.status, "revisao");
});

test("reels: roteiro vazio ou sem arquivo não vira cartão", () => {
  assert.equal(cartaoDoReel({ arquivo: "01-x", falas: [] }, { tenantId: T }), null);
  assert.equal(cartaoDoReel({ arquivo: "", falas: [["V", "oi"]] as any }, { tenantId: T }), null);
  assert.equal(cartaoDoReel(null as any, { tenantId: T }), null);
});

test("reels: id é fixo por empresa e vídeo; existentes nunca são regravados", () => {
  const c = cartaoDoReel(roteiro, { tenantId: T })!;
  assert.equal(c.id, idDoCartao(T, "10-spy-o-time"));
  assert.notEqual(c.id, idDoCartao("outra-empresa", "10-spy-o-time"));
  const { novos, jaExistem } = separarNovos([c], new Set([c.id]));
  assert.equal(novos.length, 0); assert.equal(jaExistem.length, 1);
  assert.equal(separarNovos([c], new Set()).novos.length, 1);
  assert.equal(SEM_DESTAQUE(" a *b*  c "), "a b c");
});

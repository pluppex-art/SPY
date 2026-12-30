import { test } from "node:test";
import assert from "node:assert/strict";
import { mascararContato, registrarAviso } from "../../server/avisosPagamento.js";

test("aviso: contato é mascarado e nunca guarda e-mail ou telefone inteiros", () => {
  assert.equal(mascararContato("ana.souza@gmail.com"), "an***@gmail.com");
  assert.equal(mascararContato("", "(63) 99999-1234"), "***1234");
  assert.equal(mascararContato(undefined, "12"), null);
  assert.equal(mascararContato(), null);
});

test("aviso: falha ao gravar nunca derruba o webhook", async () => {
  const quebrado: any = { from: () => ({ insert: async () => { throw new Error("banco fora do ar"); } }) };
  await assert.doesNotReject(registrarAviso(quebrado, { tenantId: "t", origem: "herospark", resultado: "registrado no funil" }));
  await assert.doesNotReject(registrarAviso(null, { tenantId: "t", origem: "pagina", resultado: "x" }));
});

test("aviso: resultado e detalhe são cortados no tamanho da coluna", async () => {
  let gravado: any;
  const db: any = { from: () => ({ insert: async (v: any) => { gravado = v; return { error: null }; } }) };
  await registrarAviso(db, { tenantId: "t", origem: "herospark", resultado: "r".repeat(200), detalhe: "d".repeat(900), evento: "e".repeat(200), email: "a@b.com" });
  assert.equal(gravado.resultado.length, 60);
  assert.equal(gravado.detalhe.length, 300);
  assert.equal(gravado.evento.length, 60);
  assert.equal(gravado.contato, "a***@b.com");
});

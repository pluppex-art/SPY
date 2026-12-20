import { test } from "node:test";
import assert from "node:assert/strict";
import { destinoNoAmbienteDeTeste } from "../../server/mailer.js";

const preview = (extra: Record<string, string> = {}) => ({ VERCEL_ENV: "preview", ...extra }) as NodeJS.ProcessEnv;

test("produção e máquina local: sem trava", () => {
  assert.equal(destinoNoAmbienteDeTeste("cliente@empresa.com", { VERCEL_ENV: "production" } as NodeJS.ProcessEnv), null);
  assert.equal(destinoNoAmbienteDeTeste("cliente@empresa.com", {} as NodeJS.ProcessEnv), null);
});

test("teste sem lista: nada sai", () => {
  assert.deepEqual(destinoNoAmbienteDeTeste("cliente@empresa.com", preview()), []);
  assert.deepEqual(destinoNoAmbienteDeTeste(["a@x.com", "b@y.com"], preview({ SPY_TESTE_EMAIL_PERMITIDOS: "" })), []);
});

test("teste com lista: só os liberados passam, em qualquer caixa e com nome", () => {
  const env = preview({ SPY_TESTE_EMAIL_PERMITIDOS: "Eu@Meu.com, outro@meu.com" });
  assert.deepEqual(destinoNoAmbienteDeTeste("eu@meu.com", env), ["eu@meu.com"]);
  assert.deepEqual(destinoNoAmbienteDeTeste("Fulano <EU@meu.com>", env), ["Fulano <EU@meu.com>"]);
  assert.deepEqual(destinoNoAmbienteDeTeste(["eu@meu.com", "cliente@empresa.com"], env), ["eu@meu.com"]);
  assert.deepEqual(destinoNoAmbienteDeTeste("cliente@empresa.com", env), []);
});

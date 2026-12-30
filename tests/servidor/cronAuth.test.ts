import { test } from "node:test";
import assert from "node:assert/strict";
import { cronAutorizado } from "../../server/cronAuth.js";

const req = (authorization?: string) => ({ headers: authorization === undefined ? {} : { authorization } });
const banco = (segredo: string | null) => ({ from: () => ({ select: () => ({ eq: () => ({ maybeSingle: async () => ({ data: segredo ? { segredo } : null }) }) }) }) });
const HEX = "a".repeat(64);

test("cron: sem cabeçalho, com segredo errado ou em formato estranho, é recusado", async () => {
  process.env.CRON_SECRET = "segredo-do-cron";
  assert.equal(await cronAutorizado(req(), banco(null)), false);
  assert.equal(await cronAutorizado(req("Bearer errado"), banco(null)), false);
  assert.equal(await cronAutorizado(req("segredo-do-cron"), banco(null)), false); // sem "Bearer"
  assert.equal(await cronAutorizado(req("Bearer segredo-do-cron "), banco(null)), false);
});

test("cron: CRON_SECRET correto é aceito; sem CRON_SECRET configurado ninguém entra por ele", async () => {
  process.env.CRON_SECRET = "segredo-do-cron";
  assert.equal(await cronAutorizado(req("Bearer segredo-do-cron"), banco(null)), true);
  delete process.env.CRON_SECRET;
  assert.equal(await cronAutorizado(req("Bearer segredo-do-cron"), banco(null)), false);
  assert.equal(await cronAutorizado(req("Bearer "), banco(null)), false);
});

test("cron: segredo do banco só vale no formato de 64 hexadecimais e quando é igual ao guardado", async () => {
  delete process.env.CRON_SECRET;
  assert.equal(await cronAutorizado(req(`Bearer ${HEX}`), banco(HEX)), true);
  assert.equal(await cronAutorizado(req(`Bearer ${"b".repeat(64)}`), banco(HEX)), false);
  assert.equal(await cronAutorizado(req(`Bearer ${HEX}`), banco(null)), false);
  assert.equal(await cronAutorizado(req(`Bearer ${HEX}`), null), false);
  assert.equal(await cronAutorizado(req("Bearer qualquer-coisa-fora-do-formato"), banco("qualquer-coisa-fora-do-formato")), false);
});

import test from "node:test";
import assert from "node:assert/strict";
import { normalizarConteudoLP, urlDepoisDoEnvio } from "../../src/lib/paginaLP";

test("leva os dados e a campanha para o checkout", () => {
  const u = new URL(urlDepoisDoEnvio("https://pay.exemplo.com/oferta", { nome: "Ana Lima", email: "ana@ex.com", whatsapp: "(63) 99999-0000" }, "?utm_source=meta&previa=1"));
  assert.equal(u.searchParams.get("name"), "Ana Lima");
  assert.equal(u.searchParams.get("phone"), "(63) 99999-0000");
  assert.equal(u.searchParams.get("utm_source"), "meta");
  assert.equal(u.searchParams.has("previa"), false);
});

test("só aceita destino https", () => {
  assert.equal(normalizarConteudoLP({ irAposEnvio: "javascript:alert(1)" }).irAposEnvio, "");
  assert.equal(normalizarConteudoLP({ irAposEnvio: "http://x.com" }).irAposEnvio, "");
  assert.equal(normalizarConteudoLP({ irAposEnvio: "https://pay.herospark.com/x" }).irAposEnvio, "https://pay.herospark.com/x");
});

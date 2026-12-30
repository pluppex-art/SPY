import test from "node:test";
import assert from "node:assert/strict";
import { lerCamposEsteira, camposParaGravar, linkValido, numeroDoResultado, itensDaEsteira, LIMITE_GANCHO } from "../../src/lib/esteiraConteudo";

test("esteira: extras vazios ou estranhos viram campos em branco", () => {
  for (const x of [undefined, null, "texto", 5, []]) {
    const c = lerCamposEsteira(x);
    assert.equal(c.paraQuem, ""); assert.equal(c.gancho, ""); assert.equal(c.linkPost, "");
    assert.deepEqual(c.resultado, { alcance: 0, salvamentos: 0, cliques: 0, leads: 0 });
  }
});

test("esteira: link só aceita http(s); javascript: e lixo viram vazio", () => {
  assert.equal(linkValido("javascript:alert(1)"), "");
  assert.equal(linkValido("data:text/html,x"), "");
  assert.equal(linkValido("   "), "");
  assert.equal(linkValido(42), "");
  assert.equal(linkValido("instagram.com/reel/abc"), "https://instagram.com/reel/abc");
  assert.equal(linkValido("http://exemplo.com/a"), "http://exemplo.com/a");
});

test("esteira: números do resultado nunca são negativos, NaN nem infinitos", () => {
  assert.equal(numeroDoResultado("1.234"), 1234);
  assert.equal(numeroDoResultado("-5"), 0);
  assert.equal(numeroDoResultado("abc"), 0);
  assert.equal(numeroDoResultado(Infinity), 0);
  assert.equal(numeroDoResultado(12.6), 13);
  assert.equal(numeroDoResultado(1e15), 1_000_000_000);
});

test("esteira: para quem só aceita os três valores; textos respeitam o limite", () => {
  assert.equal(lerCamposEsteira({ paraQuem: "spy" }).paraQuem, "spy");
  assert.equal(lerCamposEsteira({ paraQuem: "outro" }).paraQuem, "");
  assert.equal(lerCamposEsteira({ gancho: "x".repeat(LIMITE_GANCHO + 50) }).gancho.length, LIMITE_GANCHO);
});

test("esteira: gravar saneia o cartão e itens preenchidos são contados", () => {
  const c = camposParaGravar({ paraQuem: "cliente", gancho: "Olha isso", linkVideo: "javascript:x", linkPost: "https://x.com/p", resultado: { alcance: "2.500", leads: 3 } });
  assert.equal(c.linkVideo, "");
  assert.equal(c.resultado.alcance, 2500);
  assert.deepEqual(itensDaEsteira(c), { feitos: 2, total: 4 });
});

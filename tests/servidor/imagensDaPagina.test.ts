import { test } from "node:test";
import assert from "node:assert/strict";
import { enderecosDeImagem, imagensQueNaoAbrem } from "../../src/lib/imagensDaPagina.js";

const html = `<style>.a{background:url('https://x.com/fundo.jpg?v=2')}</style>
<img src="https://x.com/foto.png" alt="a"><img alt="b" src='logo.png'>
<picture><source srcset="https://x.com/grande.webp 2x"><img src="https://x.com/foto.png"></picture>
<img src="data:image/png;base64,AAAA">`;

test("acha as imagens da página sem repetir", () => {
  assert.deepEqual(enderecosDeImagem(html).sort(), ["data:image/png;base64,AAAA", "https://x.com/foto.png", "https://x.com/fundo.jpg?v=2", "https://x.com/grande.webp", "logo.png"]);
});

test("aponta o caminho solto e o endereço que não carrega", async () => {
  const quebradas = await imagensQueNaoAbrem([html, '<img src="http://x.com/sem-https.png">'], async (u) => !u.includes("foto.png"));
  assert.deepEqual(quebradas.sort(), ["http://x.com/sem-https.png", "https://x.com/foto.png", "logo.png"]);
});

test("caminho do próprio sistema é testado, não recusado de cara", async () => {
  const pagina = '<img src="/lp/nova-profissao/logo.png"><img src="/sumiu.png"><img src="//outro.com/x.png">';
  const quebradas = await imagensQueNaoAbrem([pagina], async (u) => u.startsWith("/lp/"));
  assert.deepEqual(quebradas.sort(), ["//outro.com/x.png", "/sumiu.png"]);
});

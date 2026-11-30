import { test } from "node:test";
import assert from "node:assert/strict";
import { cartoesIniciais, enderecoDoLink, lerModelo, novoCartao, renderModelo, semMarcaDeCartoes } from "../../src/lib/emailCartoes.js";
import { camposDoHtml, trocarCampo } from "../../src/lib/camposDoHtml.js";
import { abrirConteudo, conferirCorpo, corpoDoConteudo, ehHtml, modeloExemploHtml } from "../../src/lib/emailHtml.js";
import { buildMail } from "../../server/emailCampaigns.js";

const marca = { nome: "Loja & Cia", cor: "#0ea5e9", logo: "https://s.com/logo.png" };
const base = { subject: "Oi", name: "Maria Silva", company: "Loja", tenantName: "Loja & Cia", unsubUrl: "https://s.com/sair?t=1", utmCampanha: "Natal", track: { base: "https://s.com", rid: "11111111-1111-1111-1111-111111111111" } };
const cartoes = () => [
  novoCartao("titulo", { texto: "Chegou --> <novidade>" }),
  novoCartao("texto", { texto: "Olá, {{primeiro_nome}}!\n\nVeja **hoje** em www.loja.com ou [aqui](https://loja.com/a?x=1&y=2)." }),
  novoCartao("destaque", { rotulo: "Quando", texto: "Sábado" }),
  novoCartao("botao", { texto: "Quero", url: "loja.com/comprar" }),
  novoCartao("botao", { texto: "Sem link" }),
  novoCartao("imagem", { texto: "foto", url: "javascript:alert(1)" }),
  novoCartao("etiqueta"),
];

test("cartões vazios não geram e-mail", () => {
  assert.equal(renderModelo(cartoesIniciais(), marca), "");
  assert.equal(renderModelo([novoCartao("botao", { texto: "x" })], marca), "");
});

test("modelo em cartões: gera HTML seguro, grava os cartões e reabre igual", () => {
  const corpo = renderModelo(cartoes(), marca);
  assert.equal(ehHtml(corpo), true);
  assert.ok(conferirCorpo(corpo).ok);
  assert.match(corpo, /<h1[^>]*>Chegou --&gt; &lt;novidade&gt;<\/h1>/);
  assert.match(corpo, /<strong>hoje<\/strong>/);
  assert.match(corpo, /<a href="https:\/\/loja\.com\/comprar"/);
  assert.match(corpo, /alt="Loja &amp; Cia"/);
  assert.doesNotMatch(semMarcaDeCartoes(corpo), /Sem link|javascript/);
  const lidos = lerModelo(corpo)!;
  assert.deepEqual(lidos.map(({ id, ...c }) => c), cartoes().map(({ id, ...c }) => c));
  const aberto = abrirConteudo(corpo);
  assert.equal(aberto.formato, "modelo");
  assert.equal(corpoDoConteudo(aberto, marca), corpo);
  // na aba do HTML a marca sai: não volta a abrir como cartões
  assert.equal(abrirConteudo(corpoDoConteudo({ ...aberto, formato: "html", html: corpo }, marca)).formato, "html");
});

test("o e-mail enviado leva o nome, um só link de saída e não leva os dados dos cartões", () => {
  const m = buildMail({ ...base, body: renderModelo(cartoes(), marca) });
  assert.match(m.html, /Olá, Maria!/);
  assert.doesNotMatch(m.html, /spy:cartoes/);
  assert.equal(m.html.split("Não quero mais receber").length - 1, 1);
  assert.match(m.html, /href="https:\/\/s\.com\/sair\?t=1"/);
  assert.match(m.html, /href="https:\/\/s\.com\/api\/email\/c\//);
  assert.match(buildMail({ ...base, name: "", body: renderModelo(cartoes(), marca) }).html, />Olá!</);
});

test("endereço digitado: completa o https e recusa o que não é link", () => {
  assert.equal(enderecoDoLink("wa.me/5563999"), "https://wa.me/5563999");
  assert.equal(enderecoDoLink("mailto:a@b.com"), "mailto:a@b.com");
  for (const v of ["javascript:alert(1)", "data:text/html,x", "abc", "https://a.com/x y", 'https://a.com/"onclick']) assert.equal(enderecoDoLink(v), null, v);
});

const HTML = `<!doctype html><html><head><title>Não editar</title><style>p{color:red}</style></head><body>
<!--[if mso]><p>outlook</p><![endif]-->
<table><tr><td>
  <h1 style="margin:0">Olá, {{primeiro_nome}}!</h1>
  <h2>Oferta &amp; frete</h2>
  <p>Primeira linha<br>
     com <strong>negrito</strong> aqui</p>
  <p>Fale <span style="color:red">agora</span> mesmo</p>
  <a href="https://a.com/?x=1&amp;y=2" style="padding:4px"><span>Comprar</span></a>
  <a href="https://i.com"><img src="https://a.com/foto.jpg" alt="Tênis" width="500"></a>
  <img src="https://a.com/pixel.gif" width="1" height="1">
  <a href="{{descadastro}}">Sair</a>
</td></tr></table></body></html>`;

test("caixinhas: acha títulos, textos, botões e imagens, sem cabeçalho, comentário ou pixel", () => {
  const campos = camposDoHtml(HTML);
  assert.deepEqual(campos.map((c) => [c.rotulo, c.partes[0].valor]), [
    ["Título (H1)", "Olá, {{primeiro_nome}}!"], ["Subtítulo (H2)", "Oferta & frete"], ["Texto", "Primeira linha\ncom **negrito** aqui"],
    ["Texto", "Fale"], ["Texto", "agora"], ["Texto", "mesmo"], ["Botão ou link", "Comprar"], ["Imagem", "https://a.com/foto.jpg"], ["Botão ou link", "Sair"],
  ]);
  assert.deepEqual(campos[6].partes.map((p) => [p.chave, p.valor]), [["texto", "Comprar"], ["link", "https://a.com/?x=1&y=2"]]);
  assert.deepEqual(campos[7].partes.map((p) => p.chave), ["imagem", "descricao", "link"]);
  assert.deepEqual(campos[8].partes.map((p) => p.chave), ["texto"]); // o link de sair não é editável
});

test("caixinhas: troca só o trecho, mesmo apagando tudo e mudando várias vezes", () => {
  let e = { html: HTML, campos: camposDoHtml(HTML) };
  const mudar = (i: number, chave: any, v: string) => { e = trocarCampo(e.html, e.campos, e.campos[i].id, chave, v); };
  mudar(0, "texto", ""); mudar(0, "texto", "Novo <título> ");
  mudar(6, "link", "https://b.com/?q=\"1\"&z=2"); mudar(6, "texto", "Comprar **agora**");
  mudar(2, "texto", "A\nB");
  mudar(7, "imagem", "https://a.com/nova.png"); mudar(7, "descricao", "Bota");
  const esperado = HTML.replace("Olá, {{primeiro_nome}}!", "Novo &lt;título&gt;")
    .replace('"https://a.com/?x=1&amp;y=2"', '"https://b.com/?q=&quot;1&quot;&amp;z=2"').replace(">Comprar<", ">Comprar <strong>agora</strong><")
    .replace("Primeira linha<br>\n     com <strong>negrito</strong> aqui", "A<br>B").replace("foto.jpg", "nova.png").replace('alt="Tênis"', 'alt="Bota"');
  assert.equal(e.html, esperado);
  assert.equal(camposDoHtml(e.html).length, e.campos.length);
});

test("caixinhas no modelo de exemplo e no modelo em cartões", () => {
  assert.ok(camposDoHtml(modeloExemploHtml(marca)).some((c) => c.rotulo === "Título (H1)"));
  assert.ok(camposDoHtml(semMarcaDeCartoes(renderModelo(cartoes(), marca))).some((c) => c.partes.some((p) => p.chave === "link")));
  assert.deepEqual(camposDoHtml(""), []);
});

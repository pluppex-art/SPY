import test from "node:test";
import assert from "node:assert/strict";
import { limparHtmlGerado, lpIaLiberada, aplicarTrocas } from "../../server/landingIa.js";
import { montarDocumento } from "../../src/lib/paginaHtml.js";
import { normalizarConteudoLP } from "../../src/lib/paginaLP.js";

test("criação por IA: liberada só para as empresas da lista", () => {
  assert.equal(lpIaLiberada("85917b01-b7c6-4ca6-95cb-6afe8393f72f", ""), true);
  assert.equal(lpIaLiberada("27ef95ee-84dd-499e-9f25-cd9baecb5fe4", ""), true);
  assert.equal(lpIaLiberada("outra-empresa", ""), false);
  assert.equal(lpIaLiberada("outra-empresa", "outra-empresa, x"), true);
});

test("HTML da IA perde script, evento e link perigoso, mas mantém o formulário", () => {
  const sujo = `<form><input name="nome" onfocus="x()"><a href="javascript:alert(1)">a</a><script>roubar()</script><button type="submit">Ok</button></form><iframe src="https://evil.com"></iframe>`;
  const limpo = limparHtmlGerado(sujo);
  assert.ok(!/script|onfocus|javascript:|evil/i.test(limpo));
  assert.ok(/<form/.test(limpo) && /name="nome"/.test(limpo));
});

test("a ponte entra antes do </body> e a página sem <html> ganha moldura", () => {
  assert.match(montarDocumento("<html><body><form></form></body></html>"), /<script>[\s\S]*<\/script><\/body>/);
  assert.match(montarDocumento("<form></form>"), /^<!DOCTYPE html>/);
});

test("conteúdo em HTML é normalizado e limitado", () => {
  const c = normalizarConteudoLP({ html: "x".repeat(400_000), htmlObrigado: 5 });
  assert.equal(c.html.length, 300_000);
  assert.equal(c.htmlObrigado, "");
});

import { chaveDoEndereco, gerarSlug, hostDeEmpresa, slugValido, videoParaIncorporar } from "../../src/lib/slugLP.js";

test("endereço próprio: gera, valida e reconhece o slug", () => {
  assert.equal(gerarSlug("Convenção Empresarial — captação do PDF!"), "convencao-empresarial-captacao-do-pdf");
  assert.equal(slugValido("convencao"), true);
  assert.equal(slugValido("www"), false);
  assert.equal(slugValido("a"), false);
  assert.equal(slugValido("-ruim-"), false);
  assert.equal(chaveDoEndereco("negocio-fora-da-curva.lp.spycrm.com.br", "/convencao"), "negocio-fora-da-curva.convencao");
  assert.equal(chaveDoEndereco("negocio-fora-da-curva.spycrm.com.br", "/convencao/"), "negocio-fora-da-curva.convencao");
  assert.equal(chaveDoEndereco("negocio-fora-da-curva.spycrm.com.br", "/convencao"), "negocio-fora-da-curva.convencao");
  assert.equal(chaveDoEndereco("www.spycrm.com.br", "/convencao"), "");
  assert.equal(chaveDoEndereco("teste.spycrm.com.br", "/convencao"), "");
  assert.equal(chaveDoEndereco("spycrm.com.br", "/convencao"), "");
  assert.equal(chaveDoEndereco("x.lp.spycrm.com.br.evil.com", "/convencao"), "");
  assert.equal(chaveDoEndereco("minha-empresa.lp.spycrm.com.br", "/"), "");
  assert.equal(hostDeEmpresa("minha-empresa.lp.spycrm.com.br"), true);
  assert.equal(hostDeEmpresa("www.spycrm.com.br"), false);
});

test("vídeo: YouTube, Vimeo e mp4 viram incorporação; o resto é recusado", () => {
  assert.deepEqual(videoParaIncorporar("https://youtu.be/dQw4w9WgXcQ"), { tipo: "iframe", src: "https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ" });
  assert.equal(videoParaIncorporar("https://www.youtube.com/watch?v=dQw4w9WgXcQ")?.src, "https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ");
  assert.equal(videoParaIncorporar("https://vimeo.com/123456789")?.src, "https://player.vimeo.com/video/123456789");
  assert.equal(videoParaIncorporar("https://site.com/v.mp4")?.tipo, "video");
  assert.equal(videoParaIncorporar("http://youtu.be/dQw4w9WgXcQ"), null);
  assert.equal(videoParaIncorporar("https://drive.google.com/file/d/1AbCdEfGhIjKlMn/view?usp=sharing")?.src, "https://drive.google.com/file/d/1AbCdEfGhIjKlMn/preview");
  assert.equal(videoParaIncorporar("https://evil.com/x"), null);
});

test("a ponte leva o vídeo e o PDF configurados", () => {
  const d = montarDocumento("<html><body></body></html>", { videoUrl: "https://youtu.be/dQw4w9WgXcQ", pdfUrl: "https://x.com/a.pdf" });
  assert.match(d, /window\.__SPY=.*youtube-nocookie/);
  assert.match(d, /a\.pdf/);
});

import { faviconDoHtml } from "../../src/lib/paginaHtml.js";

test("ícone da aba: lê o do HTML da página e só aceita https", () => {
  assert.equal(faviconDoHtml('<head><link rel="icon" href="https://x.com/favicon.svg"></head>'), "https://x.com/favicon.svg");
  assert.equal(faviconDoHtml("<link href='https://x.com/i.png' rel='shortcut icon'>"), "https://x.com/i.png");
  assert.equal(faviconDoHtml('<link rel="stylesheet" href="https://x.com/a.css">'), "");
  assert.equal(faviconDoHtml('<link rel="icon" href="/favicon.svg">'), "");
  assert.equal(normalizarConteudoLP({ favicon: "http://x.com/a.png" }).favicon, "");
});

test("ajuste: aplica só os trechos trocados e recusa trecho que não existe ou repete", () => {
  const html = "<h1>Oi</h1><form><input name=nome></form><p>a</p><p>a</p>";
  assert.equal(aplicarTrocas(html, [{ antes: "<h1>Oi</h1>", depois: "<h1 onclick=x()>Olá</h1>" }]), "<h1>Olá</h1><form><input name=nome></form><p>a</p><p>a</p>");
  assert.equal(aplicarTrocas(html, [{ antes: "<p>a</p>", depois: "" }]), null);
  assert.equal(aplicarTrocas(html, [{ antes: "não existe", depois: "x" }]), null);
  assert.equal(aplicarTrocas(html, []), null);
});

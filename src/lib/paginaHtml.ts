import { videoParaIncorporar } from "./slugLP";

/**
 * Landing page em HTML próprio (gerada pela IA ou importada). Roda dentro de um iframe isolado (sandbox, sem acesso ao
 * sistema), então o código da página nunca enxerga a sessão de quem está logado. O formulário não envia sozinho: uma
 * pontezinha injetada aqui captura o envio e avisa a página-mãe, que grava o lead no CRM da empresa.
 */

const PONTE = `<script>(function(){
var P=window.parent;function m(o){o.spyLP=1;P.postMessage(o,"*")}
function cfg(){var c=window.__SPY||{};
if(c.video){var t=document.querySelector("[data-spy-video],#tela");if(t){var e=document.createElement(c.video.tipo==="video"?"video":"iframe");e.src=c.video.src;
if(c.video.tipo==="video")e.controls=true;else{e.title="Vídeo";e.allow="fullscreen; picture-in-picture";e.setAttribute("allowfullscreen","")}
e.style.cssText="width:100%;height:100%;border:0";t.replaceChildren(e)}}
if(c.pdf){var a=document.querySelector("[data-spy-pdf],#baixar");if(a){a.href=c.pdf;a.target="_blank";a.rel="noopener";a.textContent=a.getAttribute("data-spy-texto")||"Baixar PDF";a.style.opacity=1;a.style.cursor="pointer"}}}
if(document.readyState==="loading")document.addEventListener("DOMContentLoaded",cfg);else cfg();
document.addEventListener("submit",function(e){var f=e.target;if(!f||!f.elements)return;e.preventDefault();e.stopImmediatePropagation();
var d={};for(var i=0;i<f.elements.length;i++){var el=f.elements[i];if(!el.name||el.disabled)continue;
if((el.type==="radio"||el.type==="checkbox")&&!el.checked)continue;if(el.type==="password"||el.type==="file")continue;
d[el.name]=String(el.value).slice(0,500)}
var b=f.querySelector("button[type=submit],button:not([type]),input[type=submit]");if(b)b.disabled=true;window.__spyBtn=b;m({tipo:"envio",dados:d})},true);
document.addEventListener("click",function(e){var a=e.target&&e.target.closest&&e.target.closest("a,button");if(!a)return;m({tipo:"clique"});
if(a.tagName==="A"){var h=a.getAttribute("href")||"";if(/(^|\\/)index\\.html?$/i.test(h)){e.preventDefault();m({tipo:"inicio"})}
else if(/^\\s*(javascript:|data:)/i.test(h)){e.preventDefault()}}},true);
window.addEventListener("message",function(e){var d=e.data;if(!d||d.spyLP!==1||d.tipo!=="erro")return;
if(window.__spyBtn)window.__spyBtn.disabled=false;alert(d.mensagem||"Não foi possível enviar. Tente novamente.")});
})();</script>`;

/** Documento final do iframe: o HTML da página + a ponte (antes do </body>, ou no fim se a página não tiver). */
export function montarDocumento(html: string, extras: { videoUrl?: string; pdfUrl?: string } = {}): string {
  const cfg = JSON.stringify({ video: extras.videoUrl ? videoParaIncorporar(extras.videoUrl) : null, pdf: /^https:\/\//i.test(extras.pdfUrl || "") ? extras.pdfUrl : "" }).replace(/</g, "\\u003c");
  const ponte = `<script>window.__SPY=${cfg}</script>${PONTE}`;
  const base = /<html[\s>]/i.test(html) ? html : `<!DOCTYPE html><html lang="pt-BR"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"></head><body>${html}</body></html>`;
  return /<\/body>/i.test(base) ? base.replace(/<\/body>/i, () => `${ponte}</body>`) : base + ponte;
}

/** Título (<title>) da página em HTML, para a aba do navegador. */
export function tituloDoHtml(html: string): string {
  const m = /<title[^>]*>([\s\S]*?)<\/title>/i.exec(html);
  return m ? m[1].replace(/\s+/g, " ").trim().slice(0, 140) : "";
}

/** Ícone da aba declarado no HTML da página (<link rel="icon" href="https://...">), se houver. */
export function faviconDoHtml(html: string): string {
  for (const m of html.matchAll(/<link\b[^>]*>/gi)) {
    const tag = m[0];
    if (!/\brel\s*=\s*["'][^"']*\bicon\b[^"']*["']/i.test(tag)) continue;
    const href = /\bhref\s*=\s*["']([^"']+)["']/i.exec(tag)?.[1] ?? "";
    if (/^https:\/\//i.test(href)) return href.slice(0, 600);
  }
  return "";
}

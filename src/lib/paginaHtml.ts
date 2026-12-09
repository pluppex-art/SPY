/**
 * Landing page em HTML próprio (gerada pela IA ou importada). Roda dentro de um iframe isolado (sandbox, sem acesso ao
 * sistema), então o código da página nunca enxerga a sessão de quem está logado. O formulário não envia sozinho: uma
 * pontezinha injetada aqui captura o envio e avisa a página-mãe, que grava o lead no CRM da empresa.
 */

const PONTE = `<script>(function(){
var P=window.parent;function m(o){o.spyLP=1;P.postMessage(o,"*")}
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
export function montarDocumento(html: string): string {
  const base = /<html[\s>]/i.test(html) ? html : `<!DOCTYPE html><html lang="pt-BR"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"></head><body>${html}</body></html>`;
  return /<\/body>/i.test(base) ? base.replace(/<\/body>/i, () => `${PONTE}</body>`) : base + PONTE;
}

/** Título (<title>) da página em HTML, para a aba do navegador. */
export function tituloDoHtml(html: string): string {
  const m = /<title[^>]*>([\s\S]*?)<\/title>/i.exec(html);
  return m ? m[1].replace(/\s+/g, " ").trim().slice(0, 140) : "";
}

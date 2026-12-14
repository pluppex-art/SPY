import { videoParaIncorporar } from "./slugLP.js";
import type { CampoForm } from "./formularioCampos.js";

/**
 * Landing page em HTML próprio (gerada pela IA ou importada). Roda dentro de um iframe isolado (sandbox, sem acesso ao
 * sistema), então o código da página nunca enxerga a sessão de quem está logado. O formulário não envia sozinho: uma
 * pontezinha injetada aqui captura o envio e avisa a página-mãe, que grava o lead no CRM da empresa.
 */

const PONTE = `<script>(function(){
var P=window.parent;function m(o){o.spyLP=1;P.postMessage(o,"*")}
var av,tm;function avisar(t){if(!document.body)return;if(!av){av=document.createElement("div");av.setAttribute("role","status");av.style.cssText="position:fixed;left:50%;bottom:20px;transform:translateX(-50%);z-index:2147483647;width:max-content;max-width:calc(100% - 32px);box-sizing:border-box;padding:14px 18px;border-radius:12px;background:#111418;color:#fff;border:1px solid rgba(255,255,255,.22);box-shadow:0 12px 32px rgba(0,0,0,.35);font:600 15px/1.45 system-ui,sans-serif;text-align:center";av.onclick=function(){av.style.display="none"}}
av.textContent=String(t==null?"":t);av.style.display="block";document.body.appendChild(av);clearTimeout(tm);tm=setTimeout(function(){av.style.display="none"},8000)}
window.alert=avisar;
function vsl(src){
var q=document.createElement("div");q.tabIndex=0;q.setAttribute("role","button");q.setAttribute("aria-label","Vídeo: toque para ouvir");
q.style.cssText="position:relative;width:100%;aspect-ratio:16/9;align-self:stretch;justify-self:stretch;background:#000;cursor:pointer;overflow:hidden";
var v=document.createElement("video");v.muted=true;v.loop=true;v.autoplay=true;v.playsInline=true;v.preload="auto";v.disablePictureInPicture=true;v.disableRemotePlayback=true;
v.setAttribute("muted","");v.setAttribute("playsinline","");v.src=src;v.style.cssText="position:absolute;left:0;top:0;width:100%;height:100%;object-fit:contain;border:0;display:block;pointer-events:none";
var r=document.createElement("span");r.style.cssText="position:absolute;left:50%;top:14px;transform:translateX(-50%);white-space:nowrap;padding:10px 16px;border-radius:99px;background:rgba(0,0,0,.72);color:#fff;font:700 14px/1.2 system-ui,sans-serif;pointer-events:none";
var f=document.createElement("div");f.style.cssText="position:absolute;left:0;right:0;bottom:0;height:6px;background:rgba(255,255,255,.18);pointer-events:none";
var g=document.createElement("div");g.style.cssText="height:100%;width:0;background:#22c55e;transition:width .25s linear";
var som=false;
q.style.containerType="inline-size";
var c=document.createElement("div");c.style.cssText="position:absolute;left:50%;top:50%;transform:translate(-50%,-50%);width:72%;max-height:92%;box-sizing:border-box;padding:12px;padding:3cqw;border-radius:10px;border:2px solid #fff;background:rgba(56,178,153,.72);color:#fff;text-align:center;font-family:system-ui,sans-serif;font-weight:800;line-height:1.2;font-size:18px;font-size:clamp(14px,4.6cqw,40px);pointer-events:none";
c.innerHTML='<div>Seu vídeo já começou</div><svg viewBox="0 0 120 80" aria-hidden="true" style="display:block;width:30%;margin:2% auto;fill:none;stroke:#fff;stroke-width:6;stroke-linecap:round"><path d="M14 28h14l22-18v60L28 52H14z" fill="#fff" stroke="none"/><path d="M62 29q8 11 0 22"/><path d="M75 20q15 20 0 40"/><path d="M88 11q22 29 0 58" opacity=".45"/><path d="M8 8l98 66"/></svg><div>Clique para ouvir</div>';
function recado(x){r.textContent=x;r.style.display=x?"block":"none"}
function tocar(){var p=v.play();if(p&&p.catch)p.catch(function(){if(som)recado("Toque para assistir")})}
recado("");
q.addEventListener("click",function(ev){ev.preventDefault();ev.stopPropagation();
if(!som){som=true;c.style.display="none";v.muted=false;v.loop=false;v.currentTime=0;recado("");tocar()}else if(v.paused){recado("");tocar()}});
q.addEventListener("keydown",function(ev){if(ev.key==="Enter"||ev.key===" "){ev.preventDefault();q.click()}});
q.addEventListener("contextmenu",function(ev){ev.preventDefault()});
v.addEventListener("timeupdate",function(){g.style.width=v.duration?v.currentTime/v.duration*100+"%":"0"});
v.addEventListener("pause",function(){if(som)recado(v.ended?"Assistir de novo":"Toque para continuar")});
f.appendChild(g);q.appendChild(v);q.appendChild(c);q.appendChild(r);q.appendChild(f);q.tocar=tocar;return q}
function cfg(){var c=window.__SPY||{};
if(c.video){var t=document.querySelector("[data-spy-video],#tela");if(t){var e;
if(c.video.tipo==="video"){e=vsl(c.video.src);t.style.padding="0"}
else{e=document.createElement("button");e.type="button";e.setAttribute("aria-label","Assistir ao vídeo");
var y=/\/embed\/([\w-]+)$/.exec(c.video.src);
e.style.cssText="width:100%;height:100%;min-height:200px;border:0;padding:0;cursor:pointer;display:flex;align-items:center;justify-content:center;background:#0b0b0c center/cover no-repeat";
if(y&&/youtube/.test(c.video.src))e.style.backgroundImage="url(https://i.ytimg.com/vi/"+y[1]+"/hqdefault.jpg)";
var s=document.createElement("span");s.textContent="\u25B6";s.style.cssText="width:76px;height:76px;border-radius:50%;background:rgba(0,0,0,.72);color:#fff;font-size:30px;line-height:76px;padding-left:6px;box-sizing:border-box;text-align:center";e.appendChild(s);
e.addEventListener("click",function(ev){ev.preventDefault();ev.stopPropagation();m({tipo:"video"})})}
t.replaceChildren(e);if(e.tocar)e.tocar()}}
var W=document.querySelectorAll('a[href*="wa.me/"]');for(var w=0;w<W.length;w++){var u=W[w].getAttribute("href")||"",q=u.indexOf("?")>0?u.slice(u.indexOf("?")):"";
if(c.whatsapp)W[w].setAttribute("href","https://wa.me/"+c.whatsapp+q);else if(u.indexOf("wa.me/5500000000000")>=0)W[w].style.setProperty("display","none","important")}
if(c.pdf){var a=document.querySelector("[data-spy-pdf],#baixar");if(a){a.href=c.pdf;a.target="_blank";a.rel="noopener";a.textContent=a.getAttribute("data-spy-texto")||"Baixar PDF";a.style.opacity=1;a.style.cursor="pointer"}}}
if(document.readyState==="loading")document.addEventListener("DOMContentLoaded",cfg);else cfg();
document.addEventListener("submit",function(e){var f=e.target;if(!f||!f.elements||(f.getAttribute&&f.getAttribute("data-spy-sistema")))return;e.preventDefault();e.stopImmediatePropagation();
var d={};for(var i=0;i<f.elements.length;i++){var el=f.elements[i];if(!el.name||el.disabled)continue;
if((el.type==="radio"||el.type==="checkbox")&&!el.checked)continue;if(el.type==="password"||el.type==="file")continue;
d[el.name]=String(el.value).slice(0,500)}
var b=f.querySelector("button[type=submit],button:not([type]),input[type=submit]");if(b)b.disabled=true;window.__spyBtn=b;m({tipo:"envio",dados:d})},true);
document.addEventListener("click",function(e){var a=e.target&&e.target.closest&&e.target.closest("a,button");if(!a)return;m({tipo:"clique"});
if(a.tagName==="A"){var h=a.getAttribute("href")||"";if(/^\\/[a-z0-9][a-z0-9-]{1,38}[a-z0-9]\\/?$/.test(h)&&a.target!=="_blank"){e.preventDefault();m({tipo:"ir",href:h})}
else if(/(^|\\/)index\\.html?$/i.test(h)){e.preventDefault();m({tipo:"inicio"})}
else if(/^\\s*(javascript:|data:)/i.test(h)){e.preventDefault()}}},true);
window.addEventListener("message",function(e){var d=e.data;if(!d||d.spyLP!==1||d.tipo!=="erro")return;
if(window.__spyBtn)window.__spyBtn.disabled=false;avisar(d.mensagem||"Não foi possível enviar. Tente novamente.")});
})();</script>`;

const FORM_SISTEMA = String.raw`<script>(function(){
function parse(c){var m=/(\d+)[^\d]+(\d+)[^\d]+(\d+)/.exec(c||"");return m?[+m[1],+m[2],+m[3]]:null}
function lum(a){return(0.2126*a[0]+0.7152*a[1]+0.0722*a[2])/255}
function el(t,cls,txt){var e=document.createElement(t);if(cls)e.className=cls;if(txt!=null)e.textContent=txt;return e}
function montar(){
var cfg=window.__SPY&&window.__SPY.form;if(!cfg||!cfg.campos||!cfg.campos.length)return;
var orig=document.querySelector("form");if(!orig)return;
var btn=orig.querySelector("button[type=submit],button:not([type]),input[type=submit]");var bs=btn?getComputedStyle(btn):null;
var fundoBtn=bs&&bs.backgroundImage&&bs.backgroundImage!=="none"?bs.backgroundImage:(bs&&bs.backgroundColor&&bs.backgroundColor!=="rgba(0, 0, 0, 0)"?bs.backgroundColor:"#2563EB");
var textoBtn=bs?bs.color:"#fff",raio=bs&&bs.borderRadius&&bs.borderRadius!=="0px"?bs.borderRadius:"12px",fonte=bs&&bs.fontFamily?bs.fontFamily:"inherit";
var rotuloBtn=cfg.botao||(btn?String(btn.value||btn.textContent||"").trim():"")||"Enviar";
if(cfg.botaoCor){fundoBtn=cfg.botaoCor;var n=parseInt(cfg.botaoCor.slice(1),16);textoBtn=lum([n>>16,(n>>8)&255,n&255])>0.55?"#000":"#fff"}
var resto=[];for(var d=btn&&btn.parentNode===orig?btn.nextElementSibling:null;d;d=d.nextElementSibling)if(!d.querySelector("input,select,textarea,button")&&!/^(INPUT|SELECT|TEXTAREA|BUTTON)$/.test(d.tagName))resto.push(d.cloneNode(true));
var cs=getComputedStyle(document.body),tc=parse(cs.color)||[0,0,0],escuro=lum(tc)>0.5,txt=cs.color;
var borda=escuro?"rgba(255,255,255,.18)":"#d9dce5",campoBg=escuro?"rgba(255,255,255,.08)":"#ffffff",suave=escuro?"rgba(255,255,255,.65)":"#555";
var st=el("style");st.textContent=".spyf{display:block;text-align:left}.spyf *{box-sizing:border-box}.spyf-c{margin:0 0 14px}.spyf label,.spyf .spyf-l{display:block;font-weight:600;font-size:.9rem;margin-bottom:6px;color:"+txt+"}.spyf input,.spyf textarea{width:100%;font:inherit;padding:12px 14px;border-radius:12px;border:1px solid "+borda+";background:"+campoBg+";color:"+txt+"}.spyf input:focus,.spyf textarea:focus{outline:2px solid "+textoBtn+"44;border-color:"+borda+"}.spyf-o{display:flex;flex-wrap:wrap;gap:8px}.spyf-o button{font:inherit;padding:10px 14px;border-radius:12px;border:1px solid "+borda+";background:"+campoBg+";color:"+txt+";cursor:pointer}.spyf-o button[aria-pressed=true]{background:"+fundoBtn+";color:"+textoBtn+";border-color:transparent}.spyf-e{color:#e5484d;font-size:.82rem;margin-top:6px}.spyf-b{display:block;width:100%;font:inherit;font-weight:700;padding:14px 18px;border:0;border-radius:"+raio+";background:"+fundoBtn+";color:"+textoBtn+";cursor:pointer;font-family:"+fonte+"}.spyf-b:disabled{opacity:.6;cursor:default}.spyf-v{background:transparent;color:"+suave+";border:1px solid "+borda+";margin-top:8px}.spyf-p{height:6px;border-radius:99px;background:"+borda+";overflow:hidden;margin:0 0 16px}.spyf-p i{display:block;height:100%;background:"+fundoBtn+";transition:width .25s}.spyf-s{font-size:.75rem;font-weight:700;letter-spacing:.08em;text-transform:uppercase;color:"+suave+";margin-bottom:8px}";
document.head.appendChild(st);
var f=el("form",(orig.className?orig.className+" ":"")+"spyf");if(orig.getAttribute("style"))f.setAttribute("style",orig.getAttribute("style"));f.setAttribute("data-spy-sistema","1");f.noValidate=true;
var h=orig.querySelector("h1,h2,h3");if(h){f.appendChild(h.cloneNode(true))}
var v={},blocos=[],erroEl=[];
cfg.campos.forEach(function(c){
var b=el("div","spyf-c"),lab=el("label",c.tipo==="opcoes"?"spyf-l":"",c.label+(c.obrigatorio?" *":""));b.appendChild(lab);
if(c.tipo==="opcoes"){var o=el("div","spyf-o");(c.opcoes||[]).forEach(function(op){var bt=el("button","",op);bt.type="button";bt.setAttribute("aria-pressed","false");bt.onclick=function(){v[c.id]=op;Array.prototype.forEach.call(o.children,function(x){x.setAttribute("aria-pressed",x===bt?"true":"false")})};o.appendChild(bt)});b.appendChild(o)}
else{var i=c.tipo==="longo"?el("textarea"):el("input");if(c.tipo==="longo")i.rows=3;else i.type=c.tipo==="email"?"email":(c.tipo==="telefone"?"tel":"text");
if(c.tipo==="telefone")i.placeholder="(00) 00000-0000";if(c.tipo==="numero")i.inputMode="decimal";i.maxLength=c.tipo==="longo"?2000:300;i.name=c.id;
i.oninput=function(){v[c.id]=i.value};lab.appendChild(document.createElement("span"));b.appendChild(i)}
var er=el("div","spyf-e");er.style.display="none";b.appendChild(er);erroEl.push(er);blocos.push(b);f.appendChild(b)});
var passo=!!cfg.passoAPasso&&blocos.length>1,atual=0,prog,rot;
if(passo){prog=el("div","spyf-p");var pi=el("i");prog.appendChild(pi);f.insertBefore(prog,blocos[0]);rot=el("div","spyf-s");f.insertBefore(rot,prog)}
var ok=el("button","spyf-b");ok.type="submit";var volta=el("button","spyf-b spyf-v","Voltar");volta.type="button";
function valida(i){var c=cfg.campos[i],x=String(v[c.id]==null?"":v[c.id]).trim(),m="";
if(!x){if(c.obrigatorio)m="Preencha este campo."}
else if(c.tipo==="email"&&!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(x))m="E-mail inválido.";
else if(c.tipo==="telefone"){var d=x.replace(/\D/g,"");if(!(d.length===10||d.length===11||((d.length===12||d.length===13)&&d.indexOf("55")===0)))m="Telefone inválido."}
else if(c.tipo==="numero"&&isNaN(Number(x.replace(",","."))))m="Informe um número.";
erroEl[i].textContent=m;erroEl[i].style.display=m?"block":"none";return!m}
function mostra(){if(!passo){ok.textContent=rotuloBtn;return}
blocos.forEach(function(b,i){b.style.display=i===atual?"block":"none"});rot.textContent="Pergunta "+(atual+1)+" de "+blocos.length;
prog.firstChild.style.width=((atual+1)/blocos.length*100)+"%";volta.style.display=atual>0?"block":"none";ok.textContent=atual<blocos.length-1?"Continuar":rotuloBtn}
f.onsubmit=function(e){e.preventDefault();
if(passo&&atual<blocos.length-1){if(valida(atual)){atual++;mostra()}return}
var todos=true,primeiro=-1;cfg.campos.forEach(function(c,i){if(!valida(i)){todos=false;if(primeiro<0)primeiro=i}});
if(!todos){if(passo){atual=primeiro;mostra()}return}
cfg.campos.forEach(function(c){if(v[c.id]==null)v[c.id]=""});
ok.disabled=true;window.__spyBtn=ok;window.parent.postMessage({spyLP:1,tipo:"envio",dados:v},"*")};
volta.onclick=function(){if(atual>0){atual--;mostra()}};
f.appendChild(ok);if(passo)f.appendChild(volta);
if(cfg.nota){var nt=el("p","spyf-n",cfg.nota);nt.style.cssText="text-align:center;font-size:.8rem;margin:10px 0 0;color:"+suave;f.appendChild(nt)}else resto.forEach(function(x){f.appendChild(x)});
orig.parentNode.replaceChild(f,orig);mostra();
}
if(document.readyState==="loading")document.addEventListener("DOMContentLoaded",montar);else montar();
})();</script>`;

/** Imagem que não carrega some da página, para o visitante nunca ver o ícone quebrado nem o texto de descrição solto. */
const SEM_IMAGEM_QUEBRADA = `<script>(function(){
function some(i){i.style.setProperty("display","none","important");i.addEventListener("load",function(){i.style.removeProperty("display")},{once:true})}
document.addEventListener("error",function(e){var i=e.target;if(i&&i.tagName==="IMG")some(i)},true);
[].forEach.call(document.images,function(i){if(i.getAttribute("src")&&i.complete&&i.decode)i.decode().catch(function(){some(i)})});
})();</script>`;

/** Documento final do iframe: o HTML da página + a ponte (antes do </body>, ou no fim se a página não tiver). */
export function montarDocumento(html: string, extras: { videoUrl?: string; pdfUrl?: string; whatsapp?: string; formulario?: { campos: CampoForm[]; passoAPasso: boolean; botao?: string; botaoCor?: string; nota?: string } | null } = {}): string {
  const cfg = JSON.stringify({ video: extras.videoUrl ? videoParaIncorporar(extras.videoUrl) : null, pdf: /^https:\/\//i.test(extras.pdfUrl || "") ? extras.pdfUrl : "", whatsapp: /^55\d{10,11}$/.test(extras.whatsapp || "") ? extras.whatsapp : "", form: extras.formulario?.campos?.length ? extras.formulario : null }).replace(/</g, "\\u003c");
  const ponte = `<script>window.__SPY=${cfg}</script>${SEM_IMAGEM_QUEBRADA}${PONTE}${extras.formulario?.campos?.length ? FORM_SISTEMA : ""}`;
  const base = /<html[\s>]/i.test(html) ? html : `<!DOCTYPE html><html lang="pt-BR"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"></head><body>${html}</body></html>`;
  return /<\/body>/i.test(base) ? base.replace(/<\/body>/i, () => `${ponte}</body>`) : base + ponte;
}

export const temFormulario = (html: string) => /<form[\s>]/i.test(html);

/** Endereços ("/nome-da-pagina") para onde a página leva dentro do mesmo site: o formulário pode estar em uma delas. */
export function linksDaCasa(html: string): string[] {
  return [...new Set([...html.matchAll(/<a\b[^>]*?\shref\s*=\s*["']\/([a-z0-9][a-z0-9-]{1,38}[a-z0-9])\/?["']/gi)].map((m) => m[1].toLowerCase()))].slice(0, 30);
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

/**
 * Campos do formulário que a página realmente mostra (nome, tipo, se é obrigatório e as opções), lidos do HTML.
 * É o que aparece em Marketing › Formulários, para o formulário refletir a página e não um exemplo.
 */
export function camposDoHtml(html: string): CampoForm[] {
  if (typeof DOMParser === "undefined") return [];
  const doc = new DOMParser().parseFromString(html, "text/html");
  const form = doc.querySelector("form");
  if (!form) return [];
  const limpar = (t: string | null | undefined) => String(t ?? "").replace(/\s+/g, " ").trim().slice(0, 120);
  const rotuloDe = (el: Element): string => {
    const dentro = el.closest("label");
    if (dentro) { const c = dentro.cloneNode(true) as Element; c.querySelectorAll("input,select,textarea,span.chip").forEach((n) => n.remove()); const t = limpar(c.textContent); if (t) return t; }
    const id = el.getAttribute("id"); const por = id ? doc.querySelector(`label[for="${id}"]`) : null;
    return limpar(por?.textContent) || limpar(el.getAttribute("aria-label")) || limpar(el.getAttribute("placeholder")) || limpar(el.getAttribute("name"));
  };
  const out: CampoForm[] = []; const vistos = new Set<string>();
  for (const el of Array.from(form.querySelectorAll("input,select,textarea"))) {
    const name = el.getAttribute("name"); const type = (el.getAttribute("type") || "text").toLowerCase();
    if (!name || vistos.has(name) || ["hidden", "submit", "button", "password", "file", "checkbox"].includes(type) || name === "website") continue;
    vistos.add(name);
    const obrigatorio = el.hasAttribute("required");
    if (type === "radio" || el.tagName === "SELECT") {
      const opcoes = type === "radio"
        ? Array.from(form.querySelectorAll(`input[type=radio][name="${name}"]`)).map((r) => r.getAttribute("value") || "")
        : Array.from(el.querySelectorAll("option")).map((o) => limpar(o.getAttribute("value") || o.textContent)).filter(Boolean);
      const grupo = el.closest("fieldset")?.querySelector("legend");
      out.push({ id: name, label: limpar(grupo?.textContent) || rotuloDe(el), tipo: "opcoes", obrigatorio, opcoes: Array.from(new Set(opcoes.filter(Boolean))) });
      continue;
    }
    const tipo: CampoForm["tipo"] = el.tagName === "TEXTAREA" ? "longo" : type === "email" ? "email" : (type === "tel" || /whats|telefone|celular|phone/i.test(name)) ? "telefone" : type === "number" ? "numero" : "texto";
    out.push({ id: name, label: rotuloDe(el), tipo, obrigatorio });
  }
  return out;
}

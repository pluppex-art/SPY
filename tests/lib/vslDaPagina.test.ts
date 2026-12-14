import test from "node:test";
import assert from "node:assert/strict";
import { montarDocumento } from "../../src/lib/paginaHtml";

// VSL: sem controles nem tempo; começa mudo, um toque liga o som desde o início e só a barra verde anda.
test("player da VSL sem botões, com barra de andamento", () => {
  const ponte = [...montarDocumento('<body><div id="tela"></div></body>', { videoUrl: "https://x.com/v.mp4" }).matchAll(/<script>([\s\S]*?)<\/script>/g)].map((m) => m[1]).find((s) => s.includes("function vsl"))!;
  const criados: any[] = [];
  const novo = (tag: string) => {
    const ouvintes: Record<string, (e?: any) => void> = {};
    const e: any = { tag, style: {}, filhos: [] as any[], textContent: "", paused: true, ended: false, currentTime: 0, duration: 200, setAttribute() {}, appendChild(f: any) { e.filhos.push(f); }, addEventListener(t: string, f: any) { ouvintes[t] = f; }, dispara: (t: string) => ouvintes[t]({ preventDefault() {}, stopPropagation() {} }), play() { e.paused = false; return Promise.resolve(); } };
    criados.push(e); return e;
  };
  let tela: any;
  const alvo = { style: {} as any, replaceChildren: (x: any) => { tela = x; } };
  const window: any = { __SPY: { video: { tipo: "video", src: "https://x.com/v.mp4" } }, parent: { postMessage() {} }, addEventListener() {} };
  const document = { readyState: "complete", addEventListener() {}, querySelector: () => alvo, querySelectorAll: () => [], createElement: novo, body: { appendChild() {} } };
  new Function("window", "document", ponte)(window, document);
  const video = criados.find((c) => c.tag === "video");
  const barra = criados.find((c) => String(c.style.cssText).includes("#22c55e"));
  assert.equal(video.controls, undefined);
  assert.equal(video.muted, true);
  assert.equal(video.paused, false);
  video.currentTime = 50; video.dispara("timeupdate");
  assert.equal(barra.style.width, "25%");
  const quadro = criados.find((c) => String(c.innerHTML).includes("Clique para ouvir"));
  assert.notEqual(quadro.style.display, "none");
  tela.dispara("click");
  assert.equal(quadro.style.display, "none");
  assert.equal(video.muted, false);
  assert.equal(video.currentTime, 0);
  video.currentTime = 30; tela.dispara("click");
  assert.equal(video.currentTime, 30);
  assert.equal(video.paused, false, "tocar de novo não pausa");
});

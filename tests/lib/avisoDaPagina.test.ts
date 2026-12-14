import test from "node:test";
import assert from "node:assert/strict";
import { montarDocumento } from "../../src/lib/paginaHtml";

// A página roda num iframe sem "allow-modals": alert() do navegador é ignorado, então o aviso tem de ser da própria página.
test("o retorno do envio aparece na própria página", () => {
  const ponte = [...montarDocumento("<body><form></form></body>").matchAll(/<script>([\s\S]*?)<\/script>/g)].map((m) => m[1]).find((s) => s.includes("function avisar"))!;
  const ouvintes: Record<string, (e: any) => void> = {};
  const na_tela: any[] = [];
  const window: any = { parent: { postMessage() {} }, addEventListener: (t: string, f: any) => (ouvintes[t] = f) };
  const document = {
    readyState: "complete", addEventListener() {}, querySelector: () => null, querySelectorAll: () => [],
    createElement: () => ({ style: {}, setAttribute() {}, textContent: "" }), body: { appendChild: (e: any) => na_tela.push(e) },
  };
  new Function("window", "document", "setTimeout", "clearTimeout", ponte)(window, document, () => 0, () => {});
  ouvintes.message({ data: { spyLP: 1, tipo: "erro", mensagem: "Inscrição recebida!" } });
  assert.equal(na_tela[0].textContent, "Inscrição recebida!");
  window.alert("outro aviso");
  assert.equal(na_tela[0].textContent, "outro aviso");
});

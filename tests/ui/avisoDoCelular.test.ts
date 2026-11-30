import { test } from "node:test";
import assert from "node:assert/strict";
import { avisoDoEndereco } from "../../src/lib/avisoDoCelular";

test("o aviso tocado no celular vira pop-up e sai do endereço", () => {
  const aviso = encodeURIComponent(JSON.stringify({ titulo: "Cliente esperando resposta", descricao: "Joana aguarda" }));
  assert.deepEqual(avisoDoEndereco(`https://x.com/app/crm/pipeline?leadId=7&aviso=${aviso}`), {
    aviso: { titulo: "Cliente esperando resposta", descricao: "Joana aguarda", url: "/app/crm/pipeline?leadId=7" },
    endereco: "/app/crm/pipeline?leadId=7",
  });
  assert.equal(avisoDoEndereco("https://x.com/app"), null);
  assert.equal(avisoDoEndereco("https://x.com/app?aviso=%7Bquebrado"), null);
  assert.equal(avisoDoEndereco(`https://x.com/app?aviso=${encodeURIComponent('{"titulo":""}')}`), null);
});

test("o service worker: iPhone sempre mostra, e cada aviso ganha seu sinal", async () => {
  const fs = await import("node:fs");
  const codigo = fs.readFileSync(new URL("../../public/sw.js", import.meta.url), "utf8");
  const rodar = async (agente: string, dados: object, visivel: boolean) => {
    const ouvintes: Record<string, (e: any) => void> = {};
    const mostradas: any[] = [];
    const self = {
      navigator: { userAgent: agente }, location: { origin: "https://x.com" }, addEventListener: (n: string, f: any) => (ouvintes[n] = f),
      clients: { matchAll: async () => (visivel ? [{ visibilityState: "visible" }] : []) },
      registration: { showNotification: async (t: string, o: any) => mostradas.push({ t, o }) }, skipWaiting() {},
    };
    new Function("self", "caches", codigo)(self, {});
    let espera: Promise<unknown> = Promise.resolve();
    ouvintes.push({ data: { json: () => dados }, waitUntil: (p: Promise<unknown>) => (espera = p) });
    await espera;
    return mostradas;
  };
  const dados = { title: "Cliente levantou a mão", body: "Marcos respondeu", url: "/app/crm/pipeline" };
  assert.equal((await rodar("iPhone", dados, true)).length, 1, "no iPhone, push sem notificação derruba a inscrição");
  assert.equal((await rodar("Windows", dados, true)).length, 0);
  const [n] = await rodar("Android", dados, false);
  assert.equal(n.t, "🙋 Cliente levantou a mão");
  assert.equal(n.o.data.aviso.titulo, "Cliente levantou a mão");
  assert.deepEqual(n.o.actions.map((a: any) => a.action), ["abrir", "depois"]);
  assert.equal((await rodar("Android", { title: "SLA de primeiro contato estourado" }, false))[0].t, "⏰ SLA de primeiro contato estourado");
});

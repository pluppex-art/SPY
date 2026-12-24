import { test } from "node:test";
import assert from "node:assert/strict";
import express from "express";
import { registrarVozProntuario } from "../../server/vozProntuario.ts";

async function com(deps: any, fn: (url: string) => Promise<void>) {
  const app = express();
  registrarVozProntuario(app, { requireUser: (_q, _r, next) => next(), url: "http://n8n/voz", ...deps });
  const srv = app.listen(0);
  try { await fn(`http://127.0.0.1:${(srv.address() as any).port}/api/clinica/voz`); } finally { srv.close(); }
}
const gravar = (url: string, bytes = 500) => fetch(`${url}/transcrever`, { method: "POST", headers: { "Content-Type": "audio/webm", Authorization: "Bearer login-da-pessoa" }, body: new Uint8Array(bytes) });

test("manda o áudio com o login da pessoa e devolve o texto", async () => {
  const pedidos: any[] = [];
  await com({ buscar: async (u: string, o: any) => { pedidos.push([u, o]); return new Response(JSON.stringify({ text: " dor há três dias " })); } }, async (url) => {
    assert.deepEqual(await (await fetch(url)).json(), { ligada: true });
    assert.deepEqual(await (await gravar(url)).json(), { texto: "dor há três dias" });
    assert.equal(pedidos[0][1].headers.Authorization, "Bearer login-da-pessoa");
    assert.equal(pedidos[0][1].body.length, 500);
  });
});

test("desligada não envia nada; áudio vazio, grande demais ou transcritor fora dão erro claro", async () => {
  let chamadas = 0;
  const buscar = async () => { chamadas++; return new Response("x", { status: 500 }); };
  await com({ url: "", buscar }, async (url) => {
    assert.deepEqual(await (await fetch(url)).json(), { ligada: false });
    assert.equal((await gravar(url)).status, 503);
  });
  await com({ buscar }, async (url) => {
    assert.equal((await gravar(url, 10)).status, 400);
    assert.equal((await gravar(url, 5 * 1024 * 1024)).status, 413);
    assert.equal(chamadas, 0);
    assert.equal((await gravar(url)).status, 502);
  });
});

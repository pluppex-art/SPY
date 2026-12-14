import { test } from "node:test";
import assert from "node:assert/strict";
import express from "express";
import { createEventoRouter, arquivoValido, EVENTO } from "../../server/evento.js";

/** Banco falso: cada tabela devolve o que o teste definir. */
function banco(linhas: Record<string, any>) {
  return { from: (t: string) => { const q: any = new Proxy({}, { get: (_a, k) => k === "then" ? undefined : k === "maybeSingle" ? async () => ({ data: linhas[t] ?? null }) : () => q }); return q; } };
}
async function chamar(linhas: Record<string, any>, caminho: string, corpo: unknown, authId: string | null = null) {
  let liberou = 0;
  const app = express(); app.use(express.json());
  app.use(createEventoRouter({ db: banco(linhas), publicAppUrl: "http://x", base: {
    config: async () => null, avisarEquipe: async () => {}, authIdByEmail: async () => authId,
    fulfill: async (_o, _b, res, o) => { liberou++; assert.equal(o.senha, "senha-forte-1"); res.json({ ok: true }); },
  } }));
  const s = app.listen(0);
  try {
    const r = await fetch(`http://127.0.0.1:${(s.address() as any).port}${caminho}`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(corpo) });
    return { status: r.status, corpo: await r.json() as any, liberou };
  } finally { s.close(); }
}
const pedido = { token: "abc", email: "comprador@teste.com", status: "awaiting_confirmation", informed_paid_at: new Date().toISOString(), empresa: "Loja", consent_version: EVENTO.marca };
const acesso = { email: "novo@teste.com", senha: "senha-forte-1" };

test("evento: sem comprovante não cria acesso", async () => {
  const r = await chamar({ checkout_orders: { ...pedido, status: "pending" } }, "/pedido/abc/acesso", acesso);
  assert.equal(r.status, 409); assert.equal(r.liberou, 0);
});
test("evento: e-mail que já tem login não tem a senha trocada", async () => {
  const r = await chamar({ checkout_orders: pedido }, "/pedido/abc/acesso", acesso, "id-de-outra-pessoa");
  assert.equal(r.status, 409); assert.equal(r.liberou, 0);
});
test("evento: link vence e acesso criado não se repete", async () => {
  assert.equal((await chamar({ checkout_orders: { ...pedido, informed_paid_at: "2020-01-01" } }, "/pedido/abc/acesso", acesso)).status, 410);
  assert.equal((await chamar({ checkout_orders: { ...pedido, status: "paid" } }, "/pedido/abc/acesso", acesso)).status, 409);
});
test("evento: com comprovante e e-mail livre, cria com a senha escolhida", async () => {
  const r = await chamar({ checkout_orders: pedido }, "/pedido/abc/acesso", acesso);
  assert.equal(r.status, 200); assert.equal(r.liberou, 1); assert.equal(r.corpo.email, "comprador@teste.com"); // o e-mail enviado no corpo é ignorado
});
test("evento: só aceita imagem ou PDF de verdade", () => {
  assert.equal(arquivoValido("application/pdf", Buffer.from("%PDF-1.7")), true);
  assert.equal(arquivoValido("image/png", Buffer.from("texto qualquer")), false);
});
test("evento: link de cadastro cancelado não cria acesso", async () => {
  const r = await chamar({ checkout_orders: { ...pedido, consent_version: "link-cadastro", status: "canceled" } }, "/pedido/abc/acesso", acesso);
  assert.equal(r.status, 410); assert.equal(r.liberou, 0);
});

import test from "node:test";
import assert from "node:assert/strict";
import express from "express";
import { registerMarketingPublicRoutes } from "../../server/marketingPublico.js";

const pagina = { id: "11111111-1111-1111-1111-111111111111", tenant_id: "t", name: "Nova", hospedada: true, status: "published",
  conteudo: { html: '<title>A Nova Profissão &amp; você</title><meta name="description" content="Três noites"><meta property="og:image" content="/lp/x/card.jpg"><form></form>' } };
const consulta = (dado: any) => { const q: any = new Proxy({}, { get: (_, k) => k === "then" ? (ok: any) => ok({ data: dado }) : k === "maybeSingle" ? async () => ({ data: Array.isArray(dado) ? dado[0] : dado }) : () => q }); return q; };
const db: any = { from: (t: string) => consulta(t === "tenants" ? { name: "Negócio" } : [pagina]) };

test("leitor de link recebe o cartão da página do cliente; navegador segue normal", async () => {
  const app = express();
  const passa: any = (_q: any, _s: any, n: any) => n();
  registerMarketingPublicRoutes(app, { supabaseService: db, limiter: passa, trackLimiter: passa });
  app.use((_q, res) => { res.send("sistema"); });
  const srv = app.listen(0);
  const pedir = async (ua: string, host: string, caminho: string) => {
    const r = await fetch(`http://127.0.0.1:${(srv.address() as any).port}${caminho}`, { headers: { "user-agent": ua, "x-forwarded-host": host } });
    return r.text();
  };
  try {
    const cartao = await pedir("WhatsApp/2.24", "negocio.spycrm.com.br", "/nova-profissao");
    assert.match(cartao, /og:title" content="A Nova Profissão &amp; você"/);
    assert.match(cartao, /og:image" content="https:\/\/negocio\.spycrm\.com\.br\/lp\/x\/card\.jpg"/);
    assert.doesNotMatch(cartao, /SPY/);
    assert.equal(await pedir("Mozilla/5.0", "negocio.spycrm.com.br", "/nova-profissao"), "sistema");
    assert.equal(await pedir("WhatsApp/2.24", "www.spycrm.com.br", "/vendas"), "sistema");
  } finally { srv.close(); }
});

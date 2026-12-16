import test from "node:test";
import assert from "node:assert/strict";
import express from "express";
import { registerMarketingAdsGestaoRoutes } from "../../server/marketingAdsGestao.js";

const respostaDe = (tabela: string) => tabela === "tenants" ? { modules: { marketing: true } } : tabela === "users" ? { is_master: true } : tabela === "app_settings" ? { value: { accountId: "123", adsToken: "tok" } } : null;
const consulta = (tabela: string) => { const q: any = new Proxy({}, { get: (_, k) => k === "maybeSingle" ? async () => ({ data: respostaDe(tabela) }) : k === "then" ? (ok: any) => ok({ data: [], error: null }) : () => q }); return q; };

test("meta-utm: mostra o que muda, grava só nos anúncios de link e conta o que falhou", async () => {
  const chamadas: { m: string; url: string; corpo?: any }[] = [];
  const original = globalThis.fetch;
  const criativo = (url_tags?: string, extra: any = {}) => ({ id: "c", name: "Criativo", url_tags, object_story_spec: { page_id: "p", link_data: { link: "https://x.com" } }, ...extra });
  globalThis.fetch = (async (url: any, init: any = {}) => {
    const u = String(url); const corpo = init.body ? JSON.parse(init.body) : undefined;
    if (!u.startsWith("https://graph.facebook.com")) return original(url, init);
    chamadas.push({ m: init.method || "GET", url: u, corpo });
    const j = (x: any, ok = true) => ({ ok, json: async () => x });
    if (u.includes("/999?fields=account_id")) return j({ account_id: "123", name: "Black Friday" });
    if (u.includes("/999/ads")) return j({ data: [
      { id: "1", name: "Link A", creative: criativo() }, { id: "2", name: "Link B", creative: criativo() },
      { id: "3", name: "Já tem", creative: criativo("utm_campaign=black_friday") }, { id: "4", name: "Post", creative: { id: "c4", object_story_id: "1_2" } }, { id: "6", name: "Vazio", creative: { id: "c6" } },
      { id: "5", name: "Copiado", creative: criativo("utm_source=meta&utm_campaign=blindagem-30-11&utm_term={{placement}}") } ] });
    if (u.endsWith("/act_123/adcreatives")) return corpo.name.startsWith("Criativo") && chamadas.filter((c) => c.url.endsWith("/adcreatives")).length === 2 ? j({ error: { code: 100, message: "x" } }, false) : j({ id: "novo" + chamadas.length });
    if (init.method === "POST") return j({ success: true });
    return j({});
  }) as any;
  const app = express(); app.use(express.json());
  const passa: any = (q: any, _s: any, n: any) => { q.user = { id: "u" }; n(); };
  registerMarketingAdsGestaoRoutes(app, { requireUser: passa, resolveRequestedTenantId: async () => "t", supabaseService: { from: consulta } } as any);
  const srv = app.listen(0); const porta = (srv.address() as any).port;
  const pedir = async (corpo: any) => (await fetch(`http://127.0.0.1:${porta}/api/marketing/meta-utm?tenantId=t`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(corpo) })).json() as Promise<any>;
  try {
    const previa = await pedir({ id: "999" });
    assert.deepEqual([previa.total, previa.pode, previa.trocar, previa.jaTem, previa.manual], [6, 3, 1, 1, 1]);
    assert.equal(previa.exemplo, "blindagem-30-11");
    assert.equal(previa.tags, "utm_source=facebook&utm_medium=cpc&utm_campaign=black_friday");
    assert.equal(chamadas.filter((c) => c.m === "POST").length, 0, "a prévia não grava nada");
    const r = await pedir({ id: "999", aplicar: true });
    assert.equal(r.aplicados, 3); assert.equal(r.falhas.length, 1); assert.equal(r.manual, 1); assert.equal(r.jaTem, 1);
    const doPost = chamadas.find((c) => c.m === "POST" && c.url.endsWith("/adcreatives") && c.corpo?.object_story_id === "1_2");
    assert.ok(doPost && !doPost.corpo.object_story_spec && /utm_campaign=black_friday/.test(doPost.corpo.url_tags), "post impulsionado ganha o parâmetro pelo object_story_id");
    const troca = chamadas.find((c) => c.m === "POST" && c.url.endsWith("/1"));
    assert.ok(troca?.corpo.creative.creative_id.startsWith("novo"));
    assert.ok(!chamadas.some((c) => c.m === "POST" && c.url.endsWith("/2")), "anúncio com criativo recusado não é trocado");
    assert.ok(!chamadas.some((c) => c.m === "POST" && (c.url.endsWith("/3") || c.url.endsWith("/6"))));
    const copiado = chamadas.filter((c) => c.url.endsWith("/adcreatives")).map((c) => c.corpo.url_tags).find((t: string) => t.includes("utm_term"));
    assert.equal(copiado, "utm_source=meta&utm_campaign=black_friday&utm_term={{placement}}&utm_medium=cpc", "troca o utm_campaign errado e mantém o resto");
    assert.ok(chamadas.some((c) => c.m === "POST" && c.url.endsWith("/5")));
    assert.match(chamadas.find((c) => c.url.endsWith("/adcreatives"))!.corpo.url_tags, /utm_campaign=black_friday/);
  } finally { srv.close(); globalThis.fetch = original; }
});

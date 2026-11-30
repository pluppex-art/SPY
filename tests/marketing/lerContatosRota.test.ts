import { test } from "node:test";
import assert from "node:assert/strict";
import { registerEmailCampaignRoutes } from "../../server/emailCampaigns";

function rota(ia: any, usuario: any = { id: "u1", is_master: true }) {
  const handlers: Record<string, any> = {};
  const app: any = new Proxy({}, { get: () => (caminho: string, ...h: any[]) => { handlers[caminho] = h[h.length - 1]; } });
  const db: any = { from: (t: string) => { const q: any = { select: () => q, eq: () => q, is: () => q, then: (ok: any) => ok({ data: [{ nome: "Vendedor", modulos: ["vendas"] }], error: null }), maybeSingle: async () => ({ data: t === "users" ? usuario : { modules: { marketing: true } }, error: null }) }; return q; } };
  registerEmailCampaignRoutes(app, { requireUser: null, resolveRequestedTenantId: async () => "t1", limiter: null, supabaseService: db, lerArquivoComIA: ia });
  return async (body: any) => {
    let status = 200, out: any; const res: any = { status: (s: number) => ((status = s), res), json: (b: any) => ((out = b), res) };
    await handlers["/api/email-campaigns/ler-contatos"]({ body, user: { id: "u1" }, supabase: db }, res);
    return { status, body: out };
  };
}
const foto = { mimeType: "image/jpeg", base64: "AQID" };

test("leitura de foto: devolve a lista; recusa tipo estranho e arquivo grande; avisa saldo e IA fora", async () => {
  const ok = await rota(async () => '{"contatos":[{"email":"a@x.com","nome":"Ana"}]}')(foto);
  assert.deepEqual([ok.status, ok.body.contatos], [200, [{ email: "a@x.com", name: "Ana" }]]);
  assert.equal((await rota(async () => "")({ mimeType: "video/mp4", base64: "AQID" })).status, 400);
  assert.equal((await rota(async () => "")({ ...foto, base64: "A".repeat(4_200_001) })).status, 413);
  assert.equal((await rota(async () => "sem_saldo")(foto)).status, 402);
  assert.equal((await rota(async () => null)(foto)).status, 503);
  assert.equal((await rota(async () => { throw new Error("x"); })(foto)).status, 502);
});

test("quem não pode usar o Marketing não gasta IA", async () => {
  let chamou = false;
  const r = await rota(async () => { chamou = true; return ""; }, { id: "u1", is_master: false, is_tenant_admin: false, role: "Vendedor" })(foto);
  assert.deepEqual([r.status, chamou], [403, false]);
});

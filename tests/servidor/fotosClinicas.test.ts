import test from "node:test";
import assert from "node:assert/strict";
import express from "express";
import { conferirArquivo, registrarFotosClinicas, TAMANHO_MAXIMO } from "../../server/fotosClinicas.ts";

test("aceita só foto, até 25 MB", () => {
  assert.equal(conferirArquivo("image/jpeg", 1000), null);
  assert.equal(conferirArquivo("image/heic", TAMANHO_MAXIMO), null);
  for (const [m, t] of [["application/pdf", 10], ["image/svg+xml", 10], ["toString", 10], [undefined, 10], ["image/png", 0], ["image/png", "x"], ["image/png", TAMANHO_MAXIMO + 1]] as const) assert.ok(conferirArquivo(m, t), `${m} ${t}`);
});

test("o caminho não leva dado do paciente; sem autorização ou paciente de outra empresa não envia", async () => {
  const gravadas: any[] = [];
  const db: any = {
    storage: { from: () => ({ createSignedUploadUrl: async () => ({ data: { token: "tk" }, error: null }) }) },
    from: () => ({ insert: async (l: any) => { gravadas.push(l); return { error: null }; } }),
  };
  // O login de quem pede só enxerga o paciente p1 (é o que a RLS faz no banco).
  const login = { from: () => { let id = ""; const q: any = { select: () => q, eq: (_c: string, v: string) => { id = v; return q; }, maybeSingle: async () => ({ data: id === "p1" ? { id: "p1", tenant_id: "t" } : null }) }; return q; } };
  const app = express();
  app.use(express.json());
  registrarFotosClinicas(app, { requireUser: (req: any, _r, next) => { req.user = { id: "u1" }; req.supabase = login; next(); }, supabaseService: db });
  const srv = app.listen(0);
  try {
    const url = `http://127.0.0.1:${(srv.address() as any).port}/api/clinica/fotos`;
    const enviar = (b: any) => fetch(url, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ pacienteId: "p1", nome: "Viviane abdomen.jpg", mime: "image/jpeg", tamanho: 5000, consentimento: true, ...b }) });
    assert.equal((await enviar({ consentimento: false })).status, 400);
    assert.equal((await enviar({ pacienteId: "de-outra-empresa" })).status, 404);
    assert.equal(gravadas.length, 0);
    const r = await (await enviar({ momento: "qualquer", dataFoto: "ontem" })).json();
    assert.match(r.caminho, /^t\/p1\/[0-9a-f-]{36}\.jpg$/);
    assert.equal(r.token, "tk");
    assert.equal(gravadas[0].momento, "outro");
    assert.equal("data_foto" in gravadas[0], false);
    assert.equal(gravadas[0].pronta, undefined);
  } finally { srv.close(); }
});

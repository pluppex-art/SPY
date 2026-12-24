import test from "node:test";
import assert from "node:assert/strict";
import { createHash, generateKeyPairSync, randomBytes, sign } from "node:crypto";
import express from "express";
import { isoCBOR } from "@simplewebauthn/server/helpers";
import { registrarPortalPaciente } from "../../server/portalPaciente.ts";
import { bancoDeMentira } from "./_bancoPortal.ts";

const T = "11111111-1111-4111-8111-111111111111";
const b64 = (v: Buffer | Uint8Array | string) => Buffer.from(v as any).toString("base64url");
const sha = (v: string | Buffer) => createHash("sha256").update(v).digest();

/** Um "celular" de mentira: cria a chave e assina como o navegador faria. */
function aparelho(origem = "https://x", conferiuPessoa = true) {
  const { publicKey, privateKey } = generateKeyPairSync("ec", { namedCurve: "P-256" });
  const jwk = publicKey.export({ format: "jwk" });
  const id = randomBytes(16);
  const rp = sha(new URL(origem).hostname);
  const cliente = (type: string, challenge: string) => Buffer.from(JSON.stringify({ type, challenge, origin: origem }));
  return {
    id: b64(id),
    registrar(challenge: string) {
      const cose = isoCBOR.encode(new Map<number, any>([[1, 2], [3, -7], [-1, 1], [-2, new Uint8Array(Buffer.from(jwk.x!, "base64url"))], [-3, new Uint8Array(Buffer.from(jwk.y!, "base64url"))]]));
      const flags = 0x41 | (conferiuPessoa ? 0x04 : 0);
      const authData = Buffer.concat([rp, Buffer.from([flags]), Buffer.alloc(4), Buffer.alloc(16), Buffer.from([0, id.length]), id, Buffer.from(cose)]);
      const attestationObject = isoCBOR.encode(new Map<string, any>([["fmt", "none"], ["attStmt", new Map()], ["authData", new Uint8Array(authData)]]));
      return { id: b64(id), rawId: b64(id), type: "public-key", clientExtensionResults: {}, response: { clientDataJSON: b64(cliente("webauthn.create", challenge)), attestationObject: b64(attestationObject) } };
    },
    entrar(challenge: string) {
      const authData = Buffer.concat([rp, Buffer.from([0x01 | (conferiuPessoa ? 0x04 : 0)]), Buffer.alloc(4)]);
      const dados = cliente("webauthn.get", challenge);
      const signature = sign("sha256", Buffer.concat([authData, sha(dados)]), privateKey);
      return { id: b64(id), rawId: b64(id), type: "public-key", clientExtensionResults: {}, response: { clientDataJSON: b64(dados), authenticatorData: b64(authData), signature: b64(signature) } };
    },
  };
}

const banco = () => bancoDeMentira({
  app_settings: [{ id: "s", tenant_id: T, key: "portal_paciente", value: { ativo: true } }],
  tenants: [{ id: T, name: "Clínica X" }],
  pacientes: [{ id: "p1", tenant_id: T, nome: "Viviane Lima", telefone: "(11) 98765-4321" }],
  appointments: [], paciente_formularios: [], paciente_passkeys: [], paciente_passkey_desafios: [],
  whatsapp_instances: [{ id: "w1", tenant_id: T, status: "CONNECTED", colaborador_id: null, finalidade: "vendas" }],
  users: [{ id: "u1", tenant_id: T, active: true }],
  paciente_acessos: [],
});

async function comPortal(db: any, fn: (p: { post: (rota: string, corpo?: unknown, sessao?: string, origem?: string) => Promise<Response>; entrarPorCodigo: () => Promise<string>; enviados: string[][] }) => Promise<void>) {
  const app = express();
  app.use(express.json());
  const enviados: string[][] = [];
  registrarPortalPaciente(app, {
    requireUser: (_q, r) => { r.status(401).end(); }, resolveRequestedTenantId: async () => null, supabaseService: db,
    publicAppUrl: "https://x", enviar: async (...a) => { enviados.push(a); }, segredo: "segredo-de-teste", esperaMinimaMs: 0,
  });
  const srv = app.listen(0);
  const url = `http://127.0.0.1:${(srv.address() as any).port}/api/public-portal/${T}`;
  const post = (rota: string, corpo: unknown = {}, sessao = "", origem = "https://x") =>
    fetch(url + rota, { method: "POST", headers: { "Content-Type": "application/json", Origin: origem, ...(sessao ? { Authorization: `Bearer ${sessao}` } : {}) }, body: JSON.stringify(corpo) });
  const entrarPorCodigo = async () => {
    await post("/codigo", { telefone: "11987654321" });
    const codigo = /\*(\d{6})\*/.exec(enviados.at(-1)![2])![1];
    return (await (await post("/entrar", { telefone: "11987654321", codigo })).json()).sessao as string;
  };
  try { await fn({ post, entrarPorCodigo, enviados }); } finally { srv.close(); }
}

async function ativar(post: any, sessao: string, cel: ReturnType<typeof aparelho>) {
  const { opcoes, desafioId } = await (await post("/face/ativar", {}, sessao)).json();
  return post("/face/ativar/concluir", { desafioId, resposta: cel.registrar(opcoes.challenge) }, sessao);
}
async function entrarComFace(post: any, cel: ReturnType<typeof aparelho>) {
  const { opcoes, desafioId } = await (await post("/face/entrar")).json();
  const corpo = { desafioId, resposta: cel.entrar(opcoes.challenge) };
  return { r: await post("/face/entrar/concluir", corpo) as Response, corpo };
}

test("ativa o Face ID e entra sem código; o desafio não serve duas vezes; remover encerra", async () => {
  const db = banco();
  await comPortal(db, async ({ post, entrarPorCodigo, enviados }) => {
    const sessao = await entrarPorCodigo();
    const cel = aparelho();
    assert.equal((await ativar(post, sessao, cel)).status, 200);
    const { r, corpo } = await entrarComFace(post, cel);
    assert.equal(r.status, 200);
    const nova = (await r.json()).sessao;
    assert.ok(nova && nova !== sessao);
    assert.equal((await post("/face/entrar/concluir", corpo)).status, 401);
    assert.equal(enviados.length, 1);
    // Entradas por Face ID não gastam o limite de códigos.
    for (let i = 0; i < 3; i++) await entrarComFace(post, cel);
    await post("/codigo", { telefone: "11987654321" });
    assert.equal(enviados.length, 2);
    assert.equal((await post("/face/remover", {}, nova)).status, 200);
    assert.equal((await entrarComFace(post, cel)).r.status, 401);
  });
});

test("recusa: sem sessão, outro site, sem conferir a pessoa, outra chave e número que mudou de dono", async () => {
  const db = banco();
  await comPortal(db, async ({ post, entrarPorCodigo }) => {
    assert.equal((await post("/face/ativar")).status, 401);
    assert.equal((await post("/face/entrar", {}, "", "https://golpe.com")).status, 400);
    const sessao = await entrarPorCodigo();
    assert.equal((await ativar(post, sessao, aparelho("https://x", false))).status, 400);
    const cel = aparelho();
    assert.equal((await ativar(post, sessao, cel)).status, 200);
    assert.equal((await entrarComFace(post, aparelho())).r.status, 401);
    const impostor = { ...aparelho(), id: cel.id };
    const forjada = (c: string) => ({ ...impostor.entrar(c), id: cel.id, rawId: cel.id });
    assert.equal((await entrarComFace(post, { ...impostor, entrar: forjada })).r.status, 401);
    db.tabelas.pacientes = [{ id: "p9", tenant_id: T, nome: "Novo Dono", telefone: "(11) 98765-4321" }];
    assert.equal((await entrarComFace(post, cel)).r.status, 401);
  });
});

import test from "node:test";
import assert from "node:assert/strict";
import express from "express";
import { registrarPortalPaciente, telefoneLimpo, chaveDoTelefone } from "../../server/portalPaciente.ts";
import { bancoDeMentira as banco } from "./_bancoPortal.ts";

const T = "11111111-1111-4111-8111-111111111111";
const OUTRA = "22222222-2222-4222-8222-222222222222";
const amanha = new Date(Date.now() + 2 * 86_400_000).toISOString().slice(0, 10);

test("telefone: aceita com máscara e com 55; recusa o que não é número do Brasil", () => {
  assert.equal(telefoneLimpo("+55 (11) 98765-4321"), "11987654321");
  assert.equal(telefoneLimpo("11 8765-4321"), "1187654321");
  assert.equal(telefoneLimpo("12345"), "");
  assert.equal(chaveDoTelefone("11987654321"), chaveDoTelefone("1187654321"));
});

const base = (ativo = true) => banco({
  app_settings: [{ id: "s", tenant_id: T, key: "portal_paciente", value: { ativo } }],
  tenants: [{ id: T, name: "Clínica X", primary_color: null }],
  pacientes: [{ id: "p1", tenant_id: T, nome: "Viviane Lima", telefone: "(11) 98765-4321" }, { id: "p2", tenant_id: T, nome: "Outra Pessoa", telefone: "(21) 90000-4321" }],
  appointments: [
    { id: "c1", tenant_id: T, patient_id: "p1", phone: "", date: amanha, time: "14:20", status: "Aguardando", dr_name: "Dr. M", type: "Consulta", confirmacao_status: null },
    { id: "c2", tenant_id: T, patient_id: "p2", phone: "", date: amanha, time: "15:00", status: "Aguardando", confirmacao_status: null },
  ],
  whatsapp_instances: [{ id: "w1", tenant_id: T, status: "CONNECTED", colaborador_id: null, finalidade: "vendas" }],
  users: [{ id: "u1", tenant_id: T, active: true }],
  notifications: [], paciente_acessos: [], paciente_formularios: [{ paciente_id: "p1", tenant_id: T, tipo: "anamnese", status: "aguardando", token: "tok", expira_em: new Date(Date.now() + 86_400_000).toISOString(), criado_em: "x" }],
});

async function comPortal(db: any, fn: (p: { url: string; enviados: string[][] }) => Promise<void>) {
  const app = express();
  app.use(express.json());
  const enviados: string[][] = [];
  registrarPortalPaciente(app, {
    requireUser: (_q, r) => { r.status(401).end(); }, resolveRequestedTenantId: async () => null, supabaseService: db,
    publicAppUrl: "https://x", enviar: async (...a) => { enviados.push(a); }, segredo: "segredo-de-teste", esperaMinimaMs: 0,
  });
  const srv = app.listen(0);
  try { await fn({ url: `http://127.0.0.1:${(srv.address() as any).port}/api/public-portal/${T}`, enviados }); } finally { srv.close(); }
}

const post = (url: string, b: unknown, sessao = "") => fetch(url, { method: "POST", headers: { "Content-Type": "application/json", ...(sessao ? { Authorization: `Bearer ${sessao}` } : {}) }, body: JSON.stringify(b) });
const get = (url: string, sessao = "") => fetch(url, { headers: sessao ? { Authorization: `Bearer ${sessao}` } : {} });
const codigoDe = (texto: string) => /\*(\d{6})\*/.exec(texto)![1];

test("entra com o código, vê só o que é seu e confirma a consulta", async () => {
  const db = base();
  await comPortal(db, async ({ url, enviados }) => {
    await post(`${url}/codigo`, { telefone: "11 98765-4321" });
    assert.equal(enviados.length, 1);
    const codigo = codigoDe(enviados[0][2]);
    assert.doesNotMatch(JSON.stringify(db.tabelas.paciente_acessos), new RegExp(codigo));
    const { sessao } = await (await post(`${url}/entrar`, { telefone: "11987654321", codigo })).json();
    assert.ok(sessao);
    assert.equal((await post(`${url}/entrar`, { telefone: "11987654321", codigo })).status, 401); // código já usado
    const painel = await (await get(`${url}/painel`, sessao)).json();
    assert.deepEqual(painel.nomes, ["Viviane"]);
    assert.deepEqual(painel.consultas.map((c: any) => c.id), ["c1"]);
    assert.equal(painel.fichas[0].caminho, "/ficha/tok");
    assert.doesNotMatch(JSON.stringify(painel), /Lima|Outra|tenant_id|98765/);
    assert.equal((await post(`${url}/consultas/c2`, { resposta: "cancelar" }, sessao)).status, 404); // de outra pessoa
    assert.equal((await post(`${url}/consultas/c1`, { resposta: "confirmar" }, sessao)).status, 200);
    assert.equal(db.tabelas.appointments[0].status, "Confirmado");
    assert.equal(db.tabelas.appointments[1].confirmacao_status, null);
  });
});

test("número desconhecido recebe a mesma resposta e nada é enviado; há limite de códigos", async () => {
  await comPortal(base(), async ({ url, enviados }) => {
    const desconhecido = await (await post(`${url}/codigo`, { telefone: "11911112222" })).json();
    const conhecido = await (await post(`${url}/codigo`, { telefone: "11987654321" })).json();
    assert.deepEqual(desconhecido, conhecido);
    assert.equal(enviados.length, 1);
    for (let i = 0; i < 3; i++) await post(`${url}/codigo`, { telefone: "11987654321" });
    assert.equal(enviados.length, 3);
  });
});

test("cinco erros travam o código, mesmo que o sexto palpite seja o certo", async () => {
  await comPortal(base(), async ({ url, enviados }) => {
    await post(`${url}/codigo`, { telefone: "11987654321" });
    const certo = codigoDe(enviados[0][2]);
    const errado = certo === "000000" ? "111111" : "000000";
    for (let i = 0; i < 5; i++) assert.equal((await post(`${url}/entrar`, { telefone: "11987654321", codigo: errado })).status, 401);
    assert.equal((await post(`${url}/entrar`, { telefone: "11987654321", codigo: certo })).status, 401);
  });
});

test("portal desligado, outra empresa e sem sessão não passam", async () => {
  await comPortal(base(false), async ({ url, enviados }) => {
    assert.equal((await post(`${url}/codigo`, { telefone: "11987654321" })).status, 404);
    assert.equal(enviados.length, 0);
  });
  await comPortal(base(), async ({ url }) => {
    assert.equal((await get(url.replace(T, OUTRA))).status, 404);
    assert.equal((await get(`${url}/painel`)).status, 401);
    assert.equal((await get(`${url}/painel`, "inventada")).status, 401);
  });
});

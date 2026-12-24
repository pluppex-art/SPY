import test from "node:test";
import assert from "node:assert/strict";
import express from "express";
import { MODELOS, montarItens, validarRespostas, alertas, pendencias, textoDaResposta } from "../../src/lib/fichaPaciente.ts";
import { registrarFichasPaciente, novoToken, tokenDeFichaValido } from "../../server/fichaPaciente.ts";

test("monta a ficha com os itens escolhidos e os da clínica", () => {
  assert.equal(montarItens("anamnese").length, MODELOS.anamnese.length);
  const itens = montarItens("pre_op", ["jejum", "infeccao", "nao_existe"], ["Levar cinta", "  ", 7, "x".repeat(500)]);
  assert.deepEqual(itens.map((q) => q.id), ["jejum", "infeccao", "extra_1", "extra_2", "extra_3"]);
  assert.equal(itens[2].texto, "Levar cinta");
  assert.equal(itens[4].texto.length, 160);
  assert.equal(montarItens("pos_op", [], Array(50).fill("a")).length, 20);
});

test("valida obrigatórias, ignora o que não foi perguntado e limita o texto", () => {
  const itens = montarItens("pos_op");
  const falta = validarRespostas(itens, { dor: 3 });
  assert.equal(falta.ok, false);
  const ok = validarRespostas(itens, { dor: "0", febre: "nao", sangramento: "nao", secrecao: "nao", ar: "nao", remedios: true, observacoes: "y".repeat(3000), admin: "1" });
  assert.equal(ok.ok, true);
  if (ok.ok) {
    assert.equal(ok.respostas.dor, 0);
    assert.equal(ok.respostas.repouso, false);
    assert.equal(String(ok.respostas.observacoes).length, 2000);
    assert.equal("admin" in ok.respostas, false);
  }
  for (const dor of [11, -1, 2.5, "muita", "", null, true]) {
    assert.equal(validarRespostas(itens, { dor, febre: "nao", sangramento: "nao", secrecao: "nao", ar: "nao" }).ok, false, String(dor));
  }
  assert.equal(validarRespostas(itens, null).ok, false);
});

test("alertas e pendências", () => {
  const itens = montarItens("pos_op");
  const r = { dor: 7, febre: "sim", sangramento: "nao", secrecao: "nao", ar: "nao", remedios: true, repouso: false };
  assert.deepEqual(alertas(itens, r).map((q) => q.id), ["dor", "febre"]);
  assert.deepEqual(alertas(itens, { ...r, dor: 6, febre: "nao" }), []);
  assert.deepEqual(pendencias(itens, r).map((q) => q.id), ["repouso"]);
  assert.equal(textoDaResposta(itens[0], 7), "7 de 10");
  assert.equal(textoDaResposta(itens[1], "nao"), "Não");
});

test("token do link", () => {
  const t = novoToken();
  assert.equal(tokenDeFichaValido(t), true);
  assert.notEqual(t, novoToken());
  for (const ruim of ["", "abc", t + "a", "../" + t.slice(3), null]) assert.equal(tokenDeFichaValido(ruim), false);
});

// Banco de mentira: o bastante para as rotas públicas.
function bancoFalso(fichas: any[], avisos: any[] = [], pacientes: any[] = []) {
  const tabelas: Record<string, any[]> = {
    paciente_formularios: fichas, pacientes,
    tenants: [{ id: "t", name: "Clínica Teste", primary_color: "#111111" }],
    users: [{ id: "u1", tenant_id: "t", active: true, is_tenant_admin: true }],
    notifications: avisos,
  };
  return {
    from(nome: string) {
      const filtros: Array<[string, unknown]> = [];
      let mudanca: any = null;
      const achar = () => tabelas[nome].filter((l) => filtros.every(([c, v]) => l[c] === v));
      const aplicar = () => { const l = achar(); if (mudanca) l.forEach((x) => Object.assign(x, mudanca)); return l; };
      const q: any = {
        select: () => q, or: () => q,
        eq: (c: string, v: unknown) => { filtros.push([c, v]); return q; },
        update: (m: any) => { mudanca = m; return q; },
        insert: (l: any) => { tabelas[nome].push(...[l].flat()); return Promise.resolve({ error: null }); },
        maybeSingle: async () => ({ data: aplicar()[0] ?? null, error: null }),
        then: (ok: any) => ok({ data: aplicar(), error: null }),
      };
      return q;
    },
  } as any;
}

async function comServidor(db: any, fn: (url: string) => Promise<void>) {
  const app = express();
  app.use(express.json());
  registrarFichasPaciente(app, { requireUser: (_q, r) => { r.status(401).end(); }, supabaseService: db, publicAppUrl: "https://x", whatsapp: { ativo: () => false, enviar: async () => {} } });
  const srv = app.listen(0);
  try { await fn(`http://127.0.0.1:${(srv.address() as any).port}`); } finally { srv.close(); }
}

const ficha = (o: any = {}) => ({ id: "f1", tenant_id: "t", paciente_id: "p1", tipo: "pos_op", itens: montarItens("pos_op"), status: "aguardando", token: novoToken(), criado_por: "u1", expira_em: new Date(Date.now() + 86_400_000).toISOString(), ...o });
const corpo = (b: unknown) => ({ method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(b) });
const respostas = { dor: 9, febre: "nao", sangramento: "nao", secrecao: "nao", ar: "nao" };

test("paciente abre e responde uma vez; o aviso não leva a resposta", async () => {
  const f = ficha(), avisos: any[] = [];
  await comServidor(bancoFalso([f], avisos, [{ id: "p1", nome: "Viviane Lima", cpf: "000" }]), async (url) => {
    const aberta = await (await fetch(`${url}/api/public-ficha/${f.token}`)).json();
    assert.equal(aberta.paciente, "Viviane");
    assert.doesNotMatch(JSON.stringify(aberta), /Lima|000|tenant_id|paciente_id/);
    assert.equal((await fetch(`${url}/api/public-ficha/${f.token}`, corpo({ respostas }))).status, 400); // sem consentimento
    const r = await fetch(`${url}/api/public-ficha/${f.token}`, corpo({ respostas, consentimento: true }));
    assert.deepEqual(await r.json(), { ok: true, urgente: true });
    assert.equal((await fetch(`${url}/api/public-ficha/${f.token}`, corpo({ respostas, consentimento: true }))).status, 409);
    assert.equal(avisos.length, 1);
    assert.equal(avisos[0].type, "warning");
    assert.doesNotMatch(JSON.stringify(avisos), /9 de 10|"dor"/);
    const depois = await (await fetch(`${url}/api/public-ficha/${f.token}`)).json();
    assert.equal(depois.respondida, true);
    assert.deepEqual(depois.itens, []);
  });
});

test("link vencido, inexistente ou malformado não abre; rotas da equipe pedem login", async () => {
  const f = ficha({ expira_em: new Date(Date.now() - 1000).toISOString() });
  await comServidor(bancoFalso([f]), async (url) => {
    for (const t of [f.token, novoToken(), "abc"]) assert.equal((await fetch(`${url}/api/public-ficha/${t}`)).status, 404, t);
    assert.equal((await fetch(`${url}/api/public-ficha/${f.token}`, corpo({ respostas, consentimento: true }))).status, 404);
    assert.equal((await fetch(`${url}/api/clinica/fichas?pacienteId=p1`)).status, 401);
  });
});

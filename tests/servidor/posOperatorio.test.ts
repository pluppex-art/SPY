import test from "node:test";
import assert from "node:assert/strict";
import { diaDevido, normalizarDias, temSinalDeAlarme, rodarPosOperatorio, vigiarMensagemDePosOperatorio, textoDoConvite } from "../../server/posOperatorio.ts";

const BR = (iso: string) => Date.parse(iso + "-03:00");

test("dias: limpa a lista e volta ao padrão quando vazia", () => {
  assert.deepEqual(normalizarDias("30, 1, 3, 3, 7"), [1, 3, 7, 30]);
  assert.deepEqual(normalizarDias("2 e 15"), [2, 15]);
  assert.deepEqual(normalizarDias("0, 200, abc"), [1, 3, 7, 30]);
  assert.deepEqual(normalizarDias(undefined), [1, 3, 7, 30]);
});

test("dia devido: no dia, com um dia de atraso, só em horário e sem repetir", () => {
  const d = (agora: string, ja: number[] = []) => diaDevido("2026-12-20", [1, 3, 7, 30], ja, BR(agora));
  assert.equal(d("2026-12-21T09:00:00"), 1);
  assert.equal(d("2026-12-21T08:59:00"), null);
  assert.equal(d("2026-12-21T19:00:00"), null);
  assert.equal(d("2026-12-22T10:00:00"), 1); // atraso de um dia
  assert.equal(d("2026-12-23T10:00:00"), 3);
  assert.equal(d("2026-12-23T10:00:00", [3]), null);
  assert.equal(d("2026-12-25T10:00:00"), null);
  assert.equal(d("2026-12-20T10:00:00"), null); // no dia da cirurgia
  assert.equal(diaDevido("2026-12-20", [1, 2], [], BR("2026-12-22T10:00:00")), 2); // os dois cabem: manda o mais novo
});

test("sinais de alarme, sem contar negação", () => {
  for (const t of ["Estou com febre", "começou a sangrar", "muita dor aqui", "Tá doendo muito", "falta de ar", "saindo pus", "o ponto abriu? abriu o ponto", "perna inchada", "quase desmaiei", "não dormi, estou com febre", "sem dor, mas com sangramento"]) assert.equal(temSinalDeAlarme(t), true, t);
  for (const t of ["", "tudo bem", "sem febre", "não tive sangramento", "nenhum inchaço", "não estou com febre nem nada", "posso tomar banho?", "obrigada, doutor"]) assert.equal(temSinalDeAlarme(t), false, t);
});

test("convite leva o link e o telefone de emergência", () => {
  const t = textoDoConvite("Viviane Lima", "Clínica X", 3, "https://x/ficha/abc");
  assert.match(t, /Olá, Viviane!/);
  assert.match(t, /3º dia/);
  assert.match(t, /https:\/\/x\/ficha\/abc/);
  assert.match(t, /SAMU \(192\)/);
});

// Banco de mentira com os filtros que o módulo usa e a chave única (acompanhamento, dia).
function banco(tabelas: Record<string, any[]>) {
  let seq = 0;
  return {
    tabelas,
    from(nome: string) {
      const lista = () => (tabelas[nome] ||= []);
      const filtros: Array<(l: any) => boolean> = [];
      let mudanca: any = null;
      const aplicar = () => { const l = lista().filter((x) => filtros.every((f) => f(x))); if (mudanca) l.forEach((x) => Object.assign(x, mudanca)); return l; };
      const q: any = {
        select: () => q, limit: () => q, ilike: () => q, neq: () => q,
        eq: (c: string, v: unknown) => { filtros.push((l) => l[c] === v); return q; },
        is: (c: string, v: unknown) => { filtros.push((l) => (l[c] ?? null) === v); return q; },
        gte: (c: string, v: any) => { filtros.push((l) => l[c] >= v); return q; },
        in: (c: string, v: unknown[]) => { filtros.push((l) => v.includes(l[c])); return q; },
        update: (m: any) => { mudanca = m; return q; },
        insert: (l: any) => {
          for (const x of [l].flat()) {
            if (nome === "paciente_formularios" && lista().some((o) => o.acompanhamento_id === x.acompanhamento_id && o.dia === x.dia)) return Promise.resolve({ error: { code: "23505" } });
            lista().push({ id: `n${++seq}`, status: "aguardando", criado_em: new Date(BR("2026-12-21T10:00:00")).toISOString(), ...x });
          }
          return Promise.resolve({ error: null });
        },
        maybeSingle: async () => ({ data: aplicar()[0] ?? null, error: null }),
        then: (ok: any, falha: any) => Promise.resolve({ data: aplicar(), error: null }).then(ok, falha),
      };
      return q;
    },
  };
}

const base = (extra: Record<string, any[]> = {}) => banco({
  pos_operatorio: [{ id: "a1", tenant_id: "t", paciente_id: "p1", cirurgia_em: "2026-12-20", dias: [1, 3], criado_por: "u1", ativo: true }],
  pacientes: [{ id: "p1", tenant_id: "t", nome: "Viviane Lima", telefone: "(11) 98765-4321" }],
  tenants: [{ id: "t", name: "Clínica X" }],
  users: [{ id: "u1", tenant_id: "t", active: true, is_tenant_admin: true }],
  whatsapp_instances: [{ id: "s1", tenant_id: "t", status: "CONNECTED", colaborador_id: null, finalidade: "vendas" }],
  chat_contacts: [], notifications: [], paciente_formularios: [], ...extra,
});

test("envia uma vez, e avisa a equipe depois de 24 h sem resposta (uma vez)", async () => {
  const db = base(), enviados: string[][] = [];
  const enviar = async (...a: string[]) => { enviados.push(a); };
  assert.deepEqual(await rodarPosOperatorio(db, enviar, "https://x", BR("2026-12-21T10:00:00")), { convites: 1, semResposta: 0 });
  assert.deepEqual(await rodarPosOperatorio(db, enviar, "https://x", BR("2026-12-21T10:01:00")), { convites: 0, semResposta: 0 });
  assert.equal(enviados.length, 1);
  assert.equal(enviados[0][1], "5511987654321");
  assert.equal(db.tabelas.paciente_formularios[0].dia, 1);
  assert.equal((await rodarPosOperatorio(db, enviar, "https://x", BR("2026-12-22T11:00:00"))).semResposta, 1);
  assert.equal((await rodarPosOperatorio(db, enviar, "https://x", BR("2026-12-22T11:01:00"))).semResposta, 0);
  assert.equal(db.tabelas.notifications.length, 1);
});

test("sem WhatsApp não envia e avisa a equipe; encerrado não envia", async () => {
  const semZap = base({ whatsapp_instances: [] });
  const nunca = async () => { throw new Error("não era para enviar"); };
  assert.equal((await rodarPosOperatorio(semZap, nunca, "https://x", BR("2026-12-21T10:00:00"))).convites, 0);
  assert.match(semZap.tabelas.notifications[0].title, /não enviado/);
  const parado = base();
  parado.tabelas.pos_operatorio[0].ativo = false;
  assert.equal((await rodarPosOperatorio(parado, nunca, "https://x", BR("2026-12-21T10:00:00"))).convites, 0);
  assert.equal(parado.tabelas.paciente_formularios.length, 0);
});

test("mensagem de alarme de paciente operado chama a equipe, no máximo a cada 2 h", async () => {
  const db = base();
  const v = (texto: string, telefone = "551187654321", agora = "2026-12-21T22:00:00") => vigiarMensagemDePosOperatorio(db, { tenantId: "t", telefone, texto }, BR(agora));
  assert.equal(await v("tudo certo"), false);
  assert.equal(await v("estou com febre", "5521999990000"), false);
  assert.equal(await v("estou com febre"), true);
  assert.equal(await v("e sangrando", undefined, "2026-12-21T22:30:00"), false);
  assert.equal(await v("piorou a febre", undefined, "2026-12-22T01:00:00"), true);
  assert.equal(db.tabelas.notifications.length, 2);
  assert.doesNotMatch(JSON.stringify(db.tabelas.notifications), /febre|sangr/);
});

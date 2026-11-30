import { test } from "node:test";
import assert from "node:assert/strict";
import { lembretesNoSino, responsaveisDaReuniao } from "../../server/lembretesNoSino";

const usuarios = [
  { id: "u1", tenant_id: "t", name: "Rafa", email: "rafa@x.com" },
  { id: "u2", tenant_id: "t", name: "Bia", email: "bia@x.com" },
  { id: "u3", tenant_id: "outra", name: "Rafa", email: "rafa2@x.com" },
];

test("quem é avisado da reunião: o responsável informado, senão o vendedor do lead, nunca de outra empresa", () => {
  const r = { tenant_id: "t" };
  assert.deepEqual(responsaveisDaReuniao({ ...r, closerEmail: "BIA@x.com" }, { seller: "Rafa" }, usuarios), ["u2"]);
  assert.deepEqual(responsaveisDaReuniao(r, { seller: "rafa " }, usuarios), ["u1"]);
  assert.deepEqual(responsaveisDaReuniao(r, { seller_id: "u2" }, usuarios), ["u2"]);
  assert.deepEqual(responsaveisDaReuniao(r, { seller: "Ninguém" }, usuarios), []);
  assert.deepEqual(responsaveisDaReuniao(r, null, usuarios), []);
});

test("lembrete vai para o sino e para o celular uma vez, com o link no lead; reserva não conta", async () => {
  const travas = new Set<string>(), sino: any[] = [], push: any[] = [];
  const LEAD = "11111111-1111-4111-8111-111111111111";
  const agora = Date.parse("2026-11-30T12:00:00Z");
  const reuniao = { id: "r1", tenant_id: "t", leadId: LEAD, leadName: "Marina", scheduledAt: "2026-11-30T12:20:00Z", status: "Agendada", pauta: "" };
  const reserva = { ...reuniao, id: "r2", pauta: "Reserva de Boliche - Aniversário" };
  const tabela = (linhas: any[]) => { const q: any = new Proxy({}, { get: (_t, p) => p === "then" ? (ok: any) => ok({ data: linhas, error: null }) : () => q }); return q; };
  let consultasDeReuniao = 0;
  const db = { from: (nome: string) =>
    nome === "notification_email_log" ? { insert: async (l: any) => travas.has(l.dedupe_key) ? { error: {} } : (travas.add(l.dedupe_key), { error: null }) }
    : nome === "notifications" ? { insert: async (l: any[]) => (sino.push(...l), { error: null }) }
    : nome === "reunioes" ? tabela(consultasDeReuniao++ % 2 === 0 ? [reuniao, reserva] : [])
    : nome === "users" ? tabela(usuarios) : nome === "leads" ? tabela([{ id: LEAD, tenant_id: "t", seller: "Rafa" }]) : tabela([]) };
  const enviar: any = async (...a: any[]) => (push.push(a), { sent: 1, failed: 0, removed: 0 });
  assert.deepEqual(await lembretesNoSino(db, agora, enviar), { criados: 1 });
  assert.deepEqual(await lembretesNoSino(db, agora, enviar), { criados: 0 });
  assert.equal(sino.length, 1);
  assert.equal(sino[0].title, "Reunião começando");
  assert.equal(sino[0].user_id, "u1");
  assert.equal(sino[0].link_url, `/app/crm/pipeline?leadId=${LEAD}&aba=tarefas&item=r1`);
  assert.equal(push.length, 1);
});

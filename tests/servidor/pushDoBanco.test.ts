import { test } from "node:test";
import assert from "node:assert/strict";
import { enviarPushDosAvisos, TITULOS_COM_PUSH } from "../../server/pushDoBanco";

function bancoFalso(avisos: any[]) {
  const reservadas = new Set<string>();
  const filtros: any[] = [];
  const consulta: any = {
    select: () => consulta, not: () => consulta, order: () => consulta,
    in: (c: string, v: unknown) => (filtros.push(["in", c, v]), consulta),
    eq: (c: string, v: unknown) => (filtros.push(["eq", c, v]), consulta),
    gte: (c: string, v: unknown) => (filtros.push(["gte", c, v]), consulta),
    limit: async () => ({ data: avisos, error: null }),
  };
  return {
    filtros,
    from: (tabela: string) => tabela === "notifications" ? consulta : {
      insert: async (linha: any) => {
        if (reservadas.has(linha.dedupe_key)) return { error: { code: "23505" } };
        reservadas.add(linha.dedupe_key);
        return { error: null };
      },
    },
  };
}

test("cada aviso do banco vai uma vez só para o celular de quem ele é", async () => {
  const db = bancoFalso([{ id: "1", tenant_id: "t", user_id: "u", title: "Cliente esperando resposta", description: "Joana aguarda", link_url: "/app/crm/pipeline" }]);
  const enviados: any[] = [];
  const enviar: any = async (_db: unknown, tenant: string, usuarios: string[], aviso: any) => (enviados.push({ tenant, usuarios, aviso }), { sent: 1, failed: 0, removed: 0 });
  const agora = Date.parse("2026-11-30T12:00:00Z");
  assert.deepEqual(await enviarPushDosAvisos(db, agora, enviar), { avisos: 1, enviados: 1 });
  assert.deepEqual(await enviarPushDosAvisos(db, agora, enviar), { avisos: 0, enviados: 0 });
  assert.equal(enviados.length, 1);
  assert.deepEqual(enviados[0].usuarios, ["u"]);
  assert.equal(enviados[0].aviso.tag, "aviso:1");
  assert.deepEqual(db.filtros.find((f) => f[0] === "gte"), ["gte", "created_at", "2026-11-30T11:30:00.000Z"]);
  assert.ok(TITULOS_COM_PUSH.includes("SLA de primeiro contato estourado"));
  assert.ok(!TITULOS_COM_PUSH.includes("Proposta aceita pelo cliente"), "esse já é enviado na hora do aceite");
});

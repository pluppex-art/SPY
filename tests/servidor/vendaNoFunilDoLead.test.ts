import { test } from "node:test";
import assert from "node:assert/strict";
import { upsertLead } from "../../server/leadUpsert";
import { bancoDeMentira } from "./_bancoPortal";

const funil = (id: string, etapas: string[], created_at: string) => ({ id, tenant_id: "t", tipo: "comercial", ativo: true, etapas, created_at });
const banco = (stageId: string) => bancoDeMentira({
  crm_funis: [funil("base", ["Lista", "Venda ganha"], "2026-01-01"), funil("info", ["Novo Lead", "Orçamento", "Repescagem", "Ganho"], "2026-02-01")],
  leads: [{ id: "l1", tenant_id: "t", name: "Ana", email: "ana@x.com", phone: "", stageId, status: "Em Aberto", deleted_at: null, notes: "" }],
});
const venda = (db: any) => upsertLead(db, "t", { name: "Ana", email: "ana@x.com", source: "HeroSpark", nota: "paga", papel: "ganho" });

test("venda fica no funil onde a pessoa já está", async () => {
  const db = banco("info-2");
  await venda(db);
  assert.equal(db.tabelas.leads[0].stageId, "info-3");
  assert.equal(db.tabelas.leads[0].status, "Fechado");
});

test("card sem funil reconhecível continua indo para o funil padrão", async () => {
  const db = banco("");
  await venda(db);
  assert.equal(db.tabelas.leads[0].stageId, "base-1");
});

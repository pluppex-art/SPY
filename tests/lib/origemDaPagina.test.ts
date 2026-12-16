import { test } from "node:test";
import assert from "node:assert/strict";
import { leadsDaOrigem, leadsDeOrigens, origemDaPagina } from "../../src/lib/origemLead.js";

const linhas = [
  { id: "1", name: "A", source: "Landing page: Conv", customFields: { origem_lp_p1: "2026-12-12T00:00:00Z" }, created_at: "2026-12-12T00:00:00Z" },
  { id: "2", name: "B", source: "Meta ads", customFields: { origem_lp_p1: "2026-12-13T00:00:00Z" }, created_at: "2025-01-01T00:00:00Z" },
  { id: "3", name: "C", source: "Landing page: Conv", customFields: {}, created_at: "2026-12-10T00:00:00Z" },
  { id: "4", name: "D", source: "Landing page: Insc", customFields: { origem_lp_p2: "2026-12-14T00:00:00Z" }, created_at: "2026-12-14T00:00:00Z" },
];
const db: any = { from: () => { const q: any = { select: () => q, eq: () => q, is: () => q, or: () => q, order: () => q, limit: async () => ({ data: linhas }) }; return q; } };

test("cartão da página e formulário contam pela mesma função: marcados pela chave + os de origem, sem repetir", async () => {
  const o1 = origemDaPagina("p-1".replace("-", ""), "Conv"), o2 = origemDaPagina("p2", "Insc");
  assert.equal(o1.chave, "origem_lp_p1");
  const todas = await leadsDeOrigens(db, "t", [o1, o2]);
  assert.deepEqual(todas.get(o1.chave)!.map((l) => l.id), ["2", "1", "3"]);
  assert.deepEqual(todas.get(o2.chave)!.map((l) => l.id), ["4"]);
  const so = await leadsDaOrigem(db, "t", o1.chave, o1.source);
  assert.deepEqual(so.map((l) => l.id), todas.get(o1.chave)!.map((l) => l.id), "o formulário vê os mesmos leads do cartão");
});

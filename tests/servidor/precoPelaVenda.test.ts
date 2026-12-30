import { test } from "node:test";
import assert from "node:assert/strict";
import { atualizarPrecoPelaVenda } from "../../server/precoPelaVenda";
import { bancoDeMentira } from "./_bancoPortal";

const banco = () => bancoDeMentira({ products: [
  { id: "p1", tenant_id: "t", name: "Nova Profissão", price: 19.9, deleted_at: null, externo_sistema: "herospark", externo_id: null },
  { id: "p2", tenant_id: "t", name: "Black Explosiva", price: 997, deleted_at: null },
] });

test("primeira venda liga o produto pelo nome e atualiza o preço; depois vale o código", async () => {
  const db: any = banco();
  assert.equal(await atualizarPrecoPelaVenda(db, "t", { produtoId: "77", produto: "A NOVA PROFISSAO - Imersão", ofertaCents: 2990 }), true);
  assert.deepEqual([db.tabelas.products[0].price, db.tabelas.products[0].externo_id], [29.9, "77"]);
  await atualizarPrecoPelaVenda(db, "t", { produtoId: "77", produto: "Nome trocado", ofertaCents: 3990 });
  assert.equal(db.tabelas.products[0].price, 39.9);
});

test("sem produto correspondente ou sem preço de oferta, nada muda", async () => {
  const db: any = banco();
  assert.equal(await atualizarPrecoPelaVenda(db, "t", { produtoId: "1", produto: "Outro curso", ofertaCents: 100 }), false);
  assert.equal(await atualizarPrecoPelaVenda(db, "t", { produtoId: "1", produto: "Nova Profissão", ofertaCents: 0 }), false);
  assert.equal(db.tabelas.products[0].price, 19.9);
});

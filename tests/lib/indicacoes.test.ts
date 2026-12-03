import { test } from "node:test";
import assert from "node:assert/strict";
import { comissaoDe, ehDoVendedor, gerarCodigo, quadroPorVendedor } from "../../src/lib/indicacoes.js";
import { produtosDosIndicados } from "../../src/lib/produtosPorIndicador.js";
import { registrarIndicado } from "../../server/indicacoesPublico.js";

const parceiro: any = { id: "p1", name: "Fred Alves", commission_type: "percentual", commission_rate: 10 };
const ind = (id: string, extra: any = {}): any => ({ id, affiliate_id: "p1", referrer_name: "Fred Alves", referred_name: id, status: "Pendente", date_indicated: "2026-12-02", vendedor_nome: "Gustavo Oliveira", ...extra });

test("código do link: primeiro nome sem acento + 5 caracteres", () => {
  assert.match(gerarCodigo("João da Silva"), /^joao-[a-z2-9]{5}$/);
  assert.match(gerarCodigo("  "), /^parceiro-/);
});

test("comissão percentual só aparece quando a venda fecha; valor gravado vence", () => {
  assert.equal(comissaoDe(ind("a"), parceiro, { status: "Em Aberto", value: 1000 }), 0);
  assert.equal(comissaoDe(ind("a"), parceiro, { status: "Fechado", value: 1000 }), 100);
  assert.equal(comissaoDe(ind("a", { commission_value: 55 }), parceiro, { status: "Fechado", value: 1000 }), 55);
});

test("quadro: vendedor → indicador → indicados, no período e sem as canceladas", () => {
  const q = quadroPorVendedor(
    [ind("a", { lead_id: "l1" }), ind("b"), ind("fora", { date_indicated: "2026-11-30" }), ind("x", { status: "Cancelada" })],
    [{ id: "l1", status: "Fechado", value: 500 }], "2026-12-01", "2026-12-31",
  );
  assert.equal(q.length, 1);
  assert.equal(q[0].indicados, 2);
  assert.equal(q[0].vendas, 1);
  assert.equal(q[0].valor, 500);
  assert.deepEqual(q[0].indicadores[0].indicados.map((i) => i.situacao), ["Virou cliente", "Sem lead"]);
});

test("vendedor restrito só reconhece o que é dele", () => {
  assert.ok(ehDoVendedor({ vendedor_id: "u1" }, { id: "u1", name: "Ana" }));
  assert.ok(!ehDoVendedor({ vendedor_nome: "Bruno" }, { id: "u1", name: "Ana" }));
});

test("envio pelo link recusa dados incompletos antes de tocar no banco", async () => {
  assert.equal((await registrarIndicado(null, parceiro, { nome: "", telefone: "11999999999" })).ok, false);
  assert.equal((await registrarIndicado(null, parceiro, { nome: "Ana", telefone: "123" })).ok, false);
});

test("produtos do indicador: só o que foi vendido aos indicados dele", () => {
  const leads = [{ id: "l1", status: "Fechado", value: 300, seller: "Ana", date: "2026-12-01", productIds: ["a"] }, { id: "l2", status: "Em Aberto", productIds: ["a"] }, { id: "l3", status: "Fechado", value: 999, productIds: ["b"] }];
  const r = produtosDosIndicados({ leads, proposals: [], contracts: [], colaboradores: [], cargos: [], products: [{ id: "a", name: "Plano" }] }, ["l1", "l2", null]);
  assert.deepEqual(r, [{ id: "a", nome: "Plano", vendas: 1, receita: 300 }]);
});

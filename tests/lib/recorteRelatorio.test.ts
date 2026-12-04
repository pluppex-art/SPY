import test from "node:test";
import assert from "node:assert/strict";
import { recortarRelatorio } from "../../src/lib/recorteRelatorio";
import type { Relatorio } from "../../src/lib/relatorio";

const aba = (id: string, tabelas: string[] = []) => ({ id, titulo: id, nota: "", cards: [], graficos: [], tabelas: tabelas.map((titulo) => ({ titulo, colunas: [], linhas: [], nota: "" })) });
const r = { empresa: "E", filial: "", periodo: { inicio: "", fim: "" }, gerado_em: "", avisos: [], areas: [
  { id: "vendas", titulo: "Vendas", abas: [aba("vendas-resumo"), aba("vendas-vendedores", ["Desempenho no período"]), aba("vendas-ganhos", ["Negócios ganhos", "Motivos de perda"])] },
] } as unknown as Relatorio;
const abas = (pedido: string) => recortarRelatorio(r, pedido).relatorio.areas.flatMap((a) => a.abas.map((b) => b.id));

test("fica só o relatório pedido", () => {
  assert.deepEqual(abas("vendedores"), ["vendas-vendedores"]);
  assert.deepEqual(recortarRelatorio(r, "perdas").relatorio.areas[0].abas[0].tabelas.map((t) => t.titulo), ["Motivos de perda"]);
  assert.equal(recortarRelatorio(r, "vendedores").titulo, "de Vendedores");
});

test("sem tipo conhecido, ou sem a parte na empresa, sai inteiro", () => {
  assert.equal(abas("vendas").length, 3);
  assert.equal(abas("estoque").length, 3);
  assert.equal(abas("").length, 3);
});

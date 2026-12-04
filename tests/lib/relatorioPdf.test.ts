import test from "node:test";
import assert from "node:assert/strict";
import { pdfDoRelatorio } from "../../src/lib/relatorioPdf";
import { corDe } from "../../src/lib/molduraPdf";
import type { Relatorio } from "../../src/lib/relatorio";

const base: Relatorio = { empresa: "Empresa Exemplo", filial: "", periodo: { inicio: "2026-12-01", fim: "2026-12-31" }, gerado_em: "", avisos: [], areas: [] };

test("monta o PDF com cartões, gráfico e tabela longa em várias páginas", () => {
  const pdf = pdfDoRelatorio({
    ...base,
    areas: [{ id: "vendas", titulo: "Vendas", abas: [{
      id: "a", titulo: "Resumo", nota: "",
      cards: [{ titulo: "Valor ganho", valor: 6750, formato: "moeda", detalhe: "3 vendas", alerta: false }],
      graficos: [{ titulo: "Por origem", formato: "moeda", series: [{ chave: "v", titulo: "Valor", formato: "moeda" }], pontos: [{ rotulo: "Meta ads", v: 4750 }] }],
      tabelas: [{ titulo: "Negócios", nota: "", colunas: [{ chave: "n", titulo: "Nome", formato: "texto" }], linhas: Array.from({ length: 90 }, (_, i) => ({ n: `Cliente ${i}` })) }],
    }] }],
  });
  assert.ok(pdf.getNumberOfPages() >= 2);
  assert.ok(pdf.output("arraybuffer").byteLength > 3000);
});

test("relatório vazio ainda gera uma página", () => {
  assert.equal(pdfDoRelatorio(base).getNumberOfPages(), 1);
});

test("lê a cor da marca em hex ou rgb", () => {
  assert.deepEqual(corDe(" #2563eb"), [37, 99, 235]);
  assert.deepEqual(corDe("rgb(1, 2, 3)"), [1, 2, 3]);
});

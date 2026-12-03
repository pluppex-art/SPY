/** Produtos vendidos aos indicados de um indicador, com as MESMAS regras de "Produtos vendidos por vendedor". */
import { computeVendedores, type DadosVendedores, type ProdutoVendido } from "../pages/dashboard/vendedoresMetrics.js";

export function produtosDosIndicados(dados: DadosVendedores, leadIds: (string | null)[]): ProdutoVendido[] {
  const ids = new Set(leadIds.filter(Boolean) as string[]);
  if (!ids.size) return [];
  // Sem período: o quadro já filtrou pela data da indicação; a venda pode ter fechado depois.
  const { linhas } = computeVendedores({ ...dados, leads: dados.leads.filter((l) => ids.has(l.id)), colaboradores: [], cargos: [] }, { from: null, to: null });
  const soma = new Map<string, ProdutoVendido>();
  for (const p of linhas.flatMap((l) => l.produtos)) {
    const atual = soma.get(p.id) ?? { id: p.id, nome: p.nome, vendas: 0, receita: 0 };
    atual.vendas += p.vendas;
    atual.receita += p.receita;
    soma.set(p.id, atual);
  }
  return [...soma.values()].sort((a, b) => b.receita - a.receita || b.vendas - a.vendas);
}

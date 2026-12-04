/** Dashboard › Vendedores: o que foi vendido. Ranking de produtos e, por vendedor, a tabela dos produtos dele. */
import { useState } from "react";
import { ChevronDown } from "lucide-react";
import { Card } from "../../../components/ui/card";
import { SectionTitle } from "../../../components/ui/section-title";
import { Busca, Paginas, normal } from "./ListaLonga";
import type { ProdutoVendido, VendedorLinha } from "../vendedoresMetrics";

type Linha = Pick<VendedorLinha, "key" | "nome" | "cor" | "produtos">;
const qtd = (n: number) => n.toLocaleString("pt-BR");
const sigla = (nome: string) => nome.trim().split(/\s+/).filter(Boolean).map((p) => p[0]).filter((_, i, a) => i === 0 || i === a.length - 1).join("").toUpperCase() || "?";
const rotulo = "text-[10px] font-black uppercase tracking-wider text-[var(--color-text-faint)]";

export default function ProdutosVendidos({ titulo, descricao, vendedores, geral, formatCurrency }: {
  titulo: string; descricao: string; vendedores: Linha[]; geral: ProdutoVendido[]; formatCurrency: (n: number) => string;
}) {
  const [busca, setBusca] = useState("");
  const [aberto, setAberto] = useState<string | null | undefined>(undefined); // undefined = abre o primeiro
  const q = normal(busca.trim());
  const filtrar = (lista: ProdutoVendido[]) => (q ? lista.filter((p) => normal(p.nome).includes(q)) : lista);
  const ranking = filtrar(geral);
  const soma = (lista: ProdutoVendido[]) => lista.reduce((a, p) => ({ vendas: a.vendas + p.vendas, receita: a.receita + p.receita }), { vendas: 0, receita: 0 });
  const total = soma(ranking);
  const maior = ranking[0]?.receita || 1;
  const linhas = vendedores.map((v) => ({ ...v, itens: filtrar(v.produtos), ...soma(filtrar(v.produtos)) })).sort((a, b) => b.receita - a.receita || b.vendas - a.vendas);
  const comVenda = linhas.filter((v) => v.itens.length > 0);
  const semVenda = linhas.filter((v) => v.itens.length === 0);
  const abertoAgora = aberto === undefined ? comVenda[0]?.key ?? null : aberto;

  return (
    <Card className="overflow-hidden shadow-sm">
      <div className="p-4 border-b border-[var(--color-border-subtle)] flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <SectionTitle as="h4">{titulo}</SectionTitle>
          <p className="text-[11px] text-[var(--color-text-muted)]">{descricao}</p>
        </div>
        {geral.length > 0 && <Busca value={busca} onChange={setBusca} placeholder="Buscar produto..." />}
      </div>

      {geral.length === 0 ? (
        <p className="px-4 py-8 text-center text-xs text-[var(--color-text-faint)]">Nenhuma venda com produto no período.</p>
      ) : (<>
        <dl className="grid grid-cols-3 m-0 divide-x divide-[var(--color-border-subtle)] border-b border-[var(--color-border-subtle)] bg-[var(--color-surface-sunken)]">
          {([["Produtos diferentes", qtd(ranking.length)], ["Vendas", qtd(total.vendas)], ["Receita", formatCurrency(total.receita)]] as const).map(([t, v]) => (
            <div key={t} className="px-2.5 sm:px-4 py-2.5 min-w-0"><dt className={rotulo}>{t}</dt><dd className="m-0 text-[11px] sm:text-sm font-black font-mono whitespace-nowrap text-[var(--color-text-primary)]">{v}</dd></div>
          ))}
        </dl>
        {ranking.length === 0 ? (
          <p className="px-4 py-8 text-center text-xs text-[var(--color-text-faint)]">Nenhum produto com “{busca}”.</p>
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-12">
            <div className="lg:col-span-5 p-4 border-b lg:border-b-0 lg:border-r border-[var(--color-border-subtle)] min-w-0">
              <p className={`${rotulo} mb-2`}>Mais vendidos</p>
              <Paginas itens={ranking} chave={q}>
                {(pagina, inicio) => (
                  <ol className="list-none m-0 p-0">
                    {pagina.map((p, i) => (
                      <li key={p.id} className="flex items-center gap-2.5 py-2 border-b border-[var(--color-border-subtle)] last:border-0">
                        <span className="w-6 shrink-0 text-right text-[11px] font-black tabular-nums text-[var(--color-text-faint)]">{inicio + i + 1}</span>
                        <div className="flex-1 min-w-0">
                          <div className="flex items-baseline justify-between gap-2">
                            <span className="text-xs font-bold truncate text-[var(--color-text-primary)]" title={p.nome}>{p.nome}</span>
                            <span className="shrink-0 text-xs font-black font-mono text-[var(--color-text-primary)]">{formatCurrency(p.receita)}</span>
                          </div>
                          <div className="flex items-center gap-2 mt-1">
                            <div className="flex-1 h-1 rounded-full bg-[var(--color-surface-sunken)] overflow-hidden"><div className="h-full rounded-full bg-[var(--color-primary-blue)]" style={{ width: `${Math.max(2, (p.receita / maior) * 100)}%` }} /></div>
                            <span className="shrink-0 w-16 text-right text-[10px] text-[var(--color-text-muted)]">{qtd(p.vendas)} venda{p.vendas === 1 ? "" : "s"}</span>
                          </div>
                        </div>
                      </li>
                    ))}
                  </ol>
                )}
              </Paginas>
            </div>

            <div className="lg:col-span-7 min-w-0">
              <p className={`${rotulo} px-4 pt-4 pb-2`}>Por vendedor (toque para ver os produtos)</p>
              <Paginas itens={comVenda} chave={q}>
                {(pagina) => pagina.map((v) => {
                  const sim = abertoAgora === v.key;
                  return (
                    <div key={v.key} className="border-t border-[var(--color-border-subtle)]">
                      <button type="button" aria-expanded={sim} onClick={() => setAberto(sim ? null : v.key)} className="w-full flex items-center gap-3 px-4 py-3 bg-transparent border-0 cursor-pointer text-left hover:bg-[var(--color-surface-sunken)]">
                        <span aria-hidden="true" className="w-8 h-8 shrink-0 rounded-full inline-flex items-center justify-center text-[11px] font-black text-white" style={{ backgroundColor: v.cor }}>{sigla(v.nome)}</span>
                        <span className="flex-1 min-w-0">
                          <span className="block text-xs font-bold truncate text-[var(--color-text-primary)]">{v.nome}</span>
                          <span className="block text-[11px] text-[var(--color-text-muted)]">{qtd(v.itens.length)} produto{v.itens.length === 1 ? "" : "s"} · {qtd(v.vendas)} venda{v.vendas === 1 ? "" : "s"}</span>
                        </span>
                        <span className="shrink-0 text-xs font-black font-mono text-[var(--color-text-primary)]">{formatCurrency(v.receita)}</span>
                        <ChevronDown aria-hidden="true" className={`w-4 h-4 shrink-0 text-[var(--color-text-faint)] transition-transform ${sim ? "rotate-180" : ""}`} />
                      </button>
                      {sim && (
                        <div className="px-4 pb-4">
                          <Paginas itens={v.itens} chave={q}>
                            {(itens) => (
                              <table className="w-full table-fixed text-xs rounded-lg overflow-hidden bg-[var(--color-surface-sunken)]">
                                <thead><tr className={rotulo}><th className="px-3 py-2 text-left">Produto</th><th className="w-14 sm:w-16 px-1 sm:px-2 py-2 text-right">Vendas</th><th className="w-24 sm:w-32 px-3 py-2 text-right">Receita</th></tr></thead>
                                <tbody className="divide-y divide-[var(--color-border-subtle)]">
                                  {itens.map((p) => (
                                    <tr key={p.id}><td className="px-3 py-2 truncate text-[var(--color-text-primary)]" title={p.nome}>{p.nome}</td><td className="px-2 py-2 text-right tabular-nums">{qtd(p.vendas)}</td><td className="px-3 py-2 text-right font-mono font-bold">{formatCurrency(p.receita)}</td></tr>
                                  ))}
                                </tbody>
                              </table>
                            )}
                          </Paginas>
                        </div>
                      )}
                    </div>
                  );
                })}
              </Paginas>
              {semVenda.length > 0 && (
                <p className="m-0 px-4 py-3 border-t border-[var(--color-border-subtle)] text-[11px] text-[var(--color-text-faint)]">
                  Sem {q ? "esse produto" : "produtos vendidos"} no período: {semVenda.slice(0, 8).map((v) => v.nome).join(", ")}{semVenda.length > 8 ? ` e mais ${semVenda.length - 8}` : ""}.
                </p>
              )}
            </div>
          </div>
        )}
      </>)}
    </Card>
  );
}

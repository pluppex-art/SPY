import { useCallback, useMemo, useState } from "react";
import { ChevronDown } from "lucide-react";
import { Link } from "react-router-dom";
import { Card } from "../../../components/ui/card";
import { SectionTitle } from "../../../components/ui/section-title";
import { useLocalization } from "../../../contexts/LocalizationContext";
import { useIndicacoes } from "../../../lib/useIndicacoes";
import { quadroPorVendedor } from "../../../lib/indicacoes";
import { nomeConfere } from "../../../lib/sellerScope";
import { produtosDosIndicados } from "../../../lib/produtosPorIndicador";
import { useData } from "../../../contexts/DataContext";
import { Busca, Paginas, normal } from "./ListaLonga";
import type { ProdutoVendido } from "../vendedoresMetrics";

const COR: Record<string, string> = { "Virou cliente": "bg-success", "Em negociação": "bg-warning", "Não fechou": "bg-danger", "Sem lead": "bg-[var(--color-text-faint)]" };

/** Dashboard › Vendedores: vendedor → indicador → clientes indicados (por data da indicação, no período da página). */
export default function IndicadosPorVendedor({ de, ate, vendedorNome }: { de: string | null; ate: string | null; vendedorNome: string | null }) {
  const { indicacoes, leads, carregando, sellerRestricted } = useIndicacoes();
  const { formatCurrency } = useLocalization();
  const { proposals, proposalItems, products, contracts } = useData() as any;
  const quadro = useMemo(() => quadroPorVendedor(indicacoes, leads, de, ate), [indicacoes, leads, de, ate]);
  const visiveis = vendedorNome ? quadro.filter((v) => nomeConfere(v.nome, vendedorNome)) : quadro;
  // Por vendedor + indicador: o que foi vendido aos indicados dele. Calculado só para quem for aberto.
  const produtosDe = useCallback((ids: (string | null)[]) => produtosDosIndicados({ leads, proposals, proposalItems, products, contracts, colaboradores: [], cargos: [] }, ids), [leads, proposals, proposalItems, products, contracts]);

  return (
    <QuadroDeIndicacoes titulo={`Indicações${vendedorNome ? ` — ${vendedorNome}` : sellerRestricted ? "" : " por vendedor"}`}
      visiveis={visiveis} carregando={carregando} produtosDe={produtosDe} formatCurrency={formatCurrency} />
  );
}

type Vendedor = ReturnType<typeof quadroPorVendedor>[number];
const rotulo = "text-[10px] font-black uppercase tracking-wider text-[var(--color-text-faint)]";

export function QuadroDeIndicacoes({ titulo, visiveis, carregando, produtosDe, formatCurrency }: {
  titulo: string; visiveis: Vendedor[]; carregando: boolean; produtosDe: (ids: (string | null)[]) => ProdutoVendido[]; formatCurrency: (n: number) => string;
}) {
  const [busca, setBusca] = useState("");
  const [aberto, setAberto] = useState<string | null>(null);
  const q = normal(busca.trim());
  const todos = visiveis.flatMap((v) => v.indicadores.map((p) => ({ ...p, vendedor: v.nome, id: `${v.chave}-${p.chave}` })))
    .sort((a, b) => b.valor - a.valor || b.indicados.length - a.indicados.length);
  const lista = q ? todos.filter((p) => normal(`${p.nome} ${p.vendedor} ${p.indicados.map((c) => c.nome).join(" ")}`).includes(q)) : todos;
  const total = lista.reduce((a, p) => ({ indicados: a.indicados + p.indicados.length, vendas: a.vendas + p.vendas, valor: a.valor + p.valor }), { indicados: 0, vendas: 0, valor: 0 });

  return (
    <Card className="overflow-hidden shadow-sm">
      <div className="p-4 border-b border-[var(--color-border-subtle)] flex items-start justify-between gap-3 flex-wrap">
        <div className="min-w-0">
          <SectionTitle as="h4">{titulo}</SectionTitle>
          <p className="text-[11px] text-[var(--color-text-muted)]">Quem indicou, quem foi indicado, quem virou cliente e quais produtos foram vendidos.</p>
          <Link to="/app/crm/indicacoes" className="text-[11px] font-bold text-[var(--color-primary-blue)] hover:underline">Abrir Parcerias e Indicações</Link>
        </div>
        {todos.length > 0 && <Busca value={busca} onChange={setBusca} placeholder="Buscar quem indicou ou indicado..." />}
      </div>
      {todos.length === 0 ? (
        <p className="px-4 py-8 text-center text-xs text-[var(--color-text-faint)]">{carregando ? "Carregando..." : "Nenhuma indicação no período."}</p>
      ) : (<>
        <dl className="grid grid-cols-2 sm:grid-cols-4 m-0 border-b border-[var(--color-border-subtle)] bg-[var(--color-surface-sunken)]">
          {([["Quem indicou", lista.length], ["Indicados", total.indicados], ["Vendas", total.vendas], ["Receita", formatCurrency(total.valor)]] as const).map(([t, v]) => (
            <div key={t} className="px-4 py-2.5 min-w-0"><dt className={rotulo}>{t}</dt><dd className="m-0 text-sm font-black font-mono text-[var(--color-text-primary)] truncate">{v.toLocaleString("pt-BR")}</dd></div>
          ))}
        </dl>
        {lista.length === 0 ? <p className="px-4 py-8 text-center text-xs text-[var(--color-text-faint)]">Nada encontrado para “{busca}”.</p> : (
          <div className="pb-3">
            <Paginas itens={lista} chave={q}>
              {(pagina) => pagina.map((p) => {
                const sim = aberto === p.id;
                const produtos = sim ? produtosDe(p.indicados.map((c) => c.leadId)) : [];
                return (
                  <div key={p.id} className="border-b border-[var(--color-border-subtle)]">
                    <button type="button" aria-expanded={sim} onClick={() => setAberto(sim ? null : p.id)} className="w-full flex items-center gap-3 px-4 py-3 bg-transparent border-0 cursor-pointer text-left hover:bg-[var(--color-surface-sunken)]">
                      <span className="flex-1 min-w-0">
                        <span className="block text-xs font-bold truncate text-[var(--color-text-primary)]">{p.nome}</span>
                        <span className="block text-[11px] text-[var(--color-text-muted)]">com {p.vendedor} · {p.indicados.length} indicado{p.indicados.length === 1 ? "" : "s"} · {p.vendas} venda{p.vendas === 1 ? "" : "s"}</span>
                      </span>
                      <span className="shrink-0 text-xs font-black font-mono text-[var(--color-text-primary)]">{formatCurrency(p.valor)}</span>
                      <ChevronDown aria-hidden="true" className={`w-4 h-4 shrink-0 text-[var(--color-text-faint)] transition-transform ${sim ? "rotate-180" : ""}`} />
                    </button>
                    {sim && (
                      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 px-4 pb-4">
                        <div className="min-w-0">
                          <p className={`${rotulo} mb-1`}>Indicados</p>
                          <Paginas itens={p.indicados} chave={p.id}>
                            {(itens) => (
                              <ul className="list-none m-0 p-0 divide-y divide-[var(--color-border-subtle)]">
                                {itens.map((c) => (
                                  <li key={c.id} className="flex items-center gap-2 py-1.5 text-xs">
                                    <span className={`w-2 h-2 shrink-0 rounded-full ${COR[c.situacao]}`} aria-hidden="true" />
                                    <span className="flex-1 min-w-0 truncate font-bold">{c.nome}</span>
                                    <span className="shrink-0 text-[11px] text-[var(--color-text-muted)]">{c.situacao}</span>
                                    <span className="shrink-0 w-24 text-right font-mono">{c.valor > 0 ? formatCurrency(c.valor) : "—"}</span>
                                  </li>
                                ))}
                              </ul>
                            )}
                          </Paginas>
                        </div>
                        <div className="min-w-0">
                          <p className={`${rotulo} mb-1`}>Produtos vendidos a eles</p>
                          {produtos.length === 0 ? <p className="text-[11px] text-[var(--color-text-faint)]">Nenhum produto vendido ainda.</p> : (
                            <Paginas itens={produtos} chave={p.id}>
                              {(itens) => (
                                <ul className="list-none m-0 p-0 divide-y divide-[var(--color-border-subtle)]">
                                  {itens.map((pr) => (
                                    <li key={pr.id} className="flex items-center gap-2 py-1.5 text-xs">
                                      <span className="flex-1 min-w-0 truncate" title={pr.nome}>{pr.nome}</span>
                                      <span className="shrink-0 text-[11px] text-[var(--color-text-muted)]">× {pr.vendas}</span>
                                      <span className="shrink-0 w-24 text-right font-mono font-bold">{formatCurrency(pr.receita)}</span>
                                    </li>
                                  ))}
                                </ul>
                              )}
                            </Paginas>
                          )}
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}
            </Paginas>
          </div>
        )}
      </>)}
    </Card>
  );
}

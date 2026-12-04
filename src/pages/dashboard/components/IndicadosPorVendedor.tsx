import { useCallback, useMemo, useState } from "react";
import { ChevronRight } from "lucide-react";
import { Link } from "react-router-dom";
import { Card } from "../../../components/ui/card";
import { SectionTitle } from "../../../components/ui/section-title";
import { useLocalization } from "../../../contexts/LocalizationContext";
import { useIndicacoes } from "../../../lib/useIndicacoes";
import { quadroPorVendedor } from "../../../lib/indicacoes";
import { nomeConfere } from "../../../lib/sellerScope";
import { produtosDosIndicados } from "../../../lib/produtosPorIndicador";
import { useData } from "../../../contexts/DataContext";
import { LeadDetailsModal } from "../../../components/ui/LeadDetailsModal";
import { Busca, Paginas, normal } from "./ListaLonga";
import type { ProdutoVendido } from "../vendedoresMetrics";

const COR: Record<string, string> = { "Virou cliente": "bg-success", "Em negociação": "bg-warning", "Não fechou": "bg-danger", "Sem lead": "bg-[var(--color-text-faint)]" };

/** Dashboard › Vendedores: vendedor → indicador → clientes indicados (por data da indicação, no período da página). */
export default function IndicadosPorVendedor({ de, ate, vendedorNome }: { de: string | null; ate: string | null; vendedorNome: string | null }) {
  const { indicacoes, leads, leadPorId, carregando, sellerRestricted } = useIndicacoes();
  const { formatCurrency } = useLocalization();
  const { proposals, proposalItems, products, contracts } = useData() as any;
  const quadro = useMemo(() => quadroPorVendedor(indicacoes, leads, de, ate), [indicacoes, leads, de, ate]);
  const visiveis = vendedorNome ? quadro.filter((v) => nomeConfere(v.nome, vendedorNome)) : quadro;
  // Por vendedor + indicador: o que foi vendido aos indicados dele. Calculado só para quem for aberto.
  const produtosDe = useCallback((ids: (string | null)[]) => produtosDosIndicados({ leads, proposals, proposalItems, products, contracts, colaboradores: [], cargos: [] }, ids), [leads, proposals, proposalItems, products, contracts]);

  // Só abre o que a pessoa enxerga: o lead precisa estar na lista dela.
  const [leadAberto, setLeadAberto] = useState<string | null>(null);
  const lead = leadAberto ? leadPorId.get(leadAberto) : null;

  return (<>
    <QuadroDeIndicacoes temLead={(id) => !!id && leadPorId.has(id)} abrirLead={setLeadAberto} titulo={`Indicações${vendedorNome ? ` — ${vendedorNome}` : sellerRestricted ? "" : " por vendedor"}`}
      visiveis={visiveis} carregando={carregando} produtosDe={produtosDe} formatCurrency={formatCurrency} />
    {lead && <LeadDetailsModal isOpen onClose={() => setLeadAberto(null)} lead={lead} />}
  </>);
}

type Vendedor = ReturnType<typeof quadroPorVendedor>[number];
const rotulo = "text-[10px] font-black uppercase tracking-wider text-[var(--color-text-faint)]";

export function QuadroDeIndicacoes({ titulo, visiveis, carregando, produtosDe, formatCurrency, temLead, abrirLead }: {
  titulo: string; visiveis: Vendedor[]; carregando: boolean; produtosDe: (ids: (string | null)[]) => ProdutoVendido[]; formatCurrency: (n: number) => string;
  temLead: (id: string | null) => boolean; abrirLead: (id: string) => void;
}) {
  const [busca, setBusca] = useState("");
  const [aberto, setAberto] = useState<string | null>(null);
  const q = normal(busca.trim());
  const todos = visiveis.flatMap((v) => v.indicadores.map((p) => ({ ...p, vendedor: v.nome, id: `${v.chave}-${p.chave}` })))
    .sort((a, b) => b.valor - a.valor || b.indicados.length - a.indicados.length);
  const lista = q ? todos.filter((p) => normal(`${p.nome} ${p.vendedor} ${p.indicados.map((c) => c.nome).join(" ")}`).includes(q)) : todos;
  // O da esquerda que está escolhido; sem escolha (ou fora da busca), vale o primeiro.
  const selecionado = lista.find((p) => p.id === aberto) ?? lista[0];
  const produtos = selecionado ? produtosDe(selecionado.indicados.map((c) => c.leadId)) : [];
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
        {!selecionado ? <p className="px-4 py-8 text-center text-xs text-[var(--color-text-faint)]">Nada encontrado para “{busca}”.</p> : (
          <div className="grid grid-cols-1 md:grid-cols-12">
            <div className="md:col-span-5 min-w-0 pb-3 border-b md:border-b-0 md:border-r border-[var(--color-border-subtle)]">
              <p className={`${rotulo} px-4 pt-3 pb-2`}>Parceiro que indicou</p>
              <Paginas itens={lista} chave={q}>
                {(pagina) => pagina.map((p) => {
                  const sim = selecionado.id === p.id;
                  return (
                    <button key={p.id} type="button" aria-pressed={sim} onClick={() => setAberto(p.id)} className={`w-full flex items-center gap-3 px-4 py-3 border-0 border-t border-solid border-[var(--color-border-subtle)] cursor-pointer text-left ${sim ? "bg-[var(--color-primary-blue)]/10" : "bg-transparent hover:bg-[var(--color-surface-sunken)]"}`}>
                      <span className="flex-1 min-w-0">
                        <span className="block text-xs font-bold truncate text-[var(--color-text-primary)]">{p.nome}</span>
                        <span className="block text-[11px] text-[var(--color-text-muted)]">com {p.vendedor} · {p.indicados.length} indicado{p.indicados.length === 1 ? "" : "s"} · {p.vendas} venda{p.vendas === 1 ? "" : "s"}</span>
                      </span>
                      <span className="shrink-0 text-xs font-black font-mono text-[var(--color-text-primary)]">{formatCurrency(p.valor)}</span>
                      <ChevronRight aria-hidden="true" className={`w-4 h-4 shrink-0 ${sim ? "text-[var(--color-primary-blue)]" : "text-[var(--color-text-faint)]"}`} />
                    </button>
                  );
                })}
              </Paginas>
            </div>
            <div className="md:col-span-7 min-w-0 px-4 pt-3 pb-4 space-y-4">
              <div>
                <p className={`${rotulo} mb-1`}>Quem {selecionado.nome} indicou</p>
                <Paginas itens={selecionado.indicados} chave={selecionado.id}>
                  {(itens) => (
                    <ul className="list-none m-0 p-0 divide-y divide-[var(--color-border-subtle)]">
                      {itens.map((c) => (
                        <li key={c.id} className="flex items-center gap-2 py-2 text-xs">
                          <span className={`w-2 h-2 shrink-0 rounded-full ${COR[c.situacao]}`} aria-hidden="true" />
                          {temLead(c.leadId)
                            ? <button type="button" onClick={() => abrirLead(c.leadId!)} title="Abrir os detalhes do lead" className="flex-1 min-w-0 truncate text-left font-bold bg-transparent border-0 p-0 cursor-pointer text-[var(--color-primary-blue)] hover:underline">{c.nome}</button>
                            : <span className="flex-1 min-w-0 truncate font-bold">{c.nome}</span>}
                          <span className="shrink-0 text-[11px] text-[var(--color-text-muted)]">{c.situacao}</span>
                          <span className="shrink-0 w-24 text-right font-mono">{c.valor > 0 ? formatCurrency(c.valor) : "—"}</span>
                        </li>
                      ))}
                    </ul>
                  )}
                </Paginas>
              </div>
              <div>
                <p className={`${rotulo} mb-1`}>Produtos vendidos a eles</p>
                {produtos.length === 0 ? <p className="text-[11px] text-[var(--color-text-faint)]">Nenhum produto vendido ainda.</p> : (
                  <Paginas itens={produtos} chave={selecionado.id}>
                    {(itens) => (
                      <ul className="list-none m-0 p-0 divide-y divide-[var(--color-border-subtle)]">
                        {itens.map((pr) => (
                          <li key={pr.id} className="flex items-center gap-2 py-2 text-xs">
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
          </div>
        )}
      </>)}
    </Card>
  );
}

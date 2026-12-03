import { useMemo } from "react";
import { Link } from "react-router-dom";
import { Card } from "../../../components/ui/card";
import { SectionTitle } from "../../../components/ui/section-title";
import { useLocalization } from "../../../contexts/LocalizationContext";
import { useIndicacoes } from "../../../lib/useIndicacoes";
import { quadroPorVendedor } from "../../../lib/indicacoes";
import { nomeConfere } from "../../../lib/sellerScope";
import { produtosDosIndicados } from "../../../lib/produtosPorIndicador";
import { useData } from "../../../contexts/DataContext";

const COR: Record<string, string> = { "Virou cliente": "bg-success", "Em negociação": "bg-warning", "Não fechou": "bg-danger", "Sem lead": "bg-[var(--color-text-faint)]" };

/** Dashboard › Vendedores: vendedor → indicador → clientes indicados (por data da indicação, no período da página). */
export default function IndicadosPorVendedor({ de, ate, vendedorNome }: { de: string | null; ate: string | null; vendedorNome: string | null }) {
  const { indicacoes, leads, carregando, sellerRestricted } = useIndicacoes();
  const { formatCurrency } = useLocalization();
  const { proposals, proposalItems, products, contracts } = useData() as any;
  const quadro = useMemo(() => quadroPorVendedor(indicacoes, leads, de, ate), [indicacoes, leads, de, ate]);
  const visiveis = vendedorNome ? quadro.filter((v) => nomeConfere(v.nome, vendedorNome)) : quadro;
  const ranking = visiveis.flatMap((v) => v.indicadores.map((p) => ({ ...p, vendedor: v.nome })))
    .sort((a, b) => b.valor - a.valor || b.indicados.length - a.indicados.length);
  // Por vendedor + indicador: o que foi vendido aos indicados dele.
  const produtos = useMemo(() => new Map(quadro.flatMap((v) => v.indicadores.map((p) => [
    `${v.chave}-${p.chave}`,
    produtosDosIndicados({ leads, proposals, proposalItems, products, contracts, colaboradores: [], cargos: [] }, p.indicados.map((c) => c.leadId)),
  ] as const))), [quadro, leads, proposals, proposalItems, products, contracts]);
  const maior = Math.max(1, ...ranking.map((p) => p.indicados.length));

  return (
    <Card className="overflow-hidden shadow-sm">
      <div className="p-4 border-b border-[var(--color-border-subtle)] flex items-start justify-between gap-3 flex-wrap">
        <div>
          <SectionTitle as="h4">Indicações{vendedorNome ? ` — ${vendedorNome}` : sellerRestricted ? "" : " por vendedor"}</SectionTitle>
          <p className="text-[11px] text-[var(--color-text-muted)]">Quem indicou, quem foi indicado, quem virou cliente e quais produtos foram vendidos.</p>
        </div>
        <Link to="/app/crm/indicacoes" className="text-[11px] font-bold text-[var(--color-primary-blue)] hover:underline">Abrir Parcerias e Indicações</Link>
      </div>
      {visiveis.length === 0 ? (
        <p className="px-4 py-8 text-center text-xs text-[var(--color-text-faint)]">{carregando ? "Carregando..." : "Nenhuma indicação no período."}</p>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12">
          <div className="lg:col-span-4 p-4 border-b lg:border-b-0 lg:border-r border-[var(--color-border-subtle)]">
            <p className="text-[9px] font-black uppercase tracking-wider text-[var(--color-text-faint)] mb-3">Quem mais indica</p>
            <div className="space-y-3">
              {ranking.slice(0, 8).map((p) => (
                <div key={`${p.vendedor}-${p.chave}`}>
                  <div className="flex items-baseline justify-between gap-2">
                    <span className="text-xs font-bold truncate">{p.nome}</span>
                    <span className="text-xs font-black font-mono shrink-0">{p.indicados.length}</span>
                  </div>
                  <div className="h-1.5 bg-[var(--color-surface-sunken)] rounded-full overflow-hidden mt-1">
                    <div className="h-full rounded-full bg-[var(--color-primary-blue)]" style={{ width: `${(p.indicados.length / maior) * 100}%` }} />
                  </div>
                  <span className="text-[9px] text-[var(--color-text-faint)]">{p.vendas} venda{p.vendas === 1 ? "" : "s"} · {formatCurrency(p.valor)} · com {p.vendedor}</span>
                </div>
              ))}
            </div>
          </div>
          <div className="lg:col-span-8 divide-y divide-[var(--color-border-subtle)]">
            {visiveis.map((v) => (
              <div key={v.chave} className="px-4 py-3 space-y-2">
                <p className="text-xs font-black">{v.nome} <span className="font-medium text-[var(--color-text-muted)]">· {v.indicados} indicado(s) · {v.vendas} venda(s) · {formatCurrency(v.valor)}</span></p>
                {v.indicadores.map((p) => (
                  <div key={p.chave} className="pl-3 border-l-2 border-[var(--color-border-default)]">
                    <p className="text-[11px] font-bold">{p.nome} <span className="font-medium text-[var(--color-text-muted)]">indicou</span></p>
                    <div className="flex flex-wrap gap-1.5 mt-1">
                      {p.indicados.map((c) => (
                        <span key={c.id} className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--color-border-default)] bg-[var(--color-surface-sunken)] px-2 py-1 text-[11px]">
                          <span className={`w-1.5 h-1.5 rounded-full ${COR[c.situacao]}`} aria-hidden="true" />
                          <b>{c.nome}</b><span className="text-[var(--color-text-muted)]">{c.situacao}</span>
                          {c.valor > 0 && <span className="font-mono font-bold">{formatCurrency(c.valor)}</span>}
                        </span>
                      ))}
                    </div>
                    {!!produtos.get(`${v.chave}-${p.chave}`)?.length && (
                      <div className="flex flex-wrap items-center gap-1.5 mt-1.5">
                        <span className="text-[9px] font-black uppercase tracking-wider text-[var(--color-text-faint)]">Produtos vendidos</span>
                        {produtos.get(`${v.chave}-${p.chave}`)!.map((pr) => (
                          <span key={pr.id} className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--color-primary-blue)]/30 bg-[var(--color-primary-blue)]/5 px-2 py-1 text-[11px]">
                            <b>{pr.nome}</b><span className="text-[var(--color-text-muted)]">× {pr.vendas}</span><span className="font-mono font-bold">{formatCurrency(pr.receita)}</span>
                          </span>
                        ))}
                      </div>
                    )}
                  </div>
                ))}
              </div>
            ))}
          </div>
        </div>
      )}
    </Card>
  );
}

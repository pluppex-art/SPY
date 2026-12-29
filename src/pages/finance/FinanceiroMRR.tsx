import { useMemo, useState } from "react";
import { eixoMoeda } from "../../lib/eixoMoeda";
import { PageContainer } from "../../components/PageContainer";
import { } from "../../components/ui/card";
import { Repeat2, Users, TrendingDown, Percent, Layers, Package } from "lucide-react";
import { ResponsiveContainer, AreaChart, Area, XAxis, YAxis, Tooltip, CartesianGrid } from "recharts";
import { useData } from "../../contexts/DataContext";
import { useLocalization } from "../../contexts/LocalizationContext";
import { FilterBar, FilterSearch, FilterSelect, type KpiItem } from "../../components/ui/kpi-filter-card";
import { FinanceKpiFilter } from "./components/FinanceKpiFilter";
import { KpiDrillChips } from "./components/KpiDrillChips";
import { DrillDownPanel } from "../../components/ui/DrillDownPanel";
import { contractDrillColumns } from "../../components/ui/drillColumns";
import {
  getMRR,
  getLostMRR,
  getActiveCustomers,
  getActiveContractsCount,
  getChurnRate,
  getRevenueProjection,
} from "../../lib/revenueMetrics";

import { useMaxdataStats, MAXDATA_TODAS } from "../../lib/useMaxdataPage";
import { useAuth } from "../../contexts/AuthContext";
import { SecaoCard } from "./components/SecaoCard";
import { DateRangeFilter } from "../../components/ui/DateRangeFilter";
import { parseEntryDate } from "./lib/financeDates";
import { Exibicao } from "../../components/ui/exibicao";

export default function FinanceiroMRR() {
  const { contracts } = useData();
  const { activeTenantId } = useAuth();
  const virtual = (contracts as any[]).some((c) => String(c.id).startsWith("venda-"));
  const mxClientes = useMaxdataStats("maxdata_clientes", virtual ? MAXDATA_TODAS : "", activeTenantId);
  const { formatCurrency } = useLocalization();

  const { mrr, arr, lostMrr, clientesAtivos, contratosAtivos, churnRate, ticketMedio, ativos } = useMemo(() => {
    const mrr = getMRR(contracts);
    const clientesAtivos = getActiveCustomers(contracts);
    const isActive = (c: typeof contracts[number]) => c.status !== "Cancelado" && c.status !== "Perdido";
    return {
      mrr,
      arr: mrr * 12,
      lostMrr: getLostMRR(contracts),
      clientesAtivos,
      contratosAtivos: getActiveContractsCount(contracts),
      churnRate: getChurnRate(contracts),
      ticketMedio: clientesAtivos > 0 ? mrr / clientesAtivos : 0,
      ativos: contracts.filter(isActive).sort((a, b) => (Number(b.mrr) || 0) - (Number(a.mrr) || 0)),
    };
  }, [contracts]);

  const [busca, setBusca] = useState("");
  const [plano, setPlano] = useState("");
  // Período (mesmo seletor das outras telas) aplicado ao INÍCIO do contrato; sem período = todos os contratos ativos.
  const [inicioDe, setInicioDe] = useState<string | null>(null);
  const [inicioAte, setInicioAte] = useState<string | null>(null);
  const planos = useMemo(() => Array.from(new Set(ativos.map(c => c.plan).filter(Boolean) as string[])).sort(), [ativos]);
  const ativosFiltrados = useMemo(() => {
    const q = busca.trim().toLowerCase();
    const de = inicioDe ? new Date(`${inicioDe}T00:00:00`) : null;
    const ate = inicioAte ? new Date(`${inicioAte}T23:59:59`) : null;
    return ativos.filter(c => {
      if (de || ate) {
        const d = parseEntryDate(c.date as any);
        if (!d || (de && d < de) || (ate && d > ate)) return false;
      }
      return (!plano || c.plan === plano) && (!q || `${c.client || ""} ${c.plan || ""}`.toLowerCase().includes(q));
    });
  }, [ativos, busca, plano, inicioDe, inicioAte]);

  const kpis: KpiItem[] = [
    { label: "MRR Ativo", value: formatCurrency(mrr), icon: Repeat2, tone: "primary", hint: `Ticket médio: ${formatCurrency(ticketMedio)}` },
    { label: "ARR (12m no ritmo atual)", value: formatCurrency(arr), icon: Layers, tone: "info", hint: "Projetado a 12m no ritmo atual" },
    { label: "Clientes Ativos", value: virtual && mxClientes.stats ? (mxClientes.stats.ativos || mxClientes.stats.total) : clientesAtivos, icon: Users, tone: "success", hint: `${contratosAtivos} contrato(s) ativo(s)` },
    { label: "MRR Perdido", value: formatCurrency(lostMrr), icon: TrendingDown, tone: lostMrr > 0 ? "danger" : "neutral", hint: "Contratos cancelados" },
    { label: "Taxa de Churn", value: `${churnRate.toFixed(1)}%`, icon: Percent, tone: churnRate > 0 ? "warning" : "neutral", hint: "Churn geral" },
  ];

  const projection = useMemo(() => getRevenueProjection(contracts), [contracts]);
  const canceladosRows = useMemo(() => (contracts as any[]).filter((c) => c.status === "Cancelado"), [contracts]);
  const [drillCanceladosOpen, setDrillCanceladosOpen] = useState(false);
  const canceladoColumns = contractDrillColumns(formatCurrency, "mrr");

  return (
    <PageContainer
      title="MRR & Receita Recorrente"
      description="A receita recorrente ativa, separada de qualquer projeção. O que já foi realizado e o que é projetado nunca se misturam aqui."
      breadcrumb={[{ label: "Financeiro", path: "/app/financeiro/dashboard" }, { label: "MRR & Receita Recorrente" }]}
    >
      <div className="space-y-4 max-w-[1700px] mx-auto pb-12">
        <FinanceKpiFilter id="finMrr" kpis={kpis} activeCount={(busca.trim() ? 1 : 0) + (plano ? 1 : 0) + (inicioDe || inicioAte ? 1 : 0)} onClear={() => { setBusca(""); setPlano(""); setInicioDe(null); setInicioAte(null); }}>
          <FilterBar>
            <FilterSearch value={busca} onChange={setBusca} placeholder="Buscar cliente ou plano..." />
            <FilterSelect icon={Package} value={plano} onChange={setPlano} options={planos} allLabel="Todos os planos" title="Plano" />
            <DateRangeFilter dateFrom={inicioDe} setDateFrom={setInicioDe} dateTo={inicioAte} setDateTo={setInicioAte} emptyLabel="Início do contrato: Tudo" />
          </FilterBar>
          <KpiDrillChips items={[{ label: "MRR perdido (cancelados)", onClick: () => setDrillCanceladosOpen(true) }]} />
        </FinanceKpiFilter>

        <SecaoCard titulo="Projeção de MRR" direita={<><span className="text-[10px] font-semibold uppercase tracking-wide text-[var(--color-warning)] border border-[var(--color-warning)]/30 bg-[var(--color-warning)]/10 rounded px-2 py-0.5">
              Projetado — não é receita recebida
            </span></>}>
          {projection.insufficientData ? (
            <p className="text-xs text-[var(--color-text-faint)] mt-4">
              Dados insuficientes para projeção — é preciso pelo menos 2 meses de histórico de contratos.
            </p>
          ) : (
            <>
              <p className="text-[11px] text-[var(--color-text-muted)] mt-1 mb-4">
                Churn mensal observado nos últimos 3 meses: {(projection as Extract<typeof projection, { insufficientData: false }>).monthlyChurnRate}%
              </p>
              <div className="h-40 w-full mb-4">
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart data={(projection as Extract<typeof projection, { insufficientData: false }>).months} margin={{ top: 5, right: 10, left: -10, bottom: 0 }}>
                    <defs>
                      <linearGradient id="mrrProjectionFill" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="5%" stopColor="var(--color-primary-blue)" stopOpacity={0.35} />
                        <stop offset="95%" stopColor="var(--color-primary-blue)" stopOpacity={0} />
                      </linearGradient>
                    </defs>
                    <CartesianGrid strokeDasharray="3 3" stroke="var(--color-border-subtle)" vertical={false} />
                    <XAxis dataKey="label" stroke="var(--color-text-muted)" fontSize={11} tickLine={false} axisLine={false} />
                    <YAxis stroke="var(--color-text-muted)" fontSize={11} tickLine={false} axisLine={false} tickFormatter={eixoMoeda} />
                    <Tooltip formatter={(v: number) => formatCurrency(v)} contentStyle={{ backgroundColor: "var(--color-surface-elevated)", border: "1px solid var(--color-border-default)", borderRadius: "var(--radius-control)" }} itemStyle={{ fontSize: "11px" }} />
                    <Area type="monotone" dataKey="mrr" name="MRR Projetado" stroke="var(--color-primary-blue)" strokeWidth={2.5} fill="url(#mrrProjectionFill)" />
                  </AreaChart>
                </ResponsiveContainer>
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
                {(projection as Extract<typeof projection, { insufficientData: false }>).months.map(m => (
                  <div key={m.month} className="border border-[var(--color-border-subtle)] rounded-[var(--radius-control)] p-3 text-center">
                    <p className="text-[10px] text-[var(--color-text-faint)] mb-1">{m.label}</p>
                    <p className="text-sm font-semibold tabular-nums text-[var(--color-text-primary)]">{formatCurrency(m.mrr)}</p>
                  </div>
                ))}
              </div>
            </>
          )}
        </SecaoCard>

        <SecaoCard titulo="Contratos Ativos (Realizado)" semPadding>
          <div className="overflow-x-auto">
            <Exibicao id="finance-financeiromrr" natural="lista"><table className="w-full text-xs text-left">
              <thead className="text-[10px] uppercase font-semibold tracking-wide text-[var(--color-text-muted)] bg-[var(--color-surface-sunken)] border-b border-[var(--color-border-subtle)]">
                <tr>
                  <th className="px-6 py-3">Cliente</th>
                  <th className="px-6 py-3">Plano</th>
                  <th className="px-6 py-3">Início</th>
                  <th className="px-6 py-3 text-right">MRR</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--color-border-subtle)]">
                {ativosFiltrados.length === 0 ? (
                  <tr>
                    <td colSpan={4} className="px-6 py-10 text-center text-[var(--color-text-faint)]">Nenhum contrato ativo.</td>
                  </tr>
                ) : ativosFiltrados.map(c => (
                  <tr key={c.id} className="hover:bg-[var(--color-surface-sunken)]/50 transition-colors">
                    <td className="px-6 py-3.5 font-medium text-[var(--color-text-primary)]">{c.client}</td>
                    <td className="px-6 py-3.5 text-[var(--color-text-muted)]">{c.plan}</td>
                    <td className="px-6 py-3.5 text-[var(--color-text-muted)] font-mono">{c.date}</td>
                    <td className="px-6 py-3.5 text-right tabular-nums font-semibold text-[var(--color-text-primary)]">{formatCurrency(Number(c.mrr) || 0)}</td>
                  </tr>
                ))}
              </tbody>
            </table></Exibicao>
          </div>
        </SecaoCard>
      </div>

      <DrillDownPanel
        isOpen={drillCanceladosOpen}
        onClose={() => setDrillCanceladosOpen(false)}
        title="MRR Perdido (Cancelados)"
        subtitle={`${canceladosRows.length} contrato${canceladosRows.length === 1 ? "" : "s"} cancelado${canceladosRows.length === 1 ? "" : "s"}`}
        rows={canceladosRows}
        columns={canceladoColumns}
      />
    </PageContainer>
  );
}

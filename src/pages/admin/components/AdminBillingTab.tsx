import React, { useEffect, useMemo, useState } from "react";
import { Card } from "../../../components/ui/card";
import { DollarSign, TrendingDown, Wallet, Download, CheckCircle2, CreditCard, Sparkles, Building2, Inbox } from "lucide-react";
import {
  BarChart, Bar, XAxis, YAxis, CartesianGrid,
  Tooltip as RechartsTooltip, ResponsiveContainer
} from "recharts";
import { useLocalization } from "../../../contexts/LocalizationContext";
import { useAuth } from "../../../contexts/AuthContext";
import { supabase, PLUPPEX_TENANT_ID } from "../../../lib/supabase";
import { Button } from "../../../components/ui/button";
import { StatCard } from "../../../components/ui/stat-card";
import { saasApi, brl as brlCentavos, type Plan } from "../../../lib/saasApi";
import { toast } from "sonner";

import { HelpTip } from "../../../components/ui/help-tip";
import { Exibicao } from "../../../components/ui/exibicao";
import { PagamentosAoSpy } from "./PagamentosAoSpy";
interface AdminBillingTabProps {
  revenueData: { name: string; mrr: number }[];
  CustomTooltip: React.ComponentType<any>;
}

export function AdminBillingTab({ revenueData, CustomTooltip }: AdminBillingTabProps) {
  const { formatCurrency } = useLocalization();
  const { tenantIdMap } = useAuth();

  const tenantNames = Object.keys(tenantIdMap || {});

  // totalMrr = soma de TODOS os lançamentos (Receber/Pago) de TODOS os
  // tenants — faturamento consolidado da base de clientes, não a mensalidade
  // que essas empresas pagam ao SPY (ver comentário em AdminOverviewTab.tsx
  // sobre esse mesmo número). Nome da variável mantido (só uso interno) pra
  // não precisar renomear em cascata; o que mudou foram os RÓTULOS visíveis
  // abaixo, que antes chamavam isso de "MRR"/"ARPU"/"LTV" — jargão de
  // assinatura que não se aplica aqui (não existe coluna de mensalidade por
  // tenant no banco, só `tenants.plan`, um rótulo de texto — ver subscriptions
  // abaixo).
  // Empresas que não entram na conta: a sua própria e as parcerias que não pagam o SPY.
  const FORA_DA_CONTA = useMemo(() => new Set([PLUPPEX_TENANT_ID, "85917b01-b7c6-4ca6-95cb-6afe8393f72f"]), []);
  const [lancamentos, setLancamentos] = useState<{ tenant_id: string; value: number; date: string | null }[]>([]);
  const [planosReais, setPlanosReais] = useState<Plan[]>([]);
  const [assinaturas, setAssinaturas] = useState<{ tenant_id: string; status: string }[]>([]);
  useEffect(() => {
    if (!supabase) return;
    void supabase.from("tenant_subscriptions").select("tenant_id, status").then(({ data }) => setAssinaturas((data as any[]) || []));
    void saasApi.plans().then((p) => setPlanosReais(p.filter((x) => x.active))).catch(() => {});
  }, []);
  const lancDaConta = useMemo(() => lancamentos.filter((l) => !FORA_DA_CONTA.has(l.tenant_id)), [lancamentos, FORA_DA_CONTA]);
  const revenueLocal = useMemo(() => {
    const m: Record<string, { ord: string; name: string; mrr: number }> = {};
    lancDaConta.forEach((l) => {
      const d = new Date(l.date || ""); if (isNaN(d.getTime())) return;
      const ord = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
      if (!m[ord]) m[ord] = { ord, name: `${d.toLocaleDateString("pt-BR", { month: "short" }).replace(".", "")}/${String(d.getFullYear()).slice(2)}`, mrr: 0 };
      m[ord].mrr += Number(l.value) || 0;
    });
    return Object.values(m).sort((a, b) => a.ord.localeCompare(b.ord)).slice(-12);
  }, [lancDaConta]);
  void revenueData;
  const totalMrr = lancDaConta.reduce((t, l) => t + (Number(l.value) || 0), 0);

  // `useData().financeEntries` só enxerga o tenant ativo — usar isso aqui
  // fazia todo tenant da lista mostrar o MESMO valor (o do tenant atual),
  // já que o filtro rodava sempre sobre o mesmo array dentro do .map().
  // Esta tela é master-only, então busca direto por tenant_id — RLS
  // (has_tenant_access) já libera a conta master pra ver todos os tenants.
  const [entriesByTenant, setEntriesByTenant] = useState<Record<string, { value: number; count: number }>>({});
  useEffect(() => {
    if (!supabase) return;
    supabase
      .from("finance_entries")
      .select("tenant_id, value, date")
      .eq("type", "Receber")
      .eq("status", "Pago")
      .then(({ data, error }) => {
        if (error || !data) return;
        setLancamentos((data as any[]).filter((r) => r.tenant_id));
        const grouped: Record<string, { value: number; count: number }> = {};
        data.forEach((row: any) => {
          const key = row.tenant_id;
          if (!key || FORA_DA_CONTA.has(key)) return;
          if (!grouped[key]) grouped[key] = { value: 0, count: 0 };
          grouped[key].value += Number(row.value) || 0;
          grouped[key].count += 1;
        });
        setEntriesByTenant(grouped);
      });
  }, [FORA_DA_CONTA]);

  // Empresas com faturamento real registrado no período — base honesta pro
  // "Faturamento Médio por Empresa" abaixo (achado real 2026-09-27: a versão
  // anterior dividia o total por número de MESES com dado, não por empresa —
  // "ARPU" não fazia sentido nenhum com esse denominador).
  const tenantsComFaturamento = Object.keys(entriesByTenant).length;
  const faturamentoMedioPorEmpresa = tenantsComFaturamento > 0 ? totalMrr / tenantsComFaturamento : 0;

  // `tenants.plan`/`tenants.status` — únicos campos reais de plano/situação
  // no banco (não existe tabela de assinatura com valor monetário). Busca
  // direta (master-only, mesmo padrão do fetch de finance_entries acima).
  const [tenantMeta, setTenantMeta] = useState<Record<string, { plan: string | null; status: string | null; niche: string | null }>>({});
  useEffect(() => {
    if (!supabase) return;
    supabase
      .from("tenants")
      .select("id, plan, status, niche")
      .then(({ data, error }) => {
        if (error || !data) return;
        const grouped: Record<string, { plan: string | null; status: string | null; niche: string | null }> = {};
        data.forEach((row: any) => { if (row.id) grouped[row.id] = { plan: row.plan, status: row.status, niche: row.niche }; });
        setTenantMeta(grouped);
      });
  }, []);

  const formatPlanLabel = (plan: string | null | undefined) =>
    plan ? plan.charAt(0).toUpperCase() + plan.slice(1) : "Sem plano definido";

  // Real subscriptions derived from active tenants in the database — achado
  // real 2026-09-27: esta tabela mostrava plano ("Enterprise"/"Professional"),
  // valor (média de faturamento do tenant, ou R$997 fixo quando não havia
  // dado) e forma de pagamento ("Faturamento Direto") TODOS fabricados —
  // nenhum desses 3 campos existe de verdade no banco pra "quanto/como esta
  // empresa paga o SPY". Agora mostra só o que é real: `tenants.plan` (rótulo
  // textual), `tenants.status` (Active/Inactive) e o faturamento que ESSE
  // tenant registrou nos próprios lançamentos (não é o que ele paga ao SPY,
  // é o que os CLIENTES DELE pagaram — deixado explícito no cabeçalho da
  // coluna). Sem inventar plano/valor/forma de pagamento onde não há dado.
  const subscriptions = useMemo(() => {
    return tenantNames.map((name, index) => {
      const tenantId = tenantIdMap[name];
      const isMaster = tenantId === PLUPPEX_TENANT_ID;
      const agg = tenantId ? entriesByTenant[tenantId] : undefined;
      const meta = tenantId ? tenantMeta[tenantId] : undefined;

      return {
        id: `tenant-sub-${index + 1}`,
        tenantName: name,
        niche: meta?.niche || "—",
        plan: formatPlanLabel(meta?.plan),
        faturamentoPeriodo: agg?.value ?? null,
        status: meta?.status ?? null,
        isMaster,
      };
    });
  }, [tenantNames, tenantIdMap, entriesByTenant, tenantMeta]);

  // Export to CSV Functionality
  const handleExportCSV = () => {
    if (subscriptions.length === 0) {
      toast.info("Nenhuma assinatura cadastrada para exportação.");
      return;
    }

    try {
      const headers = ["ID", "Empresa", "Nicho", "Plano", "Status", "Faturamento no Período (dos clientes do tenant)"];
      const rows = subscriptions.map(s => [
        s.id,
        `"${s.tenantName}"`,
        `"${s.niche}"`,
        `"${s.plan}"`,
        `"${s.status ?? "—"}"`,
        s.faturamentoPeriodo ?? 0,
      ]);

      const csvContent = "data:text/csv;charset=utf-8," + [headers.join(","), ...rows.map(e => e.join(","))].join("\n");
      const encodedUri = encodeURI(csvContent);
      const link = document.createElement("a");
      link.setAttribute("href", encodedUri);
      link.setAttribute("download", `faturamento_saas_${new Date().toISOString().slice(0, 10)}.csv`);
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);

      toast.success("Relatório de Faturamento exportado com sucesso!");
    } catch {
      toast.error("Não foi possível gerar a exportação CSV.");
    }
  };

  return (
    <div className="space-y-6">
      {/* O que é esta tela: o que as empresas faturaram dos PRÓPRIOS clientes, não o que pagam ao SPY (isso está em Recebimentos). */}
      <PagamentosAoSpy />
      <p className="text-xs text-[var(--color-text-muted)] rounded-xl border border-[var(--color-border-default)] bg-[var(--color-surface-sunken)] px-4 py-3">
        Aqui está o <b>faturamento das empresas com os clientes delas</b> (lançamentos Receber já pagos). Não é o que elas pagam ao SPY: isso está no quadro acima e em <b>Recebimentos e assinaturas</b>. A sua empresa e o Negócio Fora da Curva (parceria) ficam de fora da conta.
      </p>
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        <StatCard icon={DollarSign} color="#10b981" label="Faturamento das empresas" value={formatCurrency(totalMrr)} sub={`${tenantsComFaturamento} empresa(s) com registro`} hint="Soma dos lançamentos Receber já pagos das empresas clientes, sem a sua empresa e sem o Negócio Fora da Curva." />
        <StatCard icon={Wallet} color="#3b82f6" label="Média por empresa" value={faturamentoMedioPorEmpresa > 0 ? formatCurrency(faturamentoMedioPorEmpresa) : "—"} sub="faturamento ÷ empresas" hint="Faturamento total dividido pelas empresas que têm lançamento pago." />
        <StatCard icon={Sparkles} color="#6366f1" label="Com assinatura ativa" value={assinaturas.filter((a) => a.status === "active" && !FORA_DA_CONTA.has(a.tenant_id)).length} sub={`de ${assinaturas.filter((a) => !FORA_DA_CONTA.has(a.tenant_id)).length} assinaturas`} hint="Assinaturas ativas, sem contar a sua empresa e o Negócio Fora da Curva." />
        <StatCard icon={TrendingDown} color={assinaturas.some((a) => a.status === "canceled") ? "#ef4444" : "#10b981"} label="Canceladas" value={assinaturas.filter((a) => a.status === "canceled" && !FORA_DA_CONTA.has(a.tenant_id)).length} sub="assinaturas canceladas" hint="Quantas assinaturas estão com a situação Cancelada." />
      </div>

      {/* Revenue Graph & SaaS Plan Cards */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Graph Card */}
        <Card className="lg:col-span-2 p-5 bg-[var(--color-surface-elevated)] border border-[var(--color-border-default)] shadow-xs flex flex-col justify-between">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h3 className="text-sm font-bold text-[var(--color-text-primary)]">
                Faturamento das empresas por mês
               <HelpTip label="Sobre Faturamento das empresas por mês">Mostra, mês a mês, quanto as empresas da plataforma receberam dos próprios clientes (lançamentos financeiros já pagos, somados). Atenção: não é a mensalidade que as empresas pagam ao SPY.</HelpTip></h3>
            </div>
            {totalMrr > 0 && (
              <span className="text-xs font-mono font-bold text-emerald-500">
                Total: {formatCurrency(totalMrr)}
              </span>
            )}
          </div>

          {revenueLocal.length === 0 ? (
            <div className="h-[260px] w-full flex flex-col items-center justify-center gap-3 text-center p-8">
              <DollarSign className="w-8 h-8 text-[var(--color-text-faint)]" />
              <span className="text-sm font-bold text-[var(--color-text-muted)]">Sem dados de faturamento para projeção</span>
              <p className="text-xs text-[var(--color-text-faint)]">
                Lançamentos do tipo Receber com status Pago aparecerão aqui no gráfico.
              </p>
            </div>
          ) : (
            <div className="h-[260px] w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={revenueLocal} margin={{ top: 10, right: 10, left: -10, bottom: 0 }}>
                  <CartesianGrid vertical={false} stroke="var(--color-border-default)" strokeDasharray="3 3" />
                  <XAxis dataKey="name" axisLine={false} tickLine={false} tick={{ fill: "var(--color-text-muted)", fontSize: 12, fontWeight: 600 }} dy={10} />
                  <YAxis axisLine={false} tickLine={false} tick={{ fill: "var(--color-text-muted)", fontSize: 12 }} tickFormatter={(v) => `R$${(v / 1000).toFixed(0)}k`} />
                  <RechartsTooltip content={<CustomTooltip />} cursor={{ fill: "var(--color-surface-sunken)" }} />
                  <Bar dataKey="mrr" fill="#3b82f6" radius={[6, 6, 0, 0]} maxBarSize={48} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </Card>

        {/* Plan Tiers Breakdown */}
        <Card className="p-5 bg-[var(--color-surface-elevated)] border border-[var(--color-border-default)] shadow-xs space-y-4">
          <div>
            <h4 className="text-sm font-bold text-[var(--color-text-primary)]">
              Planos à venda
             <HelpTip label="Sobre Planos à venda">A tabela de planos que o SPY vende, cada um com seu preço e o que está incluído. É a referência usada ao criar uma empresa nova e no checkout.</HelpTip></h4>
          </div>

          <div className="space-y-3">
            {planosReais.length === 0 && <p className="text-xs text-[var(--color-text-muted)]">Nenhum plano ativo cadastrado.</p>}
            {planosReais.map((p) => (
              <div key={p.id} className="p-3 rounded-xl bg-[var(--color-surface-sunken)] border border-[var(--color-border-default)] flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <span className="font-black text-xs text-[var(--color-text-primary)] block truncate">{p.name}</span>
                  {p.tagline && <span className="text-[10px] text-[var(--color-text-muted)] block mt-0.5 truncate">{p.tagline}</span>}
                </div>
                <div className="text-right shrink-0">
                  <span className="font-black text-xs text-[var(--color-text-primary)] block">{brlCentavos(p.price_cents)}</span>
                  <span className="text-[9px] text-[var(--color-text-muted)]">{p.billing_interval === "yearly" ? "/ano" : "/mês"}</span>
                </div>
              </div>
            ))}
          </div>
        </Card>
      </div>

      {/* Subscriptions Table Card */}
      <Card className="bg-[var(--color-surface-elevated)] border border-[var(--color-border-default)] rounded-3xl overflow-hidden shadow-xs">
        <div className="p-5 border-b border-[var(--color-border-default)] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <div className="flex items-center gap-2">
              <CreditCard className="w-4 h-4 text-[var(--color-primary-blue)]" />
              <h3 className="text-sm font-bold text-[var(--color-text-primary)]">
                Assinaturas das Empresas
              </h3>
            </div>
            <p className="text-xs text-[var(--color-text-muted)] mt-0.5">
              Relação de empresas cadastradas e status de faturamento.
            </p>
          </div>

          <div className="flex items-center gap-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={handleExportCSV}
              disabled={subscriptions.length === 0}
              className="text-xs font-bold"
            >
              <Download className="w-3.5 h-3.5 mr-1.5" /> Exportar CSV
            </Button>
          </div>
        </div>

        {subscriptions.length === 0 ? (
          <div className="p-12 text-center flex flex-col items-center justify-center gap-3">
            <Inbox className="w-10 h-10 text-[var(--color-text-faint)]" />
            <span className="text-sm font-bold text-[var(--color-text-muted)]">Nenhuma empresa ativa para faturamento</span>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <Exibicao id="admin-adminbillingtab" natural="lista"><table className="w-full text-left text-xs">
              <thead className="bg-[var(--color-surface-sunken)] border-b border-[var(--color-border-default)] text-[10px] font-black uppercase tracking-wider text-[var(--color-text-muted)]">
                <tr>
                  <th className="py-3 px-4">Empresa / Tenant</th>
                  <th className="py-3 px-4">Nicho</th>
                  <th className="py-3 px-4">Plano</th>
                  <th className="py-3 px-4">Faturamento no Período</th>
                  <th className="py-3 px-4">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--color-border-subtle)]">
                {subscriptions.map(sub => (
                  <tr key={sub.id} className="hover:bg-[var(--color-surface-sunken)]/50 transition-colors">
                    <td className="py-3.5 px-4 font-bold text-[var(--color-text-primary)]">
                      <div className="flex items-center gap-2.5">
                        <div className="w-7 h-7 rounded-lg bg-[var(--color-primary-blue)]/10 border border-[var(--color-primary-blue)]/20 flex items-center justify-center text-[var(--color-primary-blue)] font-bold">
                          <Building2 className="w-3.5 h-3.5" />
                        </div>
                        <span>{sub.tenantName}</span>
                      </div>
                    </td>
                    <td className="py-3.5 px-4 text-[var(--color-text-muted)] font-medium">
                      {sub.niche}
                    </td>
                    <td className="py-3.5 px-4 font-bold text-[var(--color-text-primary)]">
                      {sub.plan}
                    </td>
                    <td className="py-3.5 px-4 font-mono font-bold text-emerald-500">
                      {sub.faturamentoPeriodo !== null ? formatCurrency(sub.faturamentoPeriodo) : "Sem faturamento no período"}
                    </td>
                    <td className="py-3.5 px-4">
                      {sub.status === "Active" ? (
                        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[9px] font-black uppercase tracking-wider bg-emerald-500/10 border border-emerald-500/20 text-emerald-400">
                          <CheckCircle2 className="w-2.5 h-2.5" /> Ativo
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[9px] font-black uppercase tracking-wider bg-[var(--color-surface-sunken)] border border-[var(--color-border-default)] text-[var(--color-text-muted)]">
                          {sub.status || "—"}
                        </span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table></Exibicao>
          </div>
        )}
      </Card>
    </div>
  );
}

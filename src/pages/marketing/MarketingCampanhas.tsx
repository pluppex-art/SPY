import { ehGastoMarketing } from "../../lib/gastoMarketing";
import { parseCurrencyBR } from "../../lib/utils";
import { useState, useMemo, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { PageContainer } from "../../components/PageContainer";
import { Card } from "../../components/ui/card";
import { Button } from "../../components/ui/button";
import { Users, DollarSign, Target, TrendingUp, Facebook, Globe, Plus, Settings, BarChart3 } from "lucide-react";
import { StatCard } from "../../components/ui/stat-card";
import { useData } from "../../contexts/DataContext";
import { useAuth } from "../../contexts/AuthContext";
import { useLocalization } from "../../contexts/LocalizationContext";
import { useGastoMeta } from "../../lib/useGastoMeta";
import { canalDoLead } from "../../lib/canalAquisicao";

import { HelpTip } from "../../components/ui/help-tip";
import { CampanhasLista } from "./CampanhasLista";
const WEEKDAYS = ["Dom", "Seg", "Ter", "Qua", "Qui", "Sex", "Sáb"];

export default function MarketingCampanhas() {
  const navigate = useNavigate();
  const { leads, financeEntries, appSettings } = useData();
  const { activeTenantId } = useAuth();
  const { formatCurrency } = useLocalization();

  // Status das integrações vem do Supabase (app_settings, via DataContext),
  // gravado pela Central de Integrações.
  const metaConfig = appSettings?.integracoes_meta_ads ?? { connected: false, pixelId: "" };
  const googleConfig = appSettings?.integracoes_google_ads ?? { connected: false, measurementId: "" };

  // Os quatro números do topo seguem o MESMO período da lista de campanhas logo abaixo (últimos N dias), para não divergirem.
  const [dias, setDias] = useState(30);
  const { de, ate } = useMemo(() => {
    const iso = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
    const fim = new Date();
    return { de: iso(new Date(fim.getFullYear(), fim.getMonth(), fim.getDate() - (dias - 1))), ate: iso(fim) };
  }, [dias]);
  const gastoMeta = useGastoMeta(de, ate);
  const doPeriodo = useMemo(() => leads.filter((l: any) => {
    if (l.customFields?.copia_de) return false; // cópia visual de card não é lead a mais
    const d = String(l.date || l.createdAt || "").slice(0, 10);
    return d >= de && d <= ate;
  }), [leads, de, ate]);
  const metaLeads = doPeriodo.filter((l: any) => canalDoLead(l) === "Meta");
  const totalLeads = doPeriodo.length;
  const closedLeads = doPeriodo.filter((l) => l.status === "Fechado").length;
  const totalRevenue = doPeriodo.filter((l) => l.status === "Fechado").reduce((t, l) => t + parseCurrencyBR(l.value), 0);
  const gastoLancado = useMemo(() => financeEntries.filter((f) => f.type === "Pagar" && f.status === "Pago" && ehGastoMarketing(f.category) && String(f.date || "").slice(0, 10) >= de && String(f.date || "").slice(0, 10) <= ate).reduce((t, f) => t + f.value, 0), [financeEntries, de, ate]);
  const usaMeta = gastoMeta.configurado && !gastoMeta.erro;
  const totalSpent = usaMeta ? gastoMeta.gasto : gastoLancado;
  // Custo por lead: o gasto do Meta só se divide pelos leads do Meta; o gasto lançado no Financeiro, por todos.
  const baseCpl = usaMeta ? metaLeads.length : totalLeads;
  const cpa = baseCpl > 0 && totalSpent > 0 ? totalSpent / baseCpl : 0;
  const roi = totalSpent > 0 ? totalRevenue / totalSpent : 0;

  return (
    <PageContainer
      title="Campanhas de Mkt"
      subtitle="Os anúncios que estão rodando no Meta Ads e no Google Ads: quanto gastaram, resultados e conexões ativas. Para planejar campanhas futuras, use Tráfego Pago."
      actions={
        <div className="flex flex-wrap gap-2">
          <Button onClick={() => navigate("/app/marketing/dados-campanhas")} variant="outline" className="gap-2 text-xs font-bold">
            <BarChart3 className="w-3.5 h-3.5" /> Ver dados dos leads
          </Button>
          <Button
            onClick={() => navigate("/app/configuracoes/integracoes/apps")}
            variant="outline"
            className="gap-2 text-xs font-bold"
          >
            <Settings className="w-3.5 h-3.5" /> Central de Integrações
          </Button>
        </div>
      }
    >
      {/* Conexões: faixa curta, só para saber se cada canal está ligado */}
      <div className="flex flex-wrap items-center gap-2 mb-5">
        {([
          { nome: "Meta Ads", Icone: Facebook, ok: !!metaConfig.connected, detalhe: metaConfig.connected ? `Pixel ${metaConfig.pixelId || "ativo"}` : "não conectado", cor: "text-blue-500 bg-blue-600/10 border-blue-500/20" },
          { nome: "Google Ads", Icone: Globe, ok: !!googleConfig.connected, detalhe: googleConfig.connected ? `Tag ${googleConfig.measurementId || "ativa"}` : "não conectado", cor: "text-emerald-500 bg-emerald-500/10 border-emerald-500/20" },
        ]).map((c) => (
          <button key={c.nome} type="button" onClick={() => navigate("/app/configuracoes/integracoes/apps")} className="flex items-center gap-2.5 pl-2 pr-3 py-1.5 rounded-full border border-[var(--color-border-default)] bg-[var(--color-surface)] hover:border-[var(--color-primary-blue)]/50 transition-colors cursor-pointer text-left">
            <span className={`w-7 h-7 rounded-full flex items-center justify-center border ${c.ok ? c.cor : "bg-[var(--color-surface-sunken)] text-[var(--color-text-muted)] border-[var(--color-border-default)]"}`}><c.Icone className="w-3.5 h-3.5" /></span>
            <span className="leading-tight"><span className="block text-xs font-bold text-[var(--color-text-primary)]">{c.nome}</span><span className="block text-[10px] text-[var(--color-text-muted)]">{c.detalhe}</span></span>
            <span className={`w-2 h-2 rounded-full ${c.ok ? "bg-emerald-500" : "bg-[var(--color-text-faint)]"}`} aria-label={c.ok ? "Conectado" : "Desconectado"} />
          </button>
        ))}
        <button type="button" onClick={() => navigate("/app/configuracoes/integracoes/apps")} className="flex items-center gap-1.5 px-3 py-2 rounded-full border border-dashed border-[var(--color-border-default)] text-xs font-bold text-[var(--color-text-muted)] hover:text-[var(--color-text-primary)] hover:border-[var(--color-primary-blue)]/50 transition-colors cursor-pointer">
          <Plus className="w-3.5 h-3.5" /> Nova integração
          <HelpTip label="Sobre Nova Integração de Tráfego">Conecte outras fontes de tráfego pago, como TikTok Ads, LinkedIn, Taboola ou webhooks, para trazer os resultados para dentro do SPY.</HelpTip>
        </button>
      </div>

      {/* Resumo: à esquerda a resposta principal (o anúncio deu retorno?); à direita os números que explicam. Período = o mesmo da lista abaixo. */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-3 sm:gap-4 mb-8">
        <Card className="p-5 sm:p-6 flex flex-col justify-between">
          <div>
            <p className="text-[10px] font-black uppercase tracking-wider text-[var(--color-text-faint)]">Retorno dos anúncios · {dias} dias</p>
            <p className="mt-2 text-4xl font-black text-[var(--color-text-primary)] tabular-nums">{totalSpent > 0 ? <>{roi.toFixed(1).replace(".", ",")}<span className="text-xl text-[var(--color-text-muted)]">x</span></> : "—"}</p>
            <p className="mt-1 text-xs text-[var(--color-text-muted)]">{totalSpent > 0 ? (roi >= 1 ? `Cada R$ 1 investido voltou R$ ${roi.toFixed(2).replace(".", ",")}.` : "Ainda não voltou o que foi investido.") : usaMeta ? "Sem gasto no Meta neste período." : "Conecte o Meta Ads ou lance os gastos para calcular o retorno."}</p>
          </div>
          <dl className="mt-5 space-y-2 text-sm">
            <div className="flex items-center justify-between"><dt className="text-[var(--color-text-muted)]">Investido</dt><dd className="font-bold tabular-nums text-rose-500">{formatCurrency(totalSpent)}</dd></div>
            <div className="flex items-center justify-between"><dt className="text-[var(--color-text-muted)]">Receita</dt><dd className="font-bold tabular-nums text-emerald-500">{formatCurrency(totalRevenue)}</dd></div>
            <div className="flex items-center justify-between border-t border-[var(--color-border-subtle,var(--color-border-default))] pt-2"><dt className="font-bold text-[var(--color-text-primary)]">Resultado</dt><dd className={`font-black tabular-nums ${totalRevenue - totalSpent >= 0 ? "text-emerald-500" : "text-rose-500"}`}>{formatCurrency(totalRevenue - totalSpent)}</dd></div>
          </dl>
          <p className="mt-3 text-[10px] text-[var(--color-text-faint)]">Investimento: {usaMeta ? "gasto real do Meta Ads" : "lançado no Financeiro"}.</p>
        </Card>
        <div className="lg:col-span-2 grid grid-cols-2 gap-3 sm:gap-4">
          <StatCard icon={Users} color="#3b82f6" label="Leads" value={totalLeads} sub={`${metaLeads.length} vieram do Meta`} caption={`Últimos ${dias} dias`} hint="Leads novos do período, de todos os canais. A cópia visual de um card em outro funil não conta." />
          <StatCard icon={Target} color="#f59e0b" label="Custo por lead" value={cpa > 0 ? formatCurrency(cpa) : "—"} sub={cpa > 0 ? (usaMeta ? `Meta ÷ ${metaLeads.length} lead(s) do Meta` : `÷ ${totalLeads} lead(s)`) : "sem gasto no período"} caption={`Últimos ${dias} dias`} hint="Gasto do período dividido pelos leads. Com o Meta conectado, o gasto do Meta é dividido só pelos leads que vieram do Meta." />
          <StatCard icon={TrendingUp} color="#10b981" label="Vendas" value={closedLeads} sub={totalLeads > 0 ? `${((closedLeads / totalLeads) * 100).toLocaleString("pt-BR", { maximumFractionDigits: 1 })}% dos leads` : "sem leads"} caption={`Últimos ${dias} dias`} hint="Leads do período com status Fechado, e a parte que eles representam dos leads." />
          <StatCard icon={DollarSign} color="#6366f1" label="Custo por venda" value={totalSpent > 0 && closedLeads > 0 ? formatCurrency(totalSpent / closedLeads) : "—"} sub={closedLeads > 0 ? `ticket médio ${formatCurrency(totalRevenue / closedLeads)}` : "sem vendas ainda"} caption={`Últimos ${dias} dias`} hint="Investimento dividido pelas vendas fechadas no período." />
        </div>
      </div>

      {/* Campanhas do Meta Ads: abre já buscando; o servidor guarda a resposta por 10 minutos */}
      <div className="mb-8"><CampanhasLista dias={dias} onDias={setDias} /></div>

    </PageContainer>
  );
}

import { ehGastoMarketing } from "../../lib/gastoMarketing";
import { parseCurrencyBR } from "../../lib/utils";
import { useState, useMemo, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { PageContainer } from "../../components/PageContainer";
import { Card } from "../../components/ui/card";
import { Badge } from "../../components/ui/badge";
import { Button } from "../../components/ui/button";
import { Users, DollarSign, Target, ArrowUpRight, Facebook, Globe, Plus, Settings, BarChart3 } from "lucide-react";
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
      {/* Channels Status Cards */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-5 mb-8">
        {/* Meta Ads Card */}
        <Card
          className={`p-5 flex flex-col justify-between transition-all duration-200 ${
            metaConfig.connected
              ? "border-[var(--color-primary-blue)]/40 shadow-sm"
              : "opacity-90"
          }`}
        >
          <div>
            <div className="flex items-center justify-between mb-3.5">
              <div
                className={`w-10 h-10 rounded-xl flex items-center justify-center border ${
                  metaConfig.connected
                    ? "bg-blue-600/10 text-blue-500 border-blue-500/20"
                    : "bg-[var(--color-surface-sunken)] text-[var(--color-text-muted)] border-[var(--color-border-default)]"
                }`}
              >
                <Facebook className="w-5 h-5" />
              </div>
              <Badge
                variant={metaConfig.connected ? "success" : "neutral"}
                dot
                dotPulse={metaConfig.connected}
              >
                {metaConfig.connected ? "Pixel Ativo" : "Desconectado"}
              </Badge>
            </div>
            <h4 className="font-bold text-[var(--color-text-primary)] text-base mb-1">
              Meta Ads (Facebook & Instagram)
            </h4>
            <p className="text-xs text-[var(--color-text-muted)] leading-relaxed">
              {metaConfig.connected
                ? `Pixel ${metaConfig.pixelId || "Ativo"} e CAPI sincronizados`
                : "Conecte sua conta para rastrear visitantes e conversões"}
            </p>
          </div>
          <div className="mt-4 pt-3.5 border-t border-[var(--color-border-subtle)] flex justify-between items-center">
            <span className="text-[11px] font-mono text-[var(--color-text-faint)]">
              {metaConfig.connected ? "Rastreamento OK" : "Aguardando conexão"}
            </span>
            <Button
              onClick={() => navigate("/app/configuracoes/integracoes/apps")}
              variant="outline"
              size="sm"
              className="text-xs font-bold h-7"
            >
              Configurar
            </Button>
          </div>
        </Card>

        {/* Google Ads Card */}
        <Card
          className={`p-5 flex flex-col justify-between transition-all duration-200 ${
            googleConfig.connected
              ? "border-emerald-500/40 shadow-sm"
              : "opacity-90"
          }`}
        >
          <div>
            <div className="flex items-center justify-between mb-3.5">
              <div
                className={`w-10 h-10 rounded-xl flex items-center justify-center border ${
                  googleConfig.connected
                    ? "bg-emerald-500/10 text-emerald-500 border-emerald-500/20"
                    : "bg-[var(--color-surface-sunken)] text-[var(--color-text-muted)] border-[var(--color-border-default)]"
                }`}
              >
                <Globe className="w-5 h-5" />
              </div>
              <Badge
                variant={googleConfig.connected ? "success" : "neutral"}
                dot
                dotPulse={googleConfig.connected}
              >
                {googleConfig.connected ? "Tag Ativa" : "Desconectado"}
              </Badge>
            </div>
            <h4 className="font-bold text-[var(--color-text-primary)] text-base mb-1">
              Google Ads & Analytics
            </h4>
            <p className="text-xs text-[var(--color-text-muted)] leading-relaxed">
              {googleConfig.connected
                ? `Tag ${googleConfig.measurementId || "G-Tag"} conectada`
                : "Acompanhe palavras-chave, conversões e Enhanced Tags"}
            </p>
          </div>
          <div className="mt-4 pt-3.5 border-t border-[var(--color-border-subtle)] flex justify-between items-center">
            <span className="text-[11px] font-mono text-[var(--color-text-faint)]">
              {googleConfig.connected ? "Tag OK" : "Aguardando conexão"}
            </span>
            <Button
              onClick={() => navigate("/app/configuracoes/integracoes/apps")}
              variant="outline"
              size="sm"
              className="text-xs font-bold h-7"
            >
              Configurar
            </Button>
          </div>
        </Card>

        {/* Nova Conexão Card */}
        <Card
          onClick={() => navigate("/app/configuracoes/integracoes/apps")}
          className="p-5 border-dashed border-[var(--color-border-default)] flex flex-col justify-center items-center text-center cursor-pointer hover:border-[var(--color-primary-blue)]/50 hover:bg-[var(--color-surface-sunken)]/40 transition-all"
        >
          <div className="w-10 h-10 rounded-full bg-[var(--color-surface-sunken)] border border-[var(--color-border-default)] flex items-center justify-center mb-2 text-[var(--color-text-muted)]">
            <Plus className="w-5 h-5" />
          </div>
          <h4 className="font-bold text-[var(--color-text-primary)] text-sm mb-0.5">
            Nova Integração de Tráfego
           <HelpTip label="Sobre Nova Integração de Tráfego">Conecte outras fontes de tráfego pago, como TikTok Ads, LinkedIn, Taboola ou webhooks, para trazer os resultados para dentro do SPY.</HelpTip></h4>
        </Card>
      </div>

      {/* Real KPI cards */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mb-8">
        {[
          {
            label: "Total Investido",
            value: formatCurrency(totalSpent),
            icon: DollarSign,
            color: "text-rose-500",
            sub: usaMeta ? `Meta Ads · últimos ${dias} dias` : `Lançado no Financeiro · últimos ${dias} dias`,
          },
          {
            label: "Receita Gerada",
            value: formatCurrency(totalRevenue),
            icon: ArrowUpRight,
            color: "text-emerald-500",
            sub: `Negócios fechados · últimos ${dias} dias`,
          },
          {
            label: "Custo por lead",
            value: cpa > 0 ? formatCurrency(cpa) : "—",
            icon: Target,
            color: "text-amber-500",
            sub: usaMeta ? `Gasto do Meta ÷ ${metaLeads.length} lead(s) do Meta` : `Custo por lead · últimos ${dias} dias`,
          },
          {
            label: "Leads Gerados",
            value: totalLeads.toString(),
            icon: Users,
            color: "text-[var(--color-primary-blue)]",
            sub: `${closedLeads} negócios ganhos · últimos ${dias} dias`,
          },
        ].map((kpi, i) => (
          <Card key={i} className="p-3.5 sm:p-5 hover:border-[var(--color-border-default)]/80 transition-all">
            <div className="flex items-center justify-between mb-2">
              <kpi.icon className={`w-5 h-5 ${kpi.color}`} />
              <span className="text-[10px] font-bold text-[var(--color-text-faint)] uppercase tracking-wider">
                {kpi.label}
              </span>
            </div>
            <div className="text-lg sm:text-2xl font-display font-black text-[var(--color-text-primary)] mb-1 italic">
              {kpi.value}
            </div>
            <div className="text-[10px] text-[var(--color-text-muted)] truncate">
              {kpi.sub}
            </div>
          </Card>
        ))}
      </div>

      {/* Campanhas do Meta Ads: abre já buscando; o servidor guarda a resposta por 10 minutos */}
      <div className="mb-8"><CampanhasLista dias={dias} onDias={setDias} /></div>

    </PageContainer>
  );
}

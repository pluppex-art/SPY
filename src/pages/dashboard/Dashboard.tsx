import { useRef } from "react";
import { PageContainer } from "../../components/PageContainer";
import { DateRangeFilter } from "../../components/ui/DateRangeFilter";

import { useDashboard } from "./useDashboard";
import { DashboardGoalAlerts } from "./components/DashboardGoalAlerts";
import { DashboardActionsTabs, ABAS_DO_DASHBOARD } from "./components/DashboardActionsTabs";
import { DashboardTabContent } from "./components/DashboardTabContent";
import { DashboardStatsSection } from "./components/DashboardStatsSection";
import { BotaoRelatorio } from "../../components/relatorio/BotaoRelatorio";
import { BotaoPdfDoDashboard } from "./components/BotaoPdfDoDashboard";

export default function Dashboard() {
  const {
    leads,
    activeLeadsCount,
    activeTab,
    setActiveTab,
    goalAlerts,
    totalRevenue,
    faturamentoContratado,
    conversionRate,
    squads,
    contracts,
    user,
    performanceData,
    salesRanking,
    funnelData,
    recentActivities,
    churnRate,
    hasContractsData,
    dateFrom,
    setDateFrom,
    dateTo,
    setDateTo,
    serverSummary,
    vendasGanhas,
  } = useDashboard();
  const areaDoPdf = useRef<HTMLDivElement>(null);
  const aba = ABAS_DO_DASHBOARD.find((a) => a.id === activeTab) ?? ABAS_DO_DASHBOARD[0];

  return (

    <PageContainer
      title="Inteligência SPY"
      description="O painel estratégico da empresa, para decidir com base em dados."
      actions={
        <div className="flex flex-wrap items-center gap-2">
          <BotaoRelatorio periodo={{ de: dateFrom, ate: dateTo }} />
          <BotaoPdfDoDashboard alvo={areaDoPdf} aba={{ id: aba.id, nome: aba.label }} empresa={user?.tenantName} de={dateFrom} ate={dateTo} />
          <DashboardActionsTabs activeTab={activeTab as any} onTabChange={setActiveTab as any} />
        </div>
      }
    >
      <div ref={areaDoPdf} className="space-y-4 md:space-y-6 max-w-[1600px] mx-auto pb-10">

        {/* Filtro de período — afeta cartões, gráfico de Fluxo de Performance,
            Snapshot Financeiro e todo o resto da tela (mesmo intervalo em
            todo componente, ver useDashboard.ts/StrategicalView.tsx). */}
        <div data-fora-do-pdf className="w-full sm:w-fit flex flex-wrap items-center gap-2">
          <DateRangeFilter
            dateFrom={dateFrom}
            setDateFrom={setDateFrom}
            dateTo={dateTo}
            setDateTo={setDateTo}
          />
        </div>

        {/* Goal Alerts Banner */}
        <DashboardGoalAlerts goalAlerts={goalAlerts} />


        {/* Quick Stats Grid */}
        <DashboardStatsSection
          tenantNiche={user?.tenantNiche}
          totalRevenue={totalRevenue}
          faturamentoContratado={faturamentoContratado}
          leadsLength={activeLeadsCount}
          conversionRate={conversionRate}
          churnRate={churnRate}
          hasContractsData={hasContractsData}
          dateFrom={dateFrom}
          dateTo={dateTo}
          performanceData={performanceData}
          leads={leads}
          contracts={contracts}
          vendasGanhas={vendasGanhas}
        />



        <DashboardTabContent
          activeTab={activeTab as any}
          performanceData={performanceData}
          squads={squads}
          contracts={contracts}
          salesRanking={salesRanking}
          funnelData={funnelData}
          recentActivities={recentActivities}
          serverSummary={serverSummary}
          dateFrom={dateFrom}
          dateTo={dateTo}
        />


      </div>
    </PageContainer>
  );
}

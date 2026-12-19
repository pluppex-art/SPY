import { useState, useMemo, useEffect } from "react";
import { useSearchParams } from "react-router-dom";
import {
  Activity, DollarSign, Bell,
  Plus, Cpu, Layers, Building2
} from "lucide-react";
import { Button } from "../../components/ui/button";
import { PageContainer } from "../../components/PageContainer";
import { supabase } from "../../lib/supabase";

import { AdminOverviewTab } from "./components/AdminOverviewTab";
import { AdminTenantsTab } from "./components/AdminTenantsTab";
import { AdminProdutosTab, type VisaoDeProdutos } from "./components/AdminProdutosTab";
import { AdminToolsTab } from "./components/AdminToolsTab";
import { AdminAgentsTab } from "./components/AdminAgentsTab";
import { AdminBillingTab } from "./components/AdminBillingTab";
import { AdminRecebimentosTab } from "./components/AdminRecebimentosTab";
import { AdminAssinaturasTab } from "./components/AdminAssinaturasTab";
import { AdminPlanosCatalogoTab } from "./components/AdminPlanosCatalogoTab";
import { AdminCheckoutTab } from "./components/AdminCheckoutTab";
import { ModulePlansMatrix } from "./components/ModulePlansMatrix";
import { AdminLogsTab } from "./components/AdminLogsTab";
import { AdminHealthTab } from "./components/AdminHealthTab";
import { AdminErrosTab } from "./components/AdminErrosTab";
import { AdminPublicacaoTab } from "./components/AdminPublicacaoTab";
import { NovoTenantModal } from "./components/NovoTenantModal";
import { SystemAlertsModal } from "./components/SystemAlertsModal";

// 5 abas principais, cada uma com um assunto só; o resto vive como sub-aba dentro do grupo a que pertence.
//   Empresas = quem são os clientes e o que cada um tem liberado
//   Receita  = quanto entra: recebimentos do mês, assinaturas e faturamento da base
//   Planos   = o que se vende: planos, módulos de cada plano e checkout
//   Sistema  = a plataforma por dentro: ferramentas, agentes, logs, erros, saúde e publicação
const TABS = [
  { id: "overview", label: "Visão Geral", icon: Activity, desc: "" },
  { id: "tenants", label: "Empresas", icon: Building2, desc: "Os clientes da plataforma: cadastro, usuários, status e o que cada um tem liberado." },
  { id: "receita", label: "Receita", icon: DollarSign, desc: "O dinheiro que entra: quem paga em cada mês, as assinaturas das empresas e o faturamento da base." },
  { id: "planos", label: "Planos & Checkout", icon: Layers, desc: "O que se vende: planos e pacotes, módulos de cada plano e a página de pagamento." },
  { id: "sistema", label: "Sistema", icon: Cpu, desc: "A plataforma por dentro: ferramentas, agentes de IA, logs, erros, saúde e publicação." },
] as const;

type TabId = typeof TABS[number]["id"];

const SUBTABS: Record<Exclude<TabId, "overview">, { id: string; label: string }[]> = {
  tenants: [
    { id: "empresas", label: "Empresas" },
    { id: "produtos", label: "Produtos e acessos" },
  ],
  receita: [
    { id: "recebimentos", label: "Recebimentos & Assinaturas" },
    { id: "receita", label: "Receita da base" },
  ],
  planos: [
    { id: "catalogo", label: "Planos & Pacotes" },
    { id: "modulos", label: "Módulos por plano" },
    { id: "checkout", label: "Checkout (Pix)" },
  ],
  sistema: [
    { id: "tools", label: "Ferramentas" },
    { id: "agents", label: "Agentes" },
    { id: "logs", label: "Logs & Auditoria" },
    { id: "erros", label: "Erros do app" },
    { id: "health", label: "Saúde & Diagnóstico" },
    { id: "publicacao", label: "Publicação" },
  ],
};

/** Links antigos (?tab=billing, ?tab=modules, ?tab=plans&sub=..., ?tab=ops...) continuam funcionando. */
const LEGACY_TABS: Record<string, { tab: TabId; sub?: string }> = {
  tenants_modules: { tab: "tenants" },
  modules: { tab: "tenants", sub: "produtos" },
  manifest: { tab: "tenants", sub: "produtos" },
  tools: { tab: "sistema", sub: "tools" },
  agents: { tab: "sistema", sub: "agents" },
  billing: { tab: "receita", sub: "receita" },
  subscriptions: { tab: "receita", sub: "recebimentos" },
  logs: { tab: "sistema", sub: "logs" },
  health: { tab: "sistema", sub: "health" },
};
/** A aba antiga "plans" foi dividida: cada sub-aba foi para a aba nova a que pertence. */
const DA_ABA_PLANS: Record<string, TabId> = { recebimentos: "receita", assinaturas: "receita", receita: "receita", catalogo: "planos", modulos: "planos", checkout: "planos" };

/** Endereços das telas antigas, juntadas em "Produtos e acessos": cada um abre a visão equivalente. */
const VISAO_ANTIGA: Record<string, VisaoDeProdutos> = { travas: "quadro", manifest: "catalogo" };

function resolveTab(tab: string | null, sub: string | null): { tab: TabId; sub: string } {
  const legacy = tab ? LEGACY_TABS[tab] : undefined;
  let id: TabId;
  if (legacy) id = legacy.tab;
  else if (tab === "plans") id = (sub && DA_ABA_PLANS[sub]) || "planos";
  else if (tab === "platform" || tab === "ops") id = "sistema";
  else id = TABS.some((t) => t.id === tab) ? (tab as TabId) : "overview";
  if (id === "overview") return { tab: id, sub: "" };
  const subs = SUBTABS[id];
  const pedido = sub ?? legacy?.sub;
  if (pedido === "travas" || pedido === "manifest" || (id === "tenants" && pedido === "modulos")) return { tab: "tenants", sub: "produtos" };
  return { tab: id, sub: subs.some((x) => x.id === pedido) ? (pedido as string) : subs[0].id };
}

export const CustomTooltip = ({ active, payload, label }: any) => {
  if (active && payload && payload.length) {
    const val = payload[0].value;
    return (
      <div className="bg-[var(--color-surface-elevated)] border border-[var(--color-border-default)] p-3 rounded-xl shadow-xl">
        <p className="text-[var(--color-text-primary)] text-xs font-bold mb-1">{label}</p>
        <p className="text-cyan-400 font-mono text-sm font-black">
          R$ {val.toLocaleString("pt-BR", { minimumFractionDigits: 2 })}
        </p>
      </div>
    );
  }
  return null;
};

export default function AdminSaaS() {
  const [searchParams, setSearchParams] = useSearchParams();
  const current = useMemo(
    () => resolveTab(searchParams.get("tab"), searchParams.get("sub")),
    [searchParams],
  );
  const activeTab = current.tab;
  const activeSub = current.sub;
  const [isCreateTenantOpen, setIsCreateTenantOpen] = useState(false);
  const [isAlertsOpen, setIsAlertsOpen] = useState(false);
  const [empresaDosProdutos, setEmpresaDosProdutos] = useState<string | null>(null);
  const [unreadAlertsCount, setUnreadAlertsCount] = useState(0);
  const [reloadTrigger, setReloadTrigger] = useState(0);

  // Aceita id novo ("plans") ou antigo ("billing"); a sub-aba vem do mapa legado quando não informada.
  const handleTabChange = (tabId: string, sub?: string) => {
    const r = resolveTab(tabId, sub ?? null);
    setSearchParams(r.sub ? { tab: r.tab, sub: r.sub } : { tab: r.tab });
  };

  // A3 (auditoria 2026-09-21): `useData().financeEntries` só traz o tenant
  // ATIVO da sessão do master (o próprio "G-Tech Master", que não deveria ter
  // receita de cliente real) — "MRR Global"/"MRR Ativo" mostravam esse número
  // sozinho, não a soma da plataforma. Esta tela é master-only (rota
  // requireMaster), então busca direto todos os tenants — mesmo padrão já
  // usado em AdminBillingTab.tsx pra tabela de assinaturas por tenant.
  const [allFinanceEntries, setAllFinanceEntries] = useState<{ value: number; date: string | null }[]>([]);
  useEffect(() => {
    if (!supabase) return;
    supabase
      .from("finance_entries")
      .select("value, date")
      .eq("type", "Receber")
      .eq("status", "Pago")
      .then(({ data, error }) => {
        if (!error && data) setAllFinanceEntries(data as any[]);
      });
  }, [reloadTrigger]);

  const revenueData = useMemo(() => {
    const months: Record<string, { name: string; mrr: number }> = {};
    allFinanceEntries.forEach((f) => {
      try {
        const d = new Date(f.date || "");
        if (isNaN(d.getTime())) return;
        const month = d.toLocaleDateString("pt-BR", { month: "short" });
        if (!months[month]) months[month] = { name: month, mrr: 0 };
        months[month].mrr += Number(f.value) || 0;
      } catch {}
    });
    return Object.values(months);
  }, [allFinanceEntries]);

  const globalMrr = revenueData.reduce((acc, curr) => acc + curr.mrr, 0);

  return (
    <PageContainer
      title="Painel SaaS & Infra"
      subtitle="Tudo da plataforma em cinco grupos: Empresas, Receita, Planos & Checkout e Sistema."
      actions={
        <div className="flex items-center gap-2.5 flex-wrap">
          {/* Status Pill */}
          <div className="hidden sm:flex items-center gap-2 px-3 py-1.5 bg-emerald-500/10 border border-emerald-500/20 rounded-xl text-xs font-bold text-emerald-500">
            <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
            <span className="font-mono text-[11px]">SLA 99.98% Operacional</span>
          </div>

          {/* Alertas */}
          <Button
            type="button"
            variant="outline"
            onClick={() => setIsAlertsOpen(true)}
            className="h-10 px-3.5 relative font-bold"
          >
            <Bell className="w-4 h-4 mr-1.5 text-[var(--color-primary-blue)]" />
            Alertas
            {unreadAlertsCount > 0 && (
              <span className="ml-1.5 px-1.5 py-0.2 rounded-full text-[10px] font-black bg-rose-500 text-white">
                {unreadAlertsCount}
              </span>
            )}
          </Button>

          {/* Novo Tenant */}
          <Button
            type="button"
            onClick={() => setIsCreateTenantOpen(true)}
            className="h-10 px-4 font-black shadow-md shadow-[var(--color-primary-blue)]/20"
          >
            <Plus className="w-4 h-4 mr-1.5" /> Novo Tenant
          </Button>
        </div>
      }
    >
      {/* Navigation Tabs Bar */}
      <div className="flex items-center gap-1.5 p-1.5 bg-[var(--color-surface-elevated)] border border-[var(--color-border-default)] rounded-2xl mb-8 overflow-x-auto scrollbar-none shadow-xs">
        {TABS.map((tab) => {
          const Icon = tab.icon;
          const isActive = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => handleTabChange(tab.id)}
              className={`flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs font-black uppercase tracking-wider transition-all whitespace-nowrap cursor-pointer select-none ${
                isActive
                  ? "bg-[var(--color-primary-blue)] !text-white shadow-md shadow-[var(--color-primary-blue)]/25"
                  : "text-[var(--color-text-muted)] hover:text-[var(--color-text-primary)] hover:bg-[var(--color-surface-sunken)]"
              }`}
            >
              <Icon className="w-4 h-4" />
              {tab.label}
            </button>
          );
        })}
      </div>

      {activeTab !== "overview" && (
        <p className="text-xs text-[var(--color-text-muted)] mb-2">{TABS.find((t) => t.id === activeTab)?.desc}</p>
      )}
      {activeTab !== "overview" && (
        <div className="flex items-center gap-1 mb-6 overflow-x-auto scrollbar-none">
          {SUBTABS[activeTab].map((st) => (
            <button
              key={st.id}
              type="button"
              onClick={() => handleTabChange(activeTab, st.id)}
              className={`px-3.5 py-1.5 rounded-lg text-xs font-bold whitespace-nowrap cursor-pointer border transition-colors ${
                activeSub === st.id
                  ? "bg-[var(--color-primary-blue)]/10 text-[var(--color-primary-blue)] border-[var(--color-primary-blue)]/30"
                  : "bg-transparent text-[var(--color-text-muted)] border-transparent hover:text-[var(--color-text-primary)] hover:bg-[var(--color-surface-sunken)]"
              }`}
            >
              {st.label}
            </button>
          ))}
        </div>
      )}

      {/* Tab Contents */}
      {activeTab === "overview" && (
        <AdminOverviewTab
          globalMrr={globalMrr}
          revenueData={revenueData}
          CustomTooltip={CustomTooltip}
          onNavigateTab={handleTabChange}
          onOpenNewTenant={() => setIsCreateTenantOpen(true)}
        />
      )}

      {activeTab === "tenants" && activeSub === "empresas" && (
        <AdminTenantsTab
          onConfigureModules={(tenantName) => { setEmpresaDosProdutos(tenantName); handleTabChange("tenants", "produtos"); }}
          onOpenNewTenant={() => setIsCreateTenantOpen(true)}
          reloadTrigger={reloadTrigger}
        />
      )}
      {activeTab === "tenants" && activeSub === "produtos" && (
        <AdminProdutosTab
          visaoInicial={VISAO_ANTIGA[searchParams.get("sub") ?? ""] ?? VISAO_ANTIGA[searchParams.get("tab") ?? ""] ?? "empresa"}
          initialTenant={empresaDosProdutos || undefined}
          onTenantChange={setEmpresaDosProdutos}
        />
      )}

      {activeTab === "planos" && activeSub === "catalogo" && <AdminPlanosCatalogoTab />}
      {activeTab === "planos" && activeSub === "modulos" && <ModulePlansMatrix />}
      {activeTab === "receita" && activeSub === "recebimentos" && (
        <div className="space-y-10">
          <section aria-labelledby="sec-recebimentos">
            <h2 id="sec-recebimentos" className="text-base font-black text-[var(--color-text-primary)] mb-1">Recebimentos do mês</h2>
            <p className="text-xs text-[var(--color-text-muted)] mb-4">Quem paga em cada mês, quanto, e o que já caiu.</p>
            <AdminRecebimentosTab />
          </section>
          <section aria-labelledby="sec-assinaturas" className="pt-8 border-t border-[var(--color-border-default)]">
            <h2 id="sec-assinaturas" className="text-base font-black text-[var(--color-text-primary)] mb-1">Assinaturas das empresas</h2>
            <p className="text-xs text-[var(--color-text-muted)] mb-4">O plano, a situação (teste, ativa, em atraso, suspensa) e a cobrança de cada empresa.</p>
            <AdminAssinaturasTab />
          </section>
        </div>
      )}
      {activeTab === "planos" && activeSub === "checkout" && <AdminCheckoutTab />}
      {activeTab === "receita" && activeSub === "receita" && (
        <AdminBillingTab revenueData={revenueData} CustomTooltip={CustomTooltip} />
      )}
      {activeTab === "sistema" && activeSub === "tools" && <AdminToolsTab />}
      {activeTab === "sistema" && activeSub === "agents" && <AdminAgentsTab />}

      {activeTab === "sistema" && activeSub === "logs" && <AdminLogsTab />}
      {activeTab === "sistema" && activeSub === "erros" && <AdminErrosTab />}
      {activeTab === "sistema" && activeSub === "health" && <AdminHealthTab />}
      {activeTab === "sistema" && activeSub === "publicacao" && <AdminPublicacaoTab />}

      {/* Modals */}
      <NovoTenantModal
        isOpen={isCreateTenantOpen}
        onClose={() => setIsCreateTenantOpen(false)}
        onCreated={() => {
          setReloadTrigger(v => v + 1);
        }}
      />
      <SystemAlertsModal
        isOpen={isAlertsOpen}
        onClose={() => setIsAlertsOpen(false)}
        onAlertsChange={(count) => setUnreadAlertsCount(count)}
      />
    </PageContainer>
  );
}

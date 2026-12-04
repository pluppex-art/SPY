import { Gauge, Zap, Megaphone, HeartHandshake, BarChart3 } from "lucide-react";

type TabId = "executivo" | "comercial" | "marketing" | "sucesso" | "bi";

export const ABAS_DO_DASHBOARD: { id: TabId; label: string; icon: typeof Gauge }[] = [
  { id: "executivo", label: "Central de Receita", icon: Gauge },
  { id: "comercial", label: "Comercial", icon: Zap },
  { id: "marketing", label: "Marketing", icon: Megaphone },
  { id: "sucesso", label: "Retenção", icon: HeartHandshake },
  { id: "bi", label: "BI", icon: BarChart3 },
];

export function DashboardActionsTabs(props: {
  activeTab: TabId;
  onTabChange: (id: TabId) => void;
}) {
  const { activeTab, onTabChange } = props;

  return (
    <div className="flex bg-[var(--color-surface-elevated)] border border-[var(--color-border-default)] rounded-[var(--radius-control)] p-1 w-full sm:w-fit max-w-full overflow-x-auto scrollbar-none gap-1 shadow-sm">
      {ABAS_DO_DASHBOARD.map((tab) => (
        <button
          key={tab.id}
          type="button"
          onClick={() => onTabChange(tab.id)}
          className={`px-3.5 sm:px-4 py-2.5 sm:py-2 text-xs rounded-lg transition-all flex items-center gap-1.5 cursor-pointer border-none shrink-0 whitespace-nowrap ${
            activeTab === tab.id
              ? "bg-[var(--color-primary-blue)]/10 text-[var(--color-primary-blue)] font-bold shadow-xs max-md:!bg-[var(--color-primary-blue)] max-md:!text-white"
              : "bg-transparent text-[var(--color-text-muted)] hover:text-[var(--color-text-primary)] hover:bg-[var(--color-surface-sunken)]"
          }`}
        >
          <tab.icon className="w-3.5 h-3.5" /> {tab.label}
        </button>
      ))}
    </div>
  );
}

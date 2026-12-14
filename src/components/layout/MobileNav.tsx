import { paginaOculta } from "../../lib/paginasOcultas";
import { produtoBloqueadoNaRota, mostraCadeado, rotaEscondida } from "../../lib/travas";
import { useBloqueios } from "../../hooks/useBloqueios";
import { useRef } from "react";
import { Link, useNavigate, useLocation } from "react-router-dom";
import { useSwipeToDismiss } from "../../hooks/useSwipeGestures";
import { useAuth } from "../../contexts/AuthContext";
import { useData } from "../../contexts/DataContext";
import { TenantSwitcher } from "./TenantSwitcher";
import { Lock,
  LayoutDashboard,
  Columns3,
  Plus,
  Menu,
  Search,
  Settings2,
  AlertCircle,
} from "lucide-react";
import { navSections, conditionCheckers, type NavReqCondition } from "./navData";
import { CADEADO_NO_MENU, secoesExtras } from "./menuBloqueado";
import { useUsaOsImplementacao } from "../../pages/os/hooks/useUsaOsImplementacao";
import { cargoPermiteModulo, modulosDoCargo } from "../../lib/accessControl";

interface MobileNavProps {
  isMobileMoreOpen: boolean;
  setIsMobileMoreOpen: (val: boolean) => void;
  setIsSDRWebhookOpen: (val: boolean) => void;
}

export function MobileNav({ isMobileMoreOpen, setIsMobileMoreOpen, setIsSDRWebhookOpen }: MobileNavProps) {
  const location = useLocation();
  const navigate = useNavigate();
  const { logout, user, isModuleEnabled, getTenantModules, activeTenantName } = useAuth();
  const modulosEmpresa = getTenantModules(activeTenantName || user?.tenantName || "") as Record<string, any>;
  const { valem: bloqueiosValem } = useBloqueios();
  const trancado = (path?: string) => {
    const modulo = bloqueiosValem && path ? produtoBloqueadoNaRota(modulosEmpresa, path) : null;
    return !!modulo && mostraCadeado(modulosEmpresa, modulo);
  };
  const { cargos, empresaFiliais } = useData();
  const temClientes = (empresaFiliais as any[]).some((f) => f.status === "Cliente");
  const usaOsImplementacao = useUsaOsImplementacao();

  const cargoModulos: string[] | null = modulosDoCargo(user, cargos);
  const checkModule = (mod: string) => {
    if (mod === "automotivo" || mod === "concessionaria") return isModuleEnabled("automotivo") || isModuleEnabled("concessionaria");
    if (mod === "catalogo-produtos") return isModuleEnabled("catalogo") || isModuleEnabled("imobiliaria") || isModuleEnabled("automotivo") || isModuleEnabled("concessionaria") || isModuleEnabled("varejo");
    if (mod === "agenda") return isModuleEnabled("agenda") || isModuleEnabled("crm");
    if (mod === "documentos") return isModuleEnabled("documentos") || isModuleEnabled("crm");
    return isModuleEnabled(mod as any);
  };
  // Módulo que a empresa não tem, mas fica no menu com cadeado (respeitando o que o cargo permite).
  const comCadeado = (mod?: string) => bloqueiosValem && !!mod && CADEADO_NO_MENU.includes(mod) && mostraCadeado(modulosEmpresa, mod) && Object.keys(modulosEmpresa).length > 0
    && !checkModule(mod) && (!!user?.isMaster || !cargoModulos || cargoPermiteModulo(cargoModulos, mod));
  const canAccessModule = (mod: string) => {
    if (user?.isMaster) return checkModule(mod);
    if (!cargoModulos) return checkModule(mod);
    return checkModule(mod) && cargoPermiteModulo(cargoModulos, mod);
  };

  const handleLogout = () => {
    logout();
    navigate("/login");
  };

  const itemBase = "flex flex-col items-center justify-center min-h-12 my-2 rounded-2xl py-1 text-[11px] font-bold transition-all active:scale-95";
  const idle = "text-[var(--color-text-faint)] hover:text-[var(--color-text-primary)]";
  const sheetRef = useRef<HTMLDivElement>(null);
  // Folha "Mais": arrastar para baixo (com o conteúdo no topo) fecha.
  useSwipeToDismiss(sheetRef, "down", () => setIsMobileMoreOpen(false), isMobileMoreOpen);

  return (
    <>
    <nav aria-label="Navegação principal" className="lg:hidden fixed bottom-0 left-0 right-0 h-[calc(4.5rem+env(safe-area-inset-bottom))] bg-[var(--color-surface-elevated)]/95 backdrop-blur-lg border-t border-[var(--color-border-default)] rounded-t-[28px] grid grid-cols-5 items-center px-3 gap-1 z-40 pb-safe shadow-[0_-10px_30px_-12px_rgba(15,23,42,0.18)]">
      {[
        { name: "Painel", path: "/app/dashboard", icon: LayoutDashboard },
        { name: "Leads", path: "/app/crm/pipeline", icon: Columns3 },
      ].map((tab) => {
        const isActive = location.pathname.startsWith(tab.path);
        const TabIcon = tab.icon;
        return (
          <Link
            key={tab.name}
            to={tab.path}
            aria-current={isActive ? "page" : undefined}
            className={`${itemBase} relative ${isActive ? "bg-[var(--color-primary-blue)]/10 text-[var(--color-primary-blue)]" : idle}`}
          >
            <TabIcon className={`w-6 h-6 mb-0.5 transition-transform duration-200 ${isActive ? "text-[var(--color-primary-blue)] scale-110" : ""}`} />
            <span className={isActive ? "font-black text-[var(--color-primary-blue)]" : "font-semibold"}>{tab.name}</span>
            {isActive && <span className="absolute -top-2 w-10 h-1 bg-[var(--color-primary-blue)] rounded-b-full"></span>}
          </Link>
        );
      })}

      {/* Ação principal no centro: abre o cadastro de novo lead (o Pipeline abre o modal por ?novo=1). */}
      <button
        type="button"
        onClick={() => navigate("/app/crm/pipeline?novo=1")}
        aria-label="Novo lead"
        className="flex flex-col items-center justify-center min-h-12 my-2 text-[11px] font-semibold text-[var(--color-text-faint)] active:scale-95 transition-all"
      >
        <span className="-mt-5 mb-0.5 flex items-center justify-center w-14 h-14 rounded-full bg-[var(--color-primary-blue)] text-white shadow-lg shadow-[var(--color-primary-blue)]/30 border-4 border-[var(--color-surface-elevated)]">
          <Plus className="w-7 h-7" strokeWidth={2.5} />
        </span>
        <span>Novo lead</span>
      </button>

      <button
        type="button"
        onClick={() => window.dispatchEvent(new Event("spy:open-search"))}
        aria-label="Buscar"
        className={`${itemBase} ${idle}`}
      >
        <Search className="w-6 h-6 mb-0.5" />
        <span className="font-semibold">Buscar</span>
      </button>

      <button
        type="button"
        onClick={() => setIsMobileMoreOpen(true)}
        aria-label="Mais opções"
        aria-haspopup="dialog"
        aria-expanded={isMobileMoreOpen}
        className={`${itemBase} ${isMobileMoreOpen ? "bg-[var(--color-primary-blue)]/10 text-[var(--color-primary-blue)]" : idle}`}
      >
        <Menu className="w-6 h-6 mb-0.5" />
        <span className="font-semibold">Mais</span>
      </button>
    </nav>

      {isMobileMoreOpen && (
        <>
          <div className="fixed inset-0 bg-black/60 backdrop-blur-sm z-50 animate-in fade-in duration-200" onClick={() => setIsMobileMoreOpen(false)} />
          <div ref={sheetRef} role="dialog" aria-modal="true" aria-label="Navegação completa" className="fixed inset-x-0 bottom-0 z-50 bg-[var(--color-surface-elevated)] border-t border-[var(--color-border-default)] rounded-t-[var(--radius-panel-lg)] max-h-[85dvh] overflow-y-auto overscroll-contain p-5 pb-[calc(2rem+env(safe-area-inset-bottom))] flex flex-col gap-4 shadow-[var(--shadow-panel)] animate-in slide-in-from-bottom duration-300">
            <div className="w-12 h-1 bg-[var(--color-border-default)] rounded-full mx-auto mb-2 shrink-0"></div>

            <div className="flex justify-between items-center mb-1 shrink-0">
              <h3 className="text-xs font-black text-[var(--color-primary-blue)] uppercase tracking-widest">
                Navegação Completa
              </h3>
              <button className="text-[10px] font-bold bg-[var(--color-surface-sunken)] border border-[var(--color-border-default)] hover:bg-[var(--color-border-subtle)] px-3.5 py-1.5 rounded-[var(--radius-control)] text-[var(--color-text-muted)] transition-colors uppercase tracking-wider" onClick={() => setIsMobileMoreOpen(false)}>
                Fechar
              </button>
            </div>

            <div className="flex items-center gap-3 rounded-2xl bg-[var(--color-primary-blue)]/8 border border-[var(--color-primary-blue)]/15 p-3 shrink-0">
              <span className="w-10 h-10 shrink-0 rounded-xl bg-[var(--color-primary-blue)] text-white flex items-center justify-center text-sm font-black">{(activeTenantName || user?.tenantName || "S").trim().slice(0, 2).toUpperCase()}</span>
              <div className="min-w-0 flex-1">
                <div className="text-sm font-black text-[var(--color-text-primary)] truncate">{activeTenantName || user?.tenantName || "Minha empresa"}</div>
                <div className="text-[11px] text-[var(--color-text-muted)] truncate">{user?.name}</div>
              </div>
              <TenantSwitcher variante="mobile" />
            </div>

            <div className="space-y-6 overflow-y-auto">
              {navSections
                .map((section) => {
                  if (section.reqModule && !canAccessModule(section.reqModule) && !comCadeado(section.reqModule)) {
                    return null;
                  }

                  const visibleItems = section.items.filter((item: any) => {
                    if (item.reqModule && item.reqModule !== 'master' && !canAccessModule(item.reqModule) && !comCadeado(item.reqModule)) return false;
                    if (item.reqModule === 'master' && !user?.isMaster) return false;
                    if (item.reqCondition && !conditionCheckers[item.reqCondition as NavReqCondition](user)) return false;
                    if (item.hideWhen === 'os-implementacao' && usaOsImplementacao) return false;
                    if (item.hideWhen === 'sem-clientes' && !temClientes) return false;
                    // Produto bloqueado continua no menu (com cadeado): a página abre com o pop-up de compra.
                    if (bloqueiosValem && item.path && rotaEscondida(modulosEmpresa, item.path)) return false;
                    if (item.path && paginaOculta(modulosEmpresa, item.path) && !produtoBloqueadoNaRota(modulosEmpresa, item.path)) return false;
                    return true;
                  });

                  if (visibleItems.length === 0) return null;

                  return { ...section, items: visibleItems.map((item: any) => ({ ...item, cadeado: comCadeado(item.reqModule ?? section.reqModule) || trancado(item.path) })) };
                })
                .filter(Boolean)
                .concat(secoesExtras({
                  // Quem administra (inclusive master e parceiro, olhando a empresa aberta) vê o que dá para contratar; espera os módulos carregarem.
                  admin: !!(user?.isTenantAdmin || user?.isMaster || user?.partnerId) && Object.keys(modulosEmpresa).length > 0,
                  ligado: checkModule,
                }))
                .map((section: any, idx) => (
                <div key={idx} className="space-y-2.5 border-t border-[var(--color-border-subtle)] pt-4 first:border-none first:pt-0">
                  {!section.semTitulo && <div className="text-[10px] font-black text-[var(--color-text-faint)] uppercase tracking-widest">{section.title}</div>}
                  <div className="grid grid-cols-2 gap-2">
                    {section.items.map((item: any) => {
                      const isActive = item.path ? location.pathname.startsWith(item.path) : false;
                      const ItemIcon = item.icon;
                      const btnClass = `flex items-center gap-2.5 px-3 py-3 min-h-12 text-[13px] font-semibold rounded-2xl border transition-all active:scale-[0.97] ${isActive ? "bg-[var(--color-primary-blue)]/10 text-[var(--color-primary-blue)] border-[var(--color-primary-blue)]/20 font-black" : "text-[var(--color-text-muted)] border-[var(--color-border-subtle)] bg-[var(--color-surface-sunken)]/60 hover:text-[var(--color-text-primary)]"}`;

                      if (item.action) {
                        return (
                          <button
                            key={item.name}
                            onClick={() => {
                              if (item.action === "sdr-webhooks") setIsSDRWebhookOpen(true);
                              setIsMobileMoreOpen(false);
                            }}
                            className={btnClass}
                          >
                            <span className="w-8 h-8 shrink-0 rounded-xl bg-[var(--color-primary-blue)]/12 flex items-center justify-center"><ItemIcon className="w-4 h-4 text-[var(--color-primary-blue)]" /></span>
                            <span className="leading-tight break-words min-w-0">{item.name}</span>
                          </button>
                        );
                      }

                      return (
                        <Link key={item.name} to={item.path} onClick={() => setIsMobileMoreOpen(false)} className={btnClass}>
                          <span className="w-8 h-8 shrink-0 rounded-xl bg-[var(--color-primary-blue)]/12 flex items-center justify-center"><ItemIcon className="w-4 h-4 text-[var(--color-primary-blue)]" /></span>
                          <span className="leading-tight break-words min-w-0">{item.name}{item.cadeado && <Lock className="w-3 h-3 ml-1 inline" aria-label="Bloqueado" />}</span>
                        </Link>
                      );
                    })}
                  </div>
                </div>
              ))}

              <div className="space-y-2.5 border-t border-[var(--color-border-subtle)] pt-4">
                <div className="text-[10px] font-black text-[var(--color-text-faint)] uppercase tracking-widest">Conta & Configurações</div>
                <div className="grid grid-cols-2 gap-2">
                  <button onClick={() => { setIsMobileMoreOpen(false); navigate("/app/configuracoes"); }} className="flex items-center gap-2 px-3 py-3 min-h-11 text-xs font-semibold rounded-[var(--radius-control)] border border-transparent hover:text-[var(--color-text-primary)] hover:bg-[var(--color-surface-sunken)] text-[var(--color-text-muted)] w-full text-left">
                    <Settings2 className="w-4 h-4 text-[var(--color-primary-blue)] shrink-0" />
                    <span className="truncate">Configurações</span>
                  </button>
                  <button onClick={() => { setIsMobileMoreOpen(false); handleLogout(); }} className="flex items-center gap-2 px-3 py-3 min-h-11 text-xs font-semibold rounded-[var(--radius-control)] border border-transparent bg-danger/5 hover:bg-danger/10 text-danger w-full text-left">
                    <AlertCircle className="w-4 h-4 shrink-0" />
                    <span className="truncate">Sair</span>
                  </button>
                </div>
              </div>
            </div>
          </div>
        </>
      )}
    </>
  );
}

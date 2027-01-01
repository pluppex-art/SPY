import { marcaNaFaixa as marcaDaFaixa } from "../../lib/theme";
import { paginaOculta } from "../../lib/paginasOcultas";
import { produtoBloqueadoNaRota, mostraCadeado, rotaEscondida } from "../../lib/travas";
import { useBloqueios } from "../../hooks/useBloqueios";
import { useState, useEffect } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { Lock, Building2, MapPin, ChevronDown, PanelLeftClose, PanelLeftOpen } from "lucide-react";
import { useAuth } from "../../contexts/AuthContext";
import { useData } from "../../contexts/DataContext";
import { useLocalization } from "../../contexts/LocalizationContext";

import { navSections, conditionCheckers, type NavReqCondition } from "./navData";
import { useUsaOsImplementacao } from "../../pages/os/hooks/useUsaOsImplementacao";
import { Logo } from "../ui/Logo";
import { ITENS_RESUMO_FINANCEIRO, ITEM_AVANCADO_FINANCEIRO, ITEM_CONFIG_FINANCEIRO, useModoMenuFinanceiro } from "../../pages/finance/financeiroMenu";
import { cargoPermiteModulo, modulosDoCargo } from "../../lib/accessControl";
import { CADEADO_NO_MENU, secoesExtras } from "./menuBloqueado";

interface SidebarProps {
  isSidebarCollapsed: boolean;
  setIsSidebarCollapsed: (collapsed: boolean) => void;
  isMobileSidebarOpen: boolean;
  setIsMobileSidebarOpen: (isOpen: boolean) => void;
  setIsSDRWebhookOpen: (isOpen: boolean) => void;
  /** Dentro da Aurora: o menu é sempre uma gaveta que abre sob pedido, nunca a barra fixa do computador. */
  sempreGaveta?: boolean;
}

// Seções fixas no rodapé da sidebar (não rolam junto com o resto do menu).
const PINNED_SECTION_TITLES = ["Equipe & RH", "Configurações", "Administração Master"];

export function Sidebar({
  isSidebarCollapsed,
  setIsSidebarCollapsed,
  isMobileSidebarOpen,
  setIsMobileSidebarOpen,
  setIsSDRWebhookOpen,
  sempreGaveta = false,
}: SidebarProps) {
  const [modoFinanceiro, escolherModoFinanceiro] = useModoMenuFinanceiro();
  const location = useLocation();
  const {
    user, isModuleEnabled, tenantIdMap, getTenantModules,
    activeTenantId, activeTenantName, switchTenant,
    activeFilialId, switchFilial,
  } = useAuth();
  const { cargos, empresaFiliais, tenantPrimaryColor, funis } = useData();
  const marcaNaFaixa = marcaDaFaixa(tenantPrimaryColor);
  const navigate = useNavigate();
  const [funisOpen, setFunisOpen] = useState(false);
  // Funis comerciais ativos: com mais de um, "Central de Vendas" vira um combo com a lista.
  const pipelineFunis = ((funis as any[]) || []).filter((f) => f.ativo !== false && f.tipo === "comercial");
  // Abre sozinho ao entrar no pipeline, mas o usuário pode fechar/abrir à vontade depois.
  const onPipelineRoute = location.pathname.startsWith("/app/crm/pipeline");
  useEffect(() => { if (onPipelineRoute) setFunisOpen(true); }, [onPipelineRoute]);
  const activeFunilParam = new URLSearchParams(location.search).get("funil");
  // Com o departamento Implementação na OS, o trabalho de implementar vive lá (não há segundo lugar no menu).
  const usaOsImplementacao = useUsaOsImplementacao();
  const { t } = useLocalization();
  // Achado de UX 2026-09-21: toda seção começava fechada em todo login/refresh
  // — o cliente via só títulos de categoria, sem nenhum link clicável, até
  // clicar manualmente em cada uma (a própria seção "Visão Geral", com o link
  // do Dashboard, também começava fechada). Abre por padrão a seção da rota
  // atual; navegações seguintes só adicionam a nova seção ativa, nunca fecham
  // uma que o usuário abriu manualmente.
  const sectionForPath = (pathname: string) =>
    navSections.find((section) => !section.semTitulo && section.items.some((item) => pathname.startsWith(item.path)))?.title;

  // Uma seção aberta por vez: abrir outra fecha a que estava aberta. A lista
  // guarda a ordem de abertura; o limite é MAX_OPEN_SECTIONS.
  const MAX_OPEN_SECTIONS = 1;
  const [openList, setOpenList] = useState<string[]>(() => {
    const active = sectionForPath(location.pathname);
    return active ? [active] : [];
  });
  const openSections: Record<string, boolean> = Object.fromEntries(openList.map((t) => [t, true]));
  const addOpen = (list: string[], title: string) => [...list.filter((x) => x !== title), title].slice(-MAX_OPEN_SECTIONS);

  useEffect(() => {
    const active = sectionForPath(location.pathname);
    if (active) setOpenList((prev) => (prev.includes(active) ? prev : addOpen(prev, active)));
  }, [location.pathname]);

  const toggleSection = (title: string) => {
    setOpenList((prev) => (prev.includes(title) ? prev.filter((x) => x !== title) : addOpen(prev, title)));
  };

  // Master vê e troca de cliente (tenant); usuário de organização parceira (partnerId
  // setado) também, mas só entre os tenants vinculados a ela em tenant_partners — RLS em
  // `tenants` (has_tenant_access) já restringe tenantIdMap a isso, então o front só checa o
  // papel. Admin do próprio tenant (ou master, dentro do cliente ativo) vê e troca de filial.
  const tenantOptions = Object.entries(tenantIdMap).map(([name, id]) => ({ id, name }));
  const canSwitchTenant = (!!user?.isMaster || !!user?.partnerId) && tenantOptions.length > 1;
  // O seletor só aparece quando há o que separar: mais de uma unidade, ou ao menos uma filial/cliente além da principal.
  const canSwitchFilial = !!(user?.isMaster || user?.isTenantAdmin) && (empresaFiliais.length > 1 || empresaFiliais.some((f: any) => f.status !== "Principal"));
  const clientesAtendidos = (empresaFiliais as any[]).filter((f) => f.status === "Cliente");
  const unidadesProprias = (empresaFiliais as any[]).filter((f) => f.status !== "Cliente");
  const cargoModulos: string[] | null = modulosDoCargo(user, cargos);
  // Páginas que o operador ocultou para a empresa aberta (tela de módulos).
  const modulosEmpresa = getTenantModules(activeTenantName || user?.tenantName || "") as Record<string, any>;
  const { valem: bloqueiosValem } = useBloqueios();
  const trancado = (path?: string) => {
    const modulo = bloqueiosValem && path ? produtoBloqueadoNaRota(modulosEmpresa, path) : null;
    return !!modulo && mostraCadeado(modulosEmpresa, modulo);
  };
  const checkModule = (mod: string) => {
    if (mod === "automotivo" || mod === "concessionaria") return isModuleEnabled("automotivo") || isModuleEnabled("concessionaria");
    if (mod === "catalogo-produtos") return isModuleEnabled("catalogo") || isModuleEnabled("imobiliaria") || isModuleEnabled("automotivo") || isModuleEnabled("concessionaria") || isModuleEnabled("varejo");
    if (mod === "agenda") return isModuleEnabled("agenda") || isModuleEnabled("crm");
    if (mod === "documentos") return isModuleEnabled("documentos") || isModuleEnabled("crm");
    return isModuleEnabled(mod);
  };
  // Módulo que a empresa não tem, mas fica no menu com cadeado (respeitando o que o cargo permite).
  const comCadeado = (mod?: string) => bloqueiosValem && !!mod && CADEADO_NO_MENU.includes(mod) && mostraCadeado(modulosEmpresa, mod) && Object.keys(modulosEmpresa).length > 0
    && !checkModule(mod) && (!!user?.isMaster || !cargoModulos || cargoPermiteModulo(cargoModulos, mod));
  const canAccessModule = (mod: string) => {
    if (user?.isMaster) return checkModule(mod);
    if (!cargoModulos) return checkModule(mod);
    return checkModule(mod) && cargoPermiteModulo(cargoModulos, mod);
  };

  return (
    <>
      {isMobileSidebarOpen && (
        <div
          className={`fixed inset-0 bg-black/60 backdrop-blur-sm z-40 ${sempreGaveta ? "" : "lg:hidden"}`}
          onClick={() => setIsMobileSidebarOpen(false)}
        />
      )}

      <aside
        className={`
        fixed inset-y-0 left-0 z-50 ${sempreGaveta ? "" : "lg:z-30 lg:relative lg:h-full"}
        ${sempreGaveta ? "" : isSidebarCollapsed ? "lg:w-20" : "lg:w-68"}
        ${isMobileSidebarOpen ? "translate-x-0 w-64" : sempreGaveta ? "-translate-x-full" : "-translate-x-full lg:translate-x-0"}
        transition-all duration-300 ease-in-out faixa-marca border-r border-[var(--color-border-default)] flex flex-col shrink-0 select-none
      `}
      >
        {/* Botão de recolher/expandir no topo da sidebar (desktop), só o ícone. */}
        <div className={`hidden lg:flex shrink-0 px-2 pt-2 ${isSidebarCollapsed ? "justify-center" : "justify-end"}`}>
          <button
            type="button"
            onClick={() => setIsSidebarCollapsed(!isSidebarCollapsed)}
            title={isSidebarCollapsed ? "Expandir menu" : "Recolher menu"}
            aria-label={isSidebarCollapsed ? "Expandir menu" : "Recolher menu"}
            className="p-1.5 rounded-[var(--radius-control)] cursor-pointer border-none bg-transparent text-[var(--color-text-faint)] hover:text-[var(--color-text-primary)] hover:bg-[var(--color-surface-sunken)] transition-colors"
          >
            {isSidebarCollapsed ? <PanelLeftOpen className="w-4 h-4" /> : <PanelLeftClose className="w-4 h-4" />}
          </button>
        </div>

        <div className={`${isSidebarCollapsed ? "h-20" : "h-[6.5rem]"} flex items-center justify-center px-3 py-2.5 shrink-0 border-b border-[var(--color-border-subtle)]`}>
          <Link
            to="/app"
            className={`logo-image-container sidebar-logo-header flex items-center justify-center w-full h-full rounded-xl bg-transparent transition-all ${isSidebarCollapsed ? "mx-auto" : ""}`}
          >
            {isSidebarCollapsed ? (
              <div className="w-10 h-10 rounded-lg flex items-center justify-center">
                <Logo variant="icon" size={34} color={marcaNaFaixa.cor} tone={marcaNaFaixa.tone} />
              </div>
            ) : (
              <div className="relative w-full h-full flex items-center justify-center overflow-hidden">
                <Logo variant="full" assinatura size={48} color={marcaNaFaixa.cor} tone={marcaNaFaixa.tone} />
              </div>
            )}
          </Link>
        </div>

        {!isSidebarCollapsed && canSwitchFilial && (
          <div className="px-2 pt-2 pb-1 space-y-0.5 shrink-0">
            {/* A troca de empresa fica na barra superior (TenantSwitcher). */}
            {canSwitchTenant ? null : (
              <div className="text-xs text-[var(--color-text-muted)] font-bold truncate flex items-center gap-2.5 px-3 py-2">
                <Building2 className="w-4 h-4 shrink-0 text-[var(--color-text-faint)]" />
                {activeTenantName || user?.tenantName || "SPY Inteligência Comercial"}
              </div>
            )}

            {canSwitchFilial && (
              <div className="flex items-center gap-2.5 px-3 py-2 rounded-[var(--radius-control)] hover:bg-[var(--color-surface-sunken)] transition-colors" title="Ver tudo junto ou só uma filial ou cliente">
                <MapPin className="w-4 h-4 text-[var(--color-text-faint)] shrink-0" />
                <select
                  className="appearance-none bg-transparent border-none outline-none shadow-none ring-0 text-[var(--color-text-primary)] focus:outline-none focus:ring-0 focus:shadow-none text-xs font-bold cursor-pointer w-full truncate"
                  value={activeFilialId || ""}
                  onChange={(e) => {
                    const filial = empresaFiliais.find((f: any) => f.id === e.target.value);
                    switchFilial(filial ? { id: filial.id, name: filial.nome } : null);
                  }}
                >
                  <option value="" className="bg-[var(--color-surface)]">{clientesAtendidos.length > 0 ? "Todos (consolidado)" : "Todas as filiais"}</option>
                  {unidadesProprias.length > 0 && (
                    <optgroup label="Filiais" className="bg-[var(--color-surface)]">
                      {unidadesProprias.map((f: any) => <option key={f.id} value={f.id} className="bg-[var(--color-surface)]">{f.nome}</option>)}
                    </optgroup>
                  )}
                  {clientesAtendidos.length > 0 && (
                    <optgroup label="Clientes" className="bg-[var(--color-surface)]">
                      {clientesAtendidos.map((f: any) => <option key={f.id} value={f.id} className="bg-[var(--color-surface)]">{f.nome}</option>)}
                    </optgroup>
                  )}
                </select>
              </div>
            )}
          </div>
        )}

        {(() => {
          const visibleSections: any[] = navSections
            .map((section) => {
              if (section.reqModule && !canAccessModule(section.reqModule) && !comCadeado(section.reqModule)) {
                return null;
              }

              const visibleItems = section.items.filter((item: any) => {
                if (item.reqModule && item.reqModule !== 'master' && !canAccessModule(item.reqModule) && !comCadeado(item.reqModule)) return false;
                if (item.reqModule === 'master' && !user?.isMaster) return false;
                if (item.reqCondition && !conditionCheckers[item.reqCondition as NavReqCondition](user)) return false;
                if (item.hideWhen === 'os-implementacao' && usaOsImplementacao) return false;
                if (item.hideWhen === 'sem-clientes' && clientesAtendidos.length === 0) return false;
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
            }));
          const renderSection = (section: any, idx: number) => {
              const isOpen = isSidebarCollapsed || section.semTitulo || !!openSections[section.title];

              return (
              <div key={idx} className="menu-secao space-y-1">
                {section.semTitulo ? null : !isSidebarCollapsed ? (
                  <button
                    type="button"
                    onClick={() => toggleSection(section.title)}
                    className="w-full px-2.5 text-[10px] font-black text-[var(--color-text-faint)] uppercase tracking-wider mb-1.5 flex items-center justify-between cursor-pointer bg-transparent border-none hover:text-[var(--color-text-muted)] transition-colors"
                  >
                    <span>{t(section.title)}</span>
                    <ChevronDown className={`w-3 h-3 shrink-0 transition-transform ${isOpen ? "rotate-180" : ""}`} />
                  </button>
                ) : (
                  <div className="h-2"></div>
                )}
                {isOpen && section.items.map((item: any) => {
                  const isActive = item.path ? location.pathname === item.path || (item.path !== '/app/dashboard' && item.path !== '/app' && location.pathname.startsWith(item.path)) : false;

                  const btnContent = (
                    <button
                      type="button"
                      data-ativo={isActive || undefined}
                      className={`menu-item w-full flex items-center ${isSidebarCollapsed ? "justify-center p-2.5" : "gap-2.5 px-3 py-2"} text-xs font-bold rounded-[var(--radius-control)] transition-all cursor-pointer border-none text-left ${
                        isActive
                          ? "bg-[var(--color-primary-blue)] !text-[var(--faixa-sobre-destaque)] font-bold shadow-md shadow-[var(--color-primary-blue)]/25"
                          : "text-[var(--color-text-muted)] hover:text-[var(--color-text-primary)] hover:bg-[var(--color-surface-sunken)]"
                      }`}
                    >
                      <item.icon className={`w-4 h-4 shrink-0 transition-colors ${isActive ? "!text-[var(--faixa-sobre-destaque)]" : "text-[var(--color-text-faint)]"}`} />
                      {isActive && !isSidebarCollapsed && <span aria-hidden="true" className="order-last ml-auto w-1.5 h-1.5 rounded-full bg-[var(--faixa-sobre-destaque)] opacity-60 shrink-0" />}
                      {!isSidebarCollapsed && (
                        <span className={`truncate ${isActive ? "!text-[var(--faixa-sobre-destaque)]" : ""}`}>{t(item.name)}{item.cadeado && <Lock className="w-3 h-3 ml-1.5 inline opacity-70" aria-label="Bloqueado" />}</span>
                      )}
                    </button>
                  );

                  if (item.action) {
                    return (
                      <div
                        key={item.name}
                        title={isSidebarCollapsed ? t(item.name) : undefined}
                        className="cursor-pointer"
                        onClick={() => {
                          if (item.action === "sdr-webhooks") setIsSDRWebhookOpen(true);
                          setIsMobileSidebarOpen(false);
                        }}
                      >
                        {btnContent}
                      </div>
                    );
                  }

                  if (item.path === "/app/financeiro/dashboard" && !isSidebarCollapsed) {
                    const subAtivo = (it: { path: string; matchPaths?: string[] }) => (it.matchPaths ?? [it.path]).some((p) => location.pathname === p || location.pathname.startsWith(p + "/"));
                    const linhas = [...ITENS_RESUMO_FINANCEIRO, null, ITEM_CONFIG_FINANCEIRO];
                    return (
                      <div key={item.name}>
                        <div className="space-y-0.5">
                          {linhas.map((it) => {
                            if (!it) {
                              const Ic = ITEM_AVANCADO_FINANCEIRO.icon;
                              return (
                                <button key="avancado" type="button" aria-pressed={modoFinanceiro === "avancado"} onClick={() => { escolherModoFinanceiro(modoFinanceiro === "avancado" ? "resumo" : "avancado"); setIsMobileSidebarOpen(false); }} className={`w-full flex items-center gap-2.5 px-3 py-2 text-xs font-bold rounded-[var(--radius-control)] cursor-pointer border-none text-left transition-colors ${modoFinanceiro === "avancado" ? "bg-[var(--color-primary-blue)]/10 text-[var(--color-primary-blue)]" : "bg-transparent text-[var(--color-text-muted)] hover:text-[var(--color-text-primary)] hover:bg-[var(--color-surface-sunken)]"}`}>
                                  <Ic className="w-4 h-4 shrink-0" />
                                  <span className="truncate">{t(ITEM_AVANCADO_FINANCEIRO.title)}</span>
                                </button>
                              );
                            }
                            const Ic = it.icon; const sel = modoFinanceiro !== "avancado" && subAtivo(it); // com o Avançado ligado, só ele fica marcado
                            return (
                              <Link key={it.path} to={it.path} onClick={() => { escolherModoFinanceiro("resumo"); setIsMobileSidebarOpen(false); }} className={`flex items-center gap-2.5 px-3 py-2 text-xs font-bold rounded-[var(--radius-control)] transition-colors ${sel ? "bg-[var(--color-primary-blue)] !text-[var(--faixa-sobre-destaque)] shadow-md shadow-[var(--color-primary-blue)]/25" : "text-[var(--color-text-muted)] hover:text-[var(--color-text-primary)] hover:bg-[var(--color-surface-sunken)]"}`}>
                                <Ic className="w-4 h-4 shrink-0" />
                                <span className="truncate">{t(it.title)}</span>
                              </Link>
                            );
                          })}
                        </div>
                      </div>
                    );
                  }

                  if (item.path === "/app/crm/pipeline" && pipelineFunis.length > 1 && !isSidebarCollapsed) {
                    const expanded = funisOpen;
                    return (
                      <div key={item.name}>
                        <div className="flex items-center gap-0.5">
                          <Link to={item.path} onClick={() => setIsMobileSidebarOpen(false)} className="block flex-1 min-w-0">
                            {btnContent}
                          </Link>
                          <button
                            type="button"
                            aria-label={t("Escolher funil")}
                            aria-expanded={expanded}
                            onClick={() => setFunisOpen(!expanded)}
                            className="p-2 rounded-[var(--radius-control)] cursor-pointer border-none bg-transparent text-[var(--color-text-faint)] hover:text-[var(--color-text-primary)] hover:bg-[var(--color-surface-sunken)]"
                          >
                            <ChevronDown className={`w-3.5 h-3.5 transition-transform ${expanded ? "rotate-180" : ""}`} />
                          </button>
                        </div>
                        {expanded && (
                          <div className="ml-6 mt-0.5 mb-1 pl-2 border-l border-[var(--color-border-default)] space-y-0.5">
                            {pipelineFunis.map((f: any) => {
                              const sel = isActive && (activeFunilParam ? activeFunilParam === f.id : f.id === pipelineFunis[0].id);
                              return (
                                <button
                                  key={f.id}
                                  type="button"
                                  onClick={() => { navigate(`${item.path}?funil=${encodeURIComponent(f.id)}`); setIsMobileSidebarOpen(false); }}
                                  className={`w-full text-left truncate px-2.5 py-1.5 text-[11px] font-semibold rounded-[var(--radius-control)] cursor-pointer border-none transition-colors ${sel ? "bg-[var(--color-primary-blue)]/10 text-[var(--color-primary-blue)]" : "bg-transparent text-[var(--color-text-muted)] hover:text-[var(--color-text-primary)] hover:bg-[var(--color-surface-sunken)]"}`}
                                >
                                  {f.nome || f.name}
                                </button>
                              );
                            })}
                          </div>
                        )}
                      </div>
                    );
                  }

                  return (
                    <Link
                      key={item.name}
                      to={item.path}
                      title={isSidebarCollapsed ? t(item.name) : undefined}
                      onClick={() => setIsMobileSidebarOpen(false)}
                      className="block"
                    >
                      {btnContent}
                    </Link>
                  );
                })}
              </div>
              );
          };
          const scrollSections = visibleSections.filter((sec) => !PINNED_SECTION_TITLES.includes(sec.title));
          const pinnedSections = visibleSections.filter((sec) => PINNED_SECTION_TITLES.includes(sec.title));
          return (
            <>
              <div className="flex-1 overflow-y-auto py-4 px-3 space-y-6 scrollbar-thin">
                {scrollSections.map((sec, i) => renderSection(sec, i))}
              </div>
              {pinnedSections.length > 0 && (
                <div className="shrink-0 max-h-[45%] overflow-y-auto scrollbar-thin px-3 py-3 space-y-3 border-t border-[var(--color-border-subtle)]">
                  {pinnedSections.map((sec, i) => renderSection(sec, 1000 + i))}
                </div>
              )}
            </>
          );
        })()}

      </aside>
    </>
  );
}

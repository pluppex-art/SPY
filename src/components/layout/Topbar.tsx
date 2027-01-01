import { TenantSwitcher } from "./TenantSwitcher";
import { useState, useRef, useEffect, useMemo } from "react";
import { useNavigate } from "react-router-dom";
import { useAuth } from "../../contexts/AuthContext";
import { useData } from "../../contexts/DataContext";
import { VisaoDosDados } from "./VisaoDosDados";
import type { Notification } from "../../contexts/DataContextTypes";
import { useLocalization } from "../../contexts/LocalizationContext";
import { Card } from "../ui/card";
import { EmptyState } from "../ui/empty-state";
import { CommandPalette } from "../CommandPalette";
import { Logo } from "../ui/Logo";
import { marcaNaFaixa } from "../../lib/theme";
import { AvisoDaLista } from "../ui/AvisoDaLista";
import { destinoDoAviso } from "../../lib/linksDoAviso";
import { AgenteSecretoConexao } from "../AgenteSecretoConexao";
import { Sun, Moon, ArrowLeft, Bell, Users, Settings2, AlertCircle, CheckCheck, Trash2, X } from "lucide-react";

interface TopbarProps {
  isSidebarCollapsed: boolean;
  setIsSidebarCollapsed: (val: boolean) => void;
  isMobileSidebarOpen: boolean;
  setIsMobileSidebarOpen: (val: boolean) => void;
  /** Tela do PDV: sem menu lateral e sem busca; ganha o botão de volta ao Painel de Vendas. */
  modoPdv?: boolean;
}

// "category" nunca existiu como coluna em public.notifications — as abas
// CRM/Financeiro/Sistema filtravam um campo que nunca persistia. Simplificado
// pra usar só o que a tabela de fato tem: lida/não lida.
type NotificationTab = "todas" | "unread";

/** "Hoje, 09:00" / "Ontem" / "12 mar" — a partir de created_at (timestamptz real). */
function formatNotificationTime(iso: string): string {
  const d = new Date(iso);
  if (isNaN(d.getTime())) return "";
  const now = new Date();
  const startOfDay = (x: Date) => new Date(x.getFullYear(), x.getMonth(), x.getDate()).getTime();
  const diffDays = Math.round((startOfDay(d) - startOfDay(now)) / 86400000);
  const time = d.toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" });
  if (diffDays === 0) return time;
  if (diffDays === -1) return "Ontem";
  return d.toLocaleDateString("pt-BR", { day: "2-digit", month: "short" });
}

function dayLabel(iso: string): string {
  const d = new Date(iso);
  if (isNaN(d.getTime())) return "Anteriores";
  const startOfDay = (x: Date) => new Date(x.getFullYear(), x.getMonth(), x.getDate()).getTime();
  const diffDays = Math.round((startOfDay(d) - startOfDay(new Date())) / 86400000);
  if (diffDays === 0) return "Hoje";
  if (diffDays === -1) return "Ontem";
  return d.toLocaleDateString("pt-BR", { day: "2-digit", month: "long" });
}

interface NotificationGroup {
  key: string;
  items: Notification[]; // mais recente primeiro
}

/** Agrupa por dia e, dentro do dia, junta notificações com o mesmo título (ex.: 8x "Nova Tarefa"). */
function groupNotifications(list: Notification[]): { day: string; groups: NotificationGroup[] }[] {
  const days: { day: string; groups: NotificationGroup[] }[] = [];
  for (const n of list) {
    const label = dayLabel(n.created_at);
    let day = days.find((d) => d.day === label);
    if (!day) {
      day = { day: label, groups: [] };
      days.push(day);
    }
    const key = `${label}|${n.title}|${n.type || ""}`;
    const group = day.groups.find((g) => g.key === key);
    if (group) group.items.push(n);
    else day.groups.push({ key, items: [n] });
  }
  return days;
}

export function Topbar({
  isSidebarCollapsed,
  setIsSidebarCollapsed,
  isMobileSidebarOpen,
  setIsMobileSidebarOpen,
  modoPdv = false,
}: TopbarProps) {
  const navigate = useNavigate();
  const { user, logout, activeTenantName } = useAuth();
  const {
    notifications,
    markNotificationAsRead,
    markAllNotificationsAsRead,
    deleteNotifications,
    clearAllNotifications,
    theme,
    toggleTheme,
    appSettings,
    tenantPrimaryColor,
  } = useData();
  const { t } = useLocalization();

  const [isNotificationsOpen, setIsNotificationsOpen] = useState(false);
  const [isUserMenuOpen, setIsUserMenuOpen] = useState(false);
  const [activeTab, setActiveTab] = useState<NotificationTab>("todas");
  const [expandedGroups, setExpandedGroups] = useState<Set<string>>(new Set());
  const [confirmingClear, setConfirmingClear] = useState(false);

  const notificationsRef = useRef<HTMLDivElement>(null);
  const userMenuRef = useRef<HTMLDivElement>(null);

  const toggleNotifications = () => {
    setConfirmingClear(false);
    setIsNotificationsOpen((prev) => {
      if (!prev) setIsUserMenuOpen(false);
      return !prev;
    });
  };

  const toggleUserMenu = () => {
    setIsUserMenuOpen((prev) => {
      if (!prev) setIsNotificationsOpen(false);
      return !prev;
    });
  };

  useEffect(() => {
    if (!isNotificationsOpen && !isUserMenuOpen) return;

    const handleClickOutside = (e: MouseEvent | TouchEvent) => {
      const target = e.target as Node;
      if (
        isNotificationsOpen &&
        notificationsRef.current &&
        !notificationsRef.current.contains(target)
      ) {
        setIsNotificationsOpen(false);
      }
      if (
        isUserMenuOpen &&
        userMenuRef.current &&
        !userMenuRef.current.contains(target)
      ) {
        setIsUserMenuOpen(false);
      }
    };

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setIsNotificationsOpen(false);
        setIsUserMenuOpen(false);
      }
    };

    document.addEventListener("mousedown", handleClickOutside);
    document.addEventListener("touchstart", handleClickOutside);
    document.addEventListener("keydown", handleKeyDown);

    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
      document.removeEventListener("touchstart", handleClickOutside);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [isNotificationsOpen, isUserMenuOpen]);

  // Nome/avatar do usuário e da empresa vêm do Supabase (public.users via
  // AuthContext, app_settings via DataContext) — reativos automaticamente,
  // sem localStorage nem eventos customizados.
  // Achado de UX 2026-09-21: fallback usava um nome de pessoa real e "SPY.
  // Corp" — se os dados ainda não carregaram, qualquer cliente via o nome de
  // outra pessoa (aparentemente do desenvolvedor) como se fosse o dele.
  const liveProfile = { name: user?.name || "Usuário", avatar: user?.avatarUrl || null };
  const liveEmpresaName = appSettings?.empresa_dados?.nomeFantasia || user?.tenantName || "Minha Empresa";

  const unreadNotifications = notifications.filter((n) => !n.is_read).length;
  const userInitials = liveProfile.name ? liveProfile.name.substring(0, 2).toUpperCase() : "US";

  const handleLogout = () => {
    logout();
    navigate("/login");
  };

  const filteredNotifications = activeTab === "unread" ? notifications.filter((n) => !n.is_read) : notifications;
  const groupedByDay = useMemo(() => groupNotifications(filteredNotifications), [filteredNotifications]);

  const toggleGroup = (key: string) =>
    setExpandedGroups((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });

  const openNotification = (n: Notification) => {
    markNotificationAsRead(n.id);
    const target = destinoDoAviso(n.title, n.link_url);
    if (target) {
      navigate(target);
      setIsNotificationsOpen(false);
    }
  };

  return (
    <>
    <header className="faixa-marca h-16 max-md:h-14 border-b border-[var(--color-border-default)] flex items-center justify-between px-6 max-md:px-4 z-40 shrink-0 select-none">
      <div className="flex items-center gap-4 max-md:gap-2.5 flex-1 min-w-0">
        {/* Marca no mobile: só o logo (o nome da empresa fica no menu) — evita
            quebra de linha/reticências na barra. */}
        <div className="flex sm:hidden items-center h-10 pl-1 min-w-0">
          <Logo variant="icon" size={26} color={marcaNaFaixa(tenantPrimaryColor).cor} tone={marcaNaFaixa(tenantPrimaryColor).tone} />
          <span className="sr-only">{activeTenantName || user?.tenantName || "SPY"}</span>
        </div>

        {/* Master / parceiro: troca de empresa no celular (lista em tela cheia). */}
        <TenantSwitcher variante="mobile" />

        {!modoPdv && (
          <div className="max-md:w-0 max-md:h-0 md:block">
            <CommandPalette />
          </div>
        )}
      </div>

      <div className="flex items-center gap-4 max-md:gap-2.5 sm:gap-5 shrink-0">
        <TenantSwitcher variante="desktop" />
        {modoPdv && (
          <button
            type="button"
            onClick={() => navigate("/app/varejo/dashboard")}
            className="h-9 px-3 inline-flex items-center gap-1.5 rounded-xl text-xs font-bold text-[var(--color-text-primary)] bg-[var(--color-surface-sunken)] hover:bg-[var(--color-border-default)] transition-colors cursor-pointer border-none whitespace-nowrap"
            title="Voltar ao Painel de Vendas"
          >
            <ArrowLeft className="w-3.5 h-3.5" /> Painel de Vendas
          </button>
        )}
        <VisaoDosDados className="max-md:hidden" />
        <button
          type="button"
          onClick={() => navigate("/app/sobre")}
          className="max-md:hidden p-1.5 bg-[var(--color-surface-sunken)] hover:bg-[var(--color-border-default)] rounded-xl max-md:rounded-full transition-colors cursor-pointer border-none max-md:w-10 max-md:h-10 max-md:flex max-md:items-center max-md:justify-center max-md:bg-transparent"
          title="Conheça o SPY"
          aria-label="Conheça o SPY"
        >
          <Logo variant="icon" size={22} color={marcaNaFaixa(tenantPrimaryColor).cor} tone={marcaNaFaixa(tenantPrimaryColor).tone} />
        </button>
        <button
          type="button"
          onClick={() => toggleTheme()}
          className="p-2 text-[var(--color-text-muted)] hover:text-[var(--color-text-primary)] bg-[var(--color-surface-sunken)] hover:bg-[var(--color-border-default)] rounded-xl max-md:rounded-full transition-colors cursor-pointer border-none max-md:w-10 max-md:h-10 max-md:flex max-md:items-center max-md:justify-center max-md:bg-transparent max-md:shadow-none max-md:border-none"
          title={t("Alternar Tema (Light/Dark)")}
        >
          <span key={theme} className="troca-de-tema">{theme === "dark" ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}</span>
        </button>

        <div ref={notificationsRef} className="relative">
          <button
            type="button"
            onClick={toggleNotifications}
            className={`text-[var(--color-text-muted)] hover:text-[var(--color-text-primary)] transition-all relative p-2 rounded-xl max-md:rounded-full border border-transparent cursor-pointer max-md:w-10 max-md:h-10 max-md:flex max-md:items-center max-md:justify-center max-md:bg-transparent max-md:shadow-none max-md:border-none ${
              isNotificationsOpen
                ? "bg-[var(--color-surface-sunken)] text-[var(--color-text-primary)] shadow-sm"
                : unreadNotifications > 0
                ? "bg-white/15 text-[var(--color-text-primary)] border-white/25"
                : "hover:bg-[var(--color-surface-sunken)]"
            }`}
            title={t("Notificações")}
          >
            <span key={unreadNotifications} className={unreadNotifications > 0 ? "sino--novo" : "inline-flex"}><Bell className="w-4 h-4" /></span>
            {unreadNotifications > 0 && (
              <span key={`contagem-${unreadNotifications}`} className="contagem-nova absolute -top-1 -right-1 min-w-[18px] h-[18px] px-1 flex items-center justify-center rounded-full bg-[var(--color-primary-blue)] text-[9px] font-black text-[var(--faixa-sobre-destaque)] shadow-xs">
                {unreadNotifications}
              </span>
            )}
          </button>

          {isNotificationsOpen && (
            <Card className="faixa-marca-reset fixed left-4 right-4 sm:left-auto sm:right-4 md:absolute md:left-auto md:right-0 top-14 md:top-full md:mt-3 md:w-[440px] bg-[var(--color-surface-elevated)] border border-[var(--color-border-default)] shadow-2xl z-50 overflow-hidden animate-in fade-in slide-in-from-top-3 duration-200">
                {/* Header */}
                <div className="p-4 border-b border-[var(--color-border-subtle)] flex justify-between items-center bg-[var(--color-surface-sunken)]">
                  <div className="flex items-center gap-2">
                    <div className="w-7 h-7 rounded-lg bg-[var(--color-primary-blue)]/10 flex items-center justify-center">
                      <Bell className="w-3.5 h-3.5 text-[var(--color-primary-blue)]" />
                    </div>
                    <div>
                      <h4 className="text-xs font-black uppercase tracking-wider text-[var(--color-text-primary)]">
                        {t("Central de Notificações")}
                      </h4>
                      <p className="text-[10px] text-[var(--color-text-muted)]">
                        {unreadNotifications} {t(unreadNotifications === 1 ? "pendente de leitura" : "pendentes de leitura")}
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center gap-3">
                    {unreadNotifications > 0 && (
                      <button
                        type="button"
                        onClick={() => markAllNotificationsAsRead()}
                        className="text-[11px] text-[var(--color-primary-blue)] font-bold hover:underline flex items-center gap-1 cursor-pointer bg-transparent border-none"
                      >
                        <CheckCheck className="w-3.5 h-3.5" /> {t("Ler todas")}
                      </button>
                    )}
                    {notifications.length > 0 &&
                      (confirmingClear ? (
                        <span className="flex items-center gap-1.5 text-[11px]">
                          <button
                            type="button"
                            onClick={() => {
                              clearAllNotifications();
                              setConfirmingClear(false);
                            }}
                            className="font-bold text-rose-500 hover:underline cursor-pointer bg-transparent border-none"
                          >
                            {t("Confirmar")}
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmingClear(false)}
                            className="text-[var(--color-text-muted)] hover:underline cursor-pointer bg-transparent border-none"
                          >
                            {t("Cancelar")}
                          </button>
                        </span>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setConfirmingClear(true)}
                          className="text-[11px] text-[var(--color-text-muted)] hover:text-rose-500 font-bold flex items-center gap-1 cursor-pointer bg-transparent border-none transition-colors"
                          title={t("Apagar todas as notificações")}
                        >
                          <Trash2 className="w-3.5 h-3.5" /> {t("Limpar")}
                        </button>
                      ))}
                  </div>
                </div>

                {/* Tabs filter */}
                <div className="flex items-center gap-1 p-2 border-b border-[var(--color-border-subtle)] bg-[var(--color-surface-elevated)] overflow-x-auto scrollbar-none">
                  {[
                    { id: "todas" as const, label: "Todas", count: notifications.length },
                    { id: "unread" as const, label: "Não lidas", count: unreadNotifications },
                  ].map((tab) => (
                    <button
                      key={tab.id}
                      type="button"
                      onClick={() => setActiveTab(tab.id)}
                      className={`px-2.5 py-1 rounded-md text-[10px] font-bold uppercase transition-all shrink-0 cursor-pointer border-none flex items-center gap-1.5 ${
                        activeTab === tab.id
                          ? "bg-[var(--color-primary-blue)] text-white shadow-xs"
                          : "bg-[var(--color-surface-sunken)] text-[var(--color-text-muted)] hover:text-[var(--color-text-primary)]"
                      }`}
                    >
                      {t(tab.label)}
                      {tab.count > 0 && (
                        <span className={`px-1 rounded-full text-[8px] font-mono ${activeTab === tab.id ? "bg-white/25 text-white" : "bg-[var(--color-border-default)] text-[var(--color-text-muted)]"}`}>
                          {tab.count}
                        </span>
                      )}
                    </button>
                  ))}
                </div>

                {/* Notifications List */}
                <div className="max-h-[420px] overflow-y-auto scrollbar-thin">
                  {groupedByDay.length > 0 ? (
                    groupedByDay.map(({ day, groups }) => (
                      <div key={day}>
                        <div className="sticky top-0 z-10 px-4 py-1.5 text-[10px] font-black uppercase tracking-wider text-[var(--color-text-muted)] bg-[var(--color-surface-sunken)] border-b border-[var(--color-border-subtle)]">
                          {day}
                        </div>
                        <div className="flex flex-col gap-2 p-2">
                          {groups.map((g) => {
                            const latest = g.items[0];
                            const count = g.items.length;
                            const unread = g.items.filter((i) => !i.is_read).length;
                            const expanded = expandedGroups.has(g.key);
                            const rows = count > 1 && expanded ? g.items : [latest];

                            return (
                              <div key={g.key} className="flex flex-col gap-2">
                                {rows.map((n, idx) => (
                                  <AvisoDaLista
                                    key={n.id}
                                    titulo={n.title}
                                    descricao={n.description}
                                    tipo={n.type}
                                    hora={formatNotificationTime(n.created_at)}
                                    naoLida={!n.is_read}
                                    quantidade={idx === 0 && !expanded ? count : 1}
                                    temDestino={!!destinoDoAviso(n.title, n.link_url)}
                                    onAbrir={() => openNotification(n)}
                                    rotuloExcluir={count > 1 && !expanded ? t("Excluir grupo") : t("Excluir")}
                                    onExcluir={() => deleteNotifications(count > 1 && !expanded ? g.items.map((i) => i.id) : [n.id])}
                                    mais={idx === 0 && count > 1 ? {
                                      aberto: expanded,
                                      rotulo: expanded ? t("Recolher") : `${t("Ver mais")} ${count - 1}${unread > 0 ? ` · ${unread} ${t("não lidas")}` : ""}`,
                                      alternar: () => toggleGroup(g.key),
                                    } : undefined}
                                  />
                                ))}
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    ))
                  ) : (
                    <EmptyState
                      icon={Bell}
                      title="Nenhuma notificação"
                      description="Você será avisado aqui quando algo precisar da sua atenção."
                      className="border-0 bg-transparent py-10"
                    />
                  )}
                </div>
              </Card>
          )}
        </div>

        {/* Aviso do Assessor Secreto do próprio usuário: só aparece quando a sessão dele caiu. */}
        <AgenteSecretoConexao />

        <div className="flex items-center gap-3 pl-4 sm:pl-6 border-l border-[var(--color-border-default)] max-md:border-none max-md:pl-0">
          <div className="text-right hidden sm:block">
            <p className="text-xs font-bold text-[var(--color-text-primary)] leading-tight">{liveProfile.name}</p>
            <p className="text-[10px] text-[var(--color-primary-blue)] font-bold uppercase tracking-wider">{liveEmpresaName}</p>
          </div>
          <div ref={userMenuRef} className="relative">
            <div
              onClick={toggleUserMenu}
              className="w-9 h-9 max-md:w-10 max-md:h-10 max-md:text-xs max-md:shadow-none rounded-xl max-md:rounded-full bg-[var(--color-primary-blue)] flex items-center justify-center text-xs font-bold text-[var(--faixa-sobre-destaque)] hover:opacity-90 transition-all cursor-pointer shadow-xs overflow-hidden border border-[var(--color-border-default)]"
            >
              {liveProfile.avatar ? (
                <img src={liveProfile.avatar} alt={liveProfile.name} className="w-full h-full object-cover" />
              ) : (
                userInitials
              )}
            </div>
            {isUserMenuOpen && (
              <div className="absolute top-full right-0 pt-2 w-48 z-50">
                  <div className="faixa-marca-reset bg-[var(--color-surface-elevated)] border border-[var(--color-border-default)] rounded-xl shadow-xl p-1 animate-in fade-in slide-in-from-top-2">
                    <button
                      type="button"
                      onClick={() => { setIsUserMenuOpen(false); navigate("/app/configuracoes/usuario/perfil"); }}
                      className="w-full flex items-center gap-2.5 px-3 py-2 text-xs font-bold text-[var(--color-text-muted)] hover:text-[var(--color-text-primary)] hover:bg-[var(--color-surface-sunken)] rounded-lg transition-colors cursor-pointer border-none bg-transparent text-left"
                    >
                      <Users className="w-3.5 h-3.5" /> {t("Meu Perfil")}
                    </button>
                    <button
                      type="button"
                      onClick={() => { setIsUserMenuOpen(false); navigate("/app/configuracoes/usuario/preferencias"); }}
                      className="w-full flex items-center gap-2.5 px-3 py-2 text-xs font-bold text-[var(--color-text-muted)] hover:text-[var(--color-text-primary)] hover:bg-[var(--color-surface-sunken)] rounded-lg transition-colors cursor-pointer border-none bg-transparent text-left"
                    >
                      <Settings2 className="w-3.5 h-3.5" /> {t("Preferências")}
                    </button>
                    <div className="h-px bg-[var(--color-border-subtle)] my-1"></div>
                    <button
                      type="button"
                      onClick={() => { setIsUserMenuOpen(false); handleLogout(); }}
                      className="w-full flex items-center gap-2.5 px-3 py-2 text-xs font-bold text-rose-500 hover:bg-rose-500/10 rounded-lg transition-colors cursor-pointer border-none bg-transparent text-left"
                    >
                      <AlertCircle className="w-3.5 h-3.5" /> {t("Sair da Conta")}
                    </button>
                  </div>
                </div>
            )}
          </div>
        </div>
      </div>
    </header>
    <VisaoDosDados className="md:hidden self-start mx-4 mt-2 shrink-0" />
    </>
  );
}

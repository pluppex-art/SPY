import { useEdgeSwipeBack } from "../hooks/useSwipeGestures";
import { setSaleSoundEnabled } from "../lib/notifications";
import { useState, useEffect, Suspense } from "react";
import { prefetchMainRoutes } from "../lib/prefetchRoutes";
import { Navigate, Outlet, useLocation, useNavigate } from "react-router-dom";
import { toast } from "sonner";
import { modulosDoCargo, cargoPermiteModulo, moduloDaRota } from "../lib/accessControl";
import { useAuth } from "../contexts/AuthContext";
import { Sidebar } from "./layout/Sidebar";
import { Topbar } from "./layout/Topbar";
import { MobileNav } from "./layout/MobileNav";
import { ErrorBoundary } from "./ErrorBoundary";
import { AuroraWidget } from "./ui/AuroraWidget";
import { OnboardingWizard } from "./OnboardingWizard";
import { WhatsAppPairingModal } from "./WhatsAppPairingModal";
import { SDRWebhookModal } from "./ui/modals/crm/SDRWebhookModal";
import { useData } from "../contexts/DataContextTypes";
import { BillingBanner, SuspendedScreen, useIsBlocked } from "./BillingGate";
import { InstallAppPrompt } from "./InstallAppPrompt";
import { AvisosDoCelular } from "./AvisosDoCelular";
import { TelaCarregando } from "./ui/TelaCarregando";
import { PilhaDeAvisos } from "../lib/avisos";
import { useEntradaDaTela, telaDoCaminho } from "../hooks/useEntradaDaTela";
import { useBloqueios } from "../hooks/useBloqueios";
import { produtoBloqueadoNaRota, mostraCadeado, rotaEscondida } from "../lib/travas";
import { ModuloBloqueado } from "./ModuloBloqueado";
import { estaNoModoAurora } from "../lib/modoAurora";
import { ArrowLeft } from "lucide-react";
import { avisarAuroraDaTela, lerComandoAbrir, lerComandoMenu, montarTela } from "../lib/pontenteAurora";

/**
 * Acesso por perfil às páginas: o que o cargo não libera (e some do menu) também não abre digitando o endereço.
 * Mesma regra do menu (lib/accessControl). Master não é restringido; rota sem módulo no menu fica livre.
 */
function AcessoPorPerfil({ children }: { children: React.ReactElement }) {
  const { user } = useAuth();
  const { cargos } = useData();
  const { pathname } = useLocation();
  const modulo = moduloDaRota(pathname);
  const bloqueado = !!user && !user.isMaster && !!modulo && !cargoPermiteModulo(modulosDoCargo(user, cargos as any[]), modulo);
  useEffect(() => {
    if (bloqueado) toast.info("Seu perfil não tem acesso a esta página.");
  }, [bloqueado, pathname]);
  return bloqueado ? <Navigate to="/app" replace /> : children;
}

/** Produto que falta à empresa: escondido volta ao início; com o cadeado ligado, a página aparece ao fundo do pop-up. */
function CadeadoDoProduto({ children }: { children: React.ReactElement }) {
  const { pathname } = useLocation();
  const { valem, modulos } = useBloqueios();
  const modulo = valem ? produtoBloqueadoNaRota(modulos, pathname) : null;
  if (valem && rotaEscondida(modulos, pathname)) return <Navigate to="/app" replace />;
  return modulo && mostraCadeado(modulos, modulo) ? <ModuloBloqueado modulo={modulo}>{children}</ModuloBloqueado> : children;
}

export default function Layout() {
  const location = useLocation();
  const { informarRota } = useData();
  useEffect(() => { informarRota(location.pathname); }, [location.pathname, informarRota]);
  const navigate = useNavigate();
  const { user, isModuleEnabled } = useAuth();
  const { theme } = useData();

  const [isSidebarCollapsed, setIsSidebarCollapsed] = useState(false);
  const [isMobileSidebarOpen, setIsMobileSidebarOpen] = useState(false);
  const [isMobileMoreOpen, setIsMobileMoreOpen] = useState(false);

  useEffect(() => { prefetchMainRoutes(); }, []);
  useEffect(() => { setSaleSoundEnabled(user?.preferences?.saleSound === true); }, [user?.preferences?.saleSound]);

  // Arrastar da borda esquerda = voltar (celular/tablet). Com um modal ou a folha "Mais" aberta não faz
  // nada (elas têm o próprio gesto de fechar); sem histórico pra voltar também não faz nada.
  useEdgeSwipeBack(() => {
    if (window.innerWidth >= 1024) return;
    if (document.querySelector('[role="dialog"][aria-modal="true"]')) return;
    if ((window.history.state?.idx ?? 0) > 0) navigate(-1);
  });
  const [isSDRWebhookOpen, setIsSDRWebhookOpen] = useState(false);
  const isBlocked = useIsBlocked();
  const telaRef = useEntradaDaTela<HTMLDivElement>(location.pathname);
  // PDV abre em tela única: sem menu lateral nem barra de navegação do celular. A volta é pelo botão "Painel de Vendas" no topo.
  const modoPdv = location.pathname.startsWith("/app/varejo/vendas");
  // Dentro da moldura da Aurora: a Aurora já tem menu, busca, conversa e avisos; aqui fica só o conteúdo da tela.
  const modoAurora = estaNoModoAurora();
  // Ponte com a Aurora: avisa em que tela o SPY está e obedece ao pedido "abrir tela" (só caminhos /app/...).
  useEffect(() => {
    if (!modoAurora) return;
    avisarAuroraDaTela(montarTela(location.pathname, moduloDaRota(location.pathname)));
  }, [modoAurora, location.pathname]);
  useEffect(() => {
    if (!modoAurora) return;
    const ouvir = (e: MessageEvent) => {
      const caminho = lerComandoAbrir(e.origin, e.data);
      if (caminho) navigate(caminho);
      else if (lerComandoMenu(e.origin, e.data)) setIsMobileSidebarOpen(true);
    };
    window.addEventListener("message", ouvir);
    return () => window.removeEventListener("message", ouvir);
  }, [modoAurora, navigate]);
  const temParaVoltar = (window.history.state?.idx ?? 0) > 0;

  useEffect(() => {
    if (!user) navigate("/login");
  }, [user, navigate]);

  return (
    <div className="app-vivo h-dvh overflow-hidden bg-[var(--color-surface)] text-[var(--color-text-primary)] font-sans flex transition-all">
      <span key={telaDoCaminho(location.pathname)} className="barra-de-rota" aria-hidden="true" />
      {!modoPdv && (
        <Sidebar
          sempreGaveta={modoAurora}
          isSidebarCollapsed={isSidebarCollapsed}
          setIsSidebarCollapsed={setIsSidebarCollapsed}
          isMobileSidebarOpen={isMobileSidebarOpen}
          setIsMobileSidebarOpen={setIsMobileSidebarOpen}
          setIsSDRWebhookOpen={setIsSDRWebhookOpen}
        />
      )}

      <main className="flex-1 flex flex-col min-w-0 overflow-hidden relative">
        <div className="absolute top-[-300px] right-[-100px] w-[800px] h-[800px] bg-blue-600/5 blur-[150px] rounded-full pointer-events-none"></div>

        {modoAurora ? (
          temParaVoltar && (
            <div className="flex-none px-3 pt-2">
              <button
                type="button"
                onClick={() => navigate(-1)}
                className="inline-flex items-center gap-1.5 h-10 px-3 rounded-full text-sm text-[var(--color-text-secondary)] bg-white/[0.05] hover:bg-white/[0.09] transition-colors"
              >
                <ArrowLeft size={16} aria-hidden="true" /> Voltar
              </button>
            </div>
          )
        ) : (
          <Topbar
            isSidebarCollapsed={isSidebarCollapsed}
            setIsSidebarCollapsed={setIsSidebarCollapsed}
            isMobileSidebarOpen={isMobileSidebarOpen}
            setIsMobileSidebarOpen={setIsMobileSidebarOpen}
            modoPdv={modoPdv}
          />
        )}

        <BillingBanner />
        {!modoAurora && <InstallAppPrompt />}
        {!modoAurora && <AvisosDoCelular />}

        <div ref={telaRef} className={`flex-1 min-h-0 relative ${location.pathname.includes("/messaging") || location.pathname.includes("/mensageria") ? "overflow-clip p-1 pb-[calc(5rem+env(safe-area-inset-bottom))] md:p-2 md:pb-[calc(5rem+env(safe-area-inset-bottom))] lg:pb-2.5" : "overflow-y-auto overscroll-contain p-4 md:px-8 md:pt-4 md:pb-[calc(6rem+env(safe-area-inset-bottom))] pb-[calc(6rem+env(safe-area-inset-bottom))] lg:pb-8"}${modoAurora ? " !pb-[calc(1.5rem+env(safe-area-inset-bottom))]" : ""}`}>
          <ErrorBoundary resetKey={location.pathname}>
            <Suspense fallback={<TelaCarregando />}>
              {isBlocked ? <SuspendedScreen /> : <AcessoPorPerfil><CadeadoDoProduto><Outlet /></CadeadoDoProduto></AcessoPorPerfil>}
            </Suspense>
          </ErrorBoundary>
        </div>
      </main>

      {!modoPdv && !modoAurora && (
        <MobileNav
          isMobileMoreOpen={isMobileMoreOpen}
          setIsMobileMoreOpen={setIsMobileMoreOpen}
          setIsSDRWebhookOpen={setIsSDRWebhookOpen}
        />
      )}
      <SDRWebhookModal isOpen={isSDRWebhookOpen} onClose={() => setIsSDRWebhookOpen(false)} />

      {/* Aurora era restrita a usuários master (G-TECH) porque as ferramentas de escrita
          (calendário/WhatsApp) estavam hardcoded pro tenant da G-TECH. Liberada aqui pra
          qualquer tenant com o módulo "aurora" ativo — a parametrização por tenant das
          ferramentas de escrita está sendo feita em paralelo (n8n / backend); até isso
          terminar, tenants não-master verão o widget mas chamadas à Aurora pessoal ainda
          são bloqueadas no backend (server.ts, rota /api/ai/aurora-chat, checagem is_master). */}
      {/* A Aurora aparece para TODOS os usuários da empresa: só depende do módulo da empresa, nunca do cargo. */}
      {isModuleEnabled("aurora") && !modoAurora && <AuroraWidget />}
      <OnboardingWizard />
      <WhatsAppPairingModal />

      <PilhaDeAvisos theme={theme} />
    </div>
  );
}

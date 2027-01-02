import { useEffect, lazy, Suspense } from "react";
import { BrowserRouter as Router, Routes, Route, Navigate, Outlet, useLocation } from "react-router-dom";
import { AI_OUTSIDE_AURORA_ENABLED } from "./lib/featureFlags";
import { requestNotificationPermission } from "./lib/notifications";
import { ensurePushSubscription } from "./lib/push";
import { LpRedirect } from "./pages/landing/LpRedirect";
import { TelaCarregando } from "./components/ui/TelaCarregando";
const LandingPage = lazy(() => import("./pages/landing/LandingPage"));
const ModulosDaEmpresa = lazy(() => import("./pages/settings/ModulosDaEmpresa"));
const CerebroOrbital = lazy(() => import("./pages/ia/CerebroOrbital"));
const VendaEspiao = lazy(() => import("./pages/vendas/VendaEspiao"));
const VendaRecuperacao = lazy(() => import("./pages/vendas/VendaRecuperacao"));
const VendaVideo = lazy(() => import("./pages/vendas/VendaVideo"));
const VendaDireta = lazy(() => import("./pages/vendas/VendaDireta"));
// Lazy: páginas públicas de marketing/institucionais, sem dependência do app autenticado — ficam no
// próprio chunk pra quem visita /landing não baixar o bundle inteiro do CRM.
const PoliticaPrivacidade = lazy(() => import("./pages/landing/pages/PoliticaPrivacidade"));
const Termos = lazy(() => import("./pages/landing/pages/Termos"));
const Contrato = lazy(() => import("./pages/landing/pages/Contrato"));
const Contato = lazy(() => import("./pages/landing/pages/Contato"));
// "Central de Receita" — redesenho do Dashboard principal (/app/dashboard),
// pedido explícito do usuário. O Dashboard.tsx antigo continua no repo (não
// apagado) só não está mais roteado aqui — reversível se precisar. As outras
// 5 telas da suíte (Mapa da Receita, Oportunidades, Vazamentos, Inteligência
// Aurora, Previsão & Decisão) vivem DENTRO dessa mesma página, como abas
// (ver RevenueTabs.tsx) — pedido explícito do usuário de não navegar pra
// rotas separadas — por isso não têm lazy import/rota próprios aqui.
const Dashboard = lazy(() => import("./pages/dashboard/CentralReceita"));
const SobreSpy = lazy(() => import("./pages/common/SobreSpy"));
const PerformanceIA = lazy(() => import("./pages/dashboard/PerformanceIA"));
const ConhecimentoSurfSense = lazy(() => import("./pages/admin/ConhecimentoSurfSense"));
const PainelGeral = lazy(() => import("./pages/clinica/PainelGeral"));
const AgendaMedica = lazy(() => import("./pages/clinica/AgendaMedica"));
const AnaliseFatura = lazy(() => import("./pages/solar/AnaliseFatura"));
const PainelSolar = lazy(() => import("./pages/solar/PainelSolar"));
const Prontuarios = lazy(() => import("./pages/clinica/Prontuarios"));
const Faturamento = lazy(() => import("./pages/clinica/Faturamento"));
const Telemedicina = lazy(() => import("./pages/clinica/Telemedicina"));
const Exames = lazy(() => import("./pages/clinica/Exames"));
const EstatisticasClinicas = lazy(() => import("./pages/clinica/Estatisticas"));
const Pacientes = lazy(() => import("./pages/clinica/Pacientes"));
const Login = lazy(() => import("./pages/auth/Login"));
const ResetPassword = lazy(() => import("./pages/auth/ResetPassword"));
import Layout from "./components/Layout";
import { ProtectedRoute } from "./components/ProtectedRoute";
const Pipeline = lazy(() => import("./pages/crm/Pipeline"));
const Clientes = lazy(() => import("./pages/crm/Clientes"));
const AgendaCRM = lazy(() => import("./pages/crm/AgendaCRM"));
const Contatos = lazy(() => import("./pages/crm/Contatos"));
const Empresas = lazy(() => import("./pages/crm/Empresas"));
const Oportunidades = lazy(() => import("./pages/crm/Oportunidades"));
const Atividades = lazy(() => import("./pages/crm/Atividades"));
const FollowUps = lazy(() => import("./pages/crm/FollowUps"));
const CRMImportacao = lazy(() => import("./pages/crm/Importacao"));
const Tarefas = lazy(() => import("./pages/operative/Tarefas"));
const Produtos = lazy(() => import("./pages/operative/Produtos"));
const Indicadores = lazy(() => import("./pages/operative/Indicadores"));
const RelatoriosExecutivos = lazy(() => import("./pages/crm/RelatoriosExecutivos"));
const Contracts = lazy(() => import("./pages/crm/Contracts"));
const Implementacoes = lazy(() => import("./pages/crm/Implementacoes"));
const ImplementacaoDetalhe = lazy(() => import("./pages/crm/ImplementacaoDetalhe"));
const ImplementacaoRelatorio = lazy(() => import("./pages/crm/ImplementacaoRelatorio"));
const Messaging = lazy(() => import("./pages/crm/Messaging"));
const Automations = lazy(() => import("./pages/marketing/Automations"));
const AdminSaaS = lazy(() => import("./pages/admin/AdminSaaS"));
const PartnersOverview = lazy(() => import("./pages/partners/PartnersOverview"));

const FinanceiroLayout = lazy(() => import("./pages/finance/FinanceiroLayout"));
const FinanceiroVisaoGeral = lazy(() => import("./pages/finance/FinanceiroVisaoGeral"));
const FinanceiroReceitas = lazy(() => import("./pages/finance/FinanceiroReceitas"));
const FinanceiroDespesas = lazy(() => import("./pages/finance/FinanceiroDespesas"));
const FinanceiroFluxoCaixa = lazy(() => import("./pages/finance/FinanceiroFluxoCaixa"));
const FinanceiroTransacoes = lazy(() => import("./pages/finance/FinanceiroTransacoes"));
const FinanceiroCobrancas = lazy(() => import("./pages/finance/FinanceiroCobrancas"));
const FinanceiroNotasFiscais = lazy(() => import("./pages/finance/FinanceiroNotasFiscais"));
const FinanceiroModelosRecibo = lazy(() => import("./pages/finance/FinanceiroModelosRecibo"));
const FinanceiroConciliacao = lazy(() => import("./pages/finance/FinanceiroConciliacao"));
const FinanceiroCentrosCusto = lazy(() => import("./pages/finance/FinanceiroCentrosCusto"));
const FinanceiroTags = lazy(() => import("./pages/finance/FinanceiroTags"));
const FinanceiroOrcamentos = lazy(() => import("./pages/finance/FinanceiroOrcamentos"));
const FinanceiroDRE = lazy(() => import("./pages/finance/FinanceiroDRE"));
const FinanceiroContasBancarias = lazy(() => import("./pages/finance/FinanceiroContasBancarias"));
const FinanceiroTransferencias = lazy(() => import("./pages/finance/FinanceiroTransferencias"));
const FinanceiroInadimplencia = lazy(() => import("./pages/finance/FinanceiroInadimplencia"));
const FinanceiroMRR = lazy(() => import("./pages/finance/FinanceiroMRR"));
const FinanceiroPainelGeral = lazy(() => import("./pages/finance/FinanceiroPainelGeral"));
const FinanceiroCentralResumo = lazy(() => import("./pages/finance/FinanceiroCentralResumo"));
const FinanceiroAgenda = lazy(() => import("./pages/finance/FinanceiroAgenda"));
const FinanceiroCompras = lazy(() => import("./pages/finance/FinanceiroCompras"));
const FinanceiroPromessas = lazy(() => import("./pages/finance/FinanceiroGestao").then(m => ({ default: m.FinanceiroPromessas })));
const FinanceiroHistoricoCobrancas = lazy(() => import("./pages/finance/FinanceiroPessoas").then(m => ({ default: m.FinanceiroHistoricoCobrancas })));
const FinanceiroAdiantamentos = lazy(() => import("./pages/finance/FinanceiroPessoas").then(m => ({ default: m.FinanceiroAdiantamentos })));
const FinanceiroAcordos = lazy(() => import("./pages/finance/FinanceiroPessoas").then(m => ({ default: m.FinanceiroAcordos })));
const FinanceiroPatrocinios = lazy(() => import("./pages/finance/FinanceiroGestao").then(m => ({ default: m.FinanceiroPatrocinios })));
const FinanceiroViagens = lazy(() => import("./pages/finance/FinanceiroGestao").then(m => ({ default: m.FinanceiroViagens })));
const FinanceiroFuncionarios = lazy(() => import("./pages/finance/FinanceiroPessoas").then(m => ({ default: m.FinanceiroFuncionarios })));
const FinanceiroFolha = lazy(() => import("./pages/finance/FinanceiroFolha"));
const FinanceiroComissoes = lazy(() => import("./pages/finance/FinanceiroComissoes"));
const FinanceiroMetas = lazy(() => import("./pages/finance/FinanceiroGestao").then(m => ({ default: m.FinanceiroMetas })));
const FinanceiroReservas = lazy(() => import("./pages/finance/FinanceiroGestao").then(m => ({ default: m.FinanceiroReservas })));
const FinanceiroProjecao = lazy(() => import("./pages/finance/FinanceiroProjecao"));
const FinanceiroRelatorios = lazy(() => import("./pages/finance/FinanceiroRelatorios"));
const FinanceiroRelatorioAgrupado = lazy(() => import("./pages/finance/FinanceiroRelatorioAgrupado"));
const FinanceiroExtrato = lazy(() => import("./pages/finance/FinanceiroExtrato"));
const FinanceiroPerformanceMensal = lazy(() => import("./pages/finance/FinanceiroPerformanceMensal"));
const FinanceiroPerformanceAnual = lazy(() => import("./pages/finance/FinanceiroPerformanceAnual"));
const FinanceiroBuscaGlobal = lazy(() => import("./pages/finance/FinanceiroBuscaGlobal"));
const FinanceiroImportarMovimentacoes = lazy(() => import("./pages/finance/FinanceiroImportarMovimentacoes"));
const FinanceiroContatos = lazy(() => import("./pages/finance/FinanceiroContatos"));
const Indicacoes = lazy(() => import("./pages/finance/Indicacoes"));
const IndicacoesVendas = lazy(() => import("./pages/crm/Indicacoes"));
const IndicacaoPublica = lazy(() => import("./pages/public/IndicacaoPublica"));
const LigarParaEmpresa = lazy(() => import("./pages/public/LigarParaEmpresa"));

const Calendario = lazy(() => import("./pages/agenda/Calendario"));
const Eventos = lazy(() => import("./pages/agenda/Eventos"));
const Disponibilidade = lazy(() => import("./pages/agenda/Disponibilidade"));
const AgendaConfiguracoes = lazy(() => import("./pages/agenda/AgendaConfiguracoes"));

const VisaoGeralIA = lazy(() => import("./pages/ia/VisaoGeralIA"));
const SettingsLayout = lazy(() => import("./pages/settings/SettingsLayout"));
const ConfigEmpresaDados = lazy(() => import("./pages/settings/ConfigEmpresaDados"));
const ConfigConsumoIA = lazy(() => import("./pages/settings/sections/ConfigConsumoIA"));
const ConfigPlanoUso = lazy(() => import("./pages/settings/sections/ConfigPlanoUso"));
const ConfigLGPD = lazy(() => import("./pages/settings/sections/ConfigLGPD"));
const Radar = lazy(() => import("./pages/crm/Radar"));
const Prospeccao = lazy(() => import("./pages/crm/Prospeccao"));
const ConfigEmpresaFiliais = lazy(() => import("./pages/settings/SettingsPages").then(m => ({ default: m.ConfigEmpresaFiliais })));
const ConfigEmpresaEquipe = lazy(() => import("./pages/settings/SettingsPages").then(m => ({ default: m.ConfigEmpresaEquipe })));
const ConfigEmpresaPermissoes = lazy(() => import("./pages/settings/SettingsPages").then(m => ({ default: m.ConfigEmpresaPermissoes })));
const ConfigEmpresaCargos = lazy(() => import("./pages/settings/SettingsPages").then(m => ({ default: m.ConfigEmpresaCargos })));
const ConfigNichos = lazy(() => import("./pages/settings/SettingsPages").then(m => ({ default: m.ConfigNichos })));
const ConfigCRMFunis = lazy(() => import("./pages/settings/SettingsPages").then(m => ({ default: m.ConfigCRMFunis })));
const ConfigCRMFidelidade = lazy(() => import("./pages/settings/sections/crm/ConfigCRMFidelidade"));
const ConfigCRMOrigens = lazy(() => import("./pages/settings/SettingsPages").then(m => ({ default: m.ConfigCRMOrigens })));
const ConfigCRMProdutos = lazy(() => import("./pages/settings/SettingsPages").then(m => ({ default: m.ConfigCRMProdutos })));
const ConfigProdutividadeCategorias = lazy(() => import("./pages/settings/SettingsPages").then(m => ({ default: m.ConfigProdutividadeCategorias })));
const FinanceiroPedidosCompra = lazy(() => import("./pages/finance/FinanceiroPedidosCompra"));
const FinanceiroPlanoContas = lazy(() => import("./pages/finance/FinanceiroPlanoContas"));
const ConfigFinanceiroCategorias = lazy(() => import("./pages/settings/SettingsPages").then(m => ({ default: m.ConfigFinanceiroCategorias })));
const ConfigEngajamentoModelos = lazy(() => import("./pages/settings/SettingsPages").then(m => ({ default: m.ConfigEngajamentoModelos })));
const ModuleSettingsPage = lazy(() => import("./pages/settings/sections/modules/ModuleSettingsPage").then(m => ({ default: m.ModuleSettingsPage })));
const ConfigVarejoPDV = lazy(() => import("./pages/settings/sections/varejo/ConfigVarejoPaginas").then(m => ({ default: m.ConfigVarejoPDV })));
const ConfigVarejoPagamentos = lazy(() => import("./pages/settings/sections/varejo/ConfigVarejoPaginas").then(m => ({ default: m.ConfigVarejoPagamentos })));
const ConfigVarejoEstoque = lazy(() => import("./pages/settings/sections/varejo/ConfigVarejoPaginas").then(m => ({ default: m.ConfigVarejoEstoque })));
const ConfigVarejoCupom = lazy(() => import("./pages/settings/sections/varejo/ConfigVarejoPaginas").then(m => ({ default: m.ConfigVarejoCupom })));
const ConfigVarejoFiscal = lazy(() => import("./pages/settings/sections/varejo/ConfigVarejoPaginas").then(m => ({ default: m.ConfigVarejoFiscal })));
const ConfigVarejoCompras = lazy(() => import("./pages/settings/sections/varejo/ConfigVarejoPaginas").then(m => ({ default: m.ConfigVarejoCompras })));
const ConfigVarejoConexoes = lazy(() => import("./pages/settings/sections/varejo/ConfigVarejoConexoes").then(m => ({ default: m.ConfigVarejoConexoes })));
const ConfigIntegracoesApps = lazy(() => import("./pages/settings/SettingsPages").then(m => ({ default: m.ConfigIntegracoesApps })));
const ConfigNotificacoesPreferencias = lazy(() => import("./pages/settings/SettingsPages").then(m => ({ default: m.ConfigNotificacoesPreferencias })));
const ConfigPerfilUsuario = lazy(() => import("./pages/settings/SettingsPages").then(m => ({ default: m.ConfigPerfilUsuario })));const ConfigPreferenciasSistema = lazy(() => import("./pages/settings/SettingsPages").then(m => ({ default: m.ConfigPreferenciasSistema })));
const ConfigCRMCampos = lazy(() => import("./pages/settings/SettingsPages").then(m => ({ default: m.ConfigCRMCampos })));
const ConfigCRMSLA = lazy(() => import("./pages/settings/SettingsPages").then(m => ({ default: m.ConfigCRMSLA })));
const ConfigCRMGatilhosIA = lazy(() => import("./pages/settings/SettingsPages").then(m => ({ default: m.ConfigCRMGatilhosIA })));
const ConfigIntegracoesHeroSpark = lazy(() => import("./pages/settings/SettingsPages").then(m => ({ default: m.ConfigIntegracoesHeroSpark })));
const ConfigIntegracoesTelefonia = lazy(() => import("./pages/settings/SettingsPages").then(m => ({ default: m.ConfigIntegracoesTelefonia })));
const ConfigIntegracoesSMTP = lazy(() => import("./pages/settings/SettingsPages").then(m => ({ default: m.ConfigIntegracoesSMTP })));
const ConfigSistemaBackups = lazy(() => import("./pages/settings/SettingsPages").then(m => ({ default: m.ConfigSistemaBackups })));
const ConfigSistemaAuroraUso = lazy(() => import("./pages/settings/SettingsPages").then(m => ({ default: m.ConfigSistemaAuroraUso })));
const ConfigSistemaTreinamento = lazy(() => import("./pages/settings/SettingsPages").then(m => ({ default: m.ConfigSistemaTreinamento })));
const ConfigIntegracoesSDR = lazy(() => import("./pages/settings/SettingsPages").then(m => ({ default: m.ConfigIntegracoesSDR })));
const ConfigFinanceiroSquads = lazy(() => import("./pages/settings/SettingsPages").then(m => ({ default: m.ConfigFinanceiroSquads })));
const ConfigFinanceiroBloqueioPeriodo = lazy(() => import("./pages/settings/SettingsPages").then(m => ({ default: m.ConfigFinanceiroBloqueioPeriodo })));
const ConfigFinanceiroAuditoria = lazy(() => import("./pages/settings/SettingsPages").then(m => ({ default: m.ConfigFinanceiroAuditoria })));
const ConfigRodizioLeads = lazy(() => import("./pages/settings/SettingsPages").then(m => ({ default: m.ConfigRodizioLeads })));
const ConfigKanbanBoards = lazy(() => import("./pages/settings/SettingsPages").then(m => ({ default: m.ConfigKanbanBoards })));
const ConfigIntegracoesWebhooks = lazy(() => import("./pages/settings/ConfigIntegracoesWebhooks").then(m => ({ default: m.ConfigIntegracoesWebhooks })));
const ConfigConexoes = lazy(() => import("./pages/settings/sections/integracoes/ConfigConexoes").then(m => ({ default: m.ConfigConexoes })));
const ConfigConectoresExternos = lazy(() => import("./pages/settings/ConfigConectoresExternos").then(m => ({ default: m.ConfigConectoresExternos })));
const ConfigLinksDinamicos = lazy(() => import("./pages/settings/ConfigLinksDinamicos").then(m => ({ default: m.ConfigLinksDinamicos })));
const RotaInexistente = lazy(() => import("./pages/common/RotaInexistente"));
const EducationTurmas = lazy(() => import("./pages/education/Turmas"));
const EducationConteudo = lazy(() => import("./pages/education/Conteudo"));
const EducationCertificados = lazy(() => import("./pages/education/Certificados"));
const EducationMensalidades = lazy(() => import("./pages/education/Mensalidades"));
const AlunosEdu = lazy(() => import("./pages/education/Alunos"));
const PainelGeralEdu = lazy(() => import("./pages/education/PainelGeral"));
const Propostas = lazy(() => import("./pages/crm/Propostas"));
const CommercialDashboard = lazy(() => import("./pages/crm/Dashboard"));
const MarketingAutomacoes = lazy(() => import("./pages/marketing/MarketingAutomacoes"));
const MarketingConteudo = lazy(() => import("./pages/marketing/MarketingConteudo"));
const ArquivosClientes = lazy(() => import("./pages/arquivos/ArquivosClientes"));
const MarketingTrafego = lazy(() => import("./pages/marketing/MarketingTrafego"));
const MarketingCampanhas = lazy(() => import("./pages/marketing/MarketingCampanhas"));
const MarketingCampanhasDados = lazy(() => import("./pages/marketing/MarketingCampanhasDados"));
const MarketingAnalytics = lazy(() => import("./pages/marketing/MarketingAnalytics"));
const MarketingLandingPages = lazy(() => import("./pages/marketing/MarketingLandingPages"));
const EEmpreendaEditor = lazy(() => import("./pages/marketing/EEmpreendaEditor"));
const MarketingFormularios = lazy(() => import("./pages/marketing/MarketingFormularios"));
const MarketingEmail = lazy(() => import("./pages/marketing/MarketingEmail"));
const RHColaboradores = lazy(() => import("./pages/hr/RHColaboradores"));
const CalculadoraTrabalhista = lazy(() => import("./pages/hr/CalculadoraTrabalhista"));
const ReuniaoRoom = lazy(() => import("./pages/reunioes/ReuniaoRoom"));

const ImobiliarioPainel = lazy(() => import("./pages/imobiliario/PainelGeral"));
const ImobiliariosCorretores = lazy(() => import("./pages/imobiliario/Corretores"));
const ImobiliariosVisitas = lazy(() => import("./pages/imobiliario/Visitas"));
const Proprietarios = lazy(() => import("./pages/imobiliario/Proprietarios"));
const Captacoes = lazy(() => import("./pages/imobiliario/Captacoes"));
const Empreendimentos = lazy(() => import("./pages/imobiliario/Empreendimentos"));
const ImobiliarioComissoes = lazy(() => import("./pages/imobiliario/ImobiliarioComissoes"));

const ProjetosSolar = lazy(() => import("./pages/solar/ProjetosSolar"));
const VistoriasSolar = lazy(() => import("./pages/solar/VistoriasSolar"));
const InstalacoesSolar = lazy(() => import("./pages/solar/InstalacoesSolar"));
const HomologacoesSolar = lazy(() => import("./pages/solar/HomologacoesSolar"));
const ManutencoesSolar = lazy(() => import("./pages/solar/ManutencoesSolar"));

const PainelAutomotivo = lazy(() => import("./pages/automotivo/PainelAutomotivo"));
const AvaliacoesVeiculos = lazy(() => import("./pages/automotivo/AvaliacoesVeiculos"));
const ConsignacoesVeiculos = lazy(() => import("./pages/automotivo/ConsignacoesVeiculos"));
const TrocasVeiculos = lazy(() => import("./pages/automotivo/TrocasVeiculos"));
const TestDrives = lazy(() => import("./pages/automotivo/TestDrives"));

const PainelVarejo = lazy(() => import("./pages/varejo/PainelVarejo"));
const FornecedoresVarejo = lazy(() => import("./pages/varejo/FornecedoresVarejo"));
const ComprasVarejo = lazy(() => import("./pages/varejo/ComprasVarejo"));
const NotasEntrada = lazy(() => import("./pages/varejo/NotasEntrada"));
const OrdensServico = lazy(() => import("./pages/operative/OrdensServico"));
const ConfigOSFunis = lazy(() => import("./pages/settings/sections/os/ConfigOSFunis").then(m => ({ default: m.ConfigOSFunis })));
const OrdemServicoDetalhe = lazy(() => import("./pages/operative/OrdemServicoDetalhe"));
const BaseExames = lazy(() => import("./pages/clinica/BaseExames"));
const ComparacaoTabelas = lazy(() => import("./pages/clinica/ComparacaoTabelas"));
const ComparacaoResultado = lazy(() => import("./pages/clinica/ComparacaoResultado"));
const NotaEntradaDetalhe = lazy(() => import("./pages/varejo/NotaEntradaDetalhe"));
const PedidosVarejo = lazy(() => import("./pages/varejo/PedidosVarejo"));

const ProfissionaisClinica = lazy(() => import("./pages/clinica/ProfissionaisClinica"));
const PlanosTratamento = lazy(() => import("./pages/clinica/PlanosTratamento"));

const PortfolioCorretor = lazy(() => import("./pages/imobiliario/PortfolioCorretor"));
const ImovelPublico = lazy(() => import("./pages/imobiliario/ImovelPublico"));
const PropostaPublica = lazy(() => import("./pages/public/PropostaPublica"));
const AssinaturaConcluida = lazy(() => import("./pages/public/AssinaturaConcluida"));
const ImplementacaoPublica = lazy(() => import("./pages/public/ImplementacaoPublica"));
const PortalPaciente = lazy(() => import("./pages/public/PortalPaciente"));
const FichaPacientePublica = lazy(() => import("./pages/public/FichaPacientePublica"));
const AprovacaoConteudoPublica = lazy(() => import("./pages/public/AprovacaoConteudoPublica"));
const Checkout = lazy(() => import("./pages/public/Checkout"));
const Treinamento = lazy(() => import("./pages/public/Treinamento"));
const PrimeiroAcesso = lazy(() => import("./pages/public/PrimeiroAcesso"));
const CatalogoPublico = lazy(() => import("./pages/public/CatalogoPublico"));
import { chaveDoEndereco, hostDeEmpresa } from "./lib/slugLP";
const PaginaPublicaLP = lazy(() => import("./pages/public/PaginaPublicaLP"));
const FormularioPublico = lazy(() => import("./pages/public/FormularioPublico"));
const AgendarPublico = lazy(() => import("./pages/public/AgendarPublico"));
const AgendamentoAgenda = lazy(() => import("./pages/agendamento/AgendamentoAgenda"));
const AgendamentoConfig = lazy(() => import("./pages/agendamento/AgendamentoConfig"));
const VarejoVendas = lazy(() => import("./pages/varejo/Vendas"));
const PainelDev = lazy(() => import("./pages/dev/PainelDev"));
const ProjetosDev = lazy(() => import("./pages/dev/Projetos"));
const SprintsDev = lazy(() => import("./pages/dev/Sprints"));
const IssuesDev = lazy(() => import("./pages/dev/Issues"));
const RepositoriosDev = lazy(() => import("./pages/dev/Repositorios"));
const AmbientesDev = lazy(() => import("./pages/dev/Ambientes"));
const ProjetoDetalhesDev = lazy(() => import("./pages/dev/ProjetoDetalhesDev"));

import { AuthProvider } from "./contexts/AuthContext";
import { DataProvider, useData } from "./contexts/DataContext";
import { LocalizationProvider } from "./contexts/LocalizationContext";
import { PilhaDeAvisos } from "./lib/avisos";
const InteractiveForm = lazy(() => import("./pages/common/InteractiveForm").then(m => ({ default: m.InteractiveForm })));
import { ConfirmDialogHost } from "./components/ui/confirm-dialog";
import { AvisoNovaVersao } from "./components/AvisoNovaVersao";

function AppContent() {
  const location = useLocation();
  const isAppRoute = location.pathname.startsWith('/app') || location.pathname.startsWith('/login');
  // /app/* já renderiza <Layout>, que monta sua própria <PilhaDeAvisos> com o estilo
  // certo do SPY — montar outro aqui também duplicaria toda notificação.
  // /login não passa pelo Layout, então precisa do seu próprio.
  const isLoginRoute = location.pathname.startsWith('/login');
  const { theme } = useData();

  useEffect(() => {
    if (!isAppRoute) return;
    // Quem já liberou: garante a inscrição deste aparelho. No iPhone o pedido só vale a partir de um toque
    // (convite em <AvisosDoCelular />); no computador o navegador aceita pedir na entrada.
    if (/iphone|ipad|ipod/i.test(navigator.userAgent)) void ensurePushSubscription();
    else requestNotificationPermission().then((perm) => { if (perm === "granted") void ensurePushSubscription(); });
  }, [isAppRoute]);

  return (
    <>
      {isLoginRoute && <PilhaDeAvisos theme={theme} position="bottom-right" />}
      {isAppRoute && <ConfirmDialogHost />}
      {isAppRoute && <AvisoNovaVersao />}
      <Suspense fallback={<TelaCarregando cheia />}>
      <Routes>
        <Route path="/" element={<Navigate to="/app" replace />} />
        <Route path="/landing" element={<LandingPage />} />
        {/* A landing antiga (/lp) foi unificada em /landing; mantém links e âncoras antigos. */}
        <Route path="/lp" element={<LpRedirect />} />
        <Route path="/lp/*" element={<LpRedirect />} />
        <Route path="/privacidade" element={<PoliticaPrivacidade />} />
        <Route path="/termos" element={<Termos />} />
        <Route path="/contrato" element={<Contrato />} />
        <Route path="/contato" element={<Contato />} />
        <Route path="/politica-de-privacidade" element={<Navigate to="/privacidade" replace />} />
        <Route path="/termos-de-uso" element={<Navigate to="/termos" replace />} />
        <Route path="/fale-conosco" element={<Navigate to="/contato" replace />} />
        <Route path="/login" element={<Login />} />
        <Route path="/redefinir-senha" element={<ResetPassword />} />
        {/* Auto-cadastro público desativado: SPY não é mais um SaaS de self-signup —
            novos tenants passam a ser criados por quem já está autenticado (G-Tech/parceiros).
            Rota removida em vez de deixá-la quebrar silenciosamente contra o RLS da Fase 1. */}
        <Route path="/register" element={<Navigate to="/login" replace />} />

        <Route path="/app" element={
          <ProtectedRoute>
            <Layout />
          </ProtectedRoute>
        }>
          <Route index element={<Navigate to="/app/dashboard" />} />
          <Route path="dashboard" element={<Dashboard />} />
          <Route path="modulos" element={<ModulosDaEmpresa />} />
          <Route path="cerebro" element={<ProtectedRoute requireMaster><CerebroOrbital /></ProtectedRoute>} />
          <Route path="leads" element={<Navigate to="/app/crm/pipeline" replace />} />
          <Route path="pipeline" element={<Navigate to="/app/crm/pipeline" replace />} />
          <Route path="clientes" element={<Navigate to="/app/crm/clientes" replace />} />
          <Route path="propostas" element={<Navigate to="/app/crm/propostas" replace />} />
          <Route path="documentos" element={<Contracts />} />
          <Route path="sobre" element={<SobreSpy />} />
          <Route path="sobre-soa" element={<Navigate to="/app/sobre" replace />} />
          <Route path="performance-ia" element={AI_OUTSIDE_AURORA_ENABLED ? <PerformanceIA /> : <Navigate to="/app/dashboard" replace />} />
          {/* A Visão geral da IA fica dentro do menu lateral de Configurações (o mesmo das telas de configuração da IA). */}
          <Route path="ia" element={<ProtectedRoute requireModule="aurora"><SettingsLayout /></ProtectedRoute>}>
            <Route index element={<VisaoGeralIA />} />
          </Route>
          <Route path="conhecimento" element={<ProtectedRoute requireMaster><SettingsLayout /></ProtectedRoute>}>
            <Route index element={<ConhecimentoSurfSense />} />
          </Route>

          {/* Módulo Vendas (Núcleo Central do SPY) */}
          <Route path="crm">
            <Route index element={<Navigate to="pipeline" replace />} />
            <Route path="pipeline" element={<Pipeline />} />
            <Route path="radar" element={<Radar />} />
            <Route path="prospeccao" element={<Prospeccao />} />
            <Route path="leads" element={<Navigate to="/app/crm/pipeline" replace />} />
            <Route path="contatos" element={<Contatos />} />
            <Route path="clientes" element={<Clientes />} />
            <Route path="indicacoes" element={<IndicacoesVendas />} />
            <Route path="empresas" element={<Empresas />} />
            <Route path="oportunidades" element={<Oportunidades />} />
            <Route path="propostas" element={<Propostas />} />
            <Route path="contratos" element={<Contracts />} />
            <Route path="assinaturas" element={<Navigate to="/app/crm/propostas?aba=assinaturas" replace />} />
            <Route path="implementacoes" element={<Implementacoes />} />
            <Route path="implementacoes/:id" element={<ImplementacaoDetalhe />} />
            <Route path="implementacoes/:id/relatorio" element={<ImplementacaoRelatorio />} />
            <Route path="atividades" element={<Atividades />} />
            <Route path="follow-ups" element={<FollowUps />} />
            <Route path="importacao" element={<CRMImportacao />} />
            <Route path="dashboard" element={<CommercialDashboard />} />
            <Route path="agenda" element={<AgendaCRM />} />
          </Route>

          {/* Módulo Agenda (Compartilhada entre módulos) */}
          <Route path="agenda">
            <Route index element={<Navigate to="calendario" replace />} />
            <Route path="calendario" element={<Calendario />} />
            <Route path="eventos" element={<Eventos />} />
            <Route path="disponibilidade" element={<Disponibilidade />} />
            <Route path="configuracoes" element={<AgendaConfiguracoes />} />
            <Route path="reunioes" element={<Navigate to="/app/agenda/calendario" replace />} />
            <Route path="reunioes/:id" element={<ReuniaoRoom />} />
          </Route>

          {/* Operações & Tarefas */}
          <Route path="tarefas" element={<Tarefas />} />
          <Route path="produtos" element={<Produtos />} />
          <Route path="ordens-servico" element={<OrdensServico />} />
          <Route path="ordens-servico/:id" element={<OrdemServicoDetalhe />} />
          <Route path="agendamento" element={<AgendamentoAgenda />} />
          <Route path="agendamento/configuracoes" element={<AgendamentoConfig />} />

          {/* Inteligência & BI */}
          <Route path="indicadores" element={<Indicadores />} />
          <Route path="relatorios" element={<RelatoriosExecutivos />} />
          <Route path="equipe" element={<RHColaboradores />} />
          <Route path="equipe/calculadora" element={<CalculadoraTrabalhista />} />

          {/* Comunicação e Marketing (menus separados) */}
          <Route path="arquivos-clientes" element={<ArquivosClientes />} />
          <Route path="mensageria" element={<Messaging />} />
          <Route path="chatbot" element={<Navigate to="/app/mensageria?aba=chatbot" replace />} />
          <Route path="automacoes" element={<Navigate to="/app/configuracoes/engajamento/automacoes" replace />} />
          <Route path="comunicacao" element={<Outlet />}>
            <Route index element={<Navigate to="/app/mensageria" replace />} />
            <Route path="email" element={<ProtectedRoute requireModule="marketing"><MarketingEmail /></ProtectedRoute>} />
            <Route path="modelos" element={<ConfigEngajamentoModelos />} />
            <Route path="gatilhos" element={<MarketingAutomacoes somente="julia" />} />
          </Route>
          <Route path="marketing" element={<ProtectedRoute requireModule="marketing"><Outlet /></ProtectedRoute>}>
            <Route index element={<Navigate to="conteudo" replace />} />
            <Route path="conteudo" element={<MarketingConteudo />} />
            <Route path="trafego" element={<MarketingTrafego />} />
            <Route path="campanhas" element={<MarketingCampanhas />} />
            <Route path="dados-campanhas" element={<MarketingCampanhasDados />} />
            <Route path="campanhas/dados" element={<Navigate to="/app/marketing/dados-campanhas" replace />} />
            <Route path="analytics" element={<MarketingAnalytics />} />
            <Route path="social" element={<Navigate to="/app/marketing/conteudo" replace />} />
            <Route path="landing-pages" element={<MarketingLandingPages />} />
            <Route path="landing-pages/eempreenda" element={<EEmpreendaEditor />} />
            <Route path="formularios" element={<MarketingFormularios />} />
            <Route path="email" element={<Navigate to="/app/comunicacao/email" replace />} />
          </Route>

          {/* Módulo Financeiro */}
          <Route path="financeiro" element={<ProtectedRoute requireModule="financeiro"><FinanceiroLayout /></ProtectedRoute>}>
            <Route index element={<FinanceiroPainelGeral />} />
            <Route path="dashboard" element={<FinanceiroPainelGeral />} />
            <Route path="painel" element={<FinanceiroPainelGeral />} />
            <Route path="visao-geral" element={<FinanceiroVisaoGeral />} />
            {/* Contas a Receber/Pagar foram unificadas em Receitas/Despesas (abas de status). */}
            <Route path="receber" element={<Navigate to="/app/financeiro/receitas" replace />} />
            <Route path="pagar" element={<Navigate to="/app/financeiro/despesas" replace />} />
            <Route path="receitas" element={<FinanceiroReceitas />} />
            <Route path="despesas" element={<FinanceiroDespesas />} />
            <Route path="fluxo-caixa" element={<FinanceiroFluxoCaixa />} />
            <Route path="transacoes" element={<FinanceiroTransacoes />} />
            <Route path="cobrancas" element={<FinanceiroCobrancas />} />
            <Route path="notas-fiscais" element={<FinanceiroNotasFiscais />} />
            <Route path="modelos-recibo" element={<FinanceiroModelosRecibo />} />
            <Route path="conciliacao" element={<FinanceiroConciliacao />} />
            <Route path="centros-custo" element={<FinanceiroCentrosCusto />} />
            <Route path="tags" element={<FinanceiroTags />} />
            {/* Reaproveita o MESMO componente já usado em Configurações
                (financeiro/categorias) — a página já existe, só não era
                alcançável de dentro do módulo Financeiro (ficava escondida em
                Configurações). Evita ter duas implementações da mesma coisa. */}
            <Route path="plano-contas" element={<FinanceiroPlanoContas />} />
            <Route path="orcamentos" element={<FinanceiroOrcamentos />} />
            <Route path="bancos" element={<FinanceiroContasBancarias />} />
            <Route path="transferencias" element={<FinanceiroTransferencias />} />
            <Route path="dre" element={<FinanceiroDRE />} />
            <Route path="inadimplencia" element={<FinanceiroInadimplencia />} />
            <Route path="mrr" element={<FinanceiroMRR />} />
            <Route path="resumo" element={<FinanceiroCentralResumo />} />
            <Route path="agenda" element={<FinanceiroAgenda />} />
            <Route path="compras" element={<FinanceiroCompras />} />
            <Route path="pedidos-compra" element={<FinanceiroPedidosCompra />} />
            <Route path="promessas" element={<FinanceiroPromessas />} />
            <Route path="historico-cobrancas" element={<FinanceiroHistoricoCobrancas />} />
            <Route path="adiantamentos" element={<FinanceiroAdiantamentos />} />
            <Route path="acordos" element={<FinanceiroAcordos />} />
            <Route path="patrocinios" element={<FinanceiroPatrocinios />} />
            <Route path="viagens" element={<FinanceiroViagens />} />
            <Route path="funcionarios" element={<FinanceiroFuncionarios />} />
            <Route path="folha" element={<FinanceiroFolha />} />
            <Route path="comissoes" element={<FinanceiroComissoes />} />
            <Route path="metas" element={<FinanceiroMetas />} />
            <Route path="reservas" element={<FinanceiroReservas />} />
            <Route path="projecao" element={<FinanceiroProjecao />} />
            <Route path="relatorios" element={<FinanceiroRelatorios />} />
            <Route path="relatorios/extrato" element={<FinanceiroExtrato />} />
            <Route path="relatorios/performance-mensal" element={<FinanceiroPerformanceMensal />} />
            <Route path="relatorios/performance-anual" element={<FinanceiroPerformanceAnual />} />
            <Route path="relatorios/:slug" element={<FinanceiroRelatorioAgrupado />} />
            <Route path="busca" element={<FinanceiroBuscaGlobal />} />
            <Route path="importar" element={<FinanceiroImportarMovimentacoes />} />
            <Route path="contatos" element={<FinanceiroContatos />} />
            <Route path="indicacoes" element={<Indicacoes />} />
            <Route path="faturas" element={<Contracts />} />
            <Route path="categorias" element={<Navigate to="/app/financeiro/plano-contas" replace />} />
            <Route path="*" element={<RotaInexistente to="/app/financeiro" />} />
          </Route>

          {/* Verticais de Nicho: Imobiliário */}
          <Route path="imobiliario" element={<ProtectedRoute requireModule="imobiliaria"><Outlet /></ProtectedRoute>}>
            <Route index element={<Navigate to="dashboard" replace />} />
            <Route path="dashboard" element={<ImobiliarioPainel />} />
            <Route path="painel" element={<ImobiliarioPainel />} />
            <Route path="imoveis" element={<Navigate to="/app/produtos?type=Imóvel" replace />} />
            <Route path="proprietarios" element={<Proprietarios />} />
            <Route path="captacoes" element={<Captacoes />} />
            <Route path="empreendimentos" element={<Empreendimentos />} />
            <Route path="corretores" element={<ImobiliariosCorretores />} />
            <Route path="visitas" element={<ImobiliariosVisitas />} />
            <Route path="comissoes" element={<ProtectedRoute requireTenantAdmin><ImobiliarioComissoes /></ProtectedRoute>} />
            <Route path="veiculos" element={<Navigate to="/app/automotivo/veiculos" replace />} />
            <Route path="pipeline" element={<Navigate to="/app/crm/pipeline?nicho=imobiliario" replace />} />
            <Route path="leads" element={<Navigate to="/app/crm/pipeline?nicho=imobiliario" replace />} />
          </Route>

          {/* Verticais de Nicho: Energia Solar */}
          <Route path="energia-solar" element={<ProtectedRoute requireModule="solar"><Outlet /></ProtectedRoute>}>
            <Route index element={<Navigate to="dashboard" replace />} />
            <Route path="dashboard" element={<PainelSolar />} />
            <Route path="painel" element={<PainelSolar />} />
            <Route path="projetos" element={<ProjetosSolar />} />
            <Route path="dimensionamentos" element={<AnaliseFatura />} />
            <Route path="analise-fatura" element={<AnaliseFatura />} />
            <Route path="vistorias" element={<VistoriasSolar />} />
            <Route path="instalacoes" element={<InstalacoesSolar />} />
            <Route path="homologacoes" element={<HomologacoesSolar />} />
            <Route path="manutencoes" element={<ManutencoesSolar />} />
          </Route>
          {/* Alias legado /solar */}
          <Route path="solar" element={<ProtectedRoute requireModule="solar"><Outlet /></ProtectedRoute>}>
            <Route index element={<Navigate to="/app/energia-solar/dashboard" replace />} />
            <Route path="dashboard" element={<PainelSolar />} />
            <Route path="painel" element={<PainelSolar />} />
            <Route path="projetos" element={<ProjetosSolar />} />
            <Route path="dimensionamentos" element={<AnaliseFatura />} />
            <Route path="analise-fatura" element={<AnaliseFatura />} />
            <Route path="vistorias" element={<VistoriasSolar />} />
            <Route path="instalacoes" element={<InstalacoesSolar />} />
            <Route path="homologacoes" element={<HomologacoesSolar />} />
            <Route path="manutencoes" element={<ManutencoesSolar />} />
          </Route>

          {/* Verticais de Nicho: Automotivo */}
          <Route path="automotivo" element={<ProtectedRoute requireModule="automotivo"><Outlet /></ProtectedRoute>}>
            <Route index element={<Navigate to="dashboard" replace />} />
            <Route path="dashboard" element={<PainelAutomotivo />} />
            <Route path="painel" element={<PainelAutomotivo />} />
            <Route path="veiculos" element={<Navigate to="/app/produtos?type=Veículo" replace />} />
            <Route path="captacoes" element={<Captacoes />} />
            <Route path="avaliacoes" element={<AvaliacoesVeiculos />} />
            <Route path="consignacoes" element={<ConsignacoesVeiculos />} />
            <Route path="trocas" element={<TrocasVeiculos />} />
            <Route path="test-drives" element={<TestDrives />} />
            <Route path="corretores" element={<ImobiliariosCorretores />} />
            <Route path="visitas" element={<ImobiliariosVisitas />} />
          </Route>
          {/* Alias legado /concessionaria */}
          <Route path="concessionaria" element={<ProtectedRoute requireModule="automotivo"><Outlet /></ProtectedRoute>}>
            <Route index element={<Navigate to="/app/automotivo/dashboard" replace />} />
            <Route path="dashboard" element={<PainelAutomotivo />} />
            <Route path="painel" element={<PainelAutomotivo />} />
            <Route path="veiculos" element={<Navigate to="/app/produtos?type=Veículo" replace />} />
            <Route path="captacoes" element={<Captacoes />} />
            <Route path="avaliacoes" element={<AvaliacoesVeiculos />} />
            <Route path="consignacoes" element={<ConsignacoesVeiculos />} />
            <Route path="trocas" element={<TrocasVeiculos />} />
            <Route path="test-drives" element={<TestDrives />} />
            <Route path="corretores" element={<ImobiliariosCorretores />} />
            <Route path="visitas" element={<ImobiliariosVisitas />} />
          </Route>

          {/* Verticais de Nicho: Varejo */}
          <Route path="varejo" element={<ProtectedRoute requireModule="varejo"><Outlet /></ProtectedRoute>}>
            <Route index element={<Navigate to="dashboard" replace />} />
            <Route path="dashboard" element={<PainelVarejo />} />
            <Route path="painel" element={<PainelVarejo />} />
            <Route path="vendas" element={<VarejoVendas />} />
            <Route path="pedidos" element={<PedidosVarejo />} />
            <Route path="estoque" element={<Navigate to="/app/produtos?vista=estoque" replace />} />
            <Route path="compras" element={<ComprasVarejo />} />
            <Route path="notas-entrada" element={<NotasEntrada />} />
            <Route path="notas-entrada/:id" element={<NotaEntradaDetalhe />} />
            <Route path="fornecedores" element={<FornecedoresVarejo />} />
          </Route>

          {/* Verticais de Nicho: Clínicas */}
          <Route path="clinicas" element={<ProtectedRoute requireModule="clinica"><Outlet /></ProtectedRoute>}>
            <Route index element={<Navigate to="dashboard" replace />} />
            <Route path="dashboard" element={<PainelGeral />} />
            <Route path="painel" element={<PainelGeral />} />
            <Route path="agenda" element={<AgendaMedica />} />
            <Route path="profissionais" element={<ProfissionaisClinica />} />
            <Route path="servicos" element={<Navigate to="/app/produtos?type=Serviço" replace />} />
            <Route path="tratamentos" element={<PlanosTratamento />} />
            <Route path="pacientes" element={<Pacientes />} />
            <Route path="prontuarios" element={<ProtectedRoute requireModule="clinica"><Prontuarios /></ProtectedRoute>} />
            <Route path="faturamento" element={<Faturamento />} />
            <Route path="estoque" element={<Navigate to="/app/produtos?type=Físico" replace />} />
            <Route path="telemedicina" element={<Telemedicina />} />
            <Route path="exames" element={<Exames />} />
            <Route path="base-exames" element={<BaseExames />} />
            <Route path="comparacao-tabelas" element={<ComparacaoTabelas />} />
            <Route path="comparacao-tabelas/:id" element={<ComparacaoResultado />} />
            <Route path="bi" element={<EstatisticasClinicas />} />
          </Route>
          {/* Alias legado /clinica */}
          <Route path="clinica" element={<ProtectedRoute requireModule="clinica"><Outlet /></ProtectedRoute>}>
            <Route index element={<Navigate to="/app/clinicas/dashboard" replace />} />
            <Route path="dashboard" element={<PainelGeral />} />
            <Route path="painel" element={<PainelGeral />} />
            <Route path="agenda" element={<AgendaMedica />} />
            <Route path="profissionais" element={<ProfissionaisClinica />} />
            <Route path="servicos" element={<Navigate to="/app/produtos?type=Serviço" replace />} />
            <Route path="tratamentos" element={<PlanosTratamento />} />
            <Route path="pacientes" element={<Pacientes />} />
            <Route path="prontuarios" element={<ProtectedRoute requireModule="clinica"><Prontuarios /></ProtectedRoute>} />
            <Route path="faturamento" element={<Faturamento />} />
            <Route path="estoque" element={<Navigate to="/app/produtos?type=Físico" replace />} />
            <Route path="telemedicina" element={<Telemedicina />} />
            <Route path="exames" element={<Exames />} />
            <Route path="bi" element={<EstatisticasClinicas />} />
          </Route>

          {/* Verticais de Nicho: Educação */}
          <Route path="educacao" element={<ProtectedRoute requireModule="educacao"><Outlet /></ProtectedRoute>}>
            <Route index element={<Navigate to="dashboard" replace />} />
            <Route path="dashboard" element={<PainelGeralEdu />} />
            <Route path="painel" element={<PainelGeralEdu />} />
            <Route path="turmas" element={<EducationTurmas />} />
            <Route path="alunos" element={<AlunosEdu />} />
            <Route path="conteudo" element={<EducationConteudo />} />
            <Route path="certificados" element={<EducationCertificados />} />
            <Route path="mensalidades" element={<ProtectedRoute requireModule="educacao"><EducationMensalidades /></ProtectedRoute>} />
          </Route>

          {/* Configurações Layout & Nested Routes */}
          <Route path="configuracoes" element={<SettingsLayout />}>
            <Route index element={<Navigate to="/app/configuracoes/usuario/perfil" />} />
            <Route path="usuario/perfil" element={<ConfigPerfilUsuario />} />
            <Route path="usuario/preferencias" element={<ConfigPreferenciasSistema />} />
            <Route path="usuario/notificacoes" element={<ConfigNotificacoesPreferencias />} />            <Route path="empresa/dados" element={<ConfigEmpresaDados />} />
            <Route path="empresa/plano" element={<ConfigPlanoUso />} />
            <Route path="empresa/lgpd" element={<ProtectedRoute requireTenantAdmin><ConfigLGPD /></ProtectedRoute>} />
            <Route path="empresa/modulos" element={<Navigate to="/app/admin?tab=tenants" replace />} />
            <Route path="empresa/filiais" element={<ConfigEmpresaFiliais />} />
            <Route path="empresa/nichos" element={<ConfigNichos />} />
            <Route path="empresa/equipe" element={<ProtectedRoute requireTenantAdmin><ConfigEmpresaEquipe /></ProtectedRoute>} />
            <Route path="empresa/permissoes" element={<ProtectedRoute requireTenantAdmin><ConfigEmpresaPermissoes /></ProtectedRoute>} />
            <Route path="empresa/cargos" element={<ProtectedRoute requireTenantAdmin><ConfigEmpresaCargos /></ProtectedRoute>} />

            <Route path="crm/funis" element={<ProtectedRoute requireTenantAdmin><ConfigCRMFunis /></ProtectedRoute>} />
            <Route path="crm/fidelidade" element={<ProtectedRoute requireTenantAdmin><ConfigCRMFidelidade /></ProtectedRoute>} />
            <Route path="crm/origens" element={<ProtectedRoute requireTenantAdmin><ConfigCRMOrigens /></ProtectedRoute>} />
            <Route path="crm/produtos" element={<ProtectedRoute requireTenantAdmin><ConfigCRMProdutos /></ProtectedRoute>} />
            <Route path="crm/campos" element={<ProtectedRoute requireTenantAdmin><ConfigCRMCampos /></ProtectedRoute>} />
            <Route path="crm/sla" element={<ProtectedRoute requireTenantAdmin><ConfigCRMSLA /></ProtectedRoute>} />
            <Route path="crm/gatilhos-ia" element={<ProtectedRoute requireTenantAdmin><ConfigCRMGatilhosIA /></ProtectedRoute>} />
            <Route path="crm/rodizio" element={<ProtectedRoute requireTenantAdmin><ConfigRodizioLeads /></ProtectedRoute>} />

            <Route path="produtividade/categorias" element={<ConfigProdutividadeCategorias />} />
            <Route path="kanbans" element={<ConfigKanbanBoards />} />
            <Route path="os/funis" element={<ConfigOSFunis />} />

            <Route path="financeiro/categorias" element={<ConfigFinanceiroCategorias />} />
            <Route path="financeiro/squads" element={<ProtectedRoute requireTenantAdmin><ConfigFinanceiroSquads /></ProtectedRoute>} />
            <Route path="financeiro/bloqueio-periodo" element={<ProtectedRoute requireTenantAdmin><ConfigFinanceiroBloqueioPeriodo /></ProtectedRoute>} />
            <Route path="financeiro/auditoria" element={<ProtectedRoute requireTenantAdmin><ConfigFinanceiroAuditoria /></ProtectedRoute>} />

            <Route path="engajamento/modelos" element={<Navigate to="/app/comunicacao/modelos" replace />} />
            <Route path="engajamento/automacoes" element={<MarketingAutomacoes somente="funis" />} />

            <Route path="modulos/:moduleId/:sectionId" element={<ModuleSettingsPage />} />
            <Route path="varejo/pdv" element={<ProtectedRoute requireModule="varejo"><ConfigVarejoPDV /></ProtectedRoute>} />
            <Route path="varejo/pagamentos" element={<ProtectedRoute requireModule="varejo"><ConfigVarejoPagamentos /></ProtectedRoute>} />
            <Route path="varejo/estoque" element={<ProtectedRoute requireModule="varejo"><ConfigVarejoEstoque /></ProtectedRoute>} />
            <Route path="varejo/cupom" element={<ProtectedRoute requireModule="varejo"><ConfigVarejoCupom /></ProtectedRoute>} />
            <Route path="varejo/fiscal" element={<ProtectedRoute requireModule="varejo"><ConfigVarejoFiscal /></ProtectedRoute>} />
            <Route path="varejo/compras" element={<ProtectedRoute requireModule="varejo"><ConfigVarejoCompras /></ProtectedRoute>} />
            <Route path="varejo/conexoes" element={<ProtectedRoute requireModule="varejo"><ConfigVarejoConexoes /></ProtectedRoute>} />

            <Route path="integracoes" element={<Navigate to="/app/configuracoes/integracoes/apps" replace />} />
            <Route path="integracoes/visao-geral" element={<Navigate to="/app/configuracoes/integracoes/apps" replace />} />
            <Route path="integracoes/apps" element={<ConfigIntegracoesApps />} />
            <Route path="integracoes/herospark" element={<ConfigIntegracoesHeroSpark />} />
            <Route path="integracoes/telefonia" element={<ConfigIntegracoesTelefonia />} />
            <Route path="integracoes/smtp" element={<ConfigIntegracoesSMTP />} />
            <Route path="integracoes/webhooks" element={<ConfigIntegracoesWebhooks />} />
            <Route path="integracoes/sdr-webhooks" element={<ConfigIntegracoesSDR />} />
            <Route path="integracoes/conexoes" element={<ConfigConexoes />} />
            <Route path="integracoes/conectores-externos" element={<ConfigConectoresExternos />} />
            <Route path="integracoes/links-dinamicos" element={<ConfigLinksDinamicos />} />

            <Route path="sistema/backups" element={<ConfigSistemaBackups />} />
            <Route path="sistema/consumo-ia" element={<ProtectedRoute requireTenantAdmin><ConfigConsumoIA /></ProtectedRoute>} />
            <Route path="sistema/aurora" element={<ProtectedRoute requireTenantAdmin><ConfigSistemaAuroraUso /></ProtectedRoute>} />
            <Route path="sistema/treinamento" element={<ProtectedRoute requireMaster><ConfigSistemaTreinamento /></ProtectedRoute>} />
            <Route path="sistema/conhecimento" element={<Navigate to="/app/configuracoes/sistema/treinamento" replace />} />
            <Route path="sistema/aprendizados" element={<Navigate to="/app/configuracoes/sistema/treinamento" replace />} />
            {/* Páginas "Aurora" e "Aurora — Consumo & Agentes" foram unificadas em uma só
                (sistema/aurora) — redirect pra quem tiver o link antigo salvo. */}
            <Route path="ia/aurora" element={<Navigate to="/app/configuracoes/sistema/aurora" replace />} />

            <Route path="*" element={<RotaInexistente to="/app/configuracoes" />} />
          </Route>

          {/* Dev & Tecnologia */}
          <Route path="dev">
            <Route index element={<Navigate to="painel" replace />} />
            <Route path="painel" element={<PainelDev />} />
            <Route path="projetos" element={<ProjetosDev />} />
            <Route path="sprints" element={<SprintsDev />} />
            <Route path="issues" element={<IssuesDev />} />
            <Route path="repositorios" element={<RepositoriosDev />} />
            <Route path="ambientes" element={<AmbientesDev />} />
            <Route path="projetos/:projectId" element={<ProjetoDetalhesDev />} />
          </Route>

          <Route path="reunioes">
            <Route index element={<Navigate to="/app/agenda/calendario" replace />} />
            <Route path=":id" element={<ReuniaoRoom />} />
          </Route>

          {/* Administrador Master: página inteira, sem o menu lateral de Configurações. */}
          <Route path="admin" element={<ProtectedRoute requireMaster><div className="h-full overflow-y-auto p-4 lg:p-8 relative min-w-0 w-full"><AdminSaaS /></div></ProtectedRoute>} />
          <Route path="parceiros" element={<ProtectedRoute requirePartner><SettingsLayout /></ProtectedRoute>}>
            <Route index element={<PartnersOverview />} />
          </Route>
        </Route>

        {/* Portfólio público do corretor — sem autenticação */}
        <Route path="/corretor/:slug" element={<PortfolioCorretor />} />

        {/* Anúncio público de imóvel — sem autenticação */}
        <Route path="/imovel/:id" element={<ImovelPublico />} />

        {/* Catálogo público de produtos (Varejo) — sem autenticação */}
        <Route path="/catalogo/:tenantId" element={<CatalogoPublico />} />
        <Route path="/agendar/:slug" element={<AgendarPublico />} />
        <Route path="/form/:formId" element={<FormularioPublico />} />
        <Route path="/p/:id" element={<PaginaPublicaLP />} />

        {/* Proposta pública com tracking — sem autenticação, acesso só via token */}
        <Route path="/proposta/:token" element={<PropostaPublica />} />
        <Route path="/obrigado/:id" element={<AssinaturaConcluida />} />
        <Route path="/implantacao/:token" element={<ImplementacaoPublica />} />
        {/* Aprovação de conteúdo pelo cliente da agência — acesso só pelo token do link */}
        <Route path="/aprovar/:token" element={<AprovacaoConteudoPublica />} />
        {/* Ficha do paciente (anamnese, pré e pós-operatório) — acesso só pelo token do link */}
        <Route path="/ficha/:token" element={<FichaPacientePublica />} />
        <Route path="/paciente/:tenantId" element={<PortalPaciente />} />
        <Route path="/checkout" element={<Checkout />} />
        <Route path="/treinamento" element={<Treinamento />} />
        <Route path="/primeiro-acesso" element={<PrimeiroAcesso />} />
        <Route path="/ligar/:slug" element={<LigarParaEmpresa />} />
        <Route path="/indicacao" element={<IndicacaoPublica />} />
        <Route path="/indicacao/:code" element={<IndicacaoPublica />} />

        {/* Páginas de venda (públicas); todas levam ao checkout */}
        <Route path="/vendas/espiao" element={<VendaEspiao />} />
        <Route path="/vendas/recuperacao" element={<VendaRecuperacao />} />
        <Route path="/vendas/video" element={<VendaVideo />} />
        <Route path="/vendas/video-varejo" element={<VendaVideo publico="varejo" />} />
        <Route path="/vendas/planos" element={<VendaDireta />} />

        {/* Marketing/Capture Forms Hub */}
        <Route path="/f/:niche" element={<InteractiveForm />} />

      </Routes>
      </Suspense>
    </>
  );
}

export default function App() {
  // Página no endereço próprio (<nome>.lp.spycrm.com.br): abre só a página, sem carregar login nem dados do sistema.
  const chavePagina = chaveDoEndereco(window.location.hostname, window.location.pathname);
  if (chavePagina) return <Suspense fallback={null}><Router><PaginaPublicaLP chave={chavePagina} /></Router></Suspense>;
  if (hostDeEmpresa(window.location.hostname)) return <Suspense fallback={null}><Router><PaginaPublicaLP chave="nao-encontrada" /></Router></Suspense>;
  return (
    <AuthProvider>
      <LocalizationProvider>
        <DataProvider>
          <Router>
            <AppContent />
          </Router>
        </DataProvider>
      </LocalizationProvider>
    </AuthProvider>
  );
}

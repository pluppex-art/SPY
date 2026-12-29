import { uniqueSellers, sameSeller } from "../../lib/sellerNames";
import { useState, useMemo, useEffect, useRef } from "react";
import { prepararValor, somarLeads } from "../../lib/valorDoLead";
import { useSearchParams } from "react-router-dom";
import { useData } from "../../contexts/DataContext";
import { useAuth } from "../../contexts/AuthContext";
import { useLocalization } from "../../contexts/LocalizationContext";
import confetti from "canvas-confetti";
import { toast } from "sonner";
import { FUNIS_DEFAULT } from "../settings/sections/crm/funisTypes";
import { leadPorte } from "../../lib/porteDoLead";
import { leadCity, cityKey, groupCities, CIDADES_EVENTO_KEY } from "../../lib/leadLocation";
import { useSavedFunil } from "../../hooks/useSavedFunil";
import { corrigirFunil, funilParaUrl } from "../../lib/funilEscolhido";
import { normalizeText } from "../../lib/utils";
import { supabase } from "../../lib/supabase";
import { aoGanharNegocio } from "../../lib/implementationAutoStart";
import { getStageId, buildStagesForFunil } from "../../lib/funilStages";
import { WIN_FUNIL_CONFIG_KEY } from "../../lib/implementationStage";
import { isLeadOpen } from "../../lib/leadStatus";
import { leadDateIso } from "../../lib/leadDate";

export function usePipeline() {
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [selectedLead, setSelectedLead] = useState<any>(null);
  const [sellerFilter, setSellerFilter] = useState("Todos");
  const [companyFilter, setCompanyFilter] = useState("Todos");
  const [cityFilter, setCityFilter] = useState("Todos");
  const [stageFilter, setStageFilter] = useState("Todas");
  const [sourceFilter, setSourceFilter] = useState("Todas");
  const [searchQuery, setSearchQuery] = useState("");
  const [showAnalytics, setShowAnalytics] = useState(false);
  const [openDropdownId, setOpenDropdownId] = useState<string | null>(null);
  const [tempDropdownId, setTempDropdownId] = useState<string | null>(null);
  const [webhookModalLead, setWebhookModalLead] = useState<any>(null);
  const [webhookUrl, setWebhookUrl] = useState("");
  const { leads, updateLead, tasks, addTask, products, proposals, clienteBase, funis: dataFunis, colaboradores, appSettings, addImplementation, updateClienteBase } = useData();
  const { user, activeTenantId } = useAuth();
  const { formatCurrency } = useLocalization();

  const [clientFilter, setClientFilter] = useState("Todos");
  const [productFilter, setProductFilter] = useState("Todos");
  const [porteFilter, setPorteFilter] = useState("Todos");
  const [dateFrom, setDateFrom] = useState<string | null>(null);
  const [dateTo, setDateTo] = useState<string | null>(null);
  // `clienteBase` (useData) já vem escopado ao tenant ativo — um fetch próprio
  // de "clientes" aqui não filtrava por tenant_id e vazava linhas de outros
  // tenants pra contas de parceiro (has_tenant_access verdadeiro pra vários).
  const clientsList = useMemo(
    () => [...new Set((clienteBase as any[]).map((c: any) => c.name).filter(Boolean))].sort(),
    [clienteBase]
  );

  const [currentPipeline, setCurrentPipeline] = useState<"comercial" | "sdr">("comercial");
  const [selectedFunilId, setSelectedFunilId] = useState<string>("");

  const [draggedLeadId, setDraggedLeadId] = useState<string | null>(null);
  const [draggedOverStageId, setDraggedOverStageId] = useState<string | null>(null);
  const [draggedColumnId, setDraggedColumnId] = useState<string | null>(null);

  // Funis vêm do Supabase (crm_funis, via DataContext) em tempo real; sem
  // config salva ainda, cai nos padrões só em memória (nada é gravado sozinho).
  const funisConfig: any[] = dataFunis.length > 0 ? dataFunis : FUNIS_DEFAULT;

  const allActiveFunis = useMemo(() => {
    const active = funisConfig.filter((f) => f.ativo !== false);
    if (clientFilter === "Todos") return active;

    // Prefer client-specific funnels; fall back to globals if none exist for this client
    const clientSpecific = active.filter((f) => f.clientIds?.includes(clientFilter));
    if (clientSpecific.length > 0) return clientSpecific;
    return active.filter((f) => !f.clientIds || f.clientIds.length === 0);
  }, [funisConfig, clientFilter]);
  const comercialFunis = useMemo(() => allActiveFunis.filter((f) => f.tipo === "comercial"), [allActiveFunis]);
  const sdrFunis      = useMemo(() => allActiveFunis.filter((f) => f.tipo === "sdr_ia"),   [allActiveFunis]);
  const isSdrEnabled  = sdrFunis.length > 0;

  // Funil escolhido: fica salvo neste aparelho (por empresa) e volta igual depois de recarregar a página (ver useSavedFunil).
  const [searchParams, setSearchParams] = useSearchParams();
  const funilParam = searchParams.get("funil");
  // `escolherFunil` (grava a escolha do usuário) usa o `salvarFunil` do useSavedFunil, chamado mais abaixo — de propósito DEPOIS
  // da correção automática, para a restauração do funil salvo rodar por último e não ser desfeita por ela.
  const escolherFunil = (id: string) => { salvarFunilRef.current(id); setSelectedFunilId(id); };
  const salvarFunilRef = useRef<(id: string) => void>(() => {});


  // Funil escolhido na sidebar (?funil=<id>) — vale se existir no pool atual.
  useEffect(() => {
    if (!funilParam) return;
    if (funilParam === "__todos__") { escolherFunil("__todos__"); return; }
    const f = [...comercialFunis, ...sdrFunis].find((x) => x.id === funilParam);
    if (!f) return;
    setCurrentPipeline(f.tipo === "sdr_ia" ? "sdr" : "comercial");
    escolherFunil(f.id);
  }, [funilParam, comercialFunis, sdrFunis]);

  // Keep selectedFunilId pointing to a valid funil when the pool changes —
  // "__todos__" nunca é "corrigido" de volta pra um funil específico, já que
  // não é (e não precisa ser) um id de funil real.
  useEffect(() => {
    const pool = currentPipeline === "sdr" ? sdrFunis : comercialFunis;
    // Função de atualização: enxerga o funil que o efeito do ?funil= acabou de pedir neste mesmo instante.
    setSelectedFunilId((atual) => corrigirFunil(atual, pool, [...comercialFunis, ...sdrFunis], funilParam));
  }, [currentPipeline, sdrFunis, comercialFunis]);

  // Restaura o funil salvo (por empresa, neste aparelho). Fica DEPOIS da correção acima: no mesmo instante em que os funis
  // reais chegam, a correção pode escolher o 1º funil e a restauração precisa vir por último para valer.
  const todosFunis = useMemo(() => [...comercialFunis, ...sdrFunis], [comercialFunis, sdrFunis]);
  const { salvar: salvarFunil } = useSavedFunil(
    activeTenantId ? `spy_pipeline_funil:${activeTenantId}` : null,
    todosFunis,
    !!funilParam, // ?funil= da sidebar tem prioridade sobre o salvo
    (f) => {
      if (f === "__todos__") { setSelectedFunilId("__todos__"); return; }
      setCurrentPipeline(f.tipo === "sdr_ia" ? "sdr" : "comercial");
      setSelectedFunilId(f.id);
    },
  );
  salvarFunilRef.current = salvarFunil;

  // O endereço acompanha o funil mostrado (seletor de cima, funil restaurado), para a sidebar marcar o mesmo.
  const funilAnteriorRef = useRef("");
  useEffect(() => {
    const anterior = funilAnteriorRef.current;
    funilAnteriorRef.current = selectedFunilId;
    // Lê o endereço atual (e não o do desenho) para não desfazer outra limpeza de parâmetro feita no mesmo instante.
    const params = new URLSearchParams(window.location.search);
    const id = funilParaUrl(selectedFunilId, anterior, params.get("funil"));
    if (!id) return;
    params.set("funil", id);
    setSearchParams(params, { replace: true });
  }, [selectedFunilId, searchParams]); // eslint-disable-line react-hooks/exhaustive-deps

  // Wrapper that resets filters synchronously when switching pipelines
  const switchPipeline = (pipeline: "comercial" | "sdr") => {
    setCurrentPipeline(pipeline);
    setSellerFilter("Todos");
    setCompanyFilter("Todos");
    setCityFilter("Todos");
    setClientFilter("Todos");
    setProductFilter("Todos");
    setPorteFilter("Todos");
    setStageFilter("Todas");
    setSourceFilter("Todas");
    setSearchQuery("");
  };

  // "Todos" (ver todos os funis do pipeline atual combinados) — sentinela, não
  // um id de funil de verdade. Só faz sentido oferecer quando o tenant tem
  // MAIS de um funil do mesmo tipo (pedido real: tenant com 7 funis comerciais
  // migrados do Kommo, sem forma nenhuma de ver tudo junto).
  const isAllFunisSelected = selectedFunilId === "__todos__";

  const activeFunil = useMemo(() => {
    if (isAllFunisSelected) return null;
    const pool = currentPipeline === "sdr" ? sdrFunis : comercialFunis;
    return pool.find((f) => f.id === selectedFunilId) ?? pool[0] ?? null;
  }, [currentPipeline, selectedFunilId, sdrFunis, comercialFunis, isAllFunisSelected]);

  // Build stages from the active funil's etapasConfig — em modo "Todos",
  // concatena as etapas de TODOS os funis do pipeline atual (cada stageId já
  // é único por funil via getStageId, então colunas de funis diferentes nunca
  // se confundem, mesmo com nomes de etapa repetidos entre eles).
  const activePipelineStages = useMemo(() => {
    if (isAllFunisSelected) {
      const pool = currentPipeline === "sdr" ? sdrFunis : comercialFunis;
      return pool.flatMap((f: any) => buildStagesForFunil(f));
    }
    if (!activeFunil) return [];
    return buildStagesForFunil(activeFunil);
  }, [activeFunil, isAllFunisSelected, currentPipeline, sdrFunis, comercialFunis]);

  // Restringe `filteredItemsList` por etapa ao funil ativo selecionado.
  // Quando um funil específico está selecionado, apenas seus leads e etapas devem aparecer,
  // garantindo que a barra de pesquisa e outros filtros não puxem leads de outros funis.
  const activeFunilStageIds = useMemo(() => {
    if (isAllFunisSelected) return null;
    return new Set(activePipelineStages.map((s: any) => String(s.id)));
  }, [activePipelineStages, isAllFunisSelected]);

  // ─── Leads do pipeline atual (usado para montar os dropdowns de filtro) ──────
  // Filtra apenas por pipeline — sem seller/company/client — para que os
  // dropdowns mostrem só as opções relevantes ao pipeline que está sendo visto.
  // `leads` já vem escopado ao tenant/filial ativos via DataContext — não há mais
  // filtro de tenant aqui (era um combobox master-only quebrado, substituído pelo
  // seletor de cliente na sidebar).
  const pipelineLeads = useMemo(() => leads.filter((item: any) => {
    const matchesPipeline = currentPipeline === "sdr"
      ? item.pipelineId === "sdr"
      : !item.pipelineId || item.pipelineId === "comercial";
    return matchesPipeline;
  }), [leads, currentPipeline]);

  // Mapa clientName → clientId para filtrar leads que têm clientId mas não clientName
  const clientNameToId = useMemo(() => {
    const map: Record<string, string> = {};
    (clienteBase as any[])?.forEach((c: any) => {
      const name = c.name || c.nome;
      if (name && c.id) map[name] = c.id;
    });
    return map;
  }, [clienteBase]);

  // ─── Lists for dropdowns ──────────────────────────────────────────────────────
  // Dropdowns mostram apenas vendedores/empresas do pipeline atual
  const sellers      = useMemo(() => ["Todos", ...uniqueSellers(pipelineLeads.map((l: any) => l.seller), colaboradores as any[])], [pipelineLeads, colaboradores]);
  const companiesList = useMemo(() => [
    "Todos",
    ...Array.from(new Set(pipelineLeads.map((l: any) => l.company).filter(Boolean))).sort() as string[],
  ], [pipelineLeads]);
  // Cidade real do lead (customFields.cidade, preenchida pelo autocomplete de
  // município na qualificação — ver CompanyBlock.tsx/NewLeadModal.tsx) — só
  // lista cidade que algum lead do pipeline atual realmente tem, nunca a
  // lista inteira de municípios do Brasil.
  // Se a empresa cadastrou as cidades com evento (Configurações › CRM › Origens), o filtro mostra só elas;
  // cidade solta que veio do tráfego (ex.: Brasília, Boa Vista) não vira opção. Sem cadastro, mostra todas.
  const cidadesEvento = appSettings?.[CIDADES_EVENTO_KEY] as string[] | undefined;
  const citiesList = useMemo(() => {
    const permitidas = Array.isArray(cidadesEvento) && cidadesEvento.length > 0
      ? new Set(cidadesEvento.map((c) => cityKey(c)))
      : null;
    return [
      "Todos",
      ...groupCities(pipelineLeads.map((l: any) => leadCity(l)))
        .filter((g) => !permitidas || permitidas.has(g.key))
        .map((g) => g.label), // "Palmas", "PALMAS" e "Palmas/TO" viram uma só
    ];
  }, [pipelineLeads, cidadesEvento]);

  // Etapa selecionada que não existe mais no funil ativo (trocou de funil) volta pra "Todas".
  useEffect(() => {
    if (stageFilter !== "Todas" && !activePipelineStages.some((s: any) => s.id === stageFilter)) setStageFilter("Todas");
  }, [activePipelineStages, stageFilter]);

  // Origens reais (campo `source` do lead) presentes no pipeline atual.
  const sourcesList = useMemo(() => [
    "Todas",
    ...Array.from(new Set(pipelineLeads.map((l: any) => l.source).filter(Boolean))).sort() as string[],
  ], [pipelineLeads]);

  // Lista de produtos para o filtro do pipeline
  const productsList = useMemo(() => {
    const list = (products as any[]) || [];
    return list
      .filter((p: any) => p && p.id && (p.name || p.nome))
      .map((p: any) => ({ id: String(p.id), name: String(p.name || p.nome) }))
      .sort((a, b) => a.name.localeCompare(b.name));
  }, [products]);

  // ─── Filtered leads ───────────────────────────────────────────────────────────
  // Todos os filtros menos o período: base de "Novos (7 dias)", que tem janela fixa.
  const leadsSemPeriodo = useMemo(() => leads
    .filter((item: any) => {
      const matchesPipeline = currentPipeline === "sdr"
        ? item.pipelineId === "sdr"
        : !item.pipelineId || item.pipelineId === "comercial";

      // Filtro de funil estrito: quando um funil específico está selecionado, não mistura leads de outros funis
      const matchesFunil = (() => {
        if (isAllFunisSelected) return true;
        if (activeFunil) {
          if (item.funilId && item.funilId !== activeFunil.id) return false;
          if (item.funil_id && item.funil_id !== activeFunil.id) return false;
        }
        if (!activeFunilStageIds) return true;
        return activeFunilStageIds.has(String(item.stageId)) ||
          (activeFunil && (item.funilId === activeFunil.id || item.funil_id === activeFunil.id));
      })();

      const matchesSeller  = sellerFilter  === "Todos" || sameSeller(item.seller, sellerFilter);
      const matchesCompany = companyFilter === "Todos" || item.company === companyFilter;
      const matchesCity    = cityFilter    === "Todos" || cityKey(leadCity(item)) === cityKey(cityFilter);

      const matchesPorte   = porteFilter   === "Todos" || leadPorte(item) === porteFilter;

      const matchesProduct = productFilter === "Todos"
        || (Array.isArray(item.productIds) && item.productIds.map(String).includes(productFilter))
        || (Array.isArray(item.customFields?.produtosInteresseIds) && item.customFields.produtosInteresseIds.map(String).includes(productFilter))
        || String(item.productId || "") === productFilter;

      const clientId = clientNameToId[clientFilter];
      // Match by lead's own clientName/clientId OR via any linked product's client
      const matchesClient  = clientFilter  === "Todos"
        || item.clientName === clientFilter
        || (clientId && item.clientId === clientId)
        || (products as any[]).some((p: any) =>
            Array.isArray(item.productIds) && item.productIds.includes(p.id) &&
            (p.clientName === clientFilter || (clientId && p.clientId === clientId))
          );

      const q = normalizeText(searchQuery);
      const matchesSearch  = !q || (
        normalizeText(item.name).includes(q) ||
        normalizeText(item.company).includes(q) ||
        normalizeText(item.title).includes(q) ||
        normalizeText(item.nicho).includes(q) ||
        normalizeText(item.segmento).includes(q) ||
        normalizeText(item.vertical).includes(q) ||
        normalizeText(item.origem).includes(q) ||
        normalizeText(item.email).includes(q) ||
        normalizeText(item.phone || item.telefone || "").includes(q) ||
        normalizeText(item.seller || "").includes(q)
      );

      const matchesStage = stageFilter === "Todas" || String(item.stageId) === String(stageFilter);
      const matchesSource = sourceFilter === "Todas" || item.source === sourceFilter;

      return (
        matchesPipeline &&
        matchesFunil &&
        matchesStage &&
        matchesSource &&
        matchesSeller &&
        matchesCompany &&
        matchesCity &&
        matchesClient &&
        matchesPorte &&
        matchesProduct &&
        matchesSearch
      );
    })
    // Card sempre no topo de quem teve a atividade mais recente — tanto um lead recém-criado
    // quanto um já existente que só mudou de etapa/status/campo (updated_at é atualizado a cada
    // UPDATE por um trigger no banco, ver migration de leads). Prioriza updated_at sobre
    // created_at porque updated_at nunca é mais antigo (parte igual a created_at na criação e só
    // sobe a partir daí) — assim uma edição recente sobe o card mesmo sem mudar de coluna.
    // Lead recém-adicionado otimisticamente (ainda sem timestamp do banco) vai para o topo — é
    // mais provável ser o mais novo do que o mais antigo.
    .sort((a: any, b: any) => {
      const key = (l: any): string => l.updated_at ?? l.updatedAt ?? l.created_at ?? l.createdAt ?? "";
      const da = key(a);
      const db = key(b);
      if (!da && !db) return 0;
      if (!da) return -1;
      if (!db) return 1;
      return db > da ? 1 : db < da ? -1 : 0;
    }),
  [leads, currentPipeline, activeFunil, activeFunilStageIds, isAllFunisSelected, sellerFilter, searchQuery, companyFilter, cityFilter, clientFilter, clientNameToId, products, productFilter, porteFilter, stageFilter, sourceFilter]);

  // Mesma data de cadastro do filtro do Dashboard (leadDateIso: `date` ISO ou o created_at do banco) —
  // `item.date` sozinho é texto livre ("Hoje", "") e fazia o filtro de período não achar lead nenhum.
  const filteredItemsList = useMemo(() => {
    if (!dateFrom && !dateTo) return leadsSemPeriodo;
    return leadsSemPeriodo.filter((item: any) => {
      const iso = leadDateIso(item).slice(0, 10);
      return (!dateFrom || (!!iso && iso >= dateFrom)) && (!dateTo || (!!iso && iso <= dateTo));
    });
  }, [leadsSemPeriodo, dateFrom, dateTo]);

  // ─── Metrics ─────────────────────────────────────────────────────────────────
  const analyticsData = useMemo(() =>
    activePipelineStages.map((s) => ({
      name: s.name,
      value: filteredItemsList.filter((l: any) => l.stageId === s.id).length,
      color: s.color,
    })),
    [activePipelineStages, filteredItemsList]
  );

  const hotLeadsCount = filteredItemsList.filter((l: any) =>
    (l.temperature === 'quente' || (l.scoreIA ?? 0) >= 80) && isLeadOpen(l.status)
  ).length;

  // "Total de Ganhos" — soma só dos leads Fechados (mesmo filtro do card
  // "Ganhos" ao lado, que conta a quantidade). Antes somava TODO o pipeline
  // (aberto + ganho + perdido) sob o rótulo genérico "Valor Total", o que não
  // batia com o conceito de "ganhos" e inflava o número com negócios ainda
  // não fechados.
  //
  // BUG real (achado em produção 2026-09-21): quando o lead tinha productIds,
  // a soma preferia o preço ATUAL do catálogo desses produtos em vez de
  // item.value — ignorava quantidade, desconto negociado e qualquer diferença
  // entre o preço de catálogo hoje e o valor realmente fechado na venda (ex.:
  // 3 leads fechados por R$3.988/R$11.964/R$1.000 = R$16.952 reais, mas a
  // soma por catálogo dava R$3.991, porque cada um linka o mesmo produto de
  // R$997 sem multiplicar pela quantidade real vendida). item.value já é a
  // fonte de verdade (sincronizada com a proposta aceita, ver
  // syncAcceptedProposal em DataContext.tsx) — usa direto, sem esse fallback.
  // Regra única de valor do negócio (src/lib/valorDoLead.ts): a mesma do card, da coluna do Kanban e dos dashboards.
  // Ganho = leads Fechado; pendente (em aberto) = leads ainda em andamento (nem Fechado nem Perdido).
  const ctxValor = useMemo(() => prepararValor(proposals as any[], products as any[]), [proposals, products]);
  const somaGanhos = useMemo(() => somarLeads(filteredItemsList.filter((item: any) => item.status === 'Fechado'), ctxValor), [filteredItemsList, ctxValor]);
  const somaAbertos = useMemo(() => somarLeads(filteredItemsList.filter((item: any) => isLeadOpen(item.status)), ctxValor), [filteredItemsList, ctxValor]);
  const totalValueSum = somaGanhos.total;
  const formattedTotalValue = formatCurrency(totalValueSum);
  const formattedOpenValue = formatCurrency(somaAbertos.total);
  // Quanto de cada total veio do preço de tabela (estimado), para a tela avisar em vez de esconder.
  const estimadoGanhos = somaGanhos.estimado, estimadoAbertos = somaAbertos.estimado;

  const totalLeadsCount = filteredItemsList.length;

  // Indicadores extras do topo do Pipeline (sobre os negócios que passam pelos filtros da tela; "Novos (7 dias)"
  // ignora o período, porque já tem a própria janela).
  const perdidosCount = filteredItemsList.filter((l: any) => l.status === "Perdido").length;
  const ticketMedioGanhos = somaGanhos.total > 0 && filteredItemsList.some((l: any) => l.status === "Fechado")
    ? somaGanhos.total / filteredItemsList.filter((l: any) => l.status === "Fechado").length
    : 0;
  const novos7dCount = (() => {
    const corte = Date.now() - 7 * 86400000;
    return leadsSemPeriodo.filter((l: any) => {
      const t = Date.parse(l.created_at ?? l.createdAt ?? "");
      return !Number.isNaN(t) && t >= corte;
    }).length;
  })();

  const firstComercialStageId = useMemo(() => {
    const f = comercialFunis[0];
    if (!f) return "1";
    return getStageId(f.id, 0);
  }, [comercialFunis]);

  const firstSdrStageId = useMemo(() => {
    const f = sdrFunis[0];
    // Sem funil de SDR não há etapa de SDR: o valor fixo "sdr-1" criava leads que nenhuma tela mostrava.
    if (!f) return undefined;
    return getStageId(f.id, 0);
  }, [sdrFunis]);
  // Ganho é definido só pelo status real ("Fechado"), nunca pela posição da
  // etapa no funil — a última coluna pode ser qualquer coisa (ex.: "Perdido"),
  // dependendo de como o usuário organizou o Kanban.
  const closedWonCount = filteredItemsList.filter(
    (l: any) => l.status === "Fechado"
  ).length;
  const winRate = totalLeadsCount > 0 ? Math.round((closedWonCount / totalLeadsCount) * 100) : 0;

  // ─── Actions ─────────────────────────────────────────────────────────────────
  // Pico do negócio ganho: dois jatos de confete saem dos cantos e um terceiro cai do meio (regra do pico e do fim).
  const triggerCelebration = () => {
    if (typeof window !== "undefined" && window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) return;
    const cores = ["#7A2BFF", "#B592FF", "#10B981", "#FBBF24", "#FFFFFF"];
    const base = { colors: cores, disableForReducedMotion: true, ticks: 220, gravity: 0.9 };
    confetti({ ...base, particleCount: 70, angle: 60, spread: 60, origin: { x: 0, y: 0.75 }, startVelocity: 55 });
    confetti({ ...base, particleCount: 70, angle: 120, spread: 60, origin: { x: 1, y: 0.75 }, startVelocity: 55 });
    setTimeout(() => confetti({ ...base, particleCount: 90, spread: 100, origin: { y: 0.35 }, scalar: 1.1 }), 220);
  };

  const exportPDF = async () => {
    const { default: jsPDF } = await import("jspdf");
    const { default: autoTable } = await import("jspdf-autotable");
    const doc = new jsPDF();
    doc.setFontSize(18);
    doc.text(`Relatório de Pipeline — ${activeFunil?.nome ?? currentPipeline}`, 14, 22);
    doc.setFontSize(10);
    doc.text(`Data: ${new Date().toLocaleDateString("pt-BR")}`, 14, 30);

    const tableData: string[][] = filteredItemsList.map((l: any) => [
      String(l.name ?? ""),
      String(l.company ?? ""),
      String(activePipelineStages.find((s) => s.id === l.stageId)?.name ?? "Sem Fase"),
      String(l.value ?? ""),
      String(l.seller ?? ""),
    ]);

    autoTable(doc, {
      startY: 40,
      head: [["Nome", "Empresa", "Fase", "Valor", "Responsável"]],
      body: tableData,
      theme: "grid",
      headStyles: { fillColor: "#1E293B", textColor: "#FFFFFF" },
    });

    doc.save(`pipeline_${currentPipeline}_${new Date().toISOString().split("T")[0]}.pdf`);
    toast.success("PDF exportado com sucesso!");
  };

  const handleExportIAResume = async (e: any, lead: any) => {
    e.stopPropagation();
    const { default: jsPDF } = await import("jspdf");
    const { default: autoTable } = await import("jspdf-autotable");
    const doc = new jsPDF();
    doc.setFont("helvetica", "bold");
    doc.setFontSize(16);
    doc.setTextColor(37, 99, 235);
    doc.text(`Resumo de IA - ${lead.name}`, 14, 20);

    doc.setFontSize(10);
    doc.setTextColor(100, 116, 139);
    doc.text(`Empresa: ${lead.company} | Gerado em: ${new Date().toLocaleDateString()}`, 14, 28);

    doc.setDrawColor(226, 232, 240);
    doc.line(14, 32, 196, 32);

    doc.setFontSize(12);
    doc.setTextColor(30, 41, 59);
    doc.text("Resumo de Qualificação:", 14, 42);

    doc.setFont("helvetica", "normal");
    doc.setFontSize(10);
    const splitSummary = doc.splitTextToSize(
      lead.iaSummary || "Nenhuma análise de IA disponível para este lead.", 170
    );
    doc.text(splitSummary, 14, 50);

    let nextY = 50 + splitSummary.length * 6 + 10;
    doc.setFont("helvetica", "bold");
    doc.setFontSize(12);
    doc.text("Últimas 5 Atividades de Vendas:", 14, nextY);
    nextY += 8;

    const leadTasks = tasks
      .filter((t: any) => t.lead_id === lead.id)
      .slice(0, 5);

    if (leadTasks.length === 0) {
      doc.setFont("helvetica", "normal");
      doc.setFontSize(10);
      doc.text("Nenhuma atividade recente encontrada.", 14, nextY);
    } else {
      autoTable(doc, {
        startY: nextY,
        head: [["Data", "Atividade", "Status"]],
        body: leadTasks.map((t: any) => [
          t.due_date ? new Date(t.due_date).toLocaleDateString('pt-BR') : "Recente",
          String(t.title ?? ""),
          String(t.status ?? ""),
        ]),
        theme: "grid",
        headStyles: { fillColor: [37, 99, 235] },
        styles: { fontSize: 9 },
      });
    }

    doc.save(`Resumo_IA_${lead.name.replace(/\s+/g, "_")}.pdf`);
    setOpenDropdownId(null);
  };

  // Ao ganhar um negócio (soltar no Ganho do Kanban):
  //  1. Se o tenant configurou a promoção automática (app_settings "axis_win_funil_config", valor
  //     { [funilIdDeOrigem]: funilIdDeDestino }), o lead vai pro funil de destino — comportamento legado.
  //  2. Se o tenant usa o departamento "Implementação" da Ordem de Serviço (ou a promoção acima), inicia a
  //     implementação do cliente e gera a OS do que precisa ser feito, com o produto vendido e os dados do
  //     cliente (ver aoGanharNegocio). Só roda quando o lead já tem cliente vinculado (clientId); sem isso o
  //     cliente aparece em "Aguardando início" nas Implementações. Quem não usa nada disso: nada acontece.
  const handleWinStageDrop = (leadId: string, stage: any) => {
    const config = appSettings[WIN_FUNIL_CONFIG_KEY] as Record<string, string> | undefined;
    const targetFunilId = stage?.funilId ? config?.[stage.funilId] : undefined;
    const targetFunil = targetFunilId ? funisConfig.find((f: any) => f.id === targetFunilId) : undefined;
    if (targetFunil) {
      updateLead(leadId, { stageId: getStageId(targetFunilId!, 0) });
      toast.success(`Negócio ganho! Movido automaticamente para "${targetFunil.nome}".`);
    }

    const lead = (leads as any[]).find((l: any) => l.id === leadId);
    const cliente = lead?.clientId ? (clienteBase as any[]).find((c: any) => c.id === lead.clientId) : null;
    if (!cliente) return;
    aoGanharNegocio(cliente, lead, {
      supabase, addImplementation, updateClienteBase, produtos: products as any[], tenantId: activeTenantId, legacy: !!targetFunil,
    })
      .then((result) => {
        if (!result) return;
        if (result.implementacaoCriada) toast.success(`Implementação iniciada automaticamente para "${cliente.name}".`);
        if (result.ordem === "criada") toast.success(`Ordem de serviço gerada em Implementação para "${cliente.name}".`);
      })
      .catch((err) => console.error("[Pipeline] Falha ao gerar implementação/OS ao ganhar:", err));
  };

  const handleTransferToComercial = (e: any, lead: any) => {
    e.stopPropagation();
    const targetStageId = firstComercialStageId || "1";
    updateLead(lead.id, { pipelineId: "comercial", stageId: targetStageId });
    // `responsible` não tem coluna própria em `tasks` — resolve o closer atual
    // (nome em `lead.seller`) pro colaborador correspondente. `assigned_to` FK
    // pra `users.id`, então usa `user_id` do colaborador — não `colaborador.id`
    // (que é texto e nem sequer é uuid).
    const assignedTo = (colaboradores as any[]).find(
      (c: any) => c.nome === lead.seller
    )?.user_id as string | undefined;
    addTask({
      title: "Bem-vindo ao Comercial",
      description: `Apresentação recebida do SDR. Lead: ${lead.name}`,
      status: "A Fazer",
      lead_id: lead.id,
      assigned_to: assignedTo,
    });
    toast.success("Transferência Inteligente: Lead movido para o Comercial e tarefa criada!");
    setOpenDropdownId(null);
    // Switch to comercial view so the user sees the lead immediately
    setCurrentPipeline("comercial");
    if (comercialFunis[0]) setSelectedFunilId(comercialFunis[0].id);
  };

  return {
    isModalOpen, setIsModalOpen,
    selectedLead, setSelectedLead,
    sellerFilter, setSellerFilter,
    companyFilter, setCompanyFilter,
    cityFilter, setCityFilter, citiesList,
    stageFilter, setStageFilter, sourceFilter, setSourceFilter, sourcesList,
    searchQuery, setSearchQuery,
    showAnalytics, setShowAnalytics,
    openDropdownId, setOpenDropdownId,
    tempDropdownId, setTempDropdownId,
    webhookModalLead, setWebhookModalLead,
    webhookUrl, setWebhookUrl,
    leads, updateLead, tasks, addTask,
    clientFilter, setClientFilter, clientsList,
    productFilter, setProductFilter, productsList,
    porteFilter, setPorteFilter,
    dateFrom, setDateFrom, dateTo, setDateTo,
    currentPipeline, setCurrentPipeline, switchPipeline,
    selectedFunilId, setSelectedFunilId: escolherFunil,
    activeFunil,
    comercialFunis, sdrFunis,
    isSdrEnabled,
    firstComercialStageId,
    firstSdrStageId,
    draggedLeadId, setDraggedLeadId,
    draggedOverStageId, setDraggedOverStageId,
    draggedColumnId, setDraggedColumnId,
    companiesList,
    activePipelineStages,
    sellers,
    allSellersFullList: sellers.filter((s) => s !== "Todos"),
    filteredItemsList,
    analyticsData,
    hotLeadsCount,
    formattedTotalValue, formattedOpenValue, estimadoGanhos, estimadoAbertos,
    winRate, totalLeadsCount, perdidosCount, ticketMedioGanhos, novos7dCount,
    triggerCelebration,
    exportPDF,
    handleExportIAResume,
    handleWinStageDrop,
    handleTransferToComercial,
  };
}

import { AbasPagina } from "../../components/ui/abas-pagina";
import { useEffect, useMemo, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { documentoDoContrato, OutrosDocumentos, SituacaoAssinatura, useAssinaturas } from "./Assinaturas";
import { DateRangeFilter, thisMonthRange, periodoEscolhido } from "../../components/ui/DateRangeFilter";
import { Plus, FileText, FileSignature, Workflow, PenLine, Settings2, Send, Eye as EyeIcon, CheckCircle2, XCircle, FileEdit, User, Layers } from "lucide-react";
import { Button } from "../../components/ui/button";
import { Card } from "../../components/ui/card";
import { KpiFilterCard, FilterBar, FilterSearch, FilterSelect } from "../../components/ui/kpi-filter-card";
import { PageContainer } from "../../components/PageContainer";
import { toast } from "sonner";
import { useData } from "../../contexts/DataContext";
import { useAuth } from "../../contexts/AuthContext";
import { useLocalization } from "../../contexts/LocalizationContext";
import { NovaPropostaWizard } from "../../components/ui/modals/crm/NovaPropostaWizard";
import { PropostasKPIs } from "./components/Propostas/PropostasKPIs";
import { PropostasTable, etapaDe } from "./components/Propostas/PropostasTable";
import { ContractsKPIs } from "./components/Contracts/ContractsKPIs";
import { ContractsTable } from "./components/Contracts/ContractsTable";
import { ContractFormModal, type ContractFormPayload } from "./components/Contracts/ContractFormModal";
import { Pagination } from "../../components/ui/Pagination";
import { handleDownloadPdf } from "./utils/proposalPdf";
import { propostaParaAssinar } from "./utils/propostaParaAssinar";
import { contratoDaProposta } from "./utils/contratoDaProposta";
import { supabase } from "../../lib/supabase";
import { usePropostaBranding } from "../../components/proposta/usePropostaBranding";
import { normalizeText } from "../../lib/utils";
import { parseCurrencyBR } from "../../lib/utils";
import { getFaturamentoContratado } from "../../lib/revenueMetrics";
import { isContractAtivo } from "../../components/ui/drillColumns";
import type { Contract } from "../../types";
import { usePropostasList } from "./usePropostasList";

import { HelpTip } from "../../components/ui/help-tip";
const FUNIL_ETAPAS: { step: number; label: string; icon: typeof FileEdit; color: string }[] = [
  { step: 1, label: "Rascunho", icon: FileEdit, color: "#94a3b8" },
  { step: 2, label: "Aguardando retorno", icon: Send, color: "var(--color-info)" },
  { step: 3, label: "Visualizada pelo cliente", icon: EyeIcon, color: "var(--color-warning)" },
  { step: 4, label: "Decidida (aceita/recusada)", icon: CheckCircle2, color: "var(--color-success)" },
];

// "Funil de Conversão" — distribuição real das propostas (todas do tenant,
// não só a página/filtro atual) pelas etapas deriváveis de status +
// first_viewed_at (ver etapaDe em PropostasTable.tsx). Sem campo de "etapa"
// granular no banco, esse é o funil mais fiel que dá pra montar sem inventar
// categoria nenhuma.
function FunilConversao({ rows }: { rows: any[] }) {
  const { formatCurrency } = useLocalization();
  const porEtapa = useMemo(() => {
    const counts = FUNIL_ETAPAS.map((e) => ({ ...e, count: 0, valor: 0 }));
    let aceitas = 0, recusadas = 0, valorAceitas = 0;
    rows.forEach((p: any) => {
      const { step } = etapaDe(p);
      const bucket = counts.find((c) => c.step === step) || counts[counts.length - 1];
      bucket.count += 1;
      bucket.valor += Number(p.valor) || 0;
      if (p.status === "Aceita") { aceitas += 1; valorAceitas += Number(p.valor) || 0; }
      if (p.status === "Recusada") recusadas += 1;
    });
    return { counts, aceitas, recusadas, valorAceitas };
  }, [rows]);
  const max = Math.max(1, ...porEtapa.counts.map((c) => c.count));
  const total = rows.length || 1;

  return (
    <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
      <Card className="lg:col-span-2 p-6">
        <h3 className="text-xs font-black uppercase tracking-wider text-[var(--color-text-primary)] mb-1">Funil de Conversão <HelpTip label="Sobre Funil de Conversão">Mostra em que etapa cada proposta está agora, da elaboração até a decisão final. Quanto mais propostas chegam ao fim do funil, melhor a conversão; se muitas travam numa etapa, é ali que vale agir.</HelpTip></h3>
        <div className="space-y-4">
          {porEtapa.counts.map((e) => (
            <div key={e.step}>
              <div className="flex items-center justify-between mb-1.5">
                <span className="text-xs font-semibold text-[var(--color-text-primary)] flex items-center gap-1.5"><e.icon className="w-3.5 h-3.5" style={{ color: e.color }} /> {e.label}</span>
                <span className="text-xs font-bold text-[var(--color-text-muted)]">{e.count} · {formatCurrency(e.valor)}</span>
              </div>
              <div className="h-2.5 bg-[var(--color-surface-sunken)] rounded-full overflow-hidden">
                <div className="h-full rounded-full transition-all" style={{ width: `${Math.max(2, (e.count / max) * 100)}%`, background: e.color }} />
              </div>
            </div>
          ))}
        </div>
      </Card>
      <Card className="p-6">
        <h3 className="text-xs font-black uppercase tracking-wider text-[var(--color-text-primary)] mb-4">Desfecho final</h3>
        <div className="space-y-3">
          <div className="flex items-center justify-between p-3 rounded-xl bg-success/10">
            <span className="text-xs font-bold text-success flex items-center gap-1.5"><CheckCircle2 className="w-3.5 h-3.5" /> Aceitas</span>
            <div className="text-right">
              <div className="text-sm font-black text-success">{porEtapa.aceitas}</div>
              <div className="text-[10px] text-success/80">{formatCurrency(porEtapa.valorAceitas)}</div>
            </div>
          </div>
          <div className="flex items-center justify-between p-3 rounded-xl bg-danger/10">
            <span className="text-xs font-bold text-danger flex items-center gap-1.5"><XCircle className="w-3.5 h-3.5" /> Recusadas</span>
            <div className="text-sm font-black text-danger">{porEtapa.recusadas}</div>
          </div>
          <div className="pt-3 border-t border-[var(--color-border-subtle)] flex items-center justify-between">
            <span className="text-[11px] text-[var(--color-text-muted)]">Taxa de conversão geral</span>
            <span className="text-sm font-black text-[var(--color-text-primary)]">{Math.round((porEtapa.aceitas / total) * 1000) / 10}%</span>
          </div>
        </div>
      </Card>
    </div>
  );
}

export default function Propostas() {
  const {
    proposals: propostas,
    updateProposal,
    deleteProposal,
    syncAcceptedProposal,
    contracts,
    updateContract,
    deleteContract,
    clienteBase,
    updateClienteBase,
    colaboradores,
    appSettings,
    products,
    leads,
    tenantPrimaryColor,
  } = useData();
  const { user, activeTenantName, activeTenantId } = useAuth();
  const { formatCurrency } = useLocalization();

  // A aba vive no endereço, para o menu de busca e os atalhos abrirem direto nela.
  const [params, setParams] = useSearchParams();
  const aba = params.get("aba");
  // "assinaturas" é o endereço antigo (atalhos e links salvos): hoje mora junto dos contratos.
  const activeTab = aba === "contratos" || aba === "assinaturas" ? "contratos" : aba === "funil" ? aba : "propostas";
  const assinaturas = useAssinaturas();
  const setActiveTab = (v: string) => setParams(v === "propostas" ? {} : { aba: v }, { replace: true });
  const navigate = useNavigate();
  const branding = usePropostaBranding();
  const [editingContract, setEditingContract] = useState<Contract | null>(null);
  const [contractSearch, setContractSearch] = useState("");
  const [isPropostaModalOpen, setIsPropostaModalOpen] = useState(false);
  const [dateFrom, setDateFrom] = useState<string | null>(() => thisMonthRange().from);
  const [dateTo, setDateTo] = useState<string | null>(() => thisMonthRange().to);

  // Busca/pagina propostas direto no Supabase (50 por vez) em vez de filtrar
  // o array `proposals` inteiro do DataContext no cliente — ver
  // src/pages/crm/usePropostasList.ts. Aba de Contratos continua como estava.
  const {
    propostas: pagedPropostas, proposalItems: pagedProposalItems, kpis: propostasKpis,
    page: propostasPage, setPage: setPropostasPage, totalPages: propostasTotalPages,
    pageSize: propostasPageSize, total: propostasTotal, loading: propostasLoading,
    searchQuery: propostasSearch, setSearchQuery: setPropostasSearch, refetch: refetchPropostas,
    statusFiltro, setStatusFiltro, vendedorFiltro, setVendedorFiltro, vendedores, kpiAllRows,
  } = usePropostasList({ dateFrom, dateTo });

  const temFiltrosAtivos = !!propostasSearch || statusFiltro !== "todos" || vendedorFiltro !== "todos" || periodoEscolhido(dateFrom, dateTo);
  const limparFiltros = () => {
    setPropostasSearch(""); setStatusFiltro("todos"); setVendedorFiltro("todos"); setDateFrom(thisMonthRange().from); setDateTo(thisMonthRange().to);
  };

  // Contracts guarda a data como "dd/mm/aaaa" (rowToContract) — converte pra
  // ISO só pra comparar com o filtro, sem mudar o formato de exibição.
  const toIsoBR = (br?: string | null) => {
    const m = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(br || "");
    return m ? `${m[3]}-${m[2]}-${m[1]}` : null;
  };
  const inRange = (iso: string | null, from: string | null, to: string | null) => {
    if (!iso) return !from && !to;
    if (from && iso < from) return false;
    if (to && iso > to) return false;
    return true;
  };

  // "Responsável" na tabela usa o colaborador gravado direto no contrato
  // (campo real, editável) — cai pro vendedor da proposta de origem só como
  // fallback pra contratos antigos sem responsável definido ainda.
  const contractsComResponsavel = useMemo(() => {
    return (contracts as any[]).map((c: any) => {
      const colaborador = (colaboradores as any[]).find((col: any) => col.id === c.responsavelId);
      return {
        ...c,
        responsavel: colaborador?.nome || (propostas as any[]).find((p: any) => p.id === c.proposalId)?.vendedor || null,
      };
    });
  }, [contracts, colaboradores, propostas]);

  const contractsEnriquecidos = useMemo(() => {
    if (!dateFrom && !dateTo) return contractsComResponsavel;
    return contractsComResponsavel.filter((c: any) => inRange(toIsoBR(c.date), dateFrom, dateTo));
  }, [contractsComResponsavel, dateFrom, dateTo]);

  const [contractStatusFilter, setContractStatusFilter] = useState("Todos");
  const [contractPlanFilter, setContractPlanFilter] = useState("Todos");
  const [contractVendedorFilter, setContractVendedorFilter] = useState("Todos");

  const contractPlanosDisponiveis = useMemo(() => Array.from(new Set(contractsEnriquecidos.map((c: any) => c.plan).filter(Boolean))).sort() as string[], [contractsEnriquecidos]);
  const contractVendedoresDisponiveis = useMemo(() => Array.from(new Set(contractsEnriquecidos.map((c: any) => c.responsavel).filter(Boolean))).sort() as string[], [contractsEnriquecidos]);
  // Todos os filtros menos o período: base dos comparativos mensais dos indicadores (retenção, novos no mês).
  const contratosSemPeriodo = useMemo(() => {
    const q = normalizeText(contractSearch);
    return contractsComResponsavel.filter((c: any) => {
      if (contractStatusFilter !== "Todos" && c.status !== contractStatusFilter) return false;
      if (contractPlanFilter !== "Todos" && c.plan !== contractPlanFilter) return false;
      if (contractVendedorFilter !== "Todos" && c.responsavel !== contractVendedorFilter) return false;
      if (!q) return true;
      return normalizeText(c.client).includes(q) || normalizeText(c.plan).includes(q) || normalizeText(c.responsavel).includes(q);
    });
  }, [contractsComResponsavel, contractSearch, contractStatusFilter, contractPlanFilter, contractVendedorFilter]);
  const contractsFiltrados = useMemo(() => {
    if (!dateFrom && !dateTo) return contratosSemPeriodo;
    return contratosSemPeriodo.filter((c: any) => inRange(toIsoBR(c.date), dateFrom, dateTo));
  }, [contratosSemPeriodo, dateFrom, dateTo]);
  const contractActiveCount = (contractSearch ? 1 : 0) + (contractStatusFilter !== "Todos" ? 1 : 0) + (contractPlanFilter !== "Todos" ? 1 : 0) + (contractVendedorFilter !== "Todos" ? 1 : 0) + (periodoEscolhido(dateFrom, dateTo) ? 1 : 0);
  const limparFiltrosContratos = () => {
    setContractSearch(""); setContractStatusFilter("Todos"); setContractPlanFilter("Todos"); setContractVendedorFilter("Todos"); setDateFrom(thisMonthRange().from); setDateTo(thisMonthRange().to);
  };

  // Sincronização de contrato/fatura + reconciliação de propostas "Aceita" sem
  // contrato correspondente (ou com contrato desatualizado) agora é global —
  // vive em DataContext.tsx e roda assim que os dados do tenant carregam, não
  // só enquanto esta página está aberta (ver comentário lá pra detalhes).
  const handleUpdateStatus = async (id: string, newStatus: any) => {
    updateProposal(id, { status: newStatus });
    setTimeout(refetchPropostas, 300);

    if (newStatus === "Aceita") {
      const prop = (propostas || []).find((p: any) => p.id === id);
      // syncAcceptedProposal já mostra seu próprio toast ("🎉 Proposta
      // Aceita!...") quando de fato cria contrato/fatura — precisa esperar o
      // resultado real (agora async, por causa do lookup de category_id) em
      // vez de tratar a Promise como sempre truthy, senão o toast genérico
      // abaixo nunca mais aparece nem quando nada foi criado (contrato já
      // existia).
      if (prop && await syncAcceptedProposal(prop)) return;
    }
    toast.success(`Proposta atualizada para: ${newStatus}`);
  };

  const valorContratosAtivos = getFaturamentoContratado(contractsFiltrados || []);

  const handleEditContract = (contract: Contract) => {
    setEditingContract(contract);
  };

  const handleSaveEditContract = async (payload: ContractFormPayload) => {
    if (!editingContract) return;
    const { clienteIndustry, ...contractFields } = payload;
    await updateContract(editingContract.id, contractFields);
    toast.success("Contrato atualizado com sucesso!");
    // Setor do Cliente vive em `clientes.industry`, não no contrato — só
    // grava quando mudou de verdade (mesma regra de Contracts.tsx).
    const clienteAlvo = (clienteBase as any[]).find((c: any) => c.name === payload.client);
    if (clienteAlvo && clienteIndustry && clienteAlvo.industry !== clienteIndustry) {
      await updateClienteBase(clienteAlvo.id, { industry: clienteIndustry });
    }
    setEditingContract(null);
  };

  // Mesmo gerador/branding (logo do tenant) já usado no PDF de Propostas —
  // reaproveita o layout em vez de duplicar a lógica de PDF do zero.
  const handleContractPdf = (contract: Contract, paraAssinatura?: boolean) => {
    const empresaDados = appSettings?.empresa_dados || {};
    const mrrNumber = typeof contract.mrr === "number"
      ? contract.mrr
      : parseFloat(String(contract.mrr).replace(/[^\d,.-]/g, "").replace(",", ".")) || 0;
    return handleDownloadPdf(
      {
        id: contract.id,
        cliente: contract.client,
        titulo: contract.plan,
        valor: mrrNumber,
        created_at: undefined,
        validade: undefined,
        status: contract.status === "Ativo" ? "Aceita" : "Enviada",
        vendedor: activeTenantName || "SPY",
      } as any,
      [],
      { logoUrl: empresaDados?.logoUrl, tenantName: activeTenantName, cor: tenantPrimaryColor },
      paraAssinatura
    );
  };

  // Documentos sem contrato na lista filtrada ainda precisam aparecer em algum lugar.
  const idsNaLista = new Set((contractsFiltrados as any[]).map((c) => documentoDoContrato(assinaturas.documentos, c)?.id));
  const documentosSemContrato = assinaturas.documentos.filter((d) => !idsNaLista.has(d.id) && (!contractSearch || normalizeText(`${d.titulo} ${d.signatarios.map((s) => s.nome).join(" ")}`).includes(normalizeText(contractSearch))));

  // Abre a aba de contratos com o envio já preenchido.
  const abrirEnvio = (novo: Record<string, unknown>) => navigate("/app/crm/propostas?aba=contratos", { state: { novo } });
  const emailDoCliente = (nome: string) => (clienteBase as any[]).find((c: any) => c.name === nome)?.email ?? "";
  const telefoneDoCliente = (nome: string) => (clienteBase as any[]).find((c: any) => c.name === nome)?.phone ?? "";

  const assinarContrato = async (contract: Contract) => {
    const blob = await handleContractPdf(contract, true);
    if (!blob) return;
    abrirEnvio({
      titulo: `Contrato — ${contract.client}`,
      contratoId: contract.id,
      nome: contract.client,
      email: emailDoCliente(contract.client),
      telefone: telefoneDoCliente(contract.client),
      mensalidade: parseCurrencyBR(contract.mrr),
      arquivo: new File([blob], "contrato.pdf", { type: "application/pdf" }),
    });
  };

  // Proposta aceita → contrato preenchido com o que o cliente digitou e os valores da proposta. Quem vende só confere e envia.
  const enviarContrato = async (p: any, itens: any[]) => {
    const lead = (leads as any[] | undefined)?.find((l: any) => l.id === p.lead_id);
    const d = contratoDaProposta(p, itens, (clienteBase as any[]).find((c: any) => c.name === p.cliente), lead);
    const arquivo = await propostaParaAssinar(p, itens, branding, d.contratante);
    if (!arquivo) return toast.error("Não foi possível preparar o documento. Baixe a proposta e anexe em Nova assinatura, na aba Contratos.");
    abrirEnvio({
      titulo: `Contrato — ${d.cliente.name}`,
      propostaId: p.id,
      nome: d.nome,
      email: d.cliente.email,
      telefone: d.cliente.phone,
      cliente: d.cliente,
      responsavel: d.responsavel,
      // O contrato timbrado cobra mensalidade: proposta só com valor único vai como documento da própria proposta.
      usarContrato: !!d.mensalidade,
      mensalidade: d.mensalidade,
      meses: d.meses,
      valores: d.valores,
      aviso: d.mensalidade && d.unico
        ? `A proposta tem ${formatCurrency(d.unico)} de valor único. Se o contrato mostrar a implementação como isenta, confira a cláusula 3 antes de enviar.`
        : undefined,
      arquivo,
    });
  };

  // O aviso de "proposta aceita" (no sino e no e-mail) chega por aqui: ?contrato=<id da proposta>.
  const contratoPedido = params.get("contrato");
  useEffect(() => {
    if (!contratoPedido || !activeTenantId || !supabase || !(propostas as any[])?.length) return;
    setParams((atual) => { const n = new URLSearchParams(atual); n.delete("contrato"); return n; }, { replace: true });
    void (async () => {
      const [{ data: p }, { data: itens }] = await Promise.all([
        supabase!.from("proposals").select("*").eq("id", contratoPedido).eq("tenant_id", activeTenantId).maybeSingle(),
        supabase!.from("proposal_items").select("*").eq("proposal_id", contratoPedido),
      ]);
      if (!p) return toast.error("Proposta não encontrada nesta empresa.");
      await enviarContrato(p, itens ?? []);
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [contratoPedido, activeTenantId, propostas]);

  const assinarProposta = async (p: any, itens: any[], mensalidade: number) => {
    const arquivo = await propostaParaAssinar(p, itens, branding);
    if (!arquivo) return toast.error("Não foi possível preparar o PDF. Baixe a proposta e anexe em Nova assinatura, na aba Contratos.");
    const lead = (leads as any[] | undefined)?.find((l: any) => l.id === p.lead_id);
    abrirEnvio({
      titulo: `Proposta — ${p.cliente}`,
      propostaId: p.id,
      nome: p.decisor_nome || p.cliente,
      email: emailDoCliente(p.cliente) || lead?.email || "",
      telefone: lead?.phone || telefoneDoCliente(p.cliente),
      mensalidade: mensalidade || undefined,
      arquivo,
    });
  };

  return (
    <PageContainer
      title="Propostas e Assinaturas"
      description="Todo o ciclo comercial: montar o orçamento, aprovar, converter em contrato e colher a assinatura do cliente."
      actions={
        <div className="flex items-center gap-3">
          {activeTab === "contratos" && (
            <>
              {assinaturas.admin && (
                <Button size="lg" variant="outline" className="gap-2" onClick={assinaturas.abrirPadroes}>
                  <Settings2 className="w-4 h-4" /> Padrões
                </Button>
              )}
              <Button size="lg" variant="outline" className="gap-2" onClick={assinaturas.novaAssinatura} disabled={!assinaturas.configurado}>
                <PenLine className="w-4 h-4" /> Nova assinatura
              </Button>
            </>
          )}
          <Button
            size="lg"
            onClick={() => setIsPropostaModalOpen(true)}
            className="font-black uppercase tracking-widest text-[10px] bg-[var(--color-primary-blue)] hover:bg-[var(--color-primary-blue)]/90 !text-white"
          >
            <Plus className="w-4 h-4 mr-2" /> Nova Proposta
          </Button>
        </div>
      }
    >
      {/* Abas de Navegação Unificada */}
      <AbasPagina
        className="mb-6"
        value={activeTab}
        onChange={setActiveTab}
        abas={[
          { id: "propostas", label: "Propostas Comerciais", icon: FileText, badge: propostasTotal },
          { id: "contratos", label: "Contratos e Assinaturas", icon: FileSignature, badge: contracts.length },
          { id: "funil", label: "Funil de Conversão", icon: Workflow },
        ]}
      />

      {activeTab === "propostas" ? (
        <div className="space-y-6">
          <KpiFilterCard
            id="crmPropostas"
            periodo={{ de: dateFrom, ate: dateTo, setDe: setDateFrom, setAte: setDateTo, campo: "data de criação da proposta" }}
            activeCount={(propostasSearch ? 1 : 0) + (statusFiltro !== "todos" ? 1 : 0) + (vendedorFiltro !== "todos" ? 1 : 0) + (periodoEscolhido(dateFrom, dateTo) ? 1 : 0)}
            onClear={limparFiltros}
        indicators={<>
              <PropostasKPIs kpis={propostasKpis} contracts={contracts as any[]} />
        </>}
      >
        <FilterBar>
              <FilterSearch value={propostasSearch} onChange={setPropostasSearch} placeholder="Buscar por cliente, título ou vendedor..." />
              <FilterSelect icon={FileText} value={statusFiltro} onChange={setStatusFiltro} options={["Rascunho", "Enviada", "Aceita", "Recusada"]} allLabel="Status: Todos" allValue="todos" />
              {vendedores.length > 1 && (
                <FilterSelect icon={User} value={vendedorFiltro} onChange={setVendedorFiltro} options={vendedores} allLabel="Responsável: Todos" allValue="todos" />
              )}
              <DateRangeFilter dateFrom={dateFrom} setDateFrom={setDateFrom} dateTo={dateTo} setDateTo={setDateTo} />
            </FilterBar>
          </KpiFilterCard>

          <PropostasTable
            propostas={pagedPropostas as any}
            proposalItems={pagedProposalItems as any}
            onUpdateStatus={handleUpdateStatus}
            onDelete={async (id) => {
              // Achado real: isso disparava o toast de sucesso na hora, sem esperar nem checar
              // o resultado — a exclusão podia falhar de verdade (ex.: contrato vinculado) e o
              // usuário via "excluída com sucesso" mesmo com a proposta inteira ainda lá.
              const ok = await deleteProposal(id);
              if (ok) {
                toast.success("Proposta de venda excluída.");
                refetchPropostas();
              }
              return ok;
            }}
            onRefetch={refetchPropostas}
            onAssinar={assinarProposta}
            onEnviarContrato={enviarContrato}
            updateProposal={async (id, updates) => {
              await updateProposal(id, updates);
              refetchPropostas();
            }}
          />

          <Pagination
            page={propostasPage}
            totalPages={propostasTotalPages}
            total={propostasTotal}
            pageSize={propostasPageSize}
            loading={propostasLoading}
            onPageChange={setPropostasPage}
            itemLabel="proposta"
          />
        </div>
      ) : activeTab === "contratos" ? (
        <div className="space-y-6">
          <KpiFilterCard id="crmContratos" activeCount={contractActiveCount} onClear={limparFiltrosContratos}
        periodo={{ de: dateFrom, ate: dateTo, setDe: setDateFrom, setAte: setDateTo, campo: "data de assinatura do contrato" }}
        indicators={<>
              <ContractsKPIs
                valorAtivos={valorContratosAtivos}
                ativos={contractsFiltrados.filter((c: any) => c.status === "Ativo").length}
                inadimplentes={contractsFiltrados.filter((c: any) => c.status === "Inadimplente").length}
                mrrRows={contractsFiltrados.filter(isContractAtivo)}
                ativosRows={contractsFiltrados.filter((c: any) => c.status === "Ativo")}
                inadimplentesRows={contractsFiltrados.filter((c: any) => c.status === "Inadimplente")}
                contracts={contratosSemPeriodo as any[]}
              />
        </>}
      >
        <FilterBar>
              <FilterSearch value={contractSearch} onChange={setContractSearch} placeholder="Buscar cliente, plano ou responsável..." />
              <FilterSelect icon={FileText} value={contractStatusFilter} onChange={setContractStatusFilter} options={["Ativo", "Inadimplente", "Cancelado"]} allLabel="Todos os status" allValue="Todos" />
              {contractPlanosDisponiveis.length > 1 && (
                <FilterSelect icon={Layers} value={contractPlanFilter} onChange={setContractPlanFilter} options={contractPlanosDisponiveis} allLabel="Todos os planos" allValue="Todos" />
              )}
              {contractVendedoresDisponiveis.length > 1 && (
                <FilterSelect icon={User} value={contractVendedorFilter} onChange={setContractVendedorFilter} options={contractVendedoresDisponiveis} allLabel="Todos os responsáveis" allValue="Todos" />
              )}
              <DateRangeFilter dateFrom={dateFrom} setDateFrom={setDateFrom} dateTo={dateTo} setDateTo={setDateTo} />
            </FilterBar>
          </KpiFilterCard>

          <ContractsTable
            contracts={contractsFiltrados as any}
            onDelete={(id) => { deleteContract(id); toast.success("Contrato removido."); }}
            onEdit={handleEditContract}
            onDownloadPdf={(c) => void handleContractPdf(c as Contract)}
            onAssinar={(c) => void assinarContrato(c as Contract)}
            assinaturaDe={(c) => {
              const d = documentoDoContrato(assinaturas.documentos, c as Contract);
              return d ? { situacao: <SituacaoAssinatura documento={d} />, acoes: assinaturas.acoes(d), reenviar: d.status === "cancelado" || d.status === "recusado" } : null;
            }}
          />
          {!assinaturas.configurado && <p className="text-sm text-[var(--color-text-muted)]">A assinatura eletrônica ainda não foi ativada neste servidor.</p>}
          {assinaturas.erroCarga && <p role="alert" className="text-sm text-danger">{assinaturas.erroCarga}</p>}
          <OutrosDocumentos documentos={documentosSemContrato} acoes={assinaturas.acoes} />
        </div>
      ) : (
        <FunilConversao rows={kpiAllRows} />
      )}

      {assinaturas.janelas}

      <NovaPropostaWizard
        isOpen={isPropostaModalOpen}
        onClose={() => setIsPropostaModalOpen(false)}
        availableProducts={products || []}
        seller={user?.name || "Consultor SPY"}
        onDone={() => refetchPropostas()}
      />

      <ContractFormModal
        isOpen={!!editingContract}
        onClose={() => setEditingContract(null)}
        contract={editingContract}
        clienteBase={clienteBase as any[]}
        colaboradores={colaboradores as any[]}
        onSave={handleSaveEditContract}
      />
    </PageContainer>
  );
}

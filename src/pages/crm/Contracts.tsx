import { PageContainer } from "../../components/PageContainer";
import { useState, useMemo } from "react";
import { useNavigate } from "react-router-dom";
import { Button } from "../../components/ui/button";
import { ConfirmModal } from "../../components/ui/modals/shared/ConfirmModal";
import { Plus, FileText, Layers, User } from "lucide-react";
import { toast } from "sonner";
import { useData } from "../../contexts/DataContext";
import { useAuth } from "../../contexts/AuthContext";
import { ContractsKPIs } from "./components/Contracts/ContractsKPIs";
import { ContractsTable } from "./components/Contracts/ContractsTable";
import { ContractFormModal, type ContractFormPayload } from "./components/Contracts/ContractFormModal";
import { handleDownloadPdf } from "./utils/proposalPdf";
import { getFaturamentoContratado } from "../../lib/revenueMetrics";
import { isContractAtivo } from "../../components/ui/drillColumns";
import type { Contract } from "../../types";
import { FilterBar, FilterSearch, FilterSelect } from "../../components/ui/kpi-filter-card";
import { FinanceKpiFilter } from "../finance/components/FinanceKpiFilter";
import { normalizeText, parseCurrencyBR, dataLocalISO } from "../../lib/utils";

export default function Contracts() {
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingContract, setEditingContract] = useState<Contract | null>(null);
  const [searchQuery, setSearchQuery] = useState("");
  const [contractToDelete, setContractToDelete] = useState<string | null>(null);
  const [statusFilter, setStatusFilter] = useState("Todos");
  const [planFilter, setPlanFilter] = useState("Todos");
  const [vendedorFilter, setVendedorFilter] = useState("Todos");
  const { contracts, addContract, updateContract, deleteContract, updateClienteBase, appSettings, clienteBase, colaboradores, proposals, tenantPrimaryColor } = useData();
  const { activeTenantName } = useAuth();
  const navigate = useNavigate();

  // "Responsável" na tabela já vem do próprio contrato quando preenchido
  // (campo real, editável na modal agora) — só cai pro vendedor da proposta
  // de origem como fallback pra contratos antigos sem responsável definido.
  const contractsEnriquecidos = useMemo(() => {
    return (contracts as any[]).filter((c: any) => !String(c.id).startsWith('venda-')).map((c: any) => {
      const colaborador = (colaboradores as any[]).find((col: any) => col.id === c.responsavelId);
      return {
        ...c,
        responsavel: colaborador?.nome || (proposals as any[]).find((p: any) => p.id === c.proposalId)?.vendedor || null,
      };
    });
  }, [contracts, colaboradores, proposals]);

  // Opções reais dos filtros — só valores que existem nos contratos deste tenant.
  const planosDisponiveis = useMemo(() => Array.from(new Set(contractsEnriquecidos.map((c: any) => c.plan).filter(Boolean))).sort() as string[], [contractsEnriquecidos]);
  const vendedoresDisponiveis = useMemo(() => Array.from(new Set(contractsEnriquecidos.map((c: any) => c.responsavel).filter(Boolean))).sort() as string[], [contractsEnriquecidos]);

  const contractsFiltrados = useMemo(() => {
    const q = normalizeText(searchQuery);
    return contractsEnriquecidos.filter((c: any) => {
      if (statusFilter !== "Todos" && c.status !== statusFilter) return false;
      if (planFilter !== "Todos" && c.plan !== planFilter) return false;
      if (vendedorFilter !== "Todos" && c.responsavel !== vendedorFilter) return false;
      if (!q) return true;
      return normalizeText(c.client).includes(q) || normalizeText(c.plan).includes(q) || normalizeText(c.responsavel).includes(q);
    });
  }, [contractsEnriquecidos, searchQuery, statusFilter, planFilter, vendedorFilter]);

  const activeCount = (searchQuery ? 1 : 0) + (statusFilter !== "Todos" ? 1 : 0) + (planFilter !== "Todos" ? 1 : 0) + (vendedorFilter !== "Todos" ? 1 : 0);
  const clearFilters = () => { setSearchQuery(""); setStatusFilter("Todos"); setPlanFilter("Todos"); setVendedorFilter("Todos"); };

  const handleEditContract = (contract: Contract) => {
    setEditingContract(contract);
    setIsModalOpen(true);
  };

  const handleSave = async (payload: ContractFormPayload) => {
    const { clienteIndustry, ...contractFields } = payload;
    if (editingContract) {
      await updateContract(editingContract.id, contractFields);
      toast.success("Contrato atualizado com sucesso!");
    } else {
      await addContract({ ...contractFields, progress: 100 });
      toast.success("Contrato criado com sucesso!");
    }
    // Setor do Cliente é editado aqui mas vive em `clientes.industry`, não no
    // contrato — só grava quando o valor mudou de verdade em relação ao que
    // o cliente já tinha (nunca sobrescreve com o mesmo valor à toa).
    const clienteAlvo = (clienteBase as any[]).find((c: any) => c.name === payload.client);
    if (clienteAlvo && clienteIndustry && clienteAlvo.industry !== clienteIndustry) {
      await updateClienteBase(clienteAlvo.id, { industry: clienteIndustry });
    }
    setEditingContract(null);
  };

  // Mesmo gerador/branding (logo do tenant) já usado no PDF de Propostas — o
  // contrato é montado como uma "Proposta" equivalente pra reaproveitar o
  // layout, em vez de duplicar a lógica de PDF com um visual diferente.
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

  // Gera o PDF do contrato e abre o envio para assinatura já preenchido.
  const handleAssinar = async (contract: Contract) => {
    const blob = await handleContractPdf(contract, true);
    if (!blob) return;
    const cliente = (clienteBase as any[]).find((c: any) => c.name === contract.client);
    navigate("/app/crm/propostas?aba=assinaturas", {
      state: {
        novo: {
          titulo: `Contrato — ${contract.client}`,
          contratoId: contract.id,
          nome: contract.client,
          email: cliente?.email ?? "",
          telefone: cliente?.phone ?? "",
          cliente: contract.client,
          mensalidade: parseCurrencyBR(contract.mrr),
          arquivo: new File([blob], "contrato.pdf", { type: "application/pdf" }),
        },
      },
    });
  };

  const valorContratosAtivos = getFaturamentoContratado(contractsFiltrados);

  // Exporta exatamente o que está filtrado na tela (CSV com ; e BOM, abre direto no Excel pt-BR).
  const exportarCsv = () => {
    if (contractsFiltrados.length === 0) { toast.info("Nenhum contrato para exportar com os filtros atuais."); return; }
    const esc = (v: unknown) => `"${String(v ?? "").replace(/"/g, '""')}"`;
    const cab = ["Cliente", "Plano", "Status", "Mensalidade (MRR)", "Valor total", "Início", "Término", "Responsável"];
    const linhas = contractsFiltrados.map((c: any) => [
      c.client, c.plan, c.status, parseCurrencyBR(c.mrr), c.totalValue ?? "", c.date, c.endDate ?? "", c.responsavel ?? "",
    ].map(esc).join(";"));
    const blob = new Blob(["\uFEFF" + [cab.map(esc).join(";"), ...linhas].join("\r\n")], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url; a.download = `contratos-${dataLocalISO()}.csv`; a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <PageContainer
      title="Gestão de Contratos"
      description="Resumo dos seus contratos: quantos estão ativos, quanto entra todo mês de forma recorrente (MRR) e como está a saúde financeira da carteira. Use para saber rápido como está a base de clientes."
      actions={
        <div className="flex gap-3">
          <Button variant="outline" className="gap-2" onClick={exportarCsv}>Exportar CSV</Button>
          <Button onClick={() => { setEditingContract(null); setIsModalOpen(true); }} className="gap-2">
            <Plus className="w-4 h-4" /> Novo Contrato
          </Button>
        </div>
      }
    >
    <div className="space-y-6">
      <ContractsKPIs
        valorAtivos={valorContratosAtivos}
        ativos={contractsFiltrados.filter(c => c.status === "Ativo").length}
        inadimplentes={contractsFiltrados.filter(c => c.status === "Inadimplente").length}
        mrrRows={contractsFiltrados.filter(isContractAtivo)}
        ativosRows={contractsFiltrados.filter(c => c.status === "Ativo")}
        inadimplentesRows={contractsFiltrados.filter(c => c.status === "Inadimplente")}
        contracts={contractsFiltrados}
      />

      {/* Mesmo padrão de KPIs + filtros das telas do Financeiro: cards em cima, cartão de filtros embaixo.
          Os cards (drill-down + gráfico) são calculados sobre a lista filtrada. */}
      <FinanceKpiFilter id="crmContratos" activeCount={activeCount} onClear={clearFilters}>
        <FilterBar>
          <FilterSearch value={searchQuery} onChange={setSearchQuery} placeholder="Buscar cliente, plano ou responsável..." />
          <FilterSelect icon={FileText} value={statusFilter} onChange={setStatusFilter} options={["Ativo", "Inadimplente", "Cancelado"]} allLabel="Todos os status" allValue="Todos" />
          {planosDisponiveis.length > 1 && (
            <FilterSelect icon={Layers} value={planFilter} onChange={setPlanFilter} options={planosDisponiveis} allLabel="Todos os planos" allValue="Todos" />
          )}
          {vendedoresDisponiveis.length > 1 && (
            <FilterSelect icon={User} value={vendedorFilter} onChange={setVendedorFilter} options={vendedoresDisponiveis} allLabel="Todos os responsáveis" allValue="Todos" />
          )}
        </FilterBar>
      </FinanceKpiFilter>

      <ContractsTable
        contracts={contractsFiltrados}
        onDelete={(id) => setContractToDelete(id)}
        onEdit={handleEditContract}
        onDownloadPdf={(c) => handleContractPdf(c as Contract)}
        onAssinar={(c) => handleAssinar(c as Contract)}
      />

      <ContractFormModal
        isOpen={isModalOpen}
        onClose={() => { setIsModalOpen(false); setEditingContract(null); }}
        contract={editingContract}
        clienteBase={clienteBase as any[]}
        colaboradores={colaboradores as any[]}
        onSave={handleSave}
      />

      <ConfirmModal
        isOpen={contractToDelete !== null}
        onClose={() => setContractToDelete(null)}
        onConfirm={() => {
          if (contractToDelete) {
            deleteContract(contractToDelete);
            toast.success("Contrato excluído com sucesso!");
          }
        }}
        title="Confirmar Exclusão de Contrato"
        message="Tem certeza de que deseja remover permanentemente este contrato? Os dados associados não poderão ser recuperados."
      />
    </div>
    </PageContainer>
  );
}

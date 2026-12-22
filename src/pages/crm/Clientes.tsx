import { useUnidadeMax } from "../../lib/unidadeMaxdata";
import { useState, useEffect, useMemo } from "react";
import { Button } from "../../components/ui/button";
import { GitMerge, Plus, Building2, CheckCircle2, FileText, Award, Users, AlertCircle, Phone } from "lucide-react";
import { Card } from "../../components/ui/card";
import { apiFetch } from "../../lib/apiClient";
import { useFidelidade } from "../../lib/fidelidade";
import { NovoClienteModal } from "../../components/ui/modals/crm/NovoClienteModal";
import { ClienteContatosModal } from "../../components/ui/modals/crm/ClienteContatosModal";
import { LeadDetailsModal } from "../../components/ui/LeadDetailsModal";
import { toast } from "sonner";
import { confirmDialog } from "../../components/ui/confirm-dialog";
import { PageContainer } from "../../components/PageContainer";
import { BotaoImportar } from "../../components/ImportadorPlanilha";
import { clientesSpec } from "../../lib/importSpecs";

import { supabase } from "../../lib/supabase";
import { useAuth } from "../../contexts/AuthContext";
import { useData } from "../../contexts/DataContext";
import { acharDuplicado, agruparDuplicados } from "../../lib/clientesDuplicados";
import { UnificarDuplicadosModal } from "./components/Clientes/UnificarDuplicadosModal";
import { ClientesKPIs } from "./components/Clientes/ClientesKPIs";
import { ClientesList } from "./components/Clientes/ClientesList";
import { ClientesResumo } from "./components/Clientes/ClientesResumo";
import { KpiFilterCard, FilterBar, FilterSearch, FilterSelect, usePeriodoIndicadores } from "../../components/ui/kpi-filter-card";
import { normalizeText } from "../../lib/utils";
import { Pagination } from "../../components/ui/Pagination";
import { useMaxdataPage, useMaxdataStats, useMaxdataDisponivel, MAXDATA_TODAS, origensVisiveis } from "../../lib/useMaxdataPage";

const MAX_PAGE_SIZE = 50;

export default function Clientes() {
  const { activeTenantId, isModuleEnabled } = useAuth();
  const { data: fid } = useFidelidade(activeTenantId);
  const [nivelFilter, setNivelFilter] = useState("Todos os níveis");
  // `clienteBase` (renomeado aqui pra `clientes`, resto do arquivo não muda)
  // é o mesmo estado compartilhado que Contracts.tsx e o resto do sistema já
  // usam — assinado no canal de realtime único do DataContext (achado real:
  // esta tela tinha sua PRÓPRIA busca isolada, nunca usava esse estado
  // compartilhado, então nem tinha realtime nem via ao vivo a sincronia de
  // Cidade/Setor/Documento feita a partir do Detalhe do Lead — só depois de
  // recarregar a página).
  const { leads, clienteBase: clientes, contracts, addClienteBase, updateClienteBase, deleteClienteBase, ensureLeadForCliente } = useData();
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [unificarAberto, setUnificarAberto] = useState(false);
  const qtdDuplicados = useMemo(() => agruparDuplicados((clientes || []) as any[]).length, [clientes]);
  const [editingCliente, setEditingCliente] = useState<any | null>(null);
  const [contatosClienteId, setContatosClienteId] = useState<string | null>(null);
  const [selectedLeadForDetails, setSelectedLeadForDetails] = useState<any | null>(null);
  const [statusFilter, setStatusFilter] = useState("Todas as situações");
  const [sectorFilter, setSectorFilter] = useState("Todos os setores");
  const [contratoStatusFilter, setContratoStatusFilter] = useState("Todos os status");
  const [searchQuery, setSearchQuery] = useState("");
  // Busca com debounce (~250ms): o campo responde na hora, o filtro/consulta usam o valor atrasado.
  const [debouncedSearch, setDebouncedSearch] = useState("");
  useEffect(() => {
    const t = setTimeout(() => setDebouncedSearch(searchQuery), 250);
    return () => clearTimeout(t);
  }, [searchQuery]);
  const somenteConsulta = () => { toast.info("Cliente da Max Data: para editar, ative \"Gravar na Max Data\" em Configurações › Integrações › Max Data (precisa de admin e do relay liberado para escrita)."); };

  // Decisor por cliente, pra mostrar na tabela junto com o Documento — vem do
  // contato marcado como "principal" em cliente_contatos (a mesma tabela do
  // ícone de "Contatos e Decisores"), não de `leads`/`proposals`: é a única
  // fonte que funciona pra QUALQUER cliente, inclusive os cadastrados
  // manualmente sem lead nenhum por trás.
  const [decisorPorCliente, setDecisorPorCliente] = useState<Record<string, { nome: string; cargo?: string | null }>>({});

  useEffect(() => {
    if (!activeTenantId || !supabase) return;
    let cancelled = false;

    supabase.from("cliente_contatos").select("cliente_id, nome, cargo, papel_decisao, principal")
      .eq("tenant_id", activeTenantId).eq("principal", true).then(({ data, error }) => {
        if (cancelled || error || !data) return;
        const map: Record<string, { nome: string; cargo?: string | null }> = {};
        for (const row of data as any[]) {
          map[row.cliente_id] = { nome: row.nome, cargo: row.papel_decisao || row.cargo || null };
        }
        setDecisorPorCliente(map);
      });

    return () => { cancelled = true; };
  }, [activeTenantId]);

  // Enriquece cada cliente com 3 campos reais que não existem na tabela
  // `clientes` (sem coluna própria de MRR/responsável): "Responsável" vem do
  // vendedor do lead mais recente vinculado (leads.clientId -> clientes.id,
  // o mesmo FK já usado em openClienteOrLead); "MRR"/"Status do contrato"
  // vêm do contrato cujo `client` (texto livre, ver rowToContract em
  // DataContext.tsx) bate com o nome do cliente — mesma convenção de
  // "mesmo nome = mesma entidade" já usada no resto do app (ex.: busca de
  // contrato vinculado em PropostasTable.tsx).
  const clientesEnriquecidos = useMemo(() => {
    // Índices construídos uma única vez: clientId -> leads; nome do cliente -> contratos.
    const leadsPorCliente = new Map<string, any[]>();
    for (const l of (leads || []) as any[]) {
      if (l.clientId == null) continue;
      const arr = leadsPorCliente.get(l.clientId);
      if (arr) arr.push(l); else leadsPorCliente.set(l.clientId, [l]);
    }
    const contratosPorNome = new Map<string, any[]>();
    for (const ct of contracts as any[]) {
      const arr = contratosPorNome.get(ct.client);
      if (arr) arr.push(ct); else contratosPorNome.set(ct.client, [ct]);
    }
    return clientes.map((c: any) => {
      const dealLeads = leadsPorCliente.get(c.id) || [];
      const leadMaisRecente = [...dealLeads].sort((a: any, b: any) =>
        new Date(b.date || b.createdAt || 0).getTime() - new Date(a.date || a.createdAt || 0).getTime()
      )[0];
      const contratosDoCliente = contratosPorNome.get(c.name) || [];
      const contratoAtivo = contratosDoCliente.find((ct: any) => ct.status === "Ativo") || contratosDoCliente[0] || null;
      const mrr = contratosDoCliente
        .filter((ct: any) => ct.status !== "Cancelado")
        .reduce((s: number, ct: any) => s + (Number(String(ct.mrr).replace(/[^\d,.-]/g, "").replace(",", ".")) || 0), 0);
      return {
        ...c,
        responsavel: leadMaisRecente?.seller || null,
        contratoStatus: contratoAtivo?.status || null,
        mrr,
        fidelidade: fid?.porCliente?.[c.id] ?? null,
      };
    });
  }, [clientes, leads, contracts, fid]);

  const NEUTRO_SETOR = "Todos os setores";
  const NEUTRO_SITUACAO = "Todas as situações";
  const NEUTRO_CONTRATO = "Todos os status";

  const contratoStatusLabel = (st?: string | null) =>
    st === "Ativo" ? "Em dia" : st === "Inadimplente" ? "Inadimplente" : st === "Cancelado" ? "Cancelado" : "Sem contrato";

  // Opções reais do filtro de setor — só os valores que existem na base.
  const setoresDisponiveis = useMemo(
    () => Array.from(new Set(clientesEnriquecidos.map((c: any) => c.industry).filter(Boolean))).sort() as string[],
    [clientesEnriquecidos]
  );

  const clientesFiltrados = useMemo(() => clientesEnriquecidos.filter((c: any) => {
    if (statusFilter !== NEUTRO_SITUACAO && c.status !== statusFilter) return false;
    if (sectorFilter !== NEUTRO_SETOR && c.industry !== sectorFilter) return false;
    if (contratoStatusFilter !== NEUTRO_CONTRATO && contratoStatusLabel(c.contratoStatus) !== contratoStatusFilter) return false;
    if (nivelFilter !== "Todos os níveis" && (nivelFilter === "Sem nível" ? !!c.fidelidade : c.fidelidade?.nivel !== nivelFilter)) return false;
    if (debouncedSearch) {
      const term = normalizeText(debouncedSearch);
      return normalizeText(c.name).includes(term) ||
             normalizeText(c.documento).includes(term) ||
             normalizeText(c.responsavel).includes(term) ||
             normalizeText(c.email).includes(term) ||
             normalizeText(c.phone).includes(term);
    }
    return true;
  }), [clientesEnriquecidos, statusFilter, sectorFilter, contratoStatusFilter, nivelFilter, debouncedSearch]);

  // Origem: no varejo a lista abre MISTURADA (base do CRM + Max Data). A Max Data é lida do servidor
  // página a página (dezenas de milhares de clientes não cabem no carregamento integral do navegador);
  // a base do CRM, em memória, vem primeiro e a Max Data completa a página.
  const [origemEscolhida, setOrigemEscolhida] = useState<string | null>(null);
  const maxDisp = useMaxdataDisponivel(activeTenantId);
  const temMax = maxDisp.disponivel || isModuleEnabled("varejo");
  const origem = origemEscolhida ?? (temMax ? MAXDATA_TODAS : "");
  const [maxPage, setMaxPage] = useState(0);
  const misto = origem === MAXDATA_TODAS;
  const crmLen = clientesFiltrados.length;
  const inicioPagina = maxPage * MAX_PAGE_SIZE;
  const crmFatia = misto ? clientesFiltrados.slice(inicioPagina, inicioPagina + MAX_PAGE_SIZE) : [];
  const [maxReload, setMaxReload] = useState(0);
  const mx = useMaxdataPage({
    table: "maxdata_clientes", origem, tenantId: activeTenantId, term: debouncedSearch, page: maxPage, pageSize: MAX_PAGE_SIZE,
    from: misto ? Math.max(0, inicioPagina - crmLen) : undefined, count: misto ? MAX_PAGE_SIZE - crmFatia.length : undefined,
    searchCols: ["name", "documento", "email", "phone"], orderBy: "name", refresh: maxReload,
  });
  // Gravação na Max Data: só aparece se estiver ligada nas integrações e o usuário for administrador.
  const [escritaMax, setEscritaMax] = useState(false);
  useEffect(() => {
    if (!temMax || !activeTenantId) return;
    let off = false;
    apiFetch(`/api/integrations/maxdata/escrita?tenantId=${encodeURIComponent(activeTenantId)}`).then((r) => r.ok ? r.json() : { habilitada: false }).then((j) => { if (!off) setEscritaMax(!!j.habilitada); }).catch(() => {});
    return () => { off = true; };
  }, [temMax, activeTenantId]);
  const [unidadeAtiva] = useUnidadeMax();
  const mxStats = useMaxdataStats("maxdata_clientes", origem, activeTenantId, maxReload);
  useEffect(() => { setMaxPage(0); }, [debouncedSearch, origem]);
  const maxRows = useMemo(() => mx.rows.map((c: any) => ({ ...c, responsavel: null, contratoStatus: null, mrr: 0 })), [mx.rows]);
  const idsMax = useMemo(() => new Set(maxRows.map((c: any) => c.id)), [maxRows]);

  const activeCount = (searchQuery ? 1 : 0) + (statusFilter !== NEUTRO_SITUACAO ? 1 : 0) + (sectorFilter !== NEUTRO_SETOR ? 1 : 0) + (contratoStatusFilter !== NEUTRO_CONTRATO ? 1 : 0) + (nivelFilter !== "Todos os níveis" ? 1 : 0);
  const clearFilters = () => { setSearchQuery(""); setStatusFilter(NEUTRO_SITUACAO); setSectorFilter(NEUTRO_SETOR); setContratoStatusFilter(NEUTRO_CONTRATO); setNivelFilter("Todos os níveis"); };

  // KPIs refletem a lista já filtrada (mesmo comportamento do Pipeline). O período da janela de indicadores só
  // vale para a base de Vendas: os totais da Max Data vêm somados do servidor, sem como recortar por data aqui.
  const periodo = usePeriodoIndicadores("data de cadastro");
  const kpis = useMemo(() => {
    const base = origem === "" ? periodo.filtrar(clientesFiltrados, (c: any) => c.created_at) : clientesFiltrados;
    const ativosRows = base.filter((c: any) => c.status === "Ativo");
    const implantacaoRows = base.filter((c: any) => c.status === "Em Implantação");
    const inativosRows = base.filter((c: any) => c.status === "Inativo");
    return {
      total: base.length,
      ativos: ativosRows.length,
      implantacao: implantacaoRows.length,
      inativos: inativosRows.length,
      todosRows: base,
      ativosRows,
      implantacaoRows,
      inativosRows,
    };
  }, [clientesFiltrados, origem, periodo.filtrar]);

  // Grava direto na Max Data (cadastro novo ou alteração) e recarrega a lista dela.
  const salvarNaMax = async (data: any, externoId?: string) => {
    if (!activeTenantId) return;
    const cliente = { nome: data.nome, documento: data.documento, email: data.email, telefone: data.telefone, cidade: data.cidade, estado: data.estado };
    const url = `/api/integrations/maxdata/clientes${externoId ? `/${encodeURIComponent(externoId)}` : ""}?tenantId=${encodeURIComponent(activeTenantId)}`;
    try {
      const r = await apiFetch(url, { method: externoId ? "PUT" : "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ cliente, which: (editingCliente?.externo_sistema || "").endsWith("notas") ? "notas" : "estoque" }) });
      const j = await r.json().catch(() => ({}));
      if (!r.ok) { toast.error(j.error || "A Max Data não aceitou a gravação."); return; }
      toast.success(externoId ? "Cliente atualizado na Max Data." : j.aviso || "Cliente cadastrado na Max Data.");
      setMaxReload((n) => n + 1);
      if (!externoId && origem === "") setOrigemEscolhida(MAXDATA_TODAS);
    } catch { toast.error("Não foi possível falar com o servidor."); }
  };

  const handleSaveCliente = async (data: any) => {
    if (!data.nome) { toast.error("Nome da empresa é obrigatório."); return; }
    if (editingCliente && idsMax.has(editingCliente.id)) { await salvarNaMax(data, editingCliente.externo_id); setEditingCliente(null); return; }
    if (!editingCliente && data.enviarMax === "sim") { await salvarNaMax(data); return; }
    if (!supabase) { toast.error("Não foi possível conectar ao servidor."); return; }
    if (!activeTenantId) { toast.error("Tenant não identificado."); return; }

    const documento = data.documento || null;
    const email = data.email || null;

    // Evita duplicar cliente: mesmo documento (CPF/CNPJ) ou e-mail já cadastrado
    // pra este tenant vira o mesmo registro, não uma linha nova — mesmo critério
    // já usado em createClientFromWonLead (DataContext.tsx) pro fluxo automático,
    // só que faltava aqui no cadastro manual (achado real: "Guruseg" duplicado
    // na Base de Clientes).
    const achado = acharDuplicado(clientes as any[], { documento, email, phone: data.telefone, name: data.nome }, editingCliente?.id);
    if (achado) {
      toast.error(`Já existe um cliente com esse ${achado.motivo}: ${achado.cliente.name}. Abra o cadastro dele em vez de criar outro.`);
      return;
    }

    const clientPayload = {
      name: data.nome,
      industry: data.industry || "Tecnologia",
      // Sem fallback fixo pra "São Paulo"/(11) — nem todo tenant fica lá,
      // e dado inventado num cadastro real de cliente é pior que campo vazio.
      city: data.cidade || null,
      state: data.estado ? String(data.estado).toUpperCase() : null,
      phone: data.telefone || null,
      email,
      documento,
    };

    if (editingCliente) {
      await updateClienteBase(editingCliente.id, clientPayload);
      toast.success("Cliente atualizado com sucesso!");
      setEditingCliente(null);
      return;
    }

    await addClienteBase({ ...clientPayload, status: "Ativo" });
    toast.success("Cliente cadastrado com sucesso!");
    setIsModalOpen(false);
  };

  const handleDeleteCliente = async (id: string) => {
    const alvo = clientes.find(c => c.id === id);
    if (!(await confirmDialog({
      title: "Excluir cliente",
      description: `Excluir ${alvo?.name || "este cliente"} da base de clientes? Essa ação não pode ser desfeita.`,
    }))) return;
    const ok = await deleteClienteBase(id);
    if (!ok) return; // deleteClienteBase já mostra o toast de erro
    // Sem isso, o(s) lead(s) que apontavam pra esse cliente ficam com um
    // `clientId` órfão pra sempre — a reconciliação em DataContext trata
    // "clientId setado" como "já vinculado" mesmo quando o cliente por trás
    // foi excluído, então o negócio ganho nunca reaparece na Base de
    // Clientes sozinho (achado real: exclusão de "To Na Pista Boliche"
    // deixou o lead "Fabiano Fagundes" preso a um cliente inexistente).
    if (supabase) await supabase.from("leads").update({ clientId: null }).eq("clientId", id).eq("tenant_id", activeTenantId);
    toast.success("Cliente removido com sucesso!");
  };

  // Clicar numa linha OU no lápis de editar agora abre o Lead Details de
  // verdade (funil, score, produtos, propostas — tudo num lugar só) em vez
  // do modal básico de cliente, sempre que existir um lead real por trás
  // (leads.clientId -> clientes.id, não tem FK inversa, então a busca é por
  // aqui — mesmo padrão já usado em ClienteDetalhesModal.tsx). Sem lead
  // vinculado (cliente cadastrado manualmente), cai no modal simples de
  // sempre, porque LeadDetailsModal não tem como renderizar sem um lead real.
  const openClienteOrLead = async (clienteId: string) => {
    const dealLeads = (leads || []).filter((l: any) => l.clientId === clienteId);
    if (dealLeads.length > 0) {
      const mostRecent = [...dealLeads].sort((a: any, b: any) =>
        new Date(b.date || b.createdAt || 0).getTime() - new Date(a.date || a.createdAt || 0).getTime()
      )[0];
      setSelectedLeadForDetails(mostRecent);
    } else {
      // O lead é o cliente: quem ainda não tem lead (cadastro manual, importação) ganha um agora,
      // e o card aberto é exatamente o mesmo do Pipeline.
      const c = (clientes || []).find((x: any) => x.id === clienteId);
      if (!c) return;
      const lead = await ensureLeadForCliente(c);
      if (lead) setSelectedLeadForDetails(lead);
    }
  };

  return (
    <PageContainer
      title="Base de Clientes SPY"
      description="Gerencie sua carteira de clientes, os ativos e os que estão em implantação."
      actions={
        <div className="flex items-center gap-2 flex-wrap">
        {activeTenantId && <BotaoImportar spec={clientesSpec({ tenantId: activeTenantId })} />}
        {qtdDuplicados > 0 && <Button variant="outline" onClick={() => setUnificarAberto(true)} className="h-9 px-3 text-xs font-bold gap-1.5" title="Cadastros repetidos na base"><GitMerge className="w-3.5 h-3.5" /> Unificar duplicados ({qtdDuplicados})</Button>}
        <Button 
          onClick={() => setIsModalOpen(true)} 
          className="h-9 px-4 text-xs font-bold gap-1.5 shadow-xs"
        >
          <Plus className="w-3.5 h-3.5" /> Novo Cliente
        </Button>
        </div>
      }
    >
      {/* Filtros + botão "Indicadores" (componente compartilhado). Os KPIs de Clientes mantêm drill-down e
          sparkline (ClientesKPIs) dentro da janela de indicadores, calculados sobre a lista filtrada. */}
      <KpiFilterCard className="mb-4" id="crmClientes" activeCount={activeCount} onClear={clearFilters}
        periodo={origem === "" ? periodo : undefined}
        indicators={<>
          {origem === "" && <ClientesKPIs {...kpis} clientes={clientesFiltrados} />}
          {origem !== "" && (
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
              {[
                { label: "Total de Clientes", value: (misto ? crmLen : 0) + (mxStats.stats?.total ?? 0), icon: Users, color: "text-[var(--color-primary-blue)]" },
                { label: "Clientes Ativos", value: (misto ? kpis.ativos : 0) + (mxStats.stats?.ativos ?? 0), icon: CheckCircle2, color: "text-success" },
                { label: "Inativos", value: (misto ? kpis.inativos : 0) + (mxStats.stats?.inativos ?? 0), icon: AlertCircle, color: "text-danger" },
                { label: "Max Data com contato", value: mxStats.stats?.comContato ?? 0, icon: Phone, color: "text-warning" },
              ].map(({ label, value, icon: Icon, color }) => (
                <Card key={label} className="p-4">
                  <div className="flex items-center gap-2 mb-2">
                    <Icon className={`w-4 h-4 ${color}`} />
                    <span className="text-[10px] font-black text-[var(--color-text-muted)] uppercase tracking-widest">{label}</span>
                  </div>
                  <div className="text-2xl font-display font-black text-[var(--color-text-primary)]">
                    {mxStats.loading && !mxStats.stats ? "…" : value.toLocaleString("pt-BR")}
                  </div>
                </Card>
              ))}
            </div>
          )}
        </>}
      >
        <FilterBar>
          <FilterSearch value={searchQuery} onChange={setSearchQuery} placeholder="Buscar por cliente, documento, responsável, e-mail ou telefone..." />
          {temMax && <FilterSelect icon={Building2} value={origem} onChange={setOrigemEscolhida} options={[{ value: MAXDATA_TODAS, label: "Tudo (Vendas + Max Data)" }, { value: "", label: "Só base de Vendas" }, ...origensVisiveis(unidadeAtiva).filter((o) => o.value)]} />}
          <FilterSelect icon={Building2} value={sectorFilter} onChange={setSectorFilter} options={setoresDisponiveis} allLabel={NEUTRO_SETOR} allValue={NEUTRO_SETOR} />
          <FilterSelect icon={CheckCircle2} value={statusFilter} onChange={setStatusFilter} options={["Ativo", "Em Implantação", "Inativo"]} allLabel={NEUTRO_SITUACAO} allValue={NEUTRO_SITUACAO} />
          {fid?.config?.enabled && fid.resumo.length > 0 && <FilterSelect icon={Award} value={nivelFilter} onChange={setNivelFilter} options={[...fid.resumo.map((n) => `${n.nome}`), "Sem nível"]} allLabel="Todos os níveis" allValue="Todos os níveis" />}
          <FilterSelect icon={FileText} value={contratoStatusFilter} onChange={setContratoStatusFilter} options={["Em dia", "Inadimplente", "Cancelado", "Sem contrato"]} allLabel={NEUTRO_CONTRATO} allValue={NEUTRO_CONTRATO} />
        </FilterBar>
      </KpiFilterCard>

      {(mx.error || maxDisp.erro) && <p className="text-xs text-danger mb-2">Não foi possível carregar a Max Data: {mx.error || maxDisp.erro}</p>}
      {origem === "" ? (
        <>
          <ClientesList
            clientes={clientesFiltrados}
            decisorPorCliente={decisorPorCliente}
            onDelete={handleDeleteCliente}
            onEdit={(c) => openClienteOrLead(c.id)}
            onManageContatos={setContatosClienteId}
            onOpenDetalhes={openClienteOrLead}
          />

          <ClientesResumo
            clientes={clientes}
            contracts={contracts}
            onFilterSetor={setSectorFilter}
            onFilterStatus={setStatusFilter}
          />
        </>
      ) : (
        <>
          <ClientesList
            clientes={[...crmFatia, ...maxRows]}
            paginar={false}
            decisorPorCliente={decisorPorCliente}
            onDelete={(id: any) => (idsMax.has(id) ? somenteConsulta() : handleDeleteCliente(id))}
            onEdit={(c: any) => {
              if (idsMax.has(c.id)) return escritaMax ? setEditingCliente(c) : somenteConsulta();
              openClienteOrLead(c.id);
            }}
            onManageContatos={(id: any) => (idsMax.has(id) ? somenteConsulta() : setContatosClienteId(id))}
            onOpenDetalhes={(id: any) => (idsMax.has(id) ? somenteConsulta() : openClienteOrLead(id))}
          />
          <Pagination page={maxPage} totalPages={Math.max(1, Math.ceil(((misto ? crmLen : 0) + mx.total) / MAX_PAGE_SIZE))} total={(misto ? crmLen : 0) + mx.total} pageSize={MAX_PAGE_SIZE} loading={mx.loading} onPageChange={setMaxPage} itemLabel="cliente" />
        </>
      )}

      <NovoClienteModal
        isOpen={isModalOpen || !!editingCliente}
        onClose={() => { setIsModalOpen(false); setEditingCliente(null); }}
        onAction={handleSaveCliente}
        cliente={editingCliente}
        permitirEnviarMax={escritaMax}
      />

      <UnificarDuplicadosModal aberto={unificarAberto} onClose={() => setUnificarAberto(false)} clientes={(clientes || []) as any[]} />
      <ClienteContatosModal
        isOpen={!!contatosClienteId}
        onClose={() => setContatosClienteId(null)}
        clienteId={contatosClienteId}
        clienteNome={clientes.find(c => c.id === contatosClienteId)?.name}
      />

      <LeadDetailsModal
        isOpen={!!selectedLeadForDetails}
        onClose={() => setSelectedLeadForDetails(null)}
        lead={selectedLeadForDetails}
      />
    </PageContainer>
  );
}

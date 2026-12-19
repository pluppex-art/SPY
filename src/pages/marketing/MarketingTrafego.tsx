import { useMemo, useState } from "react";
import { Plus, Calendar, Columns3, Megaphone, DollarSign, Rocket, Share2, Layers, Loader2, Database, User, AlertTriangle, Hourglass } from "lucide-react";
import { DragDropContext } from "@hello-pangea/dnd";
import { PageContainer } from "../../components/PageContainer";
import { KpiFilterCard, FilterBar, FilterSearch, FilterSelect, usePeriodoIndicadores } from "../../components/ui/kpi-filter-card";
import { Button } from "../../components/ui/button";
import { ViewToggle, HEADER_ACTIONS, HEADER_PRIMARY_BUTTON } from "../../components/ui/view-toggle";
import { Card } from "../../components/ui/card";
import { StatCard } from "../../components/ui/stat-card";
import { calcularCronograma, hojeBrasilia } from "./trafegoCronograma";
import { corPlataforma } from "./trafegoPlataforma";
import { EmptyState } from "../../components/ui/empty-state";
import { useLocalization } from "../../contexts/LocalizationContext";
import { useMarketingTrafego, type Campanha } from "./useMarketingTrafego";
import { TrafegoColumn } from "./components/TrafegoColumn";
import { CampanhaModal } from "./components/CampanhaModal";
import { CampanhaDetalhesPainel } from "./components/CampanhaDetalhesPainel";
import { ConteudoCalendario } from "./components/ConteudoCalendario";

/** Gestão de Tráfego Pago: campanhas de anúncios em quadro (por etapa) ou em calendário (por data de início). */
export default function MarketingTrafego() {
  const { campanhas, colunas, carregando, erro, criar, atualizar, excluir, aoArrastar } = useMarketingTrafego();
  const { formatCurrency } = useLocalization();
  const [visao, setVisao] = useState<"quadro" | "calendario">("quadro");
  const [busca, setBusca] = useState("");
  const [plataforma, setPlataforma] = useState("");
  const [etapa, setEtapa] = useState("");
  const [responsavel, setResponsavel] = useState("");
  const [modal, setModal] = useState<{ data?: string; etapa?: string } | null>(null);
  const [detalheId, setDetalheId] = useState<string | null>(null);

  const plataformas = useMemo(() => Array.from(new Set(campanhas.map((c) => c.platform))).sort(), [campanhas]);
  const responsaveis = useMemo(() => Array.from(new Set(campanhas.map((c) => c.responsavel).filter(Boolean))).sort(), [campanhas]);
  const filtradas = useMemo(() => {
    const q = busca.trim().toLowerCase();
    return campanhas.filter((c) =>
      (!plataforma || c.platform === plataforma) &&
      (!etapa || c.colId === etapa) &&
      (!responsavel || c.responsavel === responsavel) &&
      (!q || [c.title, c.desc, c.platform].some((v) => (v || "").toLowerCase().includes(q))),
    );
  }, [campanhas, busca, plataforma, etapa, responsavel]);
  const colunasVisiveis = etapa ? colunas.filter((c) => c.id === etapa) : colunas;
  const noAr = colunas.find((c) => c.id === "no_ar");
  const periodo = usePeriodoIndicadores("data de criação da campanha");
  const base = periodo.filtrar(filtradas, (c) => c.createdAt);
  const orcamentoTotal = base.reduce((s, c) => s + (c.value || 0), 0);
  const gastoTotal = base.reduce((s, c) => s + (c.gastoReal || 0), 0);
  const consumo = orcamentoTotal > 0 ? Math.min(100, Math.round((gastoTotal / orcamentoTotal) * 100)) : 0;
  const hoje = hojeBrasilia();
  const noArLista = base.filter((c) => c.colId === "no_ar");
  const atencao = base.filter((c) => {
    if (c.colId === "encerrada") return false;
    const t = calcularCronograma(c, hoje).tom;
    return t === "perigo" || t === "alerta";
  });
  const comecamEmBreve = base.filter((c) => c.colId !== "encerrada" && c.publishDateISO > hoje).length;
  const porPlataforma = Object.entries(base.reduce<Record<string, { n: number; valor: number }>>((m, c) => {
    const k = c.platform || "Outra"; (m[k] ||= { n: 0, valor: 0 }); m[k].n += 1; m[k].valor += c.value || 0; return m;
  }, {})).sort((a, b) => b[1].valor - a[1].valor || b[1].n - a[1].n);

  const salvar = async (dados: Omit<Campanha, "id" | "date">, id?: string) => (id ? atualizar(id, dados) : criar(dados));

  return (
    <PageContainer
      title="Tráfego Pago"
      subtitle="Planeje e acompanhe as campanhas de anúncios: onde rodam, quanto investem e em que etapa estão. Use o quadro para ver por etapa ou o calendário para ver por data de início."
      actions={erro === "tabela" ? undefined : (
        <div className={HEADER_ACTIONS}>
          <ViewToggle value={visao} onChange={setVisao} options={[{ id: "quadro", label: "Quadro", icon: Columns3 }, { id: "calendario", label: "Calendário", icon: Calendar }]} />
          <Button onClick={() => setModal({})} className={HEADER_PRIMARY_BUTTON}>
            <Plus className="w-4 h-4" /> Nova Campanha
          </Button>
        </div>
      )}
    >
      {erro === "tabela" ? (
        <EmptyState
          icon={Database}
          title="Falta criar a tabela de campanhas"
          description="Esta tela precisa de uma tabela nova no banco de dados. Peça para a equipe técnica aplicar a migração 20261117_marketing_trafego e recarregue a página."
        />
      ) : (
        <>
          <KpiFilterCard
            id="marketingTrafego"
            periodo={periodo}
            className="mb-4"
            activeCount={(busca.trim() ? 1 : 0) + (plataforma ? 1 : 0) + (etapa ? 1 : 0) + (responsavel ? 1 : 0)}
            onClear={() => { setBusca(""); setPlataforma(""); setEtapa(""); setResponsavel(""); }}
          >
            <FilterBar>
              <FilterSearch value={busca} onChange={setBusca} placeholder="Buscar campanha, objetivo ou plataforma..." />
              <FilterSelect icon={Share2} value={plataforma} onChange={setPlataforma} options={plataformas} allLabel="Todas as plataformas" />
              <FilterSelect icon={Layers} value={etapa} onChange={setEtapa} options={colunas.map((c) => ({ value: c.id, label: c.title }))} allLabel="Todas as etapas" />
              <FilterSelect icon={User} value={responsavel} onChange={setResponsavel} options={responsaveis} allLabel="Todos os responsáveis" />
            </FilterBar>
          </KpiFilterCard>

          {/* Resumo: quanto está planejado x quanto já foi gasto, onde o dinheiro está e o que pede atenção. */}
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-3 sm:gap-4 mb-6">
            <Card className="p-5 sm:p-6 flex flex-col justify-between">
              <div>
                <p className="text-[10px] font-black uppercase tracking-wider text-[var(--color-text-faint)]">Orçamento das campanhas</p>
                <p className="mt-2 text-4xl font-black text-[var(--color-text-primary)] tabular-nums">{formatCurrency(orcamentoTotal)}</p>
                <p className="mt-1 text-xs text-[var(--color-text-muted)]">{base.length} {base.length === 1 ? "campanha" : "campanhas"} no período · {noArLista.length} no ar</p>
              </div>
              <div className="mt-5">
                <div className="flex items-center justify-between text-xs mb-1.5">
                  <span className="text-[var(--color-text-muted)]">Já gasto (lançado nas campanhas)</span>
                  <span className="font-bold tabular-nums text-[var(--color-text-primary)]">{formatCurrency(gastoTotal)}</span>
                </div>
                <div className="h-2 rounded-full bg-[var(--color-surface-sunken)] overflow-hidden"><div className="h-full rounded-full bg-[var(--color-primary-blue)]" style={{ width: `${consumo}%` }} /></div>
                <p className="mt-1.5 text-[10px] text-[var(--color-text-faint)]">{gastoTotal > 0 ? `${consumo}% do orçamento` : "Nenhum gasto lançado ainda. Informe o gasto real dentro de cada campanha."}</p>
              </div>
            </Card>
            <div className="lg:col-span-2 grid grid-cols-2 gap-3 sm:gap-4">
              <StatCard icon={Rocket} color="#10b981" label={noAr?.title ?? "No ar"} value={noArLista.length} sub={noArLista.length > 0 ? `${formatCurrency(noArLista.reduce((t, c) => t + (c.value || 0), 0))} em orçamento` : "nenhuma rodando"} hint="Campanhas que estão rodando agora." />
              <StatCard icon={AlertTriangle} color="#f59e0b" label="Pedem atenção" value={atencao.length} sub={atencao.length > 0 ? "prazo vencido ou terminando" : "tudo dentro do prazo"} hint="Campanhas com prazo vencido ou que terminam em até 2 dias e ainda não foram encerradas." />
              <StatCard icon={Hourglass} color="#3b82f6" label="Começam em breve" value={comecamEmBreve} sub="com data de início futura" hint="Campanhas cadastradas cuja data de início ainda não chegou." />
              <StatCard icon={DollarSign} color="#6366f1" label="Maior investimento" value={porPlataforma[0] ? porPlataforma[0][0] : "—"} sub={porPlataforma[0] ? formatCurrency(porPlataforma[0][1].valor) : "sem campanhas"} hint="Plataforma com o maior orçamento somado no período." />
            </div>
          </div>

          {porPlataforma.length > 0 && (
            <Card className="p-4 sm:p-5 mb-6">
              <p className="text-[10px] font-black uppercase tracking-wider text-[var(--color-text-faint)] mb-3">Onde está o orçamento</p>
              <div className="space-y-2.5">
                {porPlataforma.map(([nome, v]) => {
                  const pct = orcamentoTotal > 0 ? Math.round((v.valor / orcamentoTotal) * 100) : 0;
                  return (
                    <div key={nome} className="flex items-center gap-3 text-xs">
                      <span className="w-28 shrink-0 font-bold text-[var(--color-text-primary)] truncate">{nome}</span>
                      <div className="flex-1 h-2 rounded-full bg-[var(--color-surface-sunken)] overflow-hidden"><div className="h-full rounded-full" style={{ width: `${pct}%`, backgroundColor: corPlataforma(nome) }} /></div>
                      <span className="w-36 shrink-0 text-right tabular-nums text-[var(--color-text-muted)]">{formatCurrency(v.valor)} · {v.n} {v.n === 1 ? "campanha" : "campanhas"}</span>
                    </div>
                  );
                })}
              </div>
            </Card>
          )}

          {carregando ? (
            <div className="grid place-items-center py-20"><Loader2 className="w-6 h-6 animate-spin text-[var(--color-text-faint)]" /></div>
          ) : erro ? (
            <Card className="p-6 text-sm text-rose-600">Não foi possível carregar as campanhas: {erro}</Card>
          ) : visao === "calendario" ? (
            <ConteudoCalendario
              tasks={filtradas}
              colunas={colunas}
              rotulo={{ singular: "campanha", plural: "campanhas" }}
              onOpenTask={(c) => setDetalheId((c as Campanha).id)}
              onNovaPauta={(data) => setModal({ data })}
            />
          ) : (
            <div id="app-marketing-trafego-kanban-board" className="w-full flex-1 flex flex-col min-h-0">
              <DragDropContext onDragEnd={aoArrastar}>
                <div className="flex gap-5 overflow-x-auto min-h-[500px] scrollbar-thin pb-6 flex-1 items-start">
                  {colunasVisiveis.map((col) => (
                    <TrafegoColumn key={col.id} col={col} campanhas={filtradas} todas={filtradas} onOpen={(c) => setDetalheId(c.id)} onNova={(etapaId) => setModal({ etapa: etapaId })} />
                  ))}
                </div>
              </DragDropContext>
            </div>
          )}

          <CampanhaDetalhesPainel
            campanha={campanhas.find((c) => c.id === detalheId) ?? null}
            campanhas={campanhas}
            colunas={colunas}
            onClose={() => setDetalheId(null)}
            onAtualizar={(id, patch) => atualizar(id, patch)}
            onSalvarCampanha={salvar}
            onExcluir={excluir}
          />

          <CampanhaModal
            isOpen={modal !== null}
            onClose={() => setModal(null)}
            colunas={colunas}
            dataInicial={modal?.data}
            etapaInicial={modal?.etapa}
            onSalvar={salvar}
          />
        </>
      )}
    </PageContainer>
  );
}

import { CAMPOS_PADRAO } from "../../lib/formularioCampos";
import { useState, useMemo, useEffect } from "react";
import { useLocation } from "react-router-dom";
import { PageContainer } from "../../components/PageContainer";
import { FileText, ChevronRight, Plus, Trash2, Sparkles, CheckCircle2, PauseCircle, Globe, Users } from "lucide-react";
import { KpiFilterCard, FilterBar, FilterSearch, FilterSelect, FilterChips, usePeriodoIndicadores } from "../../components/ui/kpi-filter-card";
import { motion, AnimatePresence } from "motion/react";
import { useAuth } from "../../contexts/AuthContext";
import { useData } from "../../contexts/DataContext";
import { toast } from "sonner";
import { confirmDialog } from "../../components/ui/confirm-dialog";
import { FormDetail, type FormDefinition } from "./components/Formularios/FormDetail";
import { NovoFormularioModal } from "./components/Formularios/NovoFormularioModal";
import { PLUPPEX_TENANT_ID } from "../../lib/supabase";

const EMPREENDA_PREVIEW_URL = "https://escolaempreendamais.pluppex.com.br/inscricao";

export const DEFAULT_EMPREENDA_FORM: FormDefinition = {
  id: "empreenda",
  name: "Inscrição — E-EMPREENDA+",
  description: "Formulário oficial de qualificação com 5 passos interativos, rodízio de SDRs e captação direta de leads em Vendas.",
  previewUrl: EMPREENDA_PREVIEW_URL,
  source: "landing_empreenda",
  active: true,
};

export default function MarketingFormularios() {
  const { activeTenantId } = useAuth();
  const { leads, marketingForms, addMarketingForm, deleteMarketingForm, ensureNicheModulesLoaded } = useData();
  useEffect(() => { ensureNicheModulesLoaded(); }, [ensureNicheModulesLoaded]);
  // Guarda só o id: o formulário aberto é sempre o da lista atual, então o que for salvo aparece na hora.
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const { key: visita } = useLocation();
  useEffect(() => { setSelectedId(null); }, [visita]); // clicar em "Formulários" no menu volta para a lista
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [busca, setBusca] = useState("");
  const [statusFiltro, setStatusFiltro] = useState("");
  const [origem, setOrigem] = useState("");

  const forms: (FormDefinition & { createdAt?: string })[] = useMemo(() => {
    const list: (FormDefinition & { createdAt?: string })[] = (marketingForms || []).map((f: any) => ({
      id: f.id,
      name: f.name,
      description: f.description || "",
      previewUrl: f.preview_url,
      source: f.source,
      active: f.active !== false,
      hospedado: f.hospedado === true,
      campos: Array.isArray(f.campos) ? f.campos : [],
      mensagemSucesso: f.mensagem_sucesso || "",
      passoAPasso: f.layout_mode !== "scroll",
      createdAt: f.created_at,
    }));

    const hasEmpreenda = list.some(
      (f) =>
        f.source === "landing_empreenda" ||
        f.id === "empreenda" ||
        f.name.toLowerCase().includes("empreenda")
    );

    // M1 (auditoria 2026-09-21): E-EMPREENDA+ é um produto/funil específico
    // da Pluppex, não uma feature nativa do SPY — antes era injetado pra
    // TODO tenant com o módulo Marketing habilitado, mesmo mostrando 0 leads
    // (RLS bloqueia os dados reais de outro tenant_id) e falhando ao salvar.
    if (!hasEmpreenda && activeTenantId === PLUPPEX_TENANT_ID) {
      return [DEFAULT_EMPREENDA_FORM, ...list];
    }
    return list;
  }, [marketingForms, activeTenantId]);

  // Leads que cada formulário trouxe: pela marca da página (mesma conta do cartão em Landing Pages) ou pela origem gravada; a cópia visual de card não conta.
  const leadsDoForm = useMemo(() => {
    const base = (leads || []).filter((l: any) => !l.customFields?.copia_de);
    const m = new Map<string, { n: number; ultimo: string }>();
    for (const f of forms) {
      const marca = f.id.startsWith("lp_") ? `origem_lp_${f.id.slice(3).replace(/-/g, "")}` : "";
      let n = 0, ultimo = "";
      for (const l of base as any[]) {
        const t = marca ? l.customFields?.[marca] : undefined;
        if (!(t || (f.source && l.source === f.source))) continue;
        n += 1;
        const d = String(t || l.createdAt || l.date || "").slice(0, 10);
        if (d > ultimo) ultimo = d;
      }
      m.set(f.id, { n, ultimo });
    }
    return m;
  }, [leads, forms]);
  const selected = forms.find((f) => f.id === selectedId) ?? null;

  const origens = useMemo(() => Array.from(new Set(forms.map(f => f.source).filter(Boolean))).sort() as string[], [forms]);
  const formsFiltrados = useMemo(() => {
    const q = busca.trim().toLowerCase();
    return forms.filter(f =>
      (!statusFiltro || (statusFiltro === "ativo" ? f.active : !f.active)) &&
      (!origem || f.source === origem) &&
      (!q || [f.name, f.description, f.previewUrl].some(v => (v || "").toLowerCase().includes(q))),
    );
  }, [forms, busca, statusFiltro, origem]);

  const periodo = usePeriodoIndicadores("data de cadastro");
  const base = periodo.filtrar(formsFiltrados, (f) => f.createdAt);

  const handleCreate = async (data: { name: string; description: string; previewUrl: string; source: string; hospedar?: boolean; layoutMode?: "scroll" | "passo_a_passo" }) => {
    if (data.hospedar) {
      // Formulário feito no sistema: o link é gerado a partir do id, e os campos padrão podem ser editados depois.
      const id = crypto.randomUUID();
      const criado: any = await addMarketingForm({
        id, name: data.name, description: data.description, preview_url: `${window.location.origin}/form/${id}`, source: data.source,
        active: true, hospedado: true, campos: CAMPOS_PADRAO, layout_mode: data.layoutMode ?? "passo_a_passo",
      });
      if (!criado) return; // o erro já foi mostrado
      toast.success("Formulário criado. Edite os campos e divulgue o link.");
      setIsModalOpen(false);
      setSelectedId(id); // abre o formulário novo para já editar as perguntas
      return;
    }
    const criado: any = await addMarketingForm({
      name: data.name,
      description: data.description,
      preview_url: data.previewUrl,
      source: data.source,
      active: true,
    });
    if (!criado) return;
    toast.success("Formulário cadastrado.");
    setIsModalOpen(false);
  };

  const handleDelete = async (form: FormDefinition, e: React.MouseEvent) => {
    e.stopPropagation();
    if (form.id === "empreenda" && !(marketingForms || []).some((f: any) => f.id === "empreenda")) {
      toast.info("O formulário E-EMPREENDA+ é o formulário nativo do sistema e não pode ser excluído.");
      return;
    }
    if (!(await confirmDialog({
      title: "Excluir formulário",
      description: `Excluir "${form.name}"? Essa ação não pode ser desfeita.`,
    }))) return;
    await deleteMarketingForm(form.id);
    toast.success("Formulário removido.");
  };

  return (
    <PageContainer
      title="Formulários"
      subtitle="Os formulários que captam leads para Vendas: quantos leads cada um trouxe, quando foi o último e o link para divulgar."
      actions={(
        <button
          onClick={() => setIsModalOpen(true)}
          className="flex items-center gap-2 px-4 py-2.5 bg-orange-500/10 border border-orange-500/20 rounded-xl text-[11px] font-black text-orange-500 hover:bg-orange-500/20 uppercase tracking-widest transition-colors"
        >
          <Plus className="w-3.5 h-3.5" /> Novo Formulário
        </button>
      )}
    >
      <AnimatePresence mode="wait">
        {selected ? (
          <motion.div key="detail" initial={{ opacity: 0, x: 20 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -20 }}>
            <div className="flex items-center gap-2 mb-4 sm:mb-6 min-w-0">
              <button onClick={() => setSelectedId(null)}
                className="text-[11px] font-black text-[var(--color-text-faint)] hover:text-[var(--color-text-primary)] uppercase tracking-widest transition-colors">
                Formulários
              </button>
              <ChevronRight className="w-3.5 h-3.5 text-[var(--color-text-faint)]" />
              <span className="text-[11px] font-black text-[var(--color-text-primary)] uppercase tracking-widest truncate">{selected.name}</span>
            </div>
            {activeTenantId
              ? <FormDetail form={selected} tenantId={activeTenantId} />
              : <p className="text-sm text-[var(--color-text-faint)]">Carregando contexto do usuário...</p>
            }
          </motion.div>
        ) : (
          <motion.div key="list" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
            {forms.length > 0 && (
              <KpiFilterCard
                id="marketingFormularios"
                periodo={periodo}
                className="mb-4"
                kpis={[
                  { label: "Formulários", value: base.length, icon: FileText, tone: "primary" },
                  { label: "Ativos", value: base.filter(f => f.active).length, icon: CheckCircle2, tone: "success" },
                  { label: "Inativos", value: base.filter(f => !f.active).length, icon: PauseCircle, tone: "neutral" },
                  { label: "Leads captados", value: base.reduce((t, f) => t + (leadsDoForm.get(f.id)?.n || 0), 0), icon: Users, tone: "info" },
                ]}
                activeCount={(busca.trim() ? 1 : 0) + (statusFiltro ? 1 : 0) + (origem ? 1 : 0)}
                onClear={() => { setBusca(""); setStatusFiltro(""); setOrigem(""); }}
              >
                <FilterBar>
                  <FilterSearch value={busca} onChange={setBusca} placeholder="Buscar formulário..." />
                  <FilterSelect icon={Globe} value={origem} onChange={setOrigem} options={origens} allLabel="Todas as origens" />
                  <FilterChips value={statusFiltro} onChange={setStatusFiltro} options={[{ value: "ativo", label: "Ativos" }, { value: "inativo", label: "Inativos" }]} />
                </FilterBar>
              </KpiFilterCard>
            )}
            {forms.length === 0 ? (
              <div className="flex flex-col items-center justify-center py-20 gap-3 opacity-50">
                <FileText className="w-10 h-10 text-[var(--color-text-faint)]" />
                <p className="text-sm font-black text-[var(--color-text-faint)] uppercase">Nenhum formulário cadastrado</p>
                <p className="text-xs text-[var(--color-text-faint)]">Cadastre o formulário/landing page externa desta empresa para acompanhar leads e rodízio de SDR.</p>
              </div>
            ) : (
              <div className="grid gap-4">
                {formsFiltrados.map(form => (
                  <div key={form.id} onClick={() => setSelectedId(form.id)} role="button" tabIndex={0}
                    className="group text-left w-full flex items-center gap-3 sm:gap-5 p-3.5 sm:p-5 bg-[var(--color-surface-elevated)]/80 border border-[var(--color-border-default)] rounded-2xl hover:border-[var(--color-border-default)] hover:bg-[var(--color-surface-sunken)] transition-all cursor-pointer">
                    <div className="w-10 h-10 sm:w-12 sm:h-12 rounded-xl bg-orange-500/10 border border-orange-500/20 flex items-center justify-center shrink-0">
                      <FileText className="w-5 h-5 text-orange-500" />
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2 mb-1 flex-wrap">
                        <h3 className="text-sm font-black text-[var(--color-text-primary)] break-words min-w-0">{form.name}</h3>
                        {form.active && (
                          <span className="text-[9px] font-black text-emerald-500 bg-emerald-500/10 border border-emerald-500/20 px-2 py-0.5 rounded-full uppercase shrink-0">
                            Ativo
                          </span>
                        )}
                        {(form.id === "empreenda" || form.source === "landing_empreenda") && (
                          <span className="text-[9px] font-black text-orange-500 bg-orange-500/10 border border-orange-500/20 px-2 py-0.5 rounded-full uppercase shrink-0 flex items-center gap-1">
                            <Sparkles className="w-2.5 h-2.5" /> Oficial E-EMPREENDA+
                          </span>
                        )}
                      </div>
                      <p className="text-[11px] text-[var(--color-text-faint)] font-medium">{form.description}</p>
                      <p className="text-[10px] text-[var(--color-text-faint)] mt-1 break-all">{form.previewUrl}</p>
                    </div>
                    {(() => { const r = leadsDoForm.get(form.id); return (
                      <div className="hidden sm:flex flex-col items-end shrink-0 px-3 text-right">
                        <span className="text-lg font-black tabular-nums text-[var(--color-text-primary)]">{r && r.n > 0 ? r.n.toLocaleString("pt-BR") : "—"}</span>
                        <span className="text-[10px] font-black uppercase tracking-wider text-[var(--color-text-faint)]">leads</span>
                        {r?.ultimo && <span className="text-[10px] text-[var(--color-text-muted)]">último {r.ultimo.split("-").reverse().slice(0, 2).join("/")}</span>}
                      </div>); })()}
                    <button
                      onClick={(e) => handleDelete(form, e)}
                      title="Excluir formulário"
                      className="p-2.5 sm:p-2 rounded-lg bg-danger/5 text-[var(--color-text-faint)] hover:text-danger hover:bg-danger/10 transition-colors shrink-0"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                    <ChevronRight className="hidden sm:block w-4 h-4 text-[var(--color-text-faint)] group-hover:text-[var(--color-text-muted)] transition-colors shrink-0" />
                  </div>
                ))}
              </div>
            )}
          </motion.div>
        )}
      </AnimatePresence>

      <NovoFormularioModal isOpen={isModalOpen} onClose={() => setIsModalOpen(false)} onSave={handleCreate} />
    </PageContainer>
  );
}

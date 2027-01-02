import { useState, useEffect } from "react";
import { Card } from "../../../components/ui/card";
import { Button } from "../../../components/ui/button";
import { Plus, MessageSquare, Bell, Copy, CopyPlus, Trash2 } from "lucide-react";
import { PageContainer } from "../../../components/PageContainer";
import { EmptyState } from "../../../components/ui/empty-state";
import { FilterBar, FilterSearch, FilterSelect } from "../../../components/ui/kpi-filter-card";
import { confirmDialog } from "../../../components/ui/confirm-dialog";
import { NovoModeloModal } from "../../../components/ui/modals/marketing/NovoModeloModal";
import { Reorder } from "motion/react";
import { toast } from "sonner";
import { useData } from "../../../contexts/DataContext";

import { HelpTip } from "../../../components/ui/help-tip";
const ENGAJAMENTO_MODELOS_KEY = "engajamento_modelos_mensagem";
const BUSINESS_DASHBOARD_KPIS_KEY = "business_dashboard_kpis";
// Ainda não existe rastreamento real de envios por modelo: todo modelo, inclusive os padrão,
// começa com "0 disparos" (nada de número de exemplo em empresa nova).
const DEFAULT_TEMPLATES = [
  { id: '1', nome: 'Apresentação Comercial Inicial', tipo: 'WhatsApp', conteudo: '', uso: '0 disparos' },
  { id: '2', nome: 'Recuperação de Lead Inativo (7 dias)', tipo: 'E-mail', conteudo: '', uso: '0 disparos' },
  { id: '3', nome: 'Confirmação de Reunião com Closer', tipo: 'WhatsApp', conteudo: '', uso: '0 disparos' },
  { id: '4', nome: 'Cobrança Prévia de Fatura', tipo: 'SMS', conteudo: '', uso: '0 disparos' },
];

export function ConfigEngajamentoModelos() {
  const { appSettings, saveAppSetting } = useData();
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingTemplate, setEditingTemplate] = useState<any | null>(null);
  const [templates, setTemplates] = useState<any[]>(DEFAULT_TEMPLATES);
  const [hydrated, setHydrated] = useState(false);
  const [busca, setBusca] = useState("");
  const [canal, setCanal] = useState("");

  useEffect(() => {
    if (hydrated) return;
    const saved = appSettings?.[ENGAJAMENTO_MODELOS_KEY];
    if (saved) { setTemplates(saved); setHydrated(true); }
  }, [appSettings, hydrated]);

  const persistTemplates = (next: any[]) => {
    setTemplates(next);
    setHydrated(true);
    saveAppSetting(ENGAJAMENTO_MODELOS_KEY, next);
  };

  const handleSave = (modelo: any) => {
    if (editingTemplate) {
      persistTemplates(templates.map((t) => (t.id === editingTemplate.id ? { ...t, ...modelo } : t)));
      toast.success("Modelo atualizado com sucesso!");
    } else {
      persistTemplates([...templates, { ...modelo, id: Date.now().toString(), uso: '0 disparos' }]);
      toast.success("Modelo criado com sucesso!");
    }
    setIsModalOpen(false);
    setEditingTemplate(null);
  };

  const duplicar = (modelo: any) => {
    persistTemplates([...templates, { ...modelo, id: Date.now().toString(), nome: `${modelo.nome} (cópia)`, uso: '0 disparos' }]);
    toast.success("Modelo duplicado.");
  };

  const copiar = async (modelo: any) => {
    try { await navigator.clipboard.writeText(modelo.conteudo || ""); toast.success("Texto copiado."); }
    catch { toast.error("Não foi possível copiar o texto."); }
  };

  const excluir = async (modelo: any) => {
    if (!(await confirmDialog({ title: "Excluir modelo", description: `Excluir "${modelo.nome}"? Essa ação não pode ser desfeita.` }))) return;
    persistTemplates(templates.filter((t) => t.id !== modelo.id));
    toast.success("Modelo excluído.");
  };

  const canais = Array.from(new Set(templates.map((t) => t.tipo).filter(Boolean)));
  const termo = busca.trim().toLowerCase();
  const visiveis = templates.filter((t) =>
    (!canal || t.tipo === canal) &&
    (!termo || `${t.nome} ${t.conteudo || ""}`.toLowerCase().includes(termo))
  );

  return (
    <PageContainer
      title="Modelos de mensagem"
      description="Textos prontos para WhatsApp, e-mail e SMS. Escreva uma vez e reaproveite nas conversas e nos gatilhos."
      actions={
        <Button onClick={() => { setEditingTemplate(null); setIsModalOpen(true); }} className="h-9 px-4 text-xs font-bold gap-1.5 shadow-xs">
          <Plus className="w-4 h-4" /> Novo modelo
        </Button>
      }
    >
      <div className="space-y-5 pb-16">
        <FilterBar>
          <FilterSearch value={busca} onChange={setBusca} placeholder="Buscar por nome ou texto..." />
          {canais.length > 1 && (
            <FilterSelect value={canal} onChange={setCanal} allLabel="Todos os canais" options={canais.map((c) => ({ value: c, label: c }))} />
          )}
        </FilterBar>

        {visiveis.length === 0 ? (
          <EmptyState
            icon={MessageSquare}
            title={templates.length === 0 ? "Nenhum modelo ainda" : "Nenhum modelo encontrado"}
            description={templates.length === 0 ? "Crie o primeiro modelo para reaproveitar o texto nas conversas." : "Tente outra palavra ou limpe o filtro de canal."}
            action={templates.length === 0 ? <Button onClick={() => { setEditingTemplate(null); setIsModalOpen(true); }} className="h-9 px-4 text-xs font-bold gap-1.5"><Plus className="w-4 h-4" /> Novo modelo</Button> : undefined}
          />
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            {visiveis.map((modelo: any) => {
              const semTexto = !String(modelo.conteudo || "").trim();
              return (
                <Card key={modelo.id} className="p-4 bg-[var(--color-surface-elevated)] border border-[var(--color-border-default)] flex flex-col gap-3 shadow-sm">
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-start gap-3 min-w-0">
                      <div className="p-2 bg-[var(--color-surface-sunken)] rounded-lg text-[var(--color-primary-blue)] border border-[var(--color-border-subtle)] shrink-0">
                        <MessageSquare className="w-4 h-4" />
                      </div>
                      <div className="min-w-0">
                        <h4 className="font-bold text-sm text-[var(--color-text-primary)] truncate">{modelo.nome}</h4>
                        <span className="inline-block mt-1 bg-[var(--color-surface-sunken)] px-2 py-0.5 rounded text-[10px] uppercase font-bold tracking-wider text-[var(--color-text-muted)]">{modelo.tipo}</span>
                      </div>
                    </div>
                    <div className="flex items-center gap-0.5 shrink-0">
                      {!semTexto && (
                        <button type="button" onClick={() => copiar(modelo)} title="Copiar texto" aria-label={`Copiar texto de ${modelo.nome}`} className="p-2 rounded-lg text-[var(--color-text-muted)] hover:bg-[var(--color-surface-sunken)] hover:text-[var(--color-text-primary)] cursor-pointer"><Copy className="w-3.5 h-3.5" /></button>
                      )}
                      <button type="button" onClick={() => duplicar(modelo)} title="Duplicar" aria-label={`Duplicar ${modelo.nome}`} className="p-2 rounded-lg text-[var(--color-text-muted)] hover:bg-[var(--color-surface-sunken)] hover:text-[var(--color-text-primary)] cursor-pointer"><CopyPlus className="w-3.5 h-3.5" /></button>
                      <button type="button" onClick={() => excluir(modelo)} title="Excluir" aria-label={`Excluir ${modelo.nome}`} className="p-2 rounded-lg text-[var(--color-text-muted)] hover:bg-[var(--color-surface-sunken)] hover:text-danger cursor-pointer"><Trash2 className="w-3.5 h-3.5" /></button>
                    </div>
                  </div>

                  {semTexto ? (
                    <p className="text-xs text-[var(--color-text-muted)] italic bg-[var(--color-surface-sunken)] border border-dashed border-[var(--color-border-default)] rounded-lg p-3">Ainda sem texto. Clique em Editar para escrever a mensagem.</p>
                  ) : (
                    <p className="text-xs text-[var(--color-text-primary)] leading-relaxed whitespace-pre-wrap line-clamp-4 bg-[var(--color-surface-sunken)] border border-[var(--color-border-subtle)] rounded-lg p-3">{modelo.conteudo}</p>
                  )}

                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => { setEditingTemplate(modelo); setIsModalOpen(true); }}
                    className="self-start text-xs font-bold border-[var(--color-border-default)] hover:bg-[var(--color-surface-sunken)]"
                  >
                    {semTexto ? "Escrever texto" : "Editar modelo"}
                  </Button>
                </Card>
              );
            })}
          </div>
        )}
      </div>

      <NovoModeloModal
        isOpen={isModalOpen}
        onClose={() => { setIsModalOpen(false); setEditingTemplate(null); }}
        initialValue={editingTemplate}
        title={editingTemplate ? "Editar modelo" : "Novo modelo"}
        submitText={editingTemplate ? "Salvar alterações" : "Salvar"}
        onSave={handleSave}
      />
    </PageContainer>
  );
}

export function ConfigBusinessDashboard() {
  const { appSettings, saveAppSetting } = useData();
  const [selectedKPIs, setSelectedKPIs] = useState<{ name: string, alertEnabled: boolean, target: number }[]>([]);
  const [availableKPIs] = useState(['Receita (MRR)', 'Leads Totais', 'Conversão', 'Win Rate', 'Churn Rate', 'Score IA Médio']);
  const [hydrated, setHydrated] = useState(false);

  useEffect(() => {
    if (hydrated) return;
    const saved = appSettings?.[BUSINESS_DASHBOARD_KPIS_KEY];
    if (saved) { setSelectedKPIs(saved); setHydrated(true); }
  }, [appSettings, hydrated]);

  const handleSaveDashboard = async () => {
    setHydrated(true);
    await saveAppSetting(BUSINESS_DASHBOARD_KPIS_KEY, selectedKPIs);
    toast.success("Configuração de Painel salva com sucesso!");
  };

  const toggleKPI = (kpiName: string) => {
    if (selectedKPIs.find(k => k.name === kpiName)) {
      setSelectedKPIs(prev => prev.filter(p => p.name !== kpiName));
    } else {
      setSelectedKPIs(prev => [...prev, { name: kpiName, alertEnabled: false, target: 0 }]);
    }
  };

  const updateKPI = (name: string, field: 'alertEnabled' | 'target', value: any) => {
    setSelectedKPIs(prev => prev.map(k => k.name === name ? { ...k, [field]: value } : k));
  };

  const handleExport = () => {
    const csvContent = "data:text/csv;charset=utf-8,"
      + ["Nome,Alerta,Meta"].concat(selectedKPIs.map(kpi => `${kpi.name},${kpi.alertEnabled},${kpi.target}`)).join("\n");
    const encodedUri = encodeURI(csvContent);
    const link = document.createElement("a");
    link.setAttribute("href", encodedUri);
    link.setAttribute("download", "relatorio_kpis.csv");
    document.body.appendChild(link);
    link.click();
    toast.success("Relatório de indicadores exportado com sucesso!");
  };

  return (
    <div className="max-w-4xl space-y-6">
      <div className="flex justify-between items-center">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-[var(--color-text-primary)]">Painel de Negócios <HelpTip label="Sobre Painel de Negócios">Escolha quais indicadores e alertas aparecem na tela inicial, para ver logo de cara o que importa para o seu negócio.</HelpTip></h1>
        </div>
        <Button onClick={handleExport} variant="outline" className="h-9 px-4 text-xs font-bold border-[var(--color-border-default)]">
          Exportar Relatório
        </Button>
      </div>

      <Card className="p-6 bg-[var(--color-surface-elevated)] border border-[var(--color-border-default)] shadow-sm">
        <Reorder.Group axis="y" values={selectedKPIs} onReorder={setSelectedKPIs} className="space-y-3">
          {selectedKPIs.map((kpi) => (
            <Reorder.Item key={kpi.name} value={kpi} className="flex items-center justify-between p-3.5 bg-[var(--color-surface-sunken)] border border-[var(--color-border-subtle)] rounded-[var(--radius-control)] cursor-grab active:cursor-grabbing">
              <div className="flex items-center gap-3">
                <span className="font-bold text-sm text-[var(--color-text-primary)]">{kpi.name}</span>
              </div>

              <div className="flex items-center gap-4">
                <div className="flex items-center gap-2">
                  <input type="checkbox" checked={kpi.alertEnabled} onChange={(e) => updateKPI(kpi.name, 'alertEnabled', e.target.checked)} className="rounded border-[var(--color-border-default)] bg-[var(--color-surface)]" />
                  <span className="text-xs text-[var(--color-text-muted)] flex items-center gap-1"><Bell className="w-3 h-3 text-[var(--color-primary-blue)]" /> Alerta (Meta: {kpi.target})</span>
                  <input type="number" value={kpi.target} onChange={(e) => updateKPI(kpi.name, 'target', Number(e.target.value))} className="w-20 bg-[var(--color-surface-elevated)] border border-[var(--color-border-default)] rounded px-2 py-1 text-xs text-[var(--color-text-primary)]" />
                </div>
                <input
                  type="checkbox"
                  checked={true}
                  onChange={() => toggleKPI(kpi.name)}
                  className="w-4 h-4 rounded border-[var(--color-border-default)] bg-[var(--color-surface)] cursor-pointer"
                />
              </div>
            </Reorder.Item>
          ))}
          {availableKPIs.filter(kpi => !selectedKPIs.find(s => s.name === kpi)).map(kpi => (
            <div key={kpi} className="flex items-center justify-between p-3.5 bg-[var(--color-surface-sunken)] border border-[var(--color-border-subtle)] rounded-[var(--radius-control)] opacity-60">
              <span className="font-bold text-sm text-[var(--color-text-muted)]">{kpi}</span>
              <input
                type="checkbox"
                checked={false}
                onChange={() => toggleKPI(kpi)}
                className="w-4 h-4 rounded border-[var(--color-border-default)] bg-[var(--color-surface)] cursor-pointer"
              />
            </div>
          ))}
        </Reorder.Group>
        <Button onClick={handleSaveDashboard} className="mt-6 h-9 px-6 text-xs font-bold shadow-xs">
          Salvar Dashboards
        </Button>
      </Card>
    </div>
  );
}

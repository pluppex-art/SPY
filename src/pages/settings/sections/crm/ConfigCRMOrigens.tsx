import { useState } from "react";
import { Card } from "../../../../components/ui/card";
import { Button } from "../../../../components/ui/button";
import { Plus, Target, Trash2, MapPin } from "lucide-react";
import { CIDADES_EVENTO_KEY, cityKey, cityLabel } from "../../../../lib/leadLocation";
import { toast } from "sonner";
import { NovaOrigemCRMModal } from "../../../../components/ui/modals/crm/NovaOrigemCRMModal";
import { useData } from "../../../../contexts/DataContext";
import { confirmDialog } from "../../../../components/ui/confirm-dialog";

import { HelpTip } from "../../../../components/ui/help-tip";
const SETTING_KEY = "crm_lead_origins";
const DEFAULT_ORIGENS = ["Instagram", "WhatsApp", "Indicação", "Site / Orgânico", "Google Ads", "LinkedIn", "Outbound SDR"];

export function ConfigCRMOrigens() {
  const { appSettings, saveAppSetting } = useData();
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [novaCidade, setNovaCidade] = useState("");
  const cidadesEvento: string[] = appSettings?.[CIDADES_EVENTO_KEY] ?? [];

  const addCidade = () => {
    const label = cityLabel(novaCidade);
    if (!label) return;
    if (cidadesEvento.some((c) => cityKey(c) === cityKey(label))) { toast.error("Essa cidade já está na lista."); return; }
    saveAppSetting(CIDADES_EVENTO_KEY, [...cidadesEvento, label].sort((a, b) => a.localeCompare(b, "pt-BR")));
    setNovaCidade("");
    toast.success(`Cidade "${label}" adicionada.`);
  };
  const removeCidade = (c: string) => saveAppSetting(CIDADES_EVENTO_KEY, cidadesEvento.filter((x) => x !== c));
  const origens: string[] = appSettings?.[SETTING_KEY] ?? DEFAULT_ORIGENS;

  const handleSave = (data: any) => {
    if (data.nome && data.nome.trim()) {
      const trimmed = data.nome.trim();
      if (origens.includes(trimmed)) {
        toast.error("Esta origem já está cadastrada.");
        return;
      }
      const updated = [trimmed, ...origens];
      saveAppSetting(SETTING_KEY, updated);
      toast.success(`Origem "${trimmed}" cadastrada com sucesso!`);
    }
    setIsModalOpen(false);
  };

  const handleDelete = async (origem: string) => {
    if (!(await confirmDialog({
      title: "Excluir origem",
      description: `Excluir a origem "${origem}"? Essa ação não pode ser desfeita.`,
    }))) return;
    const updated = origens.filter(o => o !== origem);
    saveAppSetting(SETTING_KEY, updated);
    toast.success(`Origem "${origem}" removida.`);
  };

  return (
    <div className="max-w-4xl space-y-6 animate-in fade-in duration-300 pb-12">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-[var(--color-text-primary)] flex items-center gap-2">
            Origens de Leads <Target className="w-5 h-5 text-[var(--color-primary-blue)]" />
           <HelpTip label="Sobre Origens de Leads">Cadastre de onde seus leads vêm (indicação, anúncio, site…). Isso permite ver depois quais canais trazem mais receita.</HelpTip></h1>
        </div>
        <Button 
          onClick={() => setIsModalOpen(true)} 
          className="h-9 px-4 text-xs font-bold gap-1.5 shadow-xs"
        >
          <Plus className="w-3.5 h-3.5" /> Nova Origem
        </Button>
      </div>

      <div className="grid sm:grid-cols-2 md:grid-cols-3 gap-3.5">
        {origens.map((origem) => (
          <Card 
            key={origem} 
            className="p-4 bg-[var(--color-surface-elevated)] border border-[var(--color-border-default)] rounded-xl flex justify-between items-center gap-3 shadow-sm hover:border-[var(--color-border-default)] transition-colors group"
          >
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="w-7 h-7 rounded-lg bg-[var(--color-primary-blue)]/10 text-[var(--color-primary-blue)] flex items-center justify-center shrink-0">
                <Target className="w-3.5 h-3.5" />
              </div>
              <span className="font-bold text-xs text-[var(--color-text-primary)] truncate">{origem}</span>
            </div>
            <button
              type="button"
              onClick={() => handleDelete(origem)}
              className="p-1.5 text-[var(--color-text-faint)] hover:text-danger hover:bg-danger/10 rounded-lg transition-colors cursor-pointer border-none bg-transparent"
              title="Excluir origem"
            >
              <Trash2 className="w-3.5 h-3.5" />
            </button>
          </Card>
        ))}
      </div>

      <div className="space-y-3 pt-2">
        <h2 className="text-base font-bold text-[var(--color-text-primary)] flex items-center gap-2">
          Cidades com evento <MapPin className="w-4 h-4 text-[var(--color-primary-blue)]" />
          <HelpTip label="Sobre cidades com evento">O filtro de cidade do funil mostra só estas cidades. Se a lista estiver vazia, mostra todas as cidades dos leads.</HelpTip>
        </h2>
        <form className="flex gap-2 max-w-md" onSubmit={(e) => { e.preventDefault(); addCidade(); }}>
          <input
            value={novaCidade}
            onChange={(e) => setNovaCidade(e.target.value)}
            placeholder="Ex.: Santa Cruz do Sul"
            className="flex-1 h-9 px-3 text-xs rounded-lg bg-[var(--color-surface-elevated)] border border-[var(--color-border-default)] text-[var(--color-text-primary)]"
          />
          <Button type="submit" className="h-9 px-4 text-xs font-bold gap-1.5"><Plus className="w-3.5 h-3.5" /> Adicionar</Button>
        </form>
        <div className="flex flex-wrap gap-2">
          {cidadesEvento.length === 0 && <span className="text-xs text-[var(--color-text-faint)]">Nenhuma cidade cadastrada: o filtro mostra todas.</span>}
          {cidadesEvento.map((c) => (
            <span key={c} className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-bold bg-[var(--color-surface-elevated)] border border-[var(--color-border-default)] text-[var(--color-text-primary)]">
              {c}
              <button type="button" onClick={() => removeCidade(c)} title="Remover cidade" className="border-none bg-transparent cursor-pointer text-[var(--color-text-faint)] hover:text-danger p-0"><Trash2 className="w-3 h-3" /></button>
            </span>
          ))}
        </div>
      </div>

      <NovaOrigemCRMModal
        isOpen={isModalOpen}
        onClose={() => setIsModalOpen(false)}
        onSave={handleSave}
      />
    </div>
  );
}

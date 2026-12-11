import { useState } from "react";
import { Card } from "../../../components/ui/card";
import { PageContainer } from "../../../components/PageContainer";
import { useIAOverview } from "../../../hooks/useIAOverview";
import { Button } from "../../../components/ui/button";
import { Zap, Plus } from "lucide-react";
import { toast } from "sonner";
import { useData } from "../../../contexts/DataContext";
import { LeadScoreTrigger } from "../../../types";
import { confirmDialog } from "../../../components/ui/confirm-dialog";

const DEFAULT_SDR_STAGES: Record<string, string> = {
  "sdr-1": "Novos Leads (Inbound)",
  "sdr-2": "Tentando Contato",
  "sdr-3": "Contato Realizado / Qualificação",
  "sdr-4": "Reunião Agendada",
  "sdr-5": "Desqualificado / Sem Interesse",
};

export function ConfigCRMGatilhosIA() {
  const { leadScoreTriggers, setLeadScoreTriggers } = useData();
  const { data: ia } = useIAOverview();

  const [condition, setCondition] = useState<"greater" | "less">("greater");
  const [scoreThreshold, setScoreThreshold] = useState<number>(75);
  const [targetStageId, setTargetStageId] = useState<string>("sdr-1");
  const [autoMessage, setAutoMessage] = useState(false);

  const handleAddTrigger = () => {
    if (!targetStageId) {
      toast.error("Selecione a etapa de destino.");
      return;
    }

    const newTrigger: LeadScoreTrigger = {
      id: Date.now().toString(),
      condition,
      scoreThreshold,
      targetStageId,
      autoMessage,
    };

    setLeadScoreTriggers([...leadScoreTriggers, newTrigger]);
    toast.success("Regra de gatilho adicionada!");
  };

  const handleDelete = async (id: string) => {
    if (!(await confirmDialog({
      title: "Excluir gatilho",
      description: "Excluir esta regra de gatilho de lead score? Essa ação não pode ser desfeita.",
    }))) return;
    setLeadScoreTriggers(leadScoreTriggers.filter((t) => t.id !== id));
    toast.info("Regra de gatilho removida.");
  };

  const campo = "h-9 rounded-lg border border-[var(--color-border-default)] bg-[var(--color-surface-elevated)] px-2 text-sm font-bold";

  return (
    <PageContainer title="Gatilhos da IA" description="O que o sistema faz sozinho, sem ninguém precisar clicar.">
      <div className="max-w-4xl space-y-6 pb-12">
        <section className="space-y-2">
          <h2 className="text-xs font-black uppercase tracking-wider text-[var(--color-text-faint)]">Mover o lead pela nota</h2>
          <Card className="divide-y divide-[var(--color-border-subtle)]">
            <div className="flex flex-wrap items-center gap-2 p-4 text-sm">
              <span>Quando a nota do lead for</span>
              <select aria-label="Condição da nota" value={condition} onChange={(e: any) => setCondition(e.target.value)} className={campo}>
                <option value="greater">maior ou igual a</option>
                <option value="less">menor ou igual a</option>
              </select>
              <input aria-label="Nota de 0 a 100" type="number" min="0" max="100" value={scoreThreshold} onChange={(e) => setScoreThreshold(Number(e.target.value))} className={`${campo} w-20`} />
              <span>mover para</span>
              <select aria-label="Etapa de destino" value={targetStageId} onChange={(e) => setTargetStageId(e.target.value)} className={campo}>
                {Object.entries(DEFAULT_SDR_STAGES).map(([id, label]) => (<option key={id} value={id}>{label}</option>))}
              </select>
              <Button onClick={handleAddTrigger} className="h-9 px-4 text-xs font-bold gap-1.5"><Plus className="w-3.5 h-3.5" /> Adicionar regra</Button>
            </div>
            {leadScoreTriggers.length === 0 ? (
              <p className="p-4 text-sm text-[var(--color-text-muted)]">Nenhuma regra ainda. Monte a frase acima e clique em “Adicionar regra”.</p>
            ) : leadScoreTriggers.map((trigger) => (
              <div key={trigger.id} className="px-4 py-3 flex items-center justify-between gap-3 text-sm">
                <span>
                  Nota <strong>{trigger.condition === "greater" ? "maior ou igual a" : "menor ou igual a"} {trigger.scoreThreshold}</strong> vai para{" "}
                  <strong className="text-[var(--color-primary-blue)]">{DEFAULT_SDR_STAGES[trigger.targetStageId] || trigger.targetStageId}</strong>
                </span>
                <Button variant="ghost" size="xs" onClick={() => handleDelete(trigger.id)} className="text-danger hover:bg-danger/10 shrink-0">Remover</Button>
              </div>
            ))}
          </Card>
        </section>

        <section className="space-y-2">
          <h2 className="text-xs font-black uppercase tracking-wider text-[var(--color-text-faint)]">Disparos de mensagem</h2>
          <Card className="divide-y divide-[var(--color-border-subtle)]">
            {!ia || ia.gatilhos.length === 0 ? (
              <p className="p-4 text-sm text-[var(--color-text-muted)]">Nenhum disparo de mensagem criado ainda.</p>
            ) : ia.gatilhos.map((g) => (
              <div key={g.id} className="flex items-center gap-3 px-4 py-3">
                <Zap className="w-4 h-4 text-[var(--color-text-faint)] shrink-0" />
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-bold">{g.descricao}</p>
                  <p className="text-xs text-[var(--color-text-muted)]">{g.leads_encontrados != null ? `${g.leads_encontrados} leads encontrados · ` : ""}{new Date(g.created_at).toLocaleDateString("pt-BR")}</p>
                </div>
                <span className="shrink-0 rounded-full border border-[var(--color-border-subtle)] bg-[var(--color-surface-sunken)] px-2 py-0.5 text-[11px] font-bold">{g.status}</span>
              </div>
            ))}
          </Card>
        </section>
      </div>
    </PageContainer>
  );
}

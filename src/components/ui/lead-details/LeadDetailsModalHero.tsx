import React from "react";
import { AI_OUTSIDE_AURORA_ENABLED } from "../../../lib/featureFlags";
import { Trophy, ThumbsDown, X, Brain, ChevronRight, User, Check, CalendarPlus, Clock, TrendingUp, UserX } from "lucide-react";
import { cn } from "../../../lib/utils";
import { toast } from "sonner";
import { findWonStage } from "../../../lib/funilStages";
import { confirmDialog } from "../confirm-dialog";
import { Agente } from "../Agente";
import { SeloDoSla } from "../SeloDoSla";
import { temperaturaDoLead } from "../../../lib/estadoDoAviso";
import type { SituacaoDoSla } from "../../../lib/slaPrimeiroContato";
import type { Inatividade } from "../../../lib/inteligenciaDoLead";

interface LeadDetailsModalHeroProps {
  tc: {
    stripe: string;
    hero: string;
    avatar: string;
    badge: string;
    icon: React.ElementType;
    label: string;
  };
  initials: string;
  companyName: string;
  leadName: string;
  formattedValue: string;
  /** Chance de fechar (0 a 100), pela nota e pela etapa. */
  probability: number;
  /** Tempo parado comparado ao SLA: aparece embaixo do agente. */
  inatividade: Inatividade;
  /** Nota do lead (0 a 100): define a cor e a cara do agente. */
  score: number;
  sla: SituacaoDoSla | null;
  stagesDef: any[];
  currentStageId: string;
  lead: any;
  seller: string;
  setAlterationLogs: React.Dispatch<React.SetStateAction<any[]>>;
  updateLead: (id: string, data: any) => void;
  showCopilot: boolean;
  setShowCopilot: (v: boolean) => void;
  onClose: () => void;
  moveToStage: (stg: any) => void;
  funis?: any[];
  moveToFunil?: (funil: any) => void;
  onAgendarReuniao?: () => void;
  marcarPerda: (status: "Perdido" | "Desqualificado") => void;
}

export function LeadDetailsModalHero({
  tc,
  initials,
  companyName,
  leadName,
  formattedValue,
  probability,
  inatividade,
  score,
  sla,
  stagesDef,
  currentStageId,
  lead,
  seller,
  setAlterationLogs,
  updateLead,
  showCopilot,
  setShowCopilot,
  onClose,
  moveToStage,
  funis = [],
  moveToFunil,
  onAgendarReuniao,
  marcarPerda,
}: LeadDetailsModalHeroProps) {
  const currentStageIdx = stagesDef.findIndex((s) => s.id === currentStageId);
  const calor = temperaturaDoLead(score, lead.status) ?? temperaturaDoLead(0)!;
  // com o prazo apertando, o agente passa a mostrar o relógio; senão, a cara da temperatura
  const apertado = sla?.fase === "perto" || sla?.fase === "estourado";
  const estadoDoAgente = calor.nivel === "ganho" ? "venda" : apertado ? "alerta" : calor.nivel === "quente" ? "quente" : calor.nivel === "frio" ? "frio" : "parceiro";

  return (
    <>
      {/* Top indicator stripe */}
      <div className={`h-[3px] shrink-0 bg-gradient-to-r ${tc.stripe}`} />

      <div className="relative shrink-0 bg-[var(--color-surface-elevated)] border-b border-[var(--color-border-default)] overflow-hidden">
        {/* Top action bar */}
        <div className="relative flex items-center justify-between px-5 pt-3.5 pb-2.5">
          <div className="flex flex-wrap items-center gap-2">
            <button
              onClick={() => {
                const wonStage = findWonStage(stagesDef);
                updateLead(lead.id, {
                  stageId: wonStage?.id ?? "5",
                  status: "Fechado",
                  scoreIA: 100,
                  score_ia: 100,
                  temperature: "quente",
                });
                toast.success("Lead fechado como GANHO! 🏆");
                setAlterationLogs((prev) => [
                  { id: Date.now().toString(), author: seller || "Sistema", desc: "MARCOU COMO GANHO (Score IA: 100)", time: "Agora" },
                  ...prev,
                ]);
              }}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-[var(--radius-control)] border border-success/30 bg-success/10 hover:bg-success/20 text-success text-[10px] font-black uppercase tracking-wider transition-all active:scale-95 cursor-pointer"
            >
              <Trophy className="w-3 h-3" /> Ganho
            </button>
            <button
              onClick={() => marcarPerda("Perdido")}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-[var(--radius-control)] border border-danger/30 bg-danger/10 hover:bg-danger/20 text-danger text-[10px] font-black uppercase tracking-wider transition-all active:scale-95 cursor-pointer"
            >
              <ThumbsDown className="w-3 h-3" /> Perdido
            </button>
            <button
              onClick={() => marcarPerda("Desqualificado")}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-[var(--radius-control)] border border-slate-400/40 bg-slate-400/10 hover:bg-slate-400/20 text-slate-500 text-[10px] font-black uppercase tracking-wider transition-all active:scale-95 cursor-pointer"
            >
              <UserX className="w-3 h-3" /> Desqualificado
            </button>
          </div>

          <div className="flex items-center gap-1.5">
            {onAgendarReuniao && (
              <button
                type="button"
                onClick={onAgendarReuniao}
                title="Agendar Reunião"
                className="flex items-center gap-1 px-2.5 py-1.5 rounded-[var(--radius-control)] border border-[var(--color-primary-blue)]/30 bg-[var(--color-primary-blue)]/10 hover:bg-[var(--color-primary-blue)]/20 text-[var(--color-primary-blue)] text-[10px] font-black uppercase tracking-wider transition-all cursor-pointer"
              >
                <CalendarPlus className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Reunião</span>
              </button>
            )}
            {AI_OUTSIDE_AURORA_ENABLED && (<button
              type="button"
              onClick={() => setShowCopilot(!showCopilot)}
              title="IA Copilot"
              className={cn(
                "p-1.5 rounded-[var(--radius-control)] border transition-all cursor-pointer",
                showCopilot
                  ? "bg-[var(--color-primary-blue)]/20 border-[var(--color-primary-blue)]/40 text-[var(--color-primary-blue)] shadow-sm"
                  : "border-[var(--color-border-default)] text-[var(--color-text-muted)] hover:text-[var(--color-primary-blue)] hover:border-[var(--color-primary-blue)]/30 hover:bg-[var(--color-primary-blue)]/10"
              )}
            >
              <Brain className="w-4 h-4" />
            </button>)}
            <button
              type="button"
              onClick={onClose}
              className="p-1.5 bg-[var(--color-surface-sunken)] border border-[var(--color-border-subtle)] hover:bg-[var(--color-surface-elevated)] hover:border-[var(--color-border-default)] rounded-[var(--radius-control)] text-[var(--color-text-muted)] hover:text-[var(--color-text-primary)] transition-colors cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Lead Identity Summary */}
        <div className="relative flex items-center gap-3.5 px-5 pb-3.5">
          <div
            className={cn(
              "w-12 h-12 rounded-xl flex items-center justify-center text-lg font-black shrink-0 select-none",
              tc.avatar
            )}
          >
            {initials}
          </div>

          <div className="flex-1 min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <h2 className="text-base font-black text-[var(--color-text-primary)] truncate-desktop leading-tight">
                {companyName || leadName || <span className="text-[var(--color-text-faint)] italic font-normal text-sm">Sem nome cadastrado</span>}
              </h2>
            </div>

            {companyName && leadName && (
              <p className="text-[11px] text-[var(--color-text-muted)] mt-0.5 flex items-center gap-1 truncate-desktop">
                <User className="w-3 h-3 shrink-0 text-[var(--color-text-faint)]" />
                <span>{leadName}</span>
              </p>
            )}

            <div className="flex items-center gap-2 mt-1.5 flex-wrap">
              <span className="text-sm font-black text-[var(--color-primary-blue)] font-mono tracking-tight">
                {formattedValue}
              </span>
              <span
                title="Chance de fechar: metade vem do Score do lead e metade da posição dele no funil. Venda ganha é 100% e perdida é 0%."
                className={cn(
                  "inline-flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded-full border",
                  probability >= 70 ? "bg-success/10 border-success/20 text-success"
                  : probability >= 40 ? "bg-warning/10 border-warning/20 text-warning"
                  : "bg-[var(--color-surface-sunken)] border-[var(--color-border-default)] text-[var(--color-text-muted)]"
                )}>
                <TrendingUp className="w-3 h-3" aria-hidden="true" /> {probability}% de chance
              </span>
              {/* com o prazo apertando, o aviso já aparece embaixo do agente: não repete aqui */}
              {sla && inatividade.situacao !== "perto" && inatividade.situacao !== "estourado" && <SeloDoSla situacao={sla} />}
            </div>
          </div>

          {/* O Assessor Secreto mostra o lead de relance: cor e cara pela nota; toque nele para a reação */}
          <figure className="flex flex-col items-center gap-1 shrink-0 m-0">
            {/* o anel em volta enche até a nota do lead */}
            <span className="anel-da-nota" style={{ "--nota": calor.nivel === "ganho" ? 100 : Math.max(0, Math.min(100, score)), "--anel": calor.cor } as React.CSSProperties}>
              <svg viewBox="0 0 100 100" aria-hidden="true"><circle className="anel-da-nota__trilho" cx="50" cy="50" r="46" pathLength={100} /><circle className="anel-da-nota__valor" cx="50" cy="50" r="46" pathLength={100} /></svg>
              <Agente key={estadoDoAgente} estado={estadoDoAgente} cor={calor.cor} size={58} fundo="auto" rotulo={`Assessor Secreto: lead ${calor.rotulo.toLowerCase()}`} interativo entrada seguirCursor />
            </span>
            <figcaption className="text-[10px] font-black uppercase tracking-wide whitespace-nowrap" style={{ color: `color-mix(in srgb, ${calor.cor} 62%, var(--color-text-primary))` }}>{calor.rotulo}</figcaption>
            {/* tempo parado: amarelo perto do prazo do SLA, vermelho quando estoura */}
            <div
              title={inatividade.detalhe}
              className={cn(
                "flex flex-col items-center rounded-lg px-2 py-0.5 text-[10px] font-bold leading-tight whitespace-nowrap",
                inatividade.situacao === "estourado" ? "bg-danger/10 text-danger"
                : inatividade.situacao === "perto" ? "bg-warning/10 text-warning"
                : "text-[var(--color-text-muted)]"
              )}>
              <span className="inline-flex items-center gap-1"><Clock className="w-3 h-3" aria-hidden="true" /> {inatividade.frase}</span>
              {(inatividade.situacao === "estourado" || inatividade.situacao === "perto") && inatividade.sla && <span className="text-[9px]">{inatividade.sla}</span>}
            </div>
          </figure>
        </div>

        {/* Funil do lead: mostra em qual funil ele está e deixa trocar (só se a empresa tem mais de um funil) */}
        {moveToFunil && (() => {
          const opcoes = funis.filter((f: any) => f.ativo !== false && (f.tipo === "comercial" || f.tipo === "sdr_ia") && Array.isArray(f.etapas) && f.etapas.length > 0);
          if (opcoes.length < 2) return null;
          const atual = stagesDef[0]?.funilId ?? "";
          return (
            <div className="px-5 pt-2.5 flex items-center gap-2 border-t border-[var(--color-border-subtle)]">
              <span className="text-[10px] font-black uppercase tracking-wider text-[var(--color-text-faint)]">Funil</span>
              <select
                value={atual}
                aria-label="Funil do lead"
                onChange={async (e) => {
                  const destino = opcoes.find((f: any) => f.id === e.target.value);
                  if (!destino || destino.id === atual) return;
                  if (await confirmDialog({ title: "Mudar de funil?", description: `O lead vai para a primeira etapa de "${destino.nome}".`, confirmLabel: "Mover" })) moveToFunil(destino);
                }}
                className="h-7 pl-2 pr-6 rounded-[var(--radius-control)] border border-[var(--color-border-default)] bg-[var(--color-surface)] text-[11px] font-bold text-[var(--color-text-primary)] cursor-pointer max-w-[60vw]"
              >
                {opcoes.map((f: any) => <option key={f.id} value={f.id}>{f.nome}</option>)}
              </select>
            </div>
          );
        })()}

        {/* Stage stepper */}
        <div className="relative px-5 pb-3.5 overflow-x-auto scrollbar-none border-t border-[var(--color-border-subtle)] pt-2.5">
          <div className="flex items-center min-w-max">
            {stagesDef.map((stg: any, idx: number) => {
              const isActive = currentStageId === stg.id;
              const isPast = currentStageIdx > idx;
              const isLast = idx === stagesDef.length - 1;
              return (
                <React.Fragment key={stg.id}>
                  <button
                    onClick={() => moveToStage(stg)}
                    className={cn(
                      "flex items-center gap-1.5 px-2.5 py-1 rounded-[var(--radius-control)] text-[10px] font-bold whitespace-nowrap shrink-0 transition-all cursor-pointer border",
                      isActive
                        ? "bg-[var(--color-primary-blue)]/10 text-[var(--color-primary-blue)] border-[var(--color-primary-blue)]/30 font-black shadow-sm"
                        : isPast
                        ? "text-success border-transparent hover:border-[var(--color-border-default)] hover:bg-[var(--color-surface-sunken)]"
                        : "text-[var(--color-text-muted)] border-transparent hover:text-[var(--color-text-primary)] hover:border-[var(--color-border-default)] hover:bg-[var(--color-surface-sunken)]"
                    )}
                  >
                    {isActive && (
                      <span className="w-1.5 h-1.5 rounded-full bg-[var(--color-primary-blue)] animate-pulse shrink-0" />
                    )}
                    {isPast && (
                      <span className="w-3.5 h-3.5 rounded-full bg-success/15 flex items-center justify-center shrink-0">
                        <Check className="w-2 h-2 text-success" />
                      </span>
                    )}
                    {stg.name}
                  </button>
                  {!isLast && (
                    <ChevronRight className="w-3 h-3 text-[var(--color-text-faint)] shrink-0 mx-0.5" />
                  )}
                </React.Fragment>
              );
            })}
          </div>
        </div>
      </div>
    </>
  );
}

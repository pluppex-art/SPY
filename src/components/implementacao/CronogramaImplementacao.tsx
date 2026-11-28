import { useMemo, useRef, useState } from "react";
import { CalendarCheck2, Check, ListPlus, Loader2, Users } from "lucide-react";
import { toast } from "sonner";
import { Card } from "../ui/card";
import { Button } from "../ui/button";
import { HelpTip } from "../ui/help-tip";
import { confirmDialog } from "../ui/confirm-dialog";
import { useData } from "../../contexts/DataContext";
import { cn } from "../../lib/utils";
import {
  AREAS, RESPONSAVEIS_KEY, ajustarPasso, cronogramaSalvo, tarefasPendentes,
  type Area, type CronogramaSalvo, type Passo,
} from "../../lib/implementationSchedule";

const campoCls =
  "w-full bg-[var(--color-surface-sunken)] text-[var(--color-text-primary)] border border-[var(--color-border-default)] rounded-[var(--radius-control)] px-3 py-2 text-xs focus:outline-none focus:ring-2 focus:ring-[var(--color-primary-blue)]";
const rotuloCls = "text-[11px] font-semibold text-[var(--color-text-muted)] uppercase tracking-wide mb-1 block";

const COR_AREA: Record<Area, string> = {
  "Implantação": "bg-blue-500/10 text-blue-600",
  Comercial: "bg-cyan-500/10 text-cyan-600",
  Marketing: "bg-fuchsia-500/10 text-fuchsia-600",
  Financeiro: "bg-emerald-500/10 text-emerald-600",
  "Integrações": "bg-amber-500/10 text-amber-600",
  "Pós-venda": "bg-slate-500/10 text-slate-500",
};

const dia = (iso: string) => new Date(`${iso}T12:00:00`);
const dataCurta = (iso: string) => dia(iso).toLocaleDateString("pt-BR");
const diaDaSemana = (iso: string) => dia(iso).toLocaleDateString("pt-BR", { weekday: "long" });

interface Props {
  implementacaoId: string;
  cliente: string;
  data: Record<string, any>;
  inicio: string;
  passos: Passo[];
  goLive?: string | null;
  onChange: (salvo: CronogramaSalvo) => void;
  /** Grava o que está pendente no formulário. */
  salvarAgora: () => Promise<void> | void;
  onGoLive: (dia: string) => void;
}

/** Aba "Cronograma": o que instalar em cada dia, quem cuida de cada área e as tarefas da equipe. */
export function CronogramaImplementacao({ implementacaoId, cliente, data, inicio, passos, goLive, onChange, salvarAgora, onGoLive }: Props) {
  const { colaboradores, appSettings, saveAppSetting, addTask } = useData() as any;
  const [criando, setCriando] = useState(false);
  const dataRef = useRef(data);
  dataRef.current = data;

  // Só quem tem login pode receber tarefa (tasks.assigned_to é o usuário).
  const equipe = useMemo(() => ((colaboradores as any[]) || [])
    .filter((c) => c.status !== "Desligado" && c.user_id && (c.nome || c.name))
    .map((c) => ({ id: String(c.user_id), nome: String(c.nome || c.name) }))
    .sort((a, b) => a.nome.localeCompare(b.nome, "pt-BR")), [colaboradores]);
  const responsaveis: Partial<Record<Area, string>> = appSettings?.[RESPONSAVEIS_KEY] || {};

  const feitos = passos.filter((p) => p.concluido).length;
  const atrasados = passos.filter((p) => p.atrasado).length;
  const aCriar = tarefasPendentes(passos, cliente, implementacaoId);
  const entrega = passos.find((p) => p.id === "golive")?.data;
  const dias = useMemo(() => {
    const mapa = new Map<string, Passo[]>();
    for (const p of passos) mapa.set(p.data, [...(mapa.get(p.data) || []), p]);
    return [...mapa.entries()];
  }, [passos]);

  const ajustar = (id: string, ajuste: Parameters<typeof ajustarPasso>[2]) => onChange(ajustarPasso(dataRef.current, id, ajuste));

  const criarTarefas = async () => {
    if (!(await confirmDialog({ title: "Criar tarefas da equipe", description: `Criar ${aCriar.length} tarefa${aCriar.length === 1 ? "" : "s"} em Tarefas, uma por passo em aberto, com a data e o responsável mostrados aqui?`, confirmLabel: "Criar tarefas" }))) return;
    setCriando(true);
    try {
      await salvarAgora();
      let salvo: CronogramaSalvo = { ...cronogramaSalvo(dataRef.current), inicio };
      let criadas = 0;
      for (const { passoId, ...tarefa } of aCriar) {
        const id = await addTask(tarefa, { silent: true, semAviso: true });
        if (!id) break;
        salvo = ajustarPasso({ _cronograma: salvo }, passoId, { tarefaId: id });
        criadas++;
      }
      onChange(salvo);
      await salvarAgora();
      if (entrega && !goLive) onGoLive(entrega);
      if (criadas) toast.success(`${criadas} tarefa${criadas === 1 ? "" : "s"} criada${criadas === 1 ? "" : "s"} para a equipe.`);
    } finally { setCriando(false); }
  };

  return (
    <div className="space-y-4">
      <Card className="p-5">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div className="w-full sm:w-[200px]">
            <label className={rotuloCls} htmlFor="cron-inicio">Início da implantação</label>
            <input id="cron-inicio" type="date" value={inicio} className={campoCls}
              onChange={(e) => onChange({ ...cronogramaSalvo(dataRef.current), inicio: e.target.value || undefined })} />
          </div>
          <div className="flex-1 min-w-[220px]">
            <p className="text-xs font-bold text-[var(--color-text-primary)]">
              {feitos} de {passos.length} passos concluídos{atrasados > 0 && <span className="text-rose-600"> · {atrasados} atrasado{atrasados === 1 ? "" : "s"}</span>}
              <HelpTip label="Sobre o cronograma">As datas contam em dias úteis a partir do início (feriados não são considerados) e podem ser ajustadas em cada passo. O plano se adapta às respostas: sem marketing, por exemplo, esses passos não aparecem. Mudar uma data aqui não altera uma tarefa que já foi criada.</HelpTip>
            </p>
            {entrega && <p className="text-[11px] text-[var(--color-text-muted)] mt-0.5">Entrega pelo cronograma: {dataCurta(entrega)}</p>}
          </div>
          <div className="flex flex-wrap gap-2">
            {entrega && goLive !== entrega && (
              <Button variant="outline" onClick={() => onGoLive(entrega)} className="h-9 px-3 text-xs font-medium gap-1.5"><CalendarCheck2 className="w-3.5 h-3.5" /> Usar como go-live</Button>
            )}
            <Button onClick={criarTarefas} disabled={criando || aCriar.length === 0} className="h-9 px-4 text-xs font-medium gap-1.5">
              {criando ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <ListPlus className="w-3.5 h-3.5" />}
              {aCriar.length === 0 ? "Tarefas criadas" : `Criar ${aCriar.length} tarefa${aCriar.length === 1 ? "" : "s"}`}
            </Button>
          </div>
        </div>
      </Card>

      <details className="rounded-2xl border border-[var(--color-border-default)] bg-[var(--color-surface-elevated)] shadow-[var(--shadow-control)]">
        <summary className="cursor-pointer px-5 py-3.5 text-xs font-bold text-[var(--color-text-primary)] flex items-center gap-2">
          <Users className="w-4 h-4 text-[var(--color-primary-blue)]" /> Quem cuida de cada área
          <span className="font-medium text-[var(--color-text-faint)]">(vale para todas as implementações)</span>
        </summary>
        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-3 px-5 pb-5">
          {AREAS.map((area) => (
            <div key={area}>
              <label className={rotuloCls} htmlFor={`resp-${area}`}>{area}</label>
              <select id={`resp-${area}`} value={responsaveis[area] || ""} className={cn(campoCls, "cursor-pointer")}
                onChange={(e) => saveAppSetting(RESPONSAVEIS_KEY, { ...responsaveis, [area]: e.target.value })}>
                <option value="">Sem responsável</option>
                {equipe.map((m) => <option key={m.id} value={m.id}>{m.nome}</option>)}
              </select>
            </div>
          ))}
        </div>
      </details>

      <ol className="space-y-4">
        {dias.map(([quando, lista]) => (
          <li key={quando} className="grid grid-cols-1 md:grid-cols-[150px_1fr] gap-2 md:gap-4">
            <div className="md:pt-3">
              <p className="text-sm font-black text-[var(--color-text-primary)] tabular-nums">{dataCurta(quando)}</p>
              <p className="text-[11px] text-[var(--color-text-faint)] capitalize">{diaDaSemana(quando)} · Dia {lista[0].diaDoPlano}</p>
            </div>
            <div className="space-y-2 min-w-0">
              {lista.map((p) => (
                <Card key={p.id} className={cn("p-4", p.atrasado && "border-rose-500/40")}>
                  <div className="flex items-start gap-3">
                    <button type="button" disabled={p.automatico} aria-pressed={p.concluido} aria-label={p.concluido ? `Reabrir ${p.titulo}` : `Concluir ${p.titulo}`}
                      title={p.automatico ? "Concluído pelas respostas do formulário" : undefined}
                      onClick={() => ajustar(p.id, { concluido: !p.concluido })}
                      className={cn("mt-0.5 w-6 h-6 rounded-full border flex items-center justify-center shrink-0 cursor-pointer disabled:cursor-default",
                        p.concluido ? "bg-emerald-500 border-emerald-500 !text-white" : "border-[var(--color-border-default)] bg-[var(--color-surface-sunken)] text-transparent hover:text-[var(--color-text-faint)]")}>
                      <Check className="w-3.5 h-3.5" />
                    </button>
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <h4 className={cn("text-xs font-bold break-words", p.concluido ? "text-[var(--color-text-muted)] line-through" : "text-[var(--color-text-primary)]")}>{p.titulo}</h4>
                        <span className={cn("px-2 py-0.5 rounded-full text-[10px] font-black", COR_AREA[p.area])}>{p.area}</span>
                        {p.atrasado && <span className="px-2 py-0.5 rounded-full text-[10px] font-black bg-rose-500/10 text-rose-600">Atrasado</span>}
                        {p.tarefaId && <span className="text-[10px] font-semibold text-[var(--color-text-faint)]">tarefa criada</span>}
                      </div>
                      <p className="text-[11px] text-[var(--color-text-muted)] mt-1 break-words">{p.descricao}</p>
                      <div className="grid grid-cols-1 sm:grid-cols-[170px_minmax(0,240px)] gap-2 mt-3">
                        <input type="date" aria-label={`Data de ${p.titulo}`} value={p.data} className={campoCls}
                          onChange={(e) => ajustar(p.id, { data: e.target.value || undefined })} />
                        <select aria-label={`Responsável por ${p.titulo}`} value={p.responsavel} className={cn(campoCls, "cursor-pointer")}
                          onChange={(e) => ajustar(p.id, { responsavel: e.target.value })}>
                          <option value="">Sem responsável</option>
                          {equipe.map((m) => <option key={m.id} value={m.id}>{m.nome}</option>)}
                        </select>
                      </div>
                    </div>
                  </div>
                </Card>
              ))}
            </div>
          </li>
        ))}
      </ol>
    </div>
  );
}

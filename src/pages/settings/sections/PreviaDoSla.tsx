import { useState } from "react";
import { Agente, type EstadoAgente } from "../../../components/ui/Agente";
import { SeloDoSla } from "../../../components/ui/SeloDoSla";
import { duracaoCurta, situacaoDoSla, type FaseDoSla, type RegraDeSla } from "../../../lib/slaPrimeiroContato";

const FASE: Record<Exclude<FaseDoSla, "atendido">, { estado: EstadoAgente; cor: string; titulo: string; texto: string }> = {
  prazo: { estado: "parceiro", cor: "var(--color-success)", titulo: "No prazo", texto: "O cartão do funil não mostra nada de SLA. Ainda dá tempo." },
  perto: { estado: "alerta", cor: "var(--color-warning)", titulo: "Perto de vencer", texto: "O cartão ganha a etiqueta amarela com o relógio e o tempo que falta." },
  estourado: { estado: "repescagem", cor: "var(--color-danger)", titulo: "Estourou", texto: "A etiqueta fica vermelha, o sino toca e o responsável recebe a notificação." },
};

/** Prévia interativa: arraste o tempo e veja como o agente e o cartão reagem com a regra que está na tela. */
export function PreviaDoSla({ regra }: { regra: RegraDeSla }) {
  const limite = Math.max(1, regra.limitHours) * 60;
  const total = Math.round(limite * 1.5);
  // posição em partes do total, para continuar fazendo sentido quando o prazo muda
  const [parte, setParte] = useState(0.2);
  const passados = Math.round(parte * total);
  const situacao = situacaoDoSla({
    regras: [{ ...regra, limitHours: limite / 60, active: true }], prioridade: regra.priority, status: "Novo",
    criadoEm: 0, teveContato: false, agora: passados * 60000,
  }) ?? { fase: "estourado" as const, minutos: passados - limite }; // prazos de semanas passam do limite de histórico
  const fase = situacao.fase === "atendido" ? "prazo" : situacao.fase;
  const f = FASE[fase];
  const irPara = (minutos: number) => setParte(Math.min(1, Math.max(0, minutos / total)));
  const atalhos = [
    ["No prazo", limite * 0.2],
    ["Perto", Math.max(0, limite - Math.min(limite, regra.alertBeforeMinutes) / 2)],
    ["Estourou", limite * 1.25],
  ] as const;

  return (
    <div className="p-4 rounded-xl bg-[var(--color-surface-sunken)] border border-[var(--color-border-subtle)] space-y-3">
      <div className="flex items-center gap-4">
        <Agente key={fase} estado={f.estado} cor={f.cor} size={84} fundo="auto" rotulo={`Assessor Secreto: ${f.titulo}`} interativo entrada seguirCursor />
        <div className="min-w-0 space-y-1.5">
          <p className="text-sm font-black text-[var(--color-text-primary)]">{f.titulo}</p>
          <SeloDoSla situacao={situacao} />
          <p className="text-[11px] text-[var(--color-text-muted)] leading-snug">{regra.active ? f.texto : "Esta prioridade está desligada: nada é cobrado até você ativar a meta."}</p>
        </div>
      </div>

      <label className="block space-y-1">
        <span className="flex justify-between text-[10px] font-bold text-[var(--color-text-muted)]">
          <span>Lead chegou há {duracaoCurta(passados)}</span>
          <span>Prazo: {regra.limitHours} h</span>
        </span>
        <input type="range" min={0} max={1000} value={Math.round(parte * 1000)} onChange={(e) => setParte(Number(e.target.value) / 1000)}
          className="w-full cursor-pointer" style={{ accentColor: f.cor }} aria-label="Tempo desde que o lead chegou" />
      </label>

      <div className="flex flex-wrap gap-1.5">
        {atalhos.map(([nome, minutos]) => (
          <button key={nome} type="button" onClick={() => irPara(minutos)}
            className="px-3 py-1.5 rounded-lg text-[11px] font-bold cursor-pointer border border-[var(--color-border-default)] bg-[var(--color-surface-elevated)] text-[var(--color-text-primary)] hover:border-[var(--color-primary-blue)]">
            {nome}
          </button>
        ))}
      </div>
      <p className="text-[10px] text-[var(--color-text-faint)]">Toque no agente para ver a reação de cada momento.</p>
    </div>
  );
}

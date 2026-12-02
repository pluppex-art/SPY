import { useState, type ReactNode } from "react";
import { ChevronDown, ChevronRight, Trash2 } from "lucide-react";
import { Card } from "../card";
import { agruparNotasPorDia } from "../../../lib/resumoAtendimento";

interface NotaAgente {
  id: string;
  text: string;
  createdAt: string;
}

interface Props {
  notas: NotaAgente[];
  aoRemover: (id: string) => void;
  /** aplica o negrito das notas da IA */
  formatar: (texto: string) => ReactNode;
}

const horario = (iso: string) => {
  const d = new Date(iso);
  return isNaN(d.getTime()) ? "" : d.toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" });
};

/** Notas do Assessor Secreto recolhidas por dia: o cabeçalho mostra a prévia e abre as notas daquele dia. */
export function NotasDoAgente({ notas, aoRemover, formatar }: Props) {
  const [abertos, setAbertos] = useState<Record<string, boolean>>({});
  if (!notas.length) return null;
  const dias = agruparNotasPorDia(notas);

  return (
    <div className="space-y-2">
      <p className="text-[10px] font-black uppercase tracking-wider text-[var(--color-text-muted)]">
        Notas do Assessor Secreto ({notas.length})
      </p>
      {dias.map((d) => {
        const aberto = !!abertos[d.chave];
        const Seta = aberto ? ChevronDown : ChevronRight;
        return (
          <Card key={d.chave} className="bg-[var(--color-surface-elevated)] border border-[var(--color-border-default)] overflow-hidden">
            <button
              type="button"
              aria-expanded={aberto}
              onClick={() => setAbertos((a) => ({ ...a, [d.chave]: !a[d.chave] }))}
              className="w-full flex items-start gap-2 p-3 text-left cursor-pointer hover:bg-[var(--color-surface-sunken)] transition-colors"
            >
              <Seta className="w-4 h-4 mt-0.5 shrink-0 text-[var(--color-primary-blue)]" />
              <span className="min-w-0 flex-1">
                <span className="flex items-center justify-between gap-2">
                  <span className="text-[10px] font-bold uppercase tracking-wider text-[var(--color-primary-blue)]">{d.rotulo}</span>
                  <span className="text-[10px] text-[var(--color-text-faint)] shrink-0">{d.notas.length === 1 ? "1 nota" : `${d.notas.length} notas`}</span>
                </span>
                {!aberto && d.previa && <span className="block text-xs text-[var(--color-text-muted)] leading-relaxed line-clamp-2 mt-0.5">{d.previa}</span>}
              </span>
            </button>

            {aberto && (
              <ul className="border-t border-[var(--color-border-subtle)] divide-y divide-[var(--color-border-subtle)]">
                {d.notas.map((n) => (
                  <li key={n.id} className="p-3 space-y-1.5">
                    <div className="flex items-center justify-between">
                      <span className="text-[10px] font-bold text-[var(--color-text-faint)]">{horario(n.createdAt)}</span>
                      <button
                        type="button"
                        onClick={() => aoRemover(n.id)}
                        title="Remover Nota"
                        className="p-1 bg-[var(--color-surface-sunken)] border border-[var(--color-border-subtle)] hover:bg-danger/10 rounded text-[var(--color-text-faint)] hover:text-danger transition-all cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                    <p className="text-xs text-[var(--color-text-primary)] leading-relaxed whitespace-pre-wrap break-words">{formatar(n.text)}</p>
                  </li>
                ))}
              </ul>
            )}
          </Card>
        );
      })}
    </div>
  );
}

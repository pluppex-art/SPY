import { useState } from "react";
import { CheckCircle2, ChevronDown, Clock, Wrench } from "lucide-react";
import type { Integracao } from "../../lib/centralDeIntegracoes";

/** Passo a passo de uma integração: o que ter em mãos, cada passo (dá para ir marcando) e as dúvidas comuns. */
export function PassoAPasso({ item, dadosDaMarcacao }: { item: Integracao; dadosDaMarcacao?: string }) {
  const chave = `spy_integ_passos_${item.id}${dadosDaMarcacao ?? ""}`;
  const [feitos, setFeitos] = useState<number[]>(() => {
    try { const v = JSON.parse(localStorage.getItem(chave) || "[]"); return Array.isArray(v) ? v : []; } catch { return []; }
  });
  const [aberta, setAberta] = useState<number | null>(null);

  const marcar = (i: number) => {
    const novo = feitos.includes(i) ? feitos.filter((x) => x !== i) : [...feitos, i];
    setFeitos(novo);
    try { localStorage.setItem(chave, JSON.stringify(novo)); } catch { /* sem armazenamento: a marcação vale só nesta tela */ }
  };

  return (
    <div className="space-y-4 text-sm">
      <div className="flex flex-wrap gap-2 text-xs">
        <span className="inline-flex items-center gap-1 rounded-full bg-[var(--color-surface-sunken)] border border-[var(--color-border-default)] px-2.5 py-1"><Clock size={12} aria-hidden="true" /> Cerca de {item.tempo}</span>
        {item.precisaDeTI && <span className="inline-flex items-center gap-1 rounded-full bg-warning/10 text-warning border border-warning/25 px-2.5 py-1"><Wrench size={12} aria-hidden="true" /> Pode precisar de quem cuida da TI</span>}
      </div>

      <div>
        <p className="text-[11px] font-black uppercase tracking-wide text-[var(--color-text-muted)] mb-1.5">Antes de começar, tenha em mãos</p>
        <ul className="list-disc pl-5 space-y-0.5 text-[var(--color-text-secondary)]">{item.antes.map((a) => <li key={a}>{a}</li>)}</ul>
      </div>

      <div>
        <div className="flex items-center justify-between mb-1.5">
          <p className="text-[11px] font-black uppercase tracking-wide text-[var(--color-text-muted)]">Passo a passo</p>
          <span className="text-[11px] text-[var(--color-text-muted)]">{feitos.length} de {item.passos.length} feitos</span>
        </div>
        <ol className="space-y-1.5">
          {item.passos.map((p, i) => {
            const feito = feitos.includes(i);
            return (
              <li key={p}>
                <button type="button" onClick={() => marcar(i)} aria-pressed={feito}
                  className={`w-full flex items-start gap-3 text-left rounded-xl border px-3 py-2.5 transition-colors ${feito ? "border-success/30 bg-success/5" : "border-[var(--color-border-default)] hover:bg-[var(--color-surface-sunken)]"}`}>
                  <span className={`mt-0.5 shrink-0 flex h-5 w-5 items-center justify-center rounded-full text-[11px] font-black ${feito ? "bg-success text-white" : "bg-[var(--color-surface-sunken)] border border-[var(--color-border-default)]"}`}>
                    {feito ? <CheckCircle2 size={14} aria-hidden="true" /> : i + 1}
                  </span>
                  <span className={feito ? "line-through text-[var(--color-text-muted)]" : ""}>{p}</span>
                </button>
              </li>
            );
          })}
        </ol>
        <p className="mt-2 text-xs text-success flex items-start gap-1.5"><CheckCircle2 size={14} className="mt-0.5 shrink-0" aria-hidden="true" /> <span><strong>Como saber que deu certo:</strong> {item.deuCerto}</span></p>
      </div>

      {item.duvidas.length > 0 && (
        <div>
          <p className="text-[11px] font-black uppercase tracking-wide text-[var(--color-text-muted)] mb-1.5">Dúvidas comuns</p>
          <div className="space-y-1.5">
            {item.duvidas.map(([q, r], i) => (
              <div key={q} className="rounded-xl border border-[var(--color-border-default)]">
                <button type="button" aria-expanded={aberta === i} onClick={() => setAberta(aberta === i ? null : i)} className="w-full flex items-center justify-between gap-2 px-3 py-2.5 text-left font-semibold">
                  {q}<ChevronDown size={16} className={`shrink-0 transition-transform ${aberta === i ? "rotate-180" : ""}`} aria-hidden="true" />
                </button>
                {aberta === i && <p className="px-3 pb-3 text-[var(--color-text-secondary)]">{r}</p>}
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

/** Peças para listas que podem ter milhares de itens nos quadros do painel: busca e páginas curtas. */
import { useEffect, useState, type ReactNode } from "react";
import { ChevronLeft, ChevronRight, Search } from "lucide-react";

export const normal = (t: string) => t.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();

export function Busca({ value, onChange, placeholder }: { value: string; onChange: (v: string) => void; placeholder: string }) {
  return (
    <label className="relative block w-full sm:w-64">
      <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-[var(--color-text-faint)]" aria-hidden="true" />
      <input type="search" value={value} onChange={(e) => onChange(e.target.value)} placeholder={placeholder} aria-label={placeholder}
        className="w-full h-9 pl-8 pr-3 rounded-lg text-xs bg-[var(--color-surface)] border border-[var(--color-border-default)] text-[var(--color-text-primary)] outline-none focus:border-[var(--color-primary-blue)]" />
    </label>
  );
}

/** Mostra `tamanho` itens por vez. `chave` volta para a primeira página quando muda (busca, filtro). */
export function Paginas<T>({ itens, tamanho = 10, chave = "", children }: { itens: T[]; tamanho?: number; chave?: string; children: (pagina: T[], inicio: number) => ReactNode }) {
  const [pagina, setPagina] = useState(0);
  useEffect(() => { setPagina(0); }, [chave]);
  const total = Math.max(1, Math.ceil(itens.length / tamanho));
  const atual = Math.min(pagina, total - 1);
  const inicio = atual * tamanho;
  const botao = "w-8 h-8 inline-flex items-center justify-center rounded-lg border border-[var(--color-border-default)] bg-transparent text-[var(--color-text-primary)] cursor-pointer disabled:opacity-40 disabled:cursor-default";
  return (
    <>
      {children(itens.slice(inicio, inicio + tamanho), inicio)}
      {itens.length > tamanho && (
        <nav aria-label="Páginas" className="flex items-center justify-between gap-2 mt-3 px-1 text-[11px] text-[var(--color-text-muted)]">
          <span className="tabular-nums">{(inicio + 1).toLocaleString("pt-BR")}–{Math.min(itens.length, inicio + tamanho).toLocaleString("pt-BR")} de {itens.length.toLocaleString("pt-BR")}</span>
          <span className="flex items-center gap-1.5">
            <button type="button" className={botao} disabled={atual === 0} onClick={() => setPagina(atual - 1)} aria-label="Página anterior"><ChevronLeft className="w-3.5 h-3.5" /></button>
            <span className="tabular-nums">{atual + 1} / {total.toLocaleString("pt-BR")}</span>
            <button type="button" className={botao} disabled={atual >= total - 1} onClick={() => setPagina(atual + 1)} aria-label="Próxima página"><ChevronRight className="w-3.5 h-3.5" /></button>
          </span>
        </nav>
      )}
    </>
  );
}

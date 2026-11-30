import { Agente } from "./Agente";

/** Espera de tela: o agente captando. Só aparece se demorar um instante, para não piscar em carregamento rápido. */
export function TelaCarregando({ cheia }: { cheia?: boolean }) {
  return (
    <div role="status" aria-live="polite" className={`tela-carregando ${cheia ? "min-h-dvh bg-[var(--color-surface)]" : "py-24"} flex flex-col items-center justify-center gap-3`}>
      <Agente estado="capturando" size={96} fundo="auto" rotulo="" />
      <span className="text-sm text-[var(--color-text-faint)]">Carregando…</span>
    </div>
  );
}

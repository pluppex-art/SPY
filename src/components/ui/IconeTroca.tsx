import type { ReactNode } from "react";

/**
 * Dois ícones no mesmo lugar: ao trocar (ex.: Copiar → Copiado) um some desfocando e o outro aparece, em vez de
 * piscar seco. Dura 0,2 s (abaixo do limite de 0,4 s de resposta) e para quando a pessoa pede menos movimento.
 * O ícone que não está à mostra fica escondido do leitor de tela.
 */
export function IconeTroca({ antes, depois, trocado }: { antes: ReactNode; depois: ReactNode; trocado: boolean }) {
  const base = "col-start-1 row-start-1 transition-[opacity,filter,scale] duration-200 ease-out motion-reduce:transition-none";
  const some = "opacity-0 blur-[3px] scale-50";
  const aparece = "opacity-100 blur-0 scale-100";
  return (
    <span className="inline-grid place-items-center shrink-0">
      <span className={`${base} ${trocado ? some : aparece}`} aria-hidden={trocado || undefined}>{antes}</span>
      <span className={`${base} ${trocado ? aparece : some}`} aria-hidden={!trocado || undefined}>{depois}</span>
    </span>
  );
}

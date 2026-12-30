import { useEffect, useId, type RefObject } from "react";
import { abrirJanela, ehJanelaDeCima, fecharJanela } from "./pilhaDeJanelas";

// Rolagem do fundo antes da primeira janela abrir (restaurada quando a última fecha).
let rolagemAntes = "";

const FOCAVEIS = 'a[href],button:not([disabled]),input:not([disabled]):not([type="hidden"]),select:not([disabled]),textarea:not([disabled]),[tabindex]:not([tabindex="-1"])';

/**
 * Comportamento de teclado e fundo de uma janela: foco entra ao abrir, Tab fica dentro,
 * foco volta a quem abriu, Esc fecha só a janela de cima e a rolagem do fundo trava.
 * Usado pelo Modal e pelas janelas grandes que têm layout próprio (ex.: NovaPropostaWizard).
 * Devolve o identificador da janela (útil para aria-labelledby).
 */
export function useJanelaAcessivel(isOpen: boolean, onClose: () => void, dialogRef: RefObject<HTMLElement | null>): string {
  const idJanela = useId();

  useEffect(() => {
    if (!isOpen) return;
    const anterior = document.activeElement as HTMLElement | null;
    const t = window.setTimeout(() => {
      const el = dialogRef.current;
      if (el && !el.contains(document.activeElement)) (el.querySelector<HTMLElement>(FOCAVEIS) ?? el).focus({ preventScroll: true });
    }, 0);
    const prender = (e: KeyboardEvent) => {
      const el = dialogRef.current;
      if (e.key !== "Tab" || !el || !el.contains(document.activeElement)) return;
      const itens = Array.from(el.querySelectorAll<HTMLElement>(FOCAVEIS)).filter((n) => n.offsetParent !== null);
      if (!itens.length) return;
      const primeiro = itens[0], ultimo = itens[itens.length - 1];
      if (e.shiftKey && document.activeElement === primeiro) { e.preventDefault(); ultimo.focus(); }
      else if (!e.shiftKey && document.activeElement === ultimo) { e.preventDefault(); primeiro.focus(); }
    };
    document.addEventListener("keydown", prender);
    return () => {
      window.clearTimeout(t);
      document.removeEventListener("keydown", prender);
      if (anterior && document.contains(anterior)) anterior.focus({ preventScroll: true });
    };
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape" && ehJanelaDeCima(idJanela)) onClose();
    };
    if (abrirJanela(idJanela)) rolagemAntes = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    document.body.classList.add("axis-modal-open");
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      try {
        if (fecharJanela(idJanela)) {
          document.body.style.overflow = rolagemAntes;
          document.body.classList.remove("axis-modal-open");
        }
      } finally {
        document.removeEventListener("keydown", handleKeyDown);
      }
    };
  }, [isOpen]);

  return idJanela;
}

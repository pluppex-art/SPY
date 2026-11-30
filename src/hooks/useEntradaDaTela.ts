import * as React from "react";

// partes do endereço que são identificador (um lead, uma conversa): trocar só isso não é trocar de tela
const IDENTIFICADOR = /^(\d+|[0-9a-f]{8}-[0-9a-f-]{27,})$/i;
export const telaDoCaminho = (caminho: string) => caminho.split("/").filter((p) => p && !IDENTIFICADOR.test(p)).join("/");

/**
 * Faz o conteúdo surgir quando a tela muda, sem remontar nada (os dados e o estado da página ficam como estão).
 * Usa a animação do navegador sem "preencher": ao terminar não sobra transform no elemento.
 */
export function useEntradaDaTela<T extends HTMLElement>(caminho: string) {
  const ref = React.useRef<T>(null);
  const tela = telaDoCaminho(caminho);
  React.useLayoutEffect(() => {
    const el = ref.current;
    if (!el?.animate || window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) return;
    const animacao = el.animate([{ opacity: 0, transform: "translateY(8px)" }, { opacity: 1, transform: "none" }], { duration: 260, easing: "cubic-bezier(.2,.8,.2,1)" });
    return () => animacao.cancel();
  }, [tela]);
  return ref;
}

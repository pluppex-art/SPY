import * as React from "react";
import { escreverNumero, lerNumero } from "../../lib/numeroVivo";

const DURACAO = 700;

/** Indicador que conta até o valor quando aparece e quando muda. No fim mostra exatamente o texto recebido. */
export function NumeroVivo({ valor }: { valor: string | number }) {
  const [parcial, setParcial] = React.useState<string | null>(null);
  const anterior = React.useRef(0);

  React.useLayoutEffect(() => {
    const lido = lerNumero(valor);
    const de = anterior.current;
    // `anterior` acompanha o que está na tela: se o dado mudar no meio, a contagem segue dali, sem voltar a zero
    const terminar = () => { anterior.current = lido?.valor ?? 0; setParcial(null); };
    if (!lido || de === lido.valor || document.hidden || window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) { terminar(); return; }
    let quadro = 0;
    const inicio = performance.now();
    const passo = (agora: number) => {
      const p = Math.min(1, Math.max(0, (agora - inicio) / DURACAO));
      if (p >= 1) { terminar(); return; }
      anterior.current = de + (lido.valor - de) * (1 - Math.pow(1 - p, 3));
      setParcial(escreverNumero(lido, anterior.current));
      quadro = requestAnimationFrame(passo);
    };
    setParcial(escreverNumero(lido, de));
    quadro = requestAnimationFrame(passo);
    // se o navegador pausar os quadros (aba escondida), o valor certo aparece mesmo assim
    const garantia = setTimeout(() => { cancelAnimationFrame(quadro); terminar(); }, DURACAO + 200);
    return () => { cancelAnimationFrame(quadro); clearTimeout(garantia); };
  }, [valor]);

  return <>{parcial ?? valor}</>;
}

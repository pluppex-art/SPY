import { useSyncExternalStore } from "react";

// Um relógio só para a tela inteira: quem mostra "há 7 min" redesenha a cada minuto.
const ouvintes = new Set<() => void>();
let relogio: ReturnType<typeof setInterval> | null = null;
const agoraEmMinutos = () => Math.floor(Date.now() / 60_000);

function assinar(avisar: () => void) {
  ouvintes.add(avisar);
  relogio ??= setInterval(() => ouvintes.forEach((f) => f()), 30_000);
  return () => {
    ouvintes.delete(avisar);
    if (!ouvintes.size && relogio) { clearInterval(relogio); relogio = null; }
  };
}

export const useMinuto = () => useSyncExternalStore(assinar, agoraEmMinutos, agoraEmMinutos);

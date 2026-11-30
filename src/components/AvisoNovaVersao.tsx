import { useEffect, useState } from "react";
import { AvisoCard } from "./ui/AvisoCard";
import { haVersaoNova } from "../lib/versaoNova";

// Depois de uma publicação, a aba aberta continua com o código antigo (SPA: navegar não busca JS novo).
// Compara o id embutido no bundle (__BUILD_ID__, ver vite.config.ts) com /build-id.txt, servido sem cache.
const INTERVALO_MS = 60_000;
const ADIAR_MS = 10 * 60_000;

/**
 * Aviso fixo de "nova atualização" com o botão Atualizar. É um componente próprio (e não um toast) para não se perder
 * quando a tela de notificações ainda não existe ou é remontada, nem sumir atrás de outras notificações.
 */
export function AvisoNovaVersao() {
  const [disponivel, setDisponivel] = useState(false);
  const [adiadoAte, setAdiadoAte] = useState(0);
  const [atualizando, setAtualizando] = useState(false);
  const [, setAgora] = useState(0);

  useEffect(() => {
    const verificar = async () => {
      setAgora(Date.now()); // faz o aviso adiado voltar quando o prazo vence
      if (document.visibilityState !== "visible") return;
      try {
        const res = await fetch(`/build-id.txt?t=${Date.now()}`, { cache: "no-store" });
        if (res.ok && haVersaoNova(await res.text(), __BUILD_ID__)) setDisponivel(true);
      } catch {
        // Sem rede: tenta de novo no próximo intervalo.
      }
    };
    void verificar();
    const intervalo = setInterval(verificar, INTERVALO_MS);
    document.addEventListener("visibilitychange", verificar);
    window.addEventListener("focus", verificar);
    return () => {
      clearInterval(intervalo);
      document.removeEventListener("visibilitychange", verificar);
      window.removeEventListener("focus", verificar);
    };
  }, []);

  if (!disponivel || Date.now() < adiadoAte) return null;

  return (
    <div role="status" className="fixed left-1/2 -translate-x-1/2 bottom-[calc(5.5rem+env(safe-area-inset-bottom))] lg:bottom-6 z-[2147483000] w-[calc(100%-1.5rem)] max-w-[400px]">
      <AvisoCard
        estado="piscadinha"
        titulo="Nova atualização disponível"
        descricao="Salve o que estiver preenchendo e atualize."
        rotuloAcao={atualizando ? "Atualizando…" : "Atualizar"}
        onAbrir={() => { if (!atualizando) { setAtualizando(true); window.location.reload(); } }}
        onFechar={() => setAdiadoAte(Date.now() + ADIAR_MS)}
      />
    </div>
  );
}

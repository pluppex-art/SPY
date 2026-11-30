import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { toast } from "sonner";
import { AvisoCard } from "./ui/AvisoCard";
import { requestNotificationPermission } from "../lib/notifications";
import { ensurePushSubscription, isWebPushSupported } from "../lib/push";
import { apiFetch } from "../lib/apiClient";
import { showNotificationPopup } from "../lib/popups";
import { avisoDoEndereco } from "../lib/avisoDoCelular";

const ADIADO = "spy:avisos-celular-adiado";
const DIAS_ADIADO = 2;

function adiadoHaPouco(): boolean {
  try { return Date.now() - Number(localStorage.getItem(ADIADO) || 0) < DIAS_ADIADO * 86400000; } catch { return false; }
}

const noCelular = () => window.matchMedia("(max-width: 767px), (display-mode: standalone)").matches || (navigator as any).standalone === true;

/**
 * Avisos no celular: (1) convite para ligar a notificação do aparelho, que no iPhone só funciona a partir de um toque;
 * (2) quem toca na notificação cai no app e vê o mesmo aviso no pop-up animado.
 */
export function AvisosDoCelular() {
  const navigate = useNavigate();
  const [convidar, setConvidar] = useState(false);
  const [ativando, setAtivando] = useState(false);

  useEffect(() => {
    if (isWebPushSupported() && Notification.permission === "default" && noCelular() && !adiadoHaPouco()) setConvidar(true);
  }, []);

  useEffect(() => {
    const mostrar = (a: { titulo: string; descricao?: string; url?: string }) =>
      showNotificationPopup({ title: a.titulo, description: a.descricao, link_url: a.url });
    // app aberto pela notificação (estava fechado): o aviso vem no endereço
    const doEndereco = avisoDoEndereco(window.location.href);
    if (doEndereco) {
      window.history.replaceState(window.history.state, "", doEndereco.endereco);
      setTimeout(() => mostrar(doEndereco.aviso), 600);
    }
    // app já aberto: o service worker manda o aviso por mensagem
    const ouvir = (e: MessageEvent) => {
      if (e.data?.tipo !== "spy-abrir" || typeof e.data.titulo !== "string") return;
      const url = typeof e.data.url === "string" && e.data.url.startsWith("/app") ? e.data.url : undefined;
      if (url) navigate(url);
      mostrar({ titulo: e.data.titulo, descricao: e.data.descricao, url });
    };
    navigator.serviceWorker?.addEventListener("message", ouvir);
    return () => navigator.serviceWorker?.removeEventListener("message", ouvir);
  }, [navigate]);

  if (!convidar) return null;

  const depois = () => {
    setConvidar(false);
    try { localStorage.setItem(ADIADO, String(Date.now())); } catch { /* sem storage: volta na próxima visita */ }
  };

  const ativar = async () => {
    if (ativando) return;
    setAtivando(true);
    // o pedido de permissão tem de ser a primeira coisa depois do toque (exigência do iPhone)
    const permissao = await requestNotificationPermission();
    if (permissao !== "granted") {
      setAtivando(false);
      depois();
      toast.warning("Os avisos ficaram bloqueados.", { description: "Libere em Ajustes do celular › Notificações › S.P.Y." });
      return;
    }
    const inscricao = await ensurePushSubscription();
    setAtivando(false);
    setConvidar(false);
    if (inscricao !== "subscribed") {
      toast.error("Não consegui ligar os avisos neste aparelho.", { description: "Tente de novo em Configurações › Notificações." });
      return;
    }
    toast.success("Avisos ligados neste aparelho.", { description: "Mandei um teste: bloqueie a tela para ver chegar." });
    // dá tempo de bloquear a tela antes do teste
    setTimeout(() => { void apiFetch("/api/push/test", { method: "POST" }); }, 8000);
  };

  return (
    <div className="mx-4 mt-3 md:max-w-md">
      <AvisoCard
        className="aviso--embutido"
        estado="alerta"
        marca="S.P.Y. · avisos"
        titulo="Ligue os avisos neste aparelho"
        descricao="Sem isso, nada aparece com a tela desligada: cliente esperando, prazo estourado e venda."
        rotuloAcao={ativando ? "Ligando…" : "Ligar avisos"}
        onAbrir={() => { void ativar(); }}
        onFechar={depois}
      />
    </div>
  );
}

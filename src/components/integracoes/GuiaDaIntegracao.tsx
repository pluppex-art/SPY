import { useState } from "react";
import { Link, useLocation } from "react-router-dom";
import { ArrowLeft, BookOpen, ChevronDown } from "lucide-react";
import { Card } from "../ui/card";
import { Badge } from "../ui/badge";
import { useData } from "../../contexts/DataContext";
import { ROTULO_DA_SITUACAO, integracaoPorRota, situacaoDe, type Situacao } from "../../lib/centralDeIntegracoes";
import { PassoAPasso } from "./PassoAPasso";

export const COR_DA_SITUACAO: Record<Situacao, "success" | "info" | "warning" | "neutral"> = {
  ligada: "success", preenchida: "warning", aguardando: "info", desligada: "neutral", desconhecida: "neutral",
};

/** Faixa no topo de cada página de integração: para que serve, onde estou e o passo a passo, sem sair da tela. */
export function GuiaDaIntegracao() {
  const { pathname } = useLocation();
  const { appSettings, globalWebhooks } = useData();
  const item = integracaoPorRota(pathname);
  const [aberto, setAberto] = useState(() => {
    try { return localStorage.getItem("spy_integ_guia_fechado") === "0"; } catch { return false; }
  });
  if (!item || item.id === "apps" || item.id === "links") return null; // a Central é a página principal; "links" já se explica sozinha
  const situacao = situacaoDe(item.id, { appSettings, globalWebhooks });

  const alternar = () => {
    const novo = !aberto;
    setAberto(novo);
    try { localStorage.setItem("spy_integ_guia_fechado", novo ? "0" : "1"); } catch { /* guarda só nesta tela */ }
  };

  return (
    <Card className="mb-4 p-4 space-y-3">
      <div className="flex items-start justify-between gap-3 flex-wrap">
        <div className="min-w-0 space-y-1">
          <Link to="/app/configuracoes/integracoes/apps" className="inline-flex items-center gap-1 text-xs font-semibold text-[var(--color-primary-blue)] hover:underline"><ArrowLeft size={12} aria-hidden="true" /> Central de Integrações</Link>
          <h2 className="font-black text-base flex items-center gap-2 flex-wrap">{item.titulo}{situacao !== "desconhecida" && <Badge variant={COR_DA_SITUACAO[situacao]}>{ROTULO_DA_SITUACAO[situacao]}</Badge>}</h2>
          <p className="text-sm text-[var(--color-text-secondary)]">{item.paraQue}</p>
        </div>
        <button type="button" onClick={alternar} aria-expanded={aberto} className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--color-border-default)] px-3 py-1.5 text-xs font-bold hover:bg-[var(--color-surface-sunken)]">
          <BookOpen size={14} aria-hidden="true" /> {aberto ? "Esconder o passo a passo" : "Ver o passo a passo"} <ChevronDown size={14} className={aberto ? "rotate-180" : ""} aria-hidden="true" />
        </button>
      </div>
      {aberto && (
        <div className="space-y-3 border-t border-[var(--color-border-default)] pt-3">
          <p className="text-xs text-[var(--color-text-muted)]"><strong>Um exemplo:</strong> {item.exemplo}</p>
          <PassoAPasso item={item} />
        </div>
      )}
    </Card>
  );
}

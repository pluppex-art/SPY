import * as React from "react";
import { X } from "lucide-react";
import { Agente, type EstadoAgente } from "./Agente";
import { ACAO_DO_ESTADO, corDoEstado, type Temperatura } from "../../lib/estadoDoAviso";

export interface AvisoCardProps {
  estado: EstadoAgente;
  titulo: string;
  descricao?: string;
  meta?: string;
  destaque?: string;
  temperatura?: Temperatura | null;
  /** Cor da faixa; sem isso, a do estado. */
  cor?: string;
  /** Sem destino, o aviso mostra só "Entendi". */
  onAbrir?: () => void;
  onFechar: () => void;
}

/** Pop-up do S.P.Y.: o Agente Secreto no estado do aviso, o texto e uma ação principal. Só apresentação. */
export function AvisoCard({ estado, titulo, descricao, meta, destaque, temperatura, cor, onAbrir, onFechar }: AvisoCardProps) {
  const faixa = cor ?? corDoEstado(estado);
  const urgente = estado === "repescagem" || estado === "alerta" || estado === "levantou";
  return (
    <div className={`aviso${urgente ? " aviso--alerta" : ""}`} style={{ "--aviso-cor": faixa } as React.CSSProperties}>
      <button type="button" className="aviso__corpo" onClick={onAbrir} disabled={!onAbrir}
        aria-label={[titulo, descricao, meta, destaque, temperatura?.rotulo].filter(Boolean).join(". ")}>
        <Agente estado={estado} size={64} fundo="auto" rotulo="" entrada seguirCursor />
        <span className="aviso__textos">
          <span className="aviso__marca">S.P.Y. · agora</span>
          <span className="aviso__titulo">{titulo}</span>
          {descricao && <span className="aviso__texto">{descricao}</span>}
          {meta && <span className="aviso__meta">{meta}</span>}
          {destaque && <span className="aviso__destaque">{destaque}</span>}
          {temperatura && <span className="aviso__etiqueta" style={{ "--etiqueta-cor": temperatura.cor } as React.CSSProperties}>{temperatura.rotulo}</span>}
        </span>
      </button>
      <div className="aviso__botoes">
        {onAbrir && <button type="button" className="aviso__botao aviso__botao--principal" onClick={onAbrir}>{ACAO_DO_ESTADO[estado]}</button>}
        <button type="button" className="aviso__botao" onClick={onFechar}>{onAbrir ? "Depois" : "Entendi"}</button>
      </div>
      <button type="button" className="aviso__fechar" onClick={onFechar} aria-label="Fechar aviso"><X size={15} aria-hidden="true" /></button>
    </div>
  );
}

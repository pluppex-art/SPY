import * as React from "react";
import { X } from "lucide-react";
import { Agente, type EstadoAgente } from "./Agente";
import { ACAO_DO_ESTADO, corDoEstado, type Temperatura } from "../../lib/estadoDoAviso";

export interface AvisoCardProps {
  estado: EstadoAgente;
  titulo: React.ReactNode;
  descricao?: React.ReactNode;
  meta?: string;
  destaque?: string;
  temperatura?: Temperatura | null;
  /** Cor da faixa; sem isso, a do estado. */
  cor?: string;
  /** Linha pequena acima do título. */
  marca?: string;
  /** Ação principal. Sem ela, o aviso mostra só "Entendi". */
  onAbrir?: (evento: React.MouseEvent<HTMLButtonElement>) => void;
  rotuloAcao?: React.ReactNode;
  /** Segundo botão; sem ação própria, ele fecha o aviso. */
  rotuloSecundario?: React.ReactNode;
  onSecundario?: (evento: React.MouseEvent<HTMLButtonElement>) => void;
  /** Sem isso (carregando, por exemplo), não há o que fechar: somem o X e os botões. */
  onFechar?: () => void;
  className?: string;
  /** Em quantos milissegundos o aviso sai sozinho: desenha a linha do tempo no rodapé. */
  duracao?: number;
}

const texto = (v: React.ReactNode) => (typeof v === "string" ? v : "");

/** Pop-up do S.P.Y.: o Agente Secreto no estado do aviso, o texto e uma ação principal. Só apresentação. */
export function AvisoCard({ estado, titulo, descricao, meta, destaque, temperatura, cor, marca = "S.P.Y. · agora", onAbrir, rotuloAcao, rotuloSecundario, onSecundario, onFechar, className, duracao }: AvisoCardProps) {
  const faixa = cor ?? corDoEstado(estado);
  const urgente = estado === "repescagem" || estado === "alerta" || estado === "levantou";
  const longo = texto(titulo).length > 60;
  const textos = (
    <>
      <span className="aviso__marca">{marca}</span>
      <span className={`aviso__titulo${longo ? " aviso__titulo--longo" : ""}`}>{titulo}</span>
      {descricao && <span className="aviso__texto">{descricao}</span>}
      {meta && <span className="aviso__meta">{meta}</span>}
      {destaque && <span className="aviso__destaque">{destaque}</span>}
      {temperatura && <span className="aviso__etiqueta" style={{ "--etiqueta-cor": temperatura.cor } as React.CSSProperties}>{temperatura.rotulo}</span>}
    </>
  );
  return (
    <div className={`aviso${urgente ? " aviso--alerta" : ""}${className ? ` ${className}` : ""}`} style={{ "--aviso-cor": faixa } as React.CSSProperties}>
      <div className="aviso__corpo">
        {/* tocar no agente faz a reação daquele aviso; tocar no texto abre */}
        <Agente estado={estado} size={64} fundo="auto" rotulo="" entrada seguirCursor interativo />
        {onAbrir ? (
          <button type="button" className="aviso__textos aviso__textos--abre" onClick={onAbrir}
            aria-label={[texto(titulo), texto(descricao), meta, destaque, temperatura?.rotulo].filter(Boolean).join(". ") || undefined}>
            {textos}
          </button>
        ) : <span className="aviso__textos">{textos}</span>}
      </div>
      {(onFechar || onAbrir) && (
        <div className="aviso__botoes">
          {onAbrir && <button type="button" className="aviso__botao aviso__botao--principal" onClick={onAbrir}>{rotuloAcao ?? ACAO_DO_ESTADO[estado]}</button>}
          {(onSecundario || onFechar) && (
            <button type="button" className="aviso__botao" onClick={onSecundario ?? onFechar}>{rotuloSecundario ?? (onAbrir ? "Depois" : "Entendi")}</button>
          )}
        </div>
      )}
      {!!duracao && Number.isFinite(duracao) && <span className="aviso__tempo" style={{ animationDuration: `${duracao}ms` }} aria-hidden="true" />}
      {onFechar && <button type="button" className="aviso__fechar" onClick={onFechar} aria-label="Fechar aviso"><X size={15} aria-hidden="true" /></button>}
    </div>
  );
}

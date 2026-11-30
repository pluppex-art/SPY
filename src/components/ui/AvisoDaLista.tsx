import * as React from "react";
import { X } from "lucide-react";
import { Agente } from "./Agente";
import { acaoDoAviso } from "../../lib/linksDoAviso";
import { ACAO_DO_ESTADO, corDoEstado, estadoDoAviso } from "../../lib/estadoDoAviso";

interface Props {
  titulo: string;
  descricao?: string | null;
  tipo?: string | null;
  hora: string;
  naoLida: boolean;
  /** Quantos avisos iguais estão juntos neste cartão. */
  quantidade: number;
  temDestino: boolean;
  onAbrir: () => void;
  onExcluir: () => void;
  rotuloExcluir: string;
  mais?: { aberto: boolean; rotulo: string; alternar: () => void };
}

/** Uma notificação no sino: o mesmo cartão do pop-up, menor. O agente só se mexe com o mouse em cima (a lista é longa). */
export function AvisoDaLista({ titulo, descricao, tipo, hora, naoLida, quantidade, temDestino, onAbrir, onExcluir, rotuloExcluir, mais }: Props) {
  const [sobre, setSobre] = React.useState(false);
  const estado = estadoDoAviso(titulo, tipo);
  return (
    <article className={`aviso aviso--lista${naoLida ? "" : " aviso--lida"}`} style={{ "--aviso-cor": corDoEstado(estado) } as React.CSSProperties}
      onMouseEnter={() => setSobre(true)} onMouseLeave={() => setSobre(false)}>
      <button type="button" className="aviso__corpo" onClick={onAbrir}>
        <Agente estado={estado} size={42} fundo="auto" rotulo="" animado={sobre} />
        <span className="aviso__textos">
          <span className="aviso__marca">
            {naoLida && <span className="aviso__ponto" aria-label="Não lida" />}
            {hora}
            {quantidade > 1 && <span className="aviso__contagem">{quantidade}</span>}
          </span>
          <span className="aviso__titulo">{titulo}</span>
          {descricao && <span className="aviso__texto">{descricao}</span>}
        </span>
      </button>
      {(temDestino || mais) && (
        <div className="aviso__botoes" style={{ alignItems: "center", flexWrap: "wrap" }}>
          {temDestino && <button type="button" className="aviso__botao aviso__botao--principal" onClick={onAbrir}>{acaoDoAviso(titulo) ?? ACAO_DO_ESTADO[estado]}</button>}
          {mais && <button type="button" className="aviso__mais" aria-expanded={mais.aberto} onClick={mais.alternar}>{mais.rotulo}</button>}
        </div>
      )}
      <button type="button" className="aviso__fechar" onClick={onExcluir} title={rotuloExcluir} aria-label={rotuloExcluir}><X size={14} aria-hidden="true" /></button>
    </article>
  );
}

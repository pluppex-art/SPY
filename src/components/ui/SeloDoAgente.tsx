import { temperaturaDoLead } from "../../lib/estadoDoAviso";
import "./agente.css";

const SORRISO = <><path d="M66 134 Q78 118 90 134M110 134 Q122 118 134 134" fill="none" strokeWidth={9} strokeLinecap="round" className="selo-traco" /><path d="M85 142 Q100 160 115 142 Z" className="selo-cheio" /></>;
const ROSTO = {
  quente: SORRISO,
  ganho: SORRISO,
  morno: <><g className="selo-olhos"><path d="M64 120 L92 120 Q92 139 78 139 Q64 139 64 120ZM136 120 L108 120 Q108 139 122 139 Q136 139 136 120Z" className="selo-cheio" /></g><path d="M89 145 Q100 154 111 145" fill="none" strokeWidth={7} strokeLinecap="round" className="selo-traco" /></>,
  frio: <><g className="selo-olhos"><path d="M70 120 L94 120 Q94 137 82 137 Q70 137 70 120ZM128 120 L104 120 Q104 137 116 137 Q128 137 128 120Z" className="selo-cheio" /></g><path d="M91 150 L109 150" fill="none" strokeWidth={7} strokeLinecap="round" className="selo-traco" /></>,
};

/**
 * O Agente Secreto bem pequeno, na cor da temperatura do lead (a mesma da barra do cartão). É um desenho leve, sem
 * estado nem degradê, porque o funil mostra centenas de cartões. Passe o mouse: cada temperatura reage do seu jeito.
 */
export function SeloDoAgente({ nota, status, size = 26 }: { nota: number; status?: string | null; size?: number }) {
  const t = temperaturaDoLead(nota, status) ?? temperaturaDoLead(0)!;
  return (
    <svg viewBox="10 -6 190 194" width={size} height={size} className={`selo-agente selo-agente--${t.nivel}`} style={{ color: t.cor }} role="img" aria-label={`Agente Secreto: lead ${t.rotulo.toLowerCase()}`}>
      <title>{t.rotulo}</title>
      <g className="selo-corpo">
        <path d="M100 32 A68 68 0 1 0 160 68" fill="none" stroke="currentColor" strokeWidth={15} strokeLinecap="round" />
        <g className="selo-seta" fill="currentColor" stroke="currentColor">
          <path d="M100 32 C126 32 146 26 166 16" fill="none" strokeWidth={15} strokeLinecap="round" />
          <path d="M193 1 L180 33 L159 -3 Z" strokeWidth={4} strokeLinejoin="round" />
        </g>
        <path fill="currentColor" d="M92 154h16v30H92zM16 92h30v16H16zM154 92h30v16h-30zM67 81 70 61Q71 55 76 55H88Q100 59 112 55H124Q129 55 130 61L133 81ZM66 88H134V92H144Q155 92 155 102 155 112 144 112H56Q45 112 45 102 45 92 56 92H66Z" />
        {ROSTO[t.nivel]}
      </g>
    </svg>
  );
}

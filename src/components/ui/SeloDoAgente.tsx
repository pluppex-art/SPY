import { temperaturaDoLead } from "../../lib/estadoDoAviso";
import "./agente.css";

// traços um pouco mais grossos que na logo, para o rosto aparecer em 26 px
const SORRISO = <><path d="M76 131Q86.5 117 97 131M103 131Q113.5 117 124 131" fill="none" strokeWidth={8} strokeLinecap="round" className="selo-traco" /><path d="M89 138Q100 154 111 138Z" className="selo-cheio" /></>;
const ROSTO = {
  quente: SORRISO,
  ganho: SORRISO,
  morno: <><g className="selo-olhos"><path d="M73 118H98V124C98 132 94 136 85.5 136C77 136 73 132 73 124ZM102 118H127V124C127 132 123 136 114.5 136C106 136 102 132 102 124Z" className="selo-cheio" /></g><path d="M91 143Q100 150 109 143" fill="none" strokeWidth={6.5} strokeLinecap="round" className="selo-traco" /></>,
  frio: <><g className="selo-olhos"><path d="M76 120H98C98 130 94 134 87 134C80 134 76 130 76 120ZM124 120H102C102 130 106 134 113 134C120 134 124 130 124 120Z" className="selo-cheio" /></g><path d="M92 145H108" fill="none" strokeWidth={6.5} strokeLinecap="round" className="selo-traco" /></>,
};

/**
 * O Agente Secreto bem pequeno, na cor da temperatura do lead (a mesma da barra do cartão). É um desenho leve, sem
 * estado nem degradê, porque o funil mostra centenas de cartões. Passe o mouse: cada temperatura reage do seu jeito.
 */
export function SeloDoAgente({ nota, status, size = 26 }: { nota: number; status?: string | null; size?: number }) {
  const t = temperaturaDoLead(nota, status) ?? temperaturaDoLead(0)!;
  return (
    <svg viewBox="12 12 176 176" width={size} height={size} className={`selo-agente selo-agente--${t.nivel}`} style={{ color: t.cor }} role="img" aria-label={`Agente Secreto: lead ${t.rotulo.toLowerCase()}`}>
      <title>{t.rotulo}</title>
      <g className="selo-corpo">
        <g className="selo-seta" fill="currentColor" stroke="currentColor">
          <path d="M157.71 63.97A68 68 0 1 1 100 32" fill="none" strokeWidth={14} strokeLinecap="round" />
          <path d="M119 27L91 54L82 15Z" strokeWidth={4} strokeLinejoin="round" />
        </g>
        <path fill="currentColor" d="M92 153h16v30H92zM17 92h30v16H17zM153 92h30v16h-30zM78 90 82 69Q83 65 87 65H94Q100 68 106 65H113Q117 65 118 69L122 90ZM77 93H123V96H139Q145 96 145 102.5 145 109 139 109H61Q55 109 55 102.5 55 96 61 96H77Z" />
        {ROSTO[t.nivel]}
      </g>
    </svg>
  );
}

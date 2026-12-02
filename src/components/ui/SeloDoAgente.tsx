import { temperaturaDoLead } from "../../lib/estadoDoAviso";
import "./agente.css";

// formas do Manual de Marca 6.0, nas coordenadas dele; traços um pouco mais grossos, para o rosto aparecer em 26 px
const MARCA = "translate(100 100) scale(.4857) translate(-200 -200)";
const OLHOS = "M137 219 A25 25 0 0 1 187 219 Z M213 219 A25 25 0 0 1 263 219 Z";
const SORRISO = <><path d="M139 220 Q162 186 185 220 M215 220 Q238 186 261 220" fill="none" strokeWidth={17} strokeLinecap="round" className="selo-traco" /><path d="M167 253 Q200 302 233 253 Z" className="selo-cheio" /></>;
const ROSTO = {
  quente: SORRISO,
  ganho: SORRISO,
  morno: <><g className="selo-olhos"><path d={OLHOS} className="selo-cheio" /></g><path d="M170 258 Q200 281 230 258" fill="none" strokeWidth={15} strokeLinecap="round" className="selo-traco" /></>,
  frio: <><g className="selo-olhos"><path d="M137 220 A25 16 0 0 1 187 220 Z M213 220 A25 16 0 0 1 263 220 Z" className="selo-cheio" /></g><path d="M180 265 H220" fill="none" strokeWidth={15} strokeLinecap="round" className="selo-traco" /></>,
};

/**
 * O Assessor Secreto bem pequeno, na cor da temperatura do lead (a mesma da barra do cartão). É um desenho leve, sem
 * estado nem degradê, porque o funil mostra centenas de cartões. Passe o mouse: cada temperatura reage do seu jeito.
 */
export function SeloDoAgente({ nota, status, size = 26 }: { nota: number; status?: string | null; size?: number }) {
  const t = temperaturaDoLead(nota, status) ?? temperaturaDoLead(0)!;
  return (
    <svg viewBox="12 12 176 176" width={size} height={size} className={`selo-agente selo-agente--${t.nivel}`} style={{ color: t.cor }} role="img" aria-label={`Assessor Secreto: lead ${t.rotulo.toLowerCase()}`}>
      <title>{t.rotulo}</title>
      <g className="selo-corpo">
        <g className="selo-mira">
          <g transform={MARCA} fill="currentColor">
            <circle cx="200" cy="200" r="140" fill="none" stroke="currentColor" strokeWidth={28} />
            <path d="M184 30h32v60h-32zM184 310h32v60h-32zM30 184h60v32H30zM310 184h60v32h-60z" />
          </g>
        </g>
        <g transform={MARCA}>
          <g transform="translate(200 138) scale(.78) translate(-200 -188)" fill="currentColor">
            <path d="M157 193 L163 153 Q164 145 173 145 H187 Q200 151 213 145 H227 Q236 145 237 153 L243 193 Z" />
            <path d="M155 200 H245 V208 H280 Q291 208 291 219 Q291 230 280 230 H120 Q109 230 109 219 Q109 208 120 208 H155 Z" />
          </g>
          {ROSTO[t.nivel]}
        </g>
      </g>
    </svg>
  );
}

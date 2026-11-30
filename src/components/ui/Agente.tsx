import * as React from "react";
import { BellRing, Clock, Flame, Hand, MessageCircle, Snowflake, X, type LucideIcon } from "lucide-react";
import "./agente.css";

export type EstadoAgente =
  | "parceiro" | "piscadinha" | "venda" | "pensando"   // as 4 expressões do manual da marca
  | "repescagem" | "alerta" | "frio" | "levantou"      // as mesmas expressões com um sinal animado por cima
  | "quente" | "capturando" | "dormindo" | "erro";

type Rosto = "parceiro" | "piscadinha" | "venda" | "pensando" | "dormindo";

interface Estado { rosto: Rosto; rotulo: string; selo?: LucideIcon; corSelo?: string; pulso?: string }

export const ESTADOS_DO_AGENTE: Record<EstadoAgente, Estado> = {
  parceiro: { rosto: "parceiro", rotulo: "Agente Secreto" },
  piscadinha: { rosto: "piscadinha", rotulo: "Dica do Agente Secreto" },
  venda: { rosto: "venda", rotulo: "Venda fechada" },
  pensando: { rosto: "pensando", rotulo: "Analisando" },
  repescagem: { rosto: "piscadinha", rotulo: "Hora de retomar", selo: BellRing, corSelo: "var(--color-warning, #F59E0B)", pulso: "var(--color-warning, #F59E0B)" },
  alerta: { rosto: "parceiro", rotulo: "Alerta", selo: Clock, corSelo: "var(--color-warning, #F59E0B)", pulso: "var(--color-warning, #F59E0B)" },
  frio: { rosto: "pensando", rotulo: "Lead frio", selo: Snowflake, corSelo: "var(--color-frio, #3B82F6)" },
  levantou: { rosto: "parceiro", rotulo: "Cliente levantou a mão", selo: Hand, corSelo: "var(--color-success, #10B981)", pulso: "var(--color-success, #10B981)" },
  quente: { rosto: "venda", rotulo: "Lead quente", selo: Flame, corSelo: "var(--color-quente, #F43F5E)", pulso: "var(--color-quente, #F43F5E)" },
  capturando: { rosto: "parceiro", rotulo: "Captando informações", selo: MessageCircle, corSelo: "var(--color-primary-blue, #7C3AED)" },
  dormindo: { rosto: "dormindo", rotulo: "Nada por aqui ainda" },
  erro: { rosto: "pensando", rotulo: "Algo deu errado", selo: X, corSelo: "var(--color-danger, #F43F5E)" },
};

/** Cara que ele faz ao ser tocado. O movimento de cada estado está em agente.css (.agente--toque-*): nenhum repete o outro. */
const AO_TOCAR: Record<EstadoAgente, Rosto> = {
  parceiro: "piscadinha",
  piscadinha: "venda",
  venda: "venda",          // dá um giro de comemoração
  pensando: "pensando",    // revira os olhos procurando
  repescagem: "venda",     // lança a seta e puxa o cliente de volta
  alerta: "pensando",      // o relógio dispara: o tempo está passando
  frio: "dormindo",        // encolhe de frio, de olhos apertados
  levantou: "venda",       // acena grande
  quente: "venda",         // salta com a chama alta
  capturando: "parceiro",  // varre tudo com o radar
  dormindo: "parceiro",    // leva um susto e acorda
  erro: "dormindo",        // nega com a cabeça, de olhos fechados
};

// Geometria dos vetores oficiais "mira com seta" (scripts/marca/fontes, extraídos do PDF da marca). Não redesenhar.
// O anel começa na abertura e termina em cima, na seta: ao se montar, a venda "volta" até ela.
const ANEL = "M157.71 63.97A68 68 0 1 1 100 32";
const PONTA = "M117.55 27.64L92.59 51.87L84.09 17.97Z";
const COPA = "M79.18 89.32L82.1 69.89C82.42 67.3 84.04 66.01 86.95 66.01L93.75 66.01C97.96 67.95 102.17 67.95 106.38 66.01L113.18 66.01C116.09 66.01 117.71 67.3 118.04 69.89L120.95 89.32Z";
const ABA = "M78.21 92.72H121.92V96.6H138.92C142.48 96.6 144.26 98.38 144.26 101.95C144.26 105.51 142.48 107.29 138.92 107.29H61.21C57.65 107.29 55.87 105.51 55.87 101.95C55.87 98.38 57.65 96.6 61.21 96.6H78.21Z";
const OLHO_E = "M75.3 119.43H97.64V123.8C97.64 130.28 93.92 133.51 86.47 133.51C79.02 133.51 75.3 130.28 75.3 123.8Z";
const OLHO_D = "M102.5 119.43H124.84V123.8C124.84 130.28 121.11 133.51 113.67 133.51C106.22 133.51 102.5 130.28 102.5 123.8Z";
const SORRISO = "M92.3 139.83C97.48 143.07 102.66 143.07 107.84 139.83";

function Face({ rosto, cor }: { rosto: Rosto; cor: string }) {
  const traco = { fill: "none", stroke: cor, strokeLinecap: "round" as const };
  const olho = { fill: cor, stroke: cor, strokeWidth: 1.5, strokeLinejoin: "round" as const };
  if (rosto === "dormindo") {
    return (
      <g className="ag-rosto">
        <path d="M77 125 Q86.5 131 96 125" {...traco} strokeWidth={5.5} />
        <path d="M104 125 Q113.5 131 123 125" {...traco} strokeWidth={5.5} />
        <path d="M95 141 L105 141" {...traco} strokeWidth={4.4} />
      </g>
    );
  }
  if (rosto === "venda") {
    return (
      <g className="ag-rosto">
        <path d="M77 130 Q86.5 116 96 130" {...traco} strokeWidth={5.5} />
        <path d="M104 130 Q113.5 116 123 130" {...traco} strokeWidth={5.5} />
        <path d="M90 137.5 Q100 150 110 137.5 Z" fill={cor} stroke={cor} strokeWidth={3.5} strokeLinejoin="round" />
      </g>
    );
  }
  if (rosto === "pensando") {
    return (
      <g className="ag-rosto">
        <g className="ag-olhos">
          <path d="M78 121 H96.5 C96.5 128 93.5 131.5 87.25 131.5 C81 131.5 78 128 78 121Z" {...olho} />
          <path d="M122 121 H103.5 C103.5 128 106.5 131.5 112.75 131.5 C119 131.5 122 128 122 121Z" {...olho} />
        </g>
        <path d="M94 141 L106 141" {...traco} strokeWidth={4.4} />
      </g>
    );
  }
  return (
    <g className="ag-rosto">
      {rosto === "piscadinha" ? (
        <>
          <path className="ag-fechado" d="M77 126 Q86.5 119.5 96 126" {...traco} strokeWidth={5.5} />
          <path className="ag-aberto" d={OLHO_E} {...olho} />
          <path d={OLHO_D} {...olho} />
        </>
      ) : (
        <g className="ag-olhos">
          <path d={OLHO_E} {...olho} />
          <path d={OLHO_D} {...olho} />
        </g>
      )}
      <path d={SORRISO} {...traco} strokeWidth={4.4} />
    </g>
  );
}

export interface AgenteProps {
  estado?: EstadoAgente;
  size?: number;
  /** Cor da mira e do chapéu. Sem isso, a da empresa; frio, quente e venda usam a cor da temperatura. */
  cor?: string;
  /** Fundo onde ele aparece: no escuro o rosto é branco; no claro, escuro; "auto" segue o texto do tema. */
  fundo?: "escuro" | "claro" | "auto";
  animado?: boolean;
  /** Passar o mouse anima; clicar faz ele reagir. Dormindo, acorda com o mouse em cima. */
  interativo?: boolean;
  /** Os olhos acompanham o ponteiro pela tela. */
  seguirCursor?: boolean;
  /** Para onde olhar, de -1 a 1 em cada eixo (tem prioridade sobre o ponteiro). */
  olhar?: { x: number; y: number } | null;
  /** Abaixa o chapéu sobre os olhos (campo de senha: ele não olha). */
  tampado?: boolean;
  /** Entra se montando: a mira se desenha, o chapéu cai e a seta sobe. */
  entrada?: boolean;
  className?: string;
  /** Texto para leitor de tela. Passe "" quando o desenho for só enfeite. */
  rotulo?: string;
}

const limitar = (v: number) => Math.max(-1, Math.min(1, v));
const MIRADA = { x: 7, y: 5 }; // quanto o rosto anda, em unidades do desenho
const mirada = (x: number, y: number) => `translate(${(limitar(x) * MIRADA.x).toFixed(1)}px, ${(limitar(y) * MIRADA.y).toFixed(1)}px)`;

/** O Agente Secreto: o personagem da marca, parceiro do vendedor. Cada estado tem um rosto e um movimento. */
export function Agente({ estado = "parceiro", size = 64, cor, fundo = "escuro", animado = true, interativo, seguirCursor, olhar, tampado, entrada, className, rotulo }: AgenteProps) {
  const [sobre, setSobre] = React.useState(false);
  const [reagindo, setReagindo] = React.useState(false);
  // A entrada roda uma vez só: depois a classe sai, para não repetir ao tampar os olhos nem travar o movimento do mouse.
  const [entrando, setEntrando] = React.useState(!!entrada);
  React.useEffect(() => {
    if (!entrando) return;
    const t = setTimeout(() => setEntrando(false), 1100);
    return () => clearTimeout(t);
  }, [entrando]);
  const svgRef = React.useRef<SVGSVGElement>(null);
  const olharRef = React.useRef<SVGGElement>(null);
  const atual: EstadoAgente = estado === "dormindo" && interativo && (sobre || reagindo) ? "parceiro" : estado;
  const e = ESTADOS_DO_AGENTE[atual];
  const rosto = reagindo ? AO_TOCAR[estado] : e.rosto;
  const id = `ag${React.useId().replace(/[^a-zA-Z0-9_-]/g, "")}`;
  // a mira e o chapéu mostram a temperatura: frio azul, quente vermelho, venda ganha verde
  const doEstado = atual === "frio" ? "var(--color-frio, #3B82F6)" : atual === "quente" ? "var(--color-quente, #F43F5E)" : atual === "venda" ? "var(--color-ganho, #10B981)" : "var(--color-primary-blue, #7C3AED)";
  const base = cor ?? doEstado;
  const claro = `color-mix(in srgb, ${base} 62%, #fff)`;
  const tinta = `url(#${id})`;
  const tintaDoRosto = fundo === "escuro" ? "#FFFFFF" : fundo === "claro" ? "#0E0F11" : "var(--color-text-primary, #0E0F11)";
  // o que contorna o selo e cai como neve acompanha o fundo, para aparecer no claro e no escuro
  const tintaDoFundo = fundo === "escuro" ? "#0E0F11" : fundo === "claro" ? "#FFFFFF" : "var(--color-surface-elevated, #FFFFFF)";
  const texto = rotulo ?? e.rotulo;
  const Selo = e.selo;

  React.useEffect(() => {
    if (!reagindo) return;
    const t = setTimeout(() => setReagindo(false), 1300);
    return () => clearTimeout(t);
  }, [reagindo]);

  // Os olhos seguem o ponteiro direto no DOM, no máximo uma vez por quadro (sem redesenhar o React).
  React.useEffect(() => {
    const alvo = olharRef.current;
    if (!alvo) return;
    if (olhar) { alvo.style.transform = mirada(olhar.x, olhar.y); return; }
    alvo.style.transform = "";
    if (!seguirCursor || typeof window === "undefined" || window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) return;
    let quadro = 0;
    const mover = (ev: PointerEvent) => {
      cancelAnimationFrame(quadro);
      quadro = requestAnimationFrame(() => {
        const r = svgRef.current?.getBoundingClientRect();
        if (r) alvo.style.transform = mirada((ev.clientX - (r.left + r.width / 2)) / 180, (ev.clientY - (r.top + r.height / 2)) / 180);
      });
    };
    window.addEventListener("pointermove", mover, { passive: true });
    return () => { cancelAnimationFrame(quadro); window.removeEventListener("pointermove", mover); };
  }, [seguirCursor, olhar?.x, olhar?.y]);

  const classes = ["agente", `agente--${atual}`, animado && "agente--animado", interativo && "agente--interativo",
    entrando && "agente--entrada", tampado && "agente--tampado", reagindo && `agente--tocado agente--toque-${estado}`, className].filter(Boolean).join(" ");

  return (
    <svg
      ref={svgRef} viewBox="9 9 182 182" width={size} height={size} className={classes}
      {...(interativo ? { onPointerEnter: () => setSobre(true), onPointerLeave: () => setSobre(false), onClick: () => setReagindo(true) } : {})}
      {...(texto ? { role: "img", "aria-label": texto } : { "aria-hidden": true })}
    >
      <defs>
        <linearGradient id={id} gradientUnits="userSpaceOnUse" x1="37" y1="20" x2="163" y2="175">
          <stop offset="0" style={{ stopColor: claro }} />
          <stop offset="1" style={{ stopColor: base }} />
        </linearGradient>
      </defs>
      {/* área de toque inteira, para o mouse não "cair" nos vãos do desenho */}
      {interativo && <circle cx="100" cy="100" r="84" fill="transparent" />}
      {e.pulso && [0, 1].map((i) => (
        <circle key={i} className="ag-pulso" cx="100" cy="100" r="74" fill="none" strokeWidth="5" style={{ stroke: e.pulso, animationDelay: `${i * 0.8}s` }} />
      ))}
      <g className="ag-corpo">
        {atual === "capturando" && (
          <path className="ag-radar" d="M100 100 L100 42 A58 58 0 0 1 150 71 Z" style={{ fill: claro }} />
        )}
        {/* anel e seta são uma peça só: giram juntos em volta do centro da mira */}
        <g className="ag-impulso">
          <g className="ag-seta">
            <path className="ag-anel" d={ANEL} pathLength={100} fill="none" stroke={tinta} strokeWidth={10.7} strokeLinecap="round" />
            <path className="ag-ponta" d={PONTA} fill={tinta} stroke={tinta} strokeWidth={2.9} strokeLinejoin="round" />
          </g>
        </g>
        <g className="ag-marcas">
          <rect x="93.2" y="154.4" width="13.6" height="27.2" rx="2.4" fill={tinta} />
          <rect x="18.5" y="93.2" width="27.2" height="13.6" rx="2.4" fill={tinta} />
          <rect x="154.45" y="93.2" width="27.2" height="13.6" rx="2.4" fill={tinta} />
        </g>
        <g ref={olharRef} className="ag-mirada"><Face rosto={rosto} cor={tintaDoRosto} /></g>
        {/* o chapéu vem depois do rosto para poder cobrir os olhos */}
        <g className="ag-tampa">
          <g className="ag-chapeu">
            <path d={COPA} fill={tinta} />
            <path d={ABA} fill={tinta} />
          </g>
        </g>
      </g>
      {(atual === "venda" || (reagindo && rosto === "venda")) && (
        <g className="ag-festa" style={{ fill: claro }}>
          {[[34, 40], [172, 62], [40, 166], [168, 156]].map(([x, y], i) => (
            <path key={i} d={`M${x} ${y - 11}l3 8 8 3-8 3-3 8-3-8-8-3 8-3z`} style={{ animationDelay: `${i * 0.35}s` }} />
          ))}
        </g>
      )}
      {atual === "frio" && (
        <g className="ag-neve" style={{ fill: fundo === "escuro" ? "#FFFFFF" : claro }}>
          {[[44, 36], [146, 30], [176, 126], [66, 18], [28, 132]].map(([x, y], i) => (
            <circle key={i} cx={x} cy={y} r={4} style={{ animationDelay: `${i * 0.45}s` }} />
          ))}
        </g>
      )}
      {atual === "capturando" && (
        <g className="ag-dados" style={{ fill: claro }}>
          {[[-70, -30], [74, 6], [-62, 54], [30, 76]].map(([x, y], i) => (
            <circle key={i} cx="100" cy="100" r="6" style={{ "--dx": `${x}px`, "--dy": `${y}px`, animationDelay: `${i * 0.4}s` } as React.CSSProperties} />
          ))}
        </g>
      )}
      {atual === "dormindo" && (
        <g className="ag-sono" style={{ fill: claro }} fontWeight="800" fontFamily="Arial, sans-serif">
          {[[142, 68, 18], [157, 50, 23], [172, 30, 29]].map(([x, y, t], i) => (
            <text key={i} x={x} y={y} fontSize={t} style={{ animationDelay: `${i * 0.6}s` }}>z</text>
          ))}
        </g>
      )}
      {Selo && (
        <g transform="translate(156 152)">
          <g className="ag-selo">
            <circle r="31" style={{ fill: e.corSelo, stroke: tintaDoFundo }} strokeWidth="5" />
            <g className="ag-icone"><Selo x={-19} y={-19} width={38} height={38} color="#FFFFFF" strokeWidth={2.4} /></g>
          </g>
        </g>
      )}
    </svg>
  );
}

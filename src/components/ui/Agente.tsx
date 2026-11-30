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

// Geometria dos vetores oficiais (Brand Kit, personagem/svg). Não redesenhar: copiar do kit se a marca mudar.
const ANEL = "M100.00 32.00 A68 68 0 1 0 160.04 68.08";
const HASTE = "M100 32 C126 32 146 26 166 16";
const PONTA = "M192.00 2.00 L179.62 32.56 L159.34 -2.56 Z";
const COPA = "M67.3 80.9 L69.6 61 Q70.6 55.3 76 55.3 L88 55.3 Q100 59 112 55.3 L124 55.3 Q129.4 55.3 130.4 61 L132.7 80.9 Z";
const ABA = "M65.8 88.9 L134.2 88.9 L134.2 92.3 L144 92.3 Q154.1 92.3 154.1 101.8 Q154.1 111.4 144 111.4 L56 111.4 Q45.9 111.4 45.9 101.8 Q45.9 92.3 56 92.3 L65.8 92.3 Z";
const OLHO_E = "M64 121 L92 121 Q92 137 78 137 Q64 137 64 121 Z";
const OLHO_D = "M136 121 L108 121 Q108 137 122 137 Q136 137 136 121 Z";

function Face({ rosto, cor }: { rosto: Rosto; cor: string }) {
  const traco = { fill: "none", stroke: cor, strokeLinecap: "round" as const };
  if (rosto === "dormindo") {
    return (
      <g className="ag-rosto">
        <path d="M66 129 Q78 136 90 129" {...traco} strokeWidth={7} />
        <path d="M110 129 Q122 136 134 129" {...traco} strokeWidth={7} />
        <path d="M94 147 L106 147" {...traco} strokeWidth={5} />
      </g>
    );
  }
  if (rosto === "venda") {
    return (
      <g className="ag-rosto">
        <path d="M66 134 Q78 118 90 134" {...traco} strokeWidth={7} />
        <path d="M110 134 Q122 118 134 134" {...traco} strokeWidth={7} />
        <path d="M87 142 Q100 156 113 142 Z" fill={cor} stroke={cor} strokeWidth={4} strokeLinejoin="round" />
      </g>
    );
  }
  if (rosto === "pensando") {
    return (
      <g className="ag-rosto">
        <g className="ag-olhos">
          <path d="M70 121 L94 121 Q94 135 82 135 Q70 135 70 121 Z" fill={cor} />
          <path d="M128 121 L104 121 Q104 135 116 135 Q128 135 128 121 Z" fill={cor} />
        </g>
        <path d="M93 146 L107 146" {...traco} strokeWidth={5} />
      </g>
    );
  }
  return (
    <g className="ag-rosto">
      {rosto === "piscadinha" ? (
        <>
          <path className="ag-fechado" d="M66 129 Q78 122 90 129" {...traco} strokeWidth={7} />
          <path className="ag-aberto" d={OLHO_E} fill={cor} />
          <path d={OLHO_D} fill={cor} />
        </>
      ) : (
        <g className="ag-olhos">
          <path d={OLHO_E} fill={cor} />
          <path d={OLHO_D} fill={cor} />
        </g>
      )}
      <path d="M90 143 Q100 151 110 143" {...traco} strokeWidth={5} />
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
      ref={svgRef} viewBox="10 -6 190 194" width={size} height={Math.round((size * 194) / 190)} className={classes}
      {...(interativo ? { onPointerEnter: () => setSobre(true), onPointerLeave: () => setSobre(false), onClick: () => setReagindo(true) } : {})}
      {...(texto ? { role: "img", "aria-label": texto } : { "aria-hidden": true })}
    >
      <defs>
        <linearGradient id={id} gradientUnits="userSpaceOnUse" x1="40" y1="30" x2="165" y2="175">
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
        <path className="ag-anel" d={ANEL} pathLength={100} fill="none" stroke={tinta} strokeWidth={12} strokeLinecap="round" />
        <g className="ag-impulso">
          <g className="ag-seta" style={{ fill: claro, stroke: claro }}>
            <path d={HASTE} fill="none" strokeWidth={12} strokeLinecap="round" />
            <path d={PONTA} strokeWidth={3} strokeLinejoin="round" />
          </g>
        </g>
        <g className="ag-marcas">
          <rect x="93" y="16" width="14" height="30" rx="2" style={{ fill: claro }} />
          <rect x="93" y="154" width="14" height="30" rx="2" fill={tinta} />
          <rect x="16" y="93" width="30" height="14" rx="2" fill={tinta} />
          <rect x="154" y="93" width="30" height="14" rx="2" fill={tinta} />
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
          {[[44, 30], [72, 12], [140, 50], [178, 120], [28, 128]].map(([x, y], i) => (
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
          {[[150, 66, 22], [166, 44, 28], [180, 18, 36]].map(([x, y, t], i) => (
            <text key={i} x={x} y={y} fontSize={t} style={{ animationDelay: `${i * 0.6}s` }}>z</text>
          ))}
        </g>
      )}
      {Selo && (
        <g transform="translate(164 152)">
          <g className="ag-selo">
            <circle r="34" style={{ fill: e.corSelo, stroke: tintaDoFundo }} strokeWidth="5" />
            <g className="ag-icone"><Selo x={-21} y={-21} width={42} height={42} color="#FFFFFF" strokeWidth={2.4} /></g>
          </g>
        </g>
      )}
    </svg>
  );
}

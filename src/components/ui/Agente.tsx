import * as React from "react";
import { BellRing, CalendarCheck, Clock, Coins, Flame, Hand, Lock, MessageCircle, Mic, Send, Snowflake, Trophy, X, type LucideIcon } from "lucide-react";
import "./agente.css";

export type EstadoAgente =
  | "parceiro" | "piscadinha" | "venda" | "pensando"   // as 4 expressões do manual da marca
  | "repescagem" | "alerta" | "frio" | "levantou"      // as mesmas expressões com um sinal animado por cima
  | "quente" | "capturando" | "dormindo" | "erro"
  | "proposta" | "agendado" | "meta" | "pagamento" | "ouvindo" | "bloqueado";

type Rosto = "parceiro" | "piscadinha" | "venda" | "pensando" | "dormindo";

interface Estado { rosto: Rosto; rotulo: string; selo?: LucideIcon; corSelo?: string; pulso?: string }

export const ESTADOS_DO_AGENTE: Record<EstadoAgente, Estado> = {
  parceiro: { rosto: "parceiro", rotulo: "Assessor Secreto" },
  piscadinha: { rosto: "piscadinha", rotulo: "Dica do Assessor Secreto" },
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
  proposta: { rosto: "piscadinha", rotulo: "Proposta enviada", selo: Send, corSelo: "var(--color-primary-blue, #7C3AED)" },
  agendado: { rosto: "parceiro", rotulo: "Reunião marcada", selo: CalendarCheck, corSelo: "var(--color-success, #10B981)", pulso: "var(--color-success, #10B981)" },
  meta: { rosto: "venda", rotulo: "Meta batida", selo: Trophy, corSelo: "var(--color-warning, #F59E0B)" },
  pagamento: { rosto: "venda", rotulo: "Pagamento recebido", selo: Coins, corSelo: "var(--color-success, #10B981)" },
  ouvindo: { rosto: "parceiro", rotulo: "Ouvindo o áudio", selo: Mic, corSelo: "var(--color-primary-blue, #7C3AED)" },
  bloqueado: { rosto: "pensando", rotulo: "Acesso bloqueado", selo: Lock, corSelo: "var(--color-danger, #F43F5E)", pulso: "var(--color-danger, #F43F5E)" },
};

/** Cara que ele faz ao ser tocado. O movimento de cada estado está em agente.css (.agente--toque-*): nenhum repete o outro. */
const AO_TOCAR: Record<EstadoAgente, Rosto> = {
  parceiro: "piscadinha",
  piscadinha: "venda",
  venda: "venda",          // dá um giro de comemoração
  pensando: "pensando",    // revira os olhos procurando
  repescagem: "venda",     // a mira dá a volta e puxa o cliente de volta
  alerta: "pensando",      // o relógio dispara: o tempo está passando
  frio: "dormindo",        // encolhe de frio, de olhos apertados
  levantou: "venda",       // acena grande
  quente: "venda",         // salta com a chama alta
  capturando: "parceiro",  // varre tudo com o radar
  dormindo: "parceiro",    // leva um susto e acorda
  erro: "dormindo",        // nega com a cabeça, de olhos fechados
  proposta: "venda",       // o aviãozinho decola mais rápido
  agendado: "piscadinha",  // o visto se desenha de novo
  meta: "venda",           // gira com os raios abertos
  pagamento: "venda",      // as moedas sobem em chuva
  ouvindo: "piscadinha",   // as ondas do som crescem
  bloqueado: "dormindo",   // balança a cabeça: não passa
};

/** Coisas que ele faz sozinho de vez em quando, para não ficar parado. */
export type Gesto = "cumprimento" | "espiar" | "mirar" | "disfarce" | "olhar" | "piscar" | "chapeu-ao-ar" | "escorregar" | "giro" | "radar" | "salto" | "tremer" | "dancar" | "espreguicar";

export const GESTOS_DO_AGENTE: Record<EstadoAgente, Gesto[]> = {
  parceiro: ["cumprimento", "espiar", "mirar", "disfarce", "olhar", "piscar", "giro", "radar", "salto", "dancar", "espreguicar"],
  piscadinha: ["cumprimento", "mirar", "olhar", "dancar"],
  venda: ["chapeu-ao-ar", "mirar", "disfarce", "salto", "dancar"],
  pensando: ["espiar", "mirar", "olhar", "radar"],
  repescagem: ["mirar", "olhar", "cumprimento"],
  alerta: ["olhar", "mirar", "tremer", "radar"],
  frio: ["espiar", "piscar", "tremer"],
  levantou: ["cumprimento", "olhar", "chapeu-ao-ar", "salto"],
  quente: ["chapeu-ao-ar", "mirar", "disfarce", "giro", "dancar"],
  capturando: ["espiar", "disfarce", "mirar", "radar", "giro"],
  dormindo: ["escorregar", "espreguicar"],
  erro: ["olhar", "escorregar"],
  proposta: ["cumprimento", "olhar", "piscar"],
  agendado: ["piscar", "cumprimento", "olhar"],
  meta: ["chapeu-ao-ar", "salto", "giro", "dancar"],
  pagamento: ["salto", "dancar", "chapeu-ao-ar"],
  ouvindo: ["olhar", "espiar", "piscar"],
  bloqueado: ["tremer", "olhar"],
};
const DURACAO_DO_GESTO = 1800;
/** Abaixo disso (selos e listas) o movimento fica só no básico. */
const TAMANHO_COM_GESTOS = 48;
const semMovimento = () => typeof window !== "undefined" && !!window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;

// Geometria dos vetores oficiais do Manual de Marca 6.0 (scripts/marca/fontes). Não redesenhar. As formas ficam nas
// coordenadas da marca (anel de raio 140 em 200,200) e MARCA as leva para o quadro do personagem (centro em 100,100).
const MARCA = "translate(100 100) scale(.4857) translate(-200 -200)";
const CHAPEU = "translate(200 138) scale(.78) translate(-200 -188)";
const COPA = "M157 193 L163 153 Q164 145 173 145 H187 Q200 151 213 145 H227 Q236 145 237 153 L243 193 Z";
const ABA = "M155 200 H245 V208 H280 Q291 208 291 219 Q291 230 280 230 H120 Q109 230 109 219 Q109 208 120 208 H155 Z";
// as quatro marcas da mira: cima, baixo, esquerda, direita
const MARCAS = [[186, 32, 28, 56], [186, 312, 28, 56], [32, 186, 56, 28], [312, 186, 56, 28]];
const OLHO_E = "M139 218 A23 23 0 0 1 185 218 Z";
const OLHO_D = "M215 218 A23 23 0 0 1 261 218 Z";
const SORRISO = "M171 260 Q200 279 229 260";

function Face({ rosto, cor }: { rosto: Rosto; cor: string }) {
  const traco = { fill: "none", stroke: cor, strokeWidth: 11, strokeLinecap: "round" as const, strokeLinejoin: "round" as const };
  const olho = { fill: cor, stroke: cor, strokeWidth: 4, strokeLinejoin: "round" as const };
  // cada forma é levada às coordenadas do personagem por dentro, para o movimento dos olhos valer em volta deles
  const F = (d: string, estilo: React.SVGProps<SVGPathElement>, className?: string) => <g transform={MARCA}><path d={d} {...estilo} className={className} /></g>;
  if (rosto === "dormindo") {
    return (
      <g className="ag-rosto">
        {F("M141 210 Q162 224 183 210", traco)}
        {F("M217 210 Q238 224 259 210", traco)}
        {F("M188 266 H212", traco)}
      </g>
    );
  }
  if (rosto === "venda") {
    return (
      <g className="ag-rosto">
        {F("M141 218 Q162 188 183 218", { ...traco, strokeWidth: 13 })}
        {F("M217 218 Q238 188 259 218", { ...traco, strokeWidth: 13 })}
        {F("M169 253 Q200 298 231 253 Z", { ...olho, strokeWidth: 7 })}
      </g>
    );
  }
  if (rosto === "pensando") {
    return (
      <g className="ag-rosto">
        <g className="ag-olhos">
          {F("M141 218 A23 15 0 0 1 183 218 Z", olho)}
          {F("M217 218 A23 15 0 0 1 259 218 Z", olho)}
        </g>
        {F("M182 265 H218", traco)}
      </g>
    );
  }
  return (
    <g className="ag-rosto">
      {rosto === "piscadinha" ? (
        <>
          <g className="ag-fechado">{F("M141 216 Q162 200 183 216", traco)}</g>
          <g className="ag-aberto">{F(OLHO_E, olho)}</g>
          {F(OLHO_D, olho)}
        </>
      ) : (
        <g className="ag-olhos">
          {F(OLHO_E, olho)}
          {F(OLHO_D, olho)}
        </g>
      )}
      {F(SORRISO, traco)}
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
  /** Entra se montando: o anel se desenha, as marcas se encaixam, o chapéu cai e o rosto aparece. */
  entrada?: boolean;
  /** Força um gesto (ou nenhum, com null). Sem isso, ele escolhe sozinho de tempos em tempos. */
  gesto?: Gesto | null;
  className?: string;
  /** Texto para leitor de tela. Passe "" quando o desenho for só enfeite. */
  rotulo?: string;
}

const limitar = (v: number) => Math.max(-1, Math.min(1, v));
const MIRADA = { x: 7, y: 5 }; // quanto o rosto anda, em unidades do desenho
const mirada = (x: number, y: number) => `translate(${(limitar(x) * MIRADA.x).toFixed(1)}px, ${(limitar(y) * MIRADA.y).toFixed(1)}px)`;

/** O Assessor Secreto: o personagem da marca, parceiro do vendedor. Cada estado tem um rosto e um movimento. */
export function Agente({ estado = "parceiro", size = 64, cor, fundo = "escuro", animado = true, interativo, seguirCursor, olhar, tampado, entrada, gesto, className, rotulo }: AgenteProps) {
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
  const tintaDoRosto = fundo === "escuro" ? "#FFFFFF" : fundo === "claro" ? "#1E1535" : "var(--color-text-primary, #1E1535)";
  // o que contorna o selo e cai como neve acompanha o fundo, para aparecer no claro e no escuro
  const tintaDoFundo = fundo === "escuro" ? "#0E0F11" : fundo === "claro" ? "#FFFFFF" : "var(--color-surface-elevated, #FFFFFF)";
  const texto = rotulo ?? e.rotulo;
  const Selo = e.selo;

  React.useEffect(() => {
    if (!reagindo) return;
    const t = setTimeout(() => setReagindo(false), 1300);
    return () => clearTimeout(t);
  }, [reagindo]);

  // Vida própria: de tempos em tempos um gesto diferente do anterior. Para enquanto reage, de olhos tampados ou com a aba escondida.
  const vivo = animado && size >= TAMANHO_COM_GESTOS && !tampado && !reagindo;
  const [espontaneo, setEspontaneo] = React.useState<Gesto | null>(null);
  React.useEffect(() => {
    if (!vivo || gesto !== undefined || semMovimento()) return;
    let espera: ReturnType<typeof setTimeout>, fim: ReturnType<typeof setTimeout>;
    let anterior: Gesto | undefined;
    const marcar = () => {
      espera = setTimeout(() => {
        const todos = GESTOS_DO_AGENTE[atual];
        const opcoes = todos.length > 1 ? todos.filter((g) => g !== anterior) : todos;
        anterior = opcoes[Math.floor(Math.random() * opcoes.length)];
        if (!document.hidden) setEspontaneo(anterior);
        fim = setTimeout(() => { setEspontaneo(null); marcar(); }, DURACAO_DO_GESTO);
      }, 2500 + Math.random() * 4000);
    };
    marcar();
    return () => { clearTimeout(espera); clearTimeout(fim); setEspontaneo(null); };
  }, [vivo, atual, gesto]);

  // Três toques seguidos: ele põe o disfarce. Segurar: a mira trava no alvo.
  const toques = React.useRef<number[]>([]);
  const [segredo, setSegredo] = React.useState(false);
  const [segurando, setSegurando] = React.useState(false);
  React.useEffect(() => {
    if (!segredo) return;
    const t = setTimeout(() => setSegredo(false), DURACAO_DO_GESTO);
    return () => clearTimeout(t);
  }, [segredo]);
  const tocar = () => {
    const agora = Date.now();
    toques.current = [...toques.current.filter((t) => agora - t < 1200), agora];
    if (toques.current.length >= 3) { toques.current = []; setReagindo(false); setSegredo(true); return; }
    setReagindo(true);
  };
  const fazendo: Gesto | null = segredo ? "disfarce" : !vivo ? null : gesto !== undefined ? gesto : espontaneo;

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
    entrando && "agente--entrada", tampado && "agente--tampado", reagindo && `agente--tocado agente--toque-${estado}`,
    fazendo && `agente--gesto-${fazendo}`, segredo && "agente--segredo", segurando && "agente--segurando", className].filter(Boolean).join(" ");
  const comEfeitos = animado && size >= TAMANHO_COM_GESTOS;

  return (
    <svg
      ref={svgRef} viewBox="9 9 182 182" width={size} height={size} className={classes}
      {...(interativo ? {
        onPointerEnter: () => setSobre(true), onPointerLeave: () => { setSobre(false); setSegurando(false); }, onClick: tocar,
        onPointerDown: () => setSegurando(true), onPointerUp: () => setSegurando(false), onPointerCancel: () => setSegurando(false),
      } : {})}
      {...(texto ? { role: "img", "aria-label": texto } : { "aria-hidden": true })}
    >
      <defs>
        <linearGradient id={id} gradientUnits="userSpaceOnUse" x1="70" y1="50" x2="330" y2="370">
          <stop offset="0" style={{ stopColor: claro }} />
          <stop offset="1" style={{ stopColor: base }} />
        </linearGradient>
      </defs>
      {/* área de toque inteira, para o mouse não "cair" nos vãos do desenho */}
      {interativo && <circle cx="100" cy="100" r="84" fill="transparent" />}
      {e.pulso && [0, 1].map((i) => (
        <circle key={i} className="ag-pulso" cx="100" cy="100" r="74" fill="none" strokeWidth="5" style={{ stroke: e.pulso, animationDelay: `${i * 0.8}s` }} />
      ))}
      <circle className="ag-pulso-gesto" cx="100" cy="100" r="72" fill="none" strokeWidth="4" style={{ stroke: claro }} />
      <g className="ag-corpo">
        {atual === "capturando" && (
          <path className="ag-radar" d="M100 100 L100 42 A58 58 0 0 1 150 71 Z" style={{ fill: claro }} />
        )}
        {/* a mira (anel e marcas) é uma peça só: gira em volta do próprio centro */}
        <g className="ag-impulso">
          <g className="ag-mira">
            <g transform={MARCA}><circle className="ag-anel" cx="200" cy="200" r="140" pathLength={100} fill="none" stroke={tinta} strokeWidth={22} /></g>
            <g className="ag-marcas">
              <g transform={MARCA}>
                {MARCAS.map(([x, y, w, h]) => <rect key={`${x}-${y}`} x={x} y={y} width={w} height={h} rx="5" fill={tinta} />)}
              </g>
            </g>
          </g>
        </g>
        {/* os óculos do disfarce andam junto com os olhos */}
        <g ref={olharRef} className="ag-mirada">
          <Face rosto={rosto} cor={tintaDoRosto} />
          {comEfeitos && (
            <g className="ag-oculos">
              <g transform={MARCA}>
                <path d="M190 204 H210" fill="none" stroke={tinta} strokeWidth="9" />
                <rect x="130" y="189" width="62" height="36" rx="16" fill={tinta} />
                <rect x="208" y="189" width="62" height="36" rx="16" fill={tinta} />
                <path className="ag-reflexo" d="M145 216 L161 198 M223 216 L239 198" fill="none" stroke="#FFFFFF" strokeWidth="7" strokeLinecap="round" />
              </g>
            </g>
          )}
        </g>
        {/* o chapéu vem depois do rosto para poder cobrir os olhos */}
        <g className="ag-tampa">
          <g className="ag-chapeu">
            <g transform={MARCA}>
              <g transform={CHAPEU}>
                <path d={COPA} fill={tinta} />
                <path d={ABA} fill={tinta} />
              </g>
            </g>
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
      {comEfeitos && atual === "venda" && (
        <g className="ag-confete">
          {[[34, "ganho"], [58, "warning"], [86, "primary-blue"], [112, "quente"], [140, "ganho"], [166, "warning"]].map(([x, c], i) => (
            <rect key={i} x={x as number} y={6 + (i % 3) * 7} width="6" height="10" rx="1.5" style={{ fill: `var(--color-${c})`, animationDelay: `${i * 0.28}s` }} />
          ))}
        </g>
      )}
      {comEfeitos && atual === "pensando" && (
        <g className="ag-orbita">
          <circle cx="100" cy="32" r="6" style={{ fill: tintaDoRosto }} />
        </g>
      )}
      {comEfeitos && atual === "piscadinha" && (
        <path className="ag-ideia" d="M168 18l4.5 11 11 4.5-11 4.5-4.5 11-4.5-11-11-4.5 11-4.5z" style={{ fill: "var(--color-warning, #F59E0B)" }} />
      )}
      {comEfeitos && atual === "repescagem" && (
        <g className="ag-isca" style={{ stroke: e.corSelo, fill: e.corSelo }}>
          <line x1="52" y1="52" x2="34" y2="34" strokeWidth="3" strokeLinecap="round" strokeDasharray="3 6" />
          <circle cx="34" cy="34" r="8" stroke="none" />
        </g>
      )}
      {comEfeitos && atual === "alerta" && (
        <circle className="ag-contagem" cx="100" cy="100" r="80" pathLength={100} fill="none" strokeWidth="4.5" strokeLinecap="round" transform="rotate(-90 100 100)" style={{ stroke: e.corSelo }} />
      )}
      {comEfeitos && atual === "levantou" && (
        <path className="ag-ei" d="M152 38l8-18M164 50l17-11M168 66h18" fill="none" strokeWidth="5" strokeLinecap="round" style={{ stroke: e.corSelo }} />
      )}
      {comEfeitos && atual === "quente" && (
        <g className="ag-brasas" style={{ fill: claro }}>
          {[[22, 150], [38, 172], [164, 62], [182, 96], [14, 104]].map(([x, y], i) => <circle key={i} cx={x} cy={y} r={i % 2 ? 4 : 5.5} style={{ animationDelay: `${i * 0.42}s` }} />)}
        </g>
      )}
      {comEfeitos && atual === "frio" && (
        <g className="ag-halito" style={{ fill: fundo === "escuro" ? "#FFFFFF" : claro }}>
          {[4, 5.5, 7].map((r, i) => <circle key={r} cx="116" cy="134" r={r} style={{ animationDelay: `${i * 0.22}s` }} />)}
        </g>
      )}
      {comEfeitos && atual === "proposta" && (
        <g className="ag-aviao" style={{ fill: e.corSelo }}>
          <path d="M152 52l30-14-10 34-9-12-11-4z" />
          <path d="M152 52l20 8" fill="none" strokeWidth="2.5" style={{ stroke: tintaDoFundo }} />
        </g>
      )}
      {comEfeitos && atual === "agendado" && (
        <path className="ag-visto" d="M30 40l12 12 22-26" fill="none" strokeWidth="8" strokeLinecap="round" strokeLinejoin="round" pathLength={1} style={{ stroke: e.corSelo }} />
      )}
      {comEfeitos && atual === "meta" && (
        <g className="ag-raios" style={{ stroke: e.corSelo }} fill="none" strokeWidth="5" strokeLinecap="round">
          {Array.from({ length: 8 }, (_, i) => <line key={i} x1="100" y1="8" x2="100" y2="22" transform={`rotate(${i * 45} 100 100)`} />)}
        </g>
      )}
      {comEfeitos && atual === "pagamento" && (
        <g className="ag-moedas" style={{ fill: "var(--color-warning, #F59E0B)" }}>
          {[[40, 150], [92, 168], [150, 156]].map(([x, y], i) => <circle key={i} cx={x} cy={y} r="7" style={{ animationDelay: `${i * 0.5}s` }} />)}
        </g>
      )}
      {comEfeitos && atual === "ouvindo" && (
        <g className="ag-som" fill="none" strokeWidth="5" strokeLinecap="round" style={{ stroke: e.corSelo }}>
          <path d="M20 84q-8 16 0 32M8 72q-16 28 0 56" />
          <path d="M180 84q8 16 0 32M192 72q16 28 0 56" />
        </g>
      )}
      {comEfeitos && atual === "dormindo" && <circle className="ag-bolha" cx="119" cy="123" r="9" fill="none" strokeWidth="3" style={{ stroke: claro }} />}
      {comEfeitos && atual === "erro" && <path className="ag-gota" d="M142 66c6 9 8 12 8 16a8 8 0 0 1-16 0c0-4 2-7 8-16z" style={{ fill: "var(--color-frio, #3B82F6)" }} />}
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

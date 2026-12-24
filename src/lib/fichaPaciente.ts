// Fichas que o paciente preenche por link: anamnese, checklist pré-operatório e checklist pós-operatório.
// Regras puras, usadas pela tela, pela página pública e pelo servidor.

export type TipoFicha = "anamnese" | "pre_op" | "pos_op";
export type TipoPergunta = "texto" | "texto_longo" | "sim_nao" | "marcar" | "nota";

export interface Pergunta {
  id: string;
  texto: string;
  tipo: TipoPergunta;
  obrigatoria?: boolean;
  /** Resposta que pede atenção da equipe: "sim" (sim_nao) ou nota igual/acima deste número. */
  alertaSe?: "sim" | number;
}

export type Respostas = Record<string, string | boolean | number>;

export const NOMES_FICHA: Record<TipoFicha, string> = {
  anamnese: "Anamnese",
  pre_op: "Checklist pré-operatório",
  pos_op: "Checklist pós-operatório",
};

export const ehTipoFicha = (v: unknown): v is TipoFicha => v === "anamnese" || v === "pre_op" || v === "pos_op";

export const DIAS_DE_VALIDADE = 7;
export const MAX_ITENS_EXTRAS = 20;
const MAX_TEXTO = { texto: 200, texto_longo: 2000 };

const p = (id: string, texto: string, tipo: TipoPergunta, extra: Partial<Pergunta> = {}): Pergunta => ({ id, texto, tipo, ...extra });

export const MODELOS: Record<TipoFicha, Pergunta[]> = {
  anamnese: [
    p("motivo", "O que você quer tratar ou melhorar?", "texto_longo", { obrigatoria: true }),
    p("alergias", "Você tem alergia a algum remédio, alimento ou material? Qual?", "texto"),
    p("remedios", "Quais remédios você usa hoje?", "texto"),
    p("doencas", "Você tem alguma doença (pressão alta, diabetes, tireoide, coração)? Qual?", "texto"),
    p("cirurgias", "Já fez alguma cirurgia? Qual e quando?", "texto"),
    p("fumante", "Você fuma ou usa cigarro eletrônico?", "sim_nao", { obrigatoria: true, alertaSe: "sim" }),
    p("anticoagulante", "Usa remédio que afina o sangue (AAS, anticoagulante)?", "sim_nao", { obrigatoria: true, alertaSe: "sim" }),
    p("gestante", "Está grávida ou amamentando?", "sim_nao", { obrigatoria: true, alertaSe: "sim" }),
    p("anestesia", "Já teve problema com anestesia?", "sim_nao", { obrigatoria: true, alertaSe: "sim" }),
    p("observacoes", "Quer contar mais alguma coisa?", "texto_longo"),
  ],
  pre_op: [
    p("exames", "Fiz os exames pedidos e enviei para a clínica", "marcar"),
    p("jejum", "Sei o horário em que preciso começar o jejum", "marcar"),
    p("remedios", "Parei os remédios que o médico mandou parar", "marcar"),
    p("cigarro", "Não fumei no período orientado", "marcar"),
    p("acompanhante", "Tenho acompanhante para o dia", "marcar"),
    p("joias", "Vou sem esmalte, joias, piercing e maquiagem", "marcar"),
    p("orientacoes", "Li e entendi as orientações da clínica", "marcar"),
    p("infeccao", "Teve febre, gripe ou infecção nos últimos 7 dias?", "sim_nao", { obrigatoria: true, alertaSe: "sim" }),
  ],
  pos_op: [
    p("dor", "De 0 a 10, quanta dor você sente agora?", "nota", { obrigatoria: true, alertaSe: 7 }),
    p("febre", "Teve febre?", "sim_nao", { obrigatoria: true, alertaSe: "sim" }),
    p("sangramento", "Teve sangramento forte?", "sim_nao", { obrigatoria: true, alertaSe: "sim" }),
    p("secrecao", "O local está muito vermelho, quente ou saindo secreção?", "sim_nao", { obrigatoria: true, alertaSe: "sim" }),
    p("ar", "Sente falta de ar, dor no peito ou dor forte na perna?", "sim_nao", { obrigatoria: true, alertaSe: "sim" }),
    p("remedios", "Estou tomando os remédios como foi orientado", "marcar"),
    p("repouso", "Estou fazendo o repouso orientado", "marcar"),
    p("observacoes", "Quer contar mais alguma coisa?", "texto_longo"),
  ],
};

const limpo = (v: unknown, max: number) => String(v ?? "").replace(/[\u0000-\u0008\u000b-\u001f\u007f]/g, " ").trim().slice(0, max);

/** Monta as perguntas da ficha: as do modelo escolhidas pela clínica + os itens dela (cada um vira "marcar"). */
export function montarItens(tipo: TipoFicha, incluir?: unknown, extras?: unknown): Pergunta[] {
  const escolhidas = Array.isArray(incluir) ? new Set(incluir.map(String)) : null;
  const base = MODELOS[tipo].filter((q) => !escolhidas || escolhidas.has(q.id));
  const proprios = (Array.isArray(extras) ? extras : [])
    .map((t) => limpo(t, 160)).filter(Boolean).slice(0, MAX_ITENS_EXTRAS)
    .map((texto, i) => p(`extra_${i + 1}`, texto, "marcar"));
  return [...base, ...proprios];
}

/** Confere o que o paciente mandou contra as perguntas gravadas na ficha; ignora o que não foi perguntado. */
export function validarRespostas(itens: Pergunta[], entrada: unknown): { ok: true; respostas: Respostas } | { ok: false; erro: string; pergunta: string } {
  const e = (entrada && typeof entrada === "object" ? entrada : {}) as Record<string, unknown>;
  const respostas: Respostas = {};
  for (const q of itens) {
    const v = Object.prototype.hasOwnProperty.call(e, q.id) ? e[q.id] : undefined;
    const falta = { ok: false as const, erro: `Responda: ${q.texto}`, pergunta: q.id };
    if (q.tipo === "marcar") { respostas[q.id] = v === true; continue; }
    if (q.tipo === "sim_nao") {
      if (v === "sim" || v === "nao") respostas[q.id] = v;
      else if (q.obrigatoria) return falta;
      continue;
    }
    if (q.tipo === "nota") {
      const n = typeof v === "number" || (typeof v === "string" && v.trim() !== "") ? Number(v) : NaN;
      if (Number.isInteger(n) && n >= 0 && n <= 10) respostas[q.id] = n;
      else if (q.obrigatoria) return falta;
      continue;
    }
    const t = limpo(v, MAX_TEXTO[q.tipo]);
    if (t) respostas[q.id] = t;
    else if (q.obrigatoria) return falta;
  }
  return { ok: true, respostas };
}

/** Perguntas cuja resposta pede atenção da equipe. */
export function alertas(itens: Pergunta[], respostas: Respostas): Pergunta[] {
  return itens.filter((q) => {
    const v = respostas[q.id];
    if (q.alertaSe === "sim") return v === "sim";
    return typeof q.alertaSe === "number" && typeof v === "number" && v >= q.alertaSe;
  });
}

/** Itens de checklist que ficaram sem marcar. */
export const pendencias = (itens: Pergunta[], respostas: Respostas) => itens.filter((q) => q.tipo === "marcar" && respostas[q.id] !== true);

export function textoDaResposta(q: Pergunta, v: string | boolean | number | undefined): string {
  if (q.tipo === "marcar") return v === true ? "Feito" : "Não marcado";
  if (q.tipo === "sim_nao") return v === "sim" ? "Sim" : v === "nao" ? "Não" : "—";
  if (q.tipo === "nota") return typeof v === "number" ? `${v} de 10` : "—";
  return v ? String(v) : "—";
}

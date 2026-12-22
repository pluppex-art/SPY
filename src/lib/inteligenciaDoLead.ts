// Nota, probabilidade e inatividade do negócio: a MESMA conta para o cartão do funil, os detalhes do lead e os filtros.
// Sem React, para poder testar.
import { isLeadOpen, isLeadWon, isLeadLost } from "./leadStatus.js";
import { calculateLeadScore } from "./leadScore.js";
import { mapaDeEsperandoResposta, mapaDeUltimoContato, type AtividadeDeContato } from "./ultimoContato.js";
import { duracaoCurta, momentoDeChegada, type RegraDeSla } from "./slaPrimeiroContato.js";
import { SLA_RESPOSTA_PADRAO, type SlaResposta } from "./slaResposta.js";

const AVALIADAS = new Set(["quente", "morno", "frio"]);
const entre = (n: number, min: number, max: number) => Math.max(min, Math.min(max, Math.round(n)));

/**
 * A nota que aparece nas telas. Venda ganha é 100. O lead nasce com 50 ("ainda não avaliado"): enquanto ninguém
 * avaliar, vale a conta pela etapa do funil e pelas anotações. Depois de avaliado, vale a nota gravada.
 */
export function notaDaTela(lead: any, etapa?: string | null, etapas?: { id: string; name: string }[] | null): number {
  if (isLeadWon(lead?.status)) return 100;
  const gravada = lead?.scoreIA ?? lead?.score_ia;
  if (typeof gravada === "number" && Number.isFinite(gravada) && (gravada !== 50 || AVALIADAS.has(String(lead?.temperature ?? "").toLowerCase()))) return entre(gravada, 0, 100);
  return calculateLeadScore(lead || {}, etapa || undefined, etapas).score;
}

const ENCERRADA = /ganh|fechad|perdid|desqualific|desist|venda realizada/;
const semAcento = (s: string) => String(s || "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();

/** Onde o negócio está no funil, de 0 (primeira etapa) a 1 (última antes do desfecho). null = não dá para saber. */
export function posicaoNoFunil(etapas: { id: string; name: string }[] | null | undefined, etapaId: string | null | undefined): number | null {
  const abertas = (etapas || []).filter((e) => !ENCERRADA.test(semAcento(e.name)));
  const i = abertas.findIndex((e) => String(e.id) === String(etapaId));
  return i < 0 || abertas.length < 2 ? null : i / (abertas.length - 1);
}

/** Chance de fechar: metade vem da nota do lead e metade da posição no funil. Ganho é 100 e perdido é 0. */
export function probabilidadeDeGanho(nota: number, status: string | null | undefined, posicao: number | null): number {
  if (isLeadWon(status)) return 100;
  if (isLeadLost(status)) return 0;
  return entre(posicao === null ? nota : (nota + posicao * 100) / 2, 1, 95);
}

/** Minutos que passaram dentro do expediente (o aviso de "cliente esperando resposta" só conta esse tempo). */
export function minutosNoExpediente(desde: number, agora: number, c: Pick<SlaResposta, "inicio" | "fim" | "dias">): number {
  const hora = (v: string) => { const [h, m] = v.split(":").map(Number); return [h || 0, m || 0] as const; };
  let total = 0;
  const dia = new Date(desde); dia.setHours(0, 0, 0, 0);
  for (let i = 0; i < 90 && dia.getTime() <= agora; i++, dia.setDate(dia.getDate() + 1)) {
    if (!c.dias.includes(dia.getDay() || 7)) continue;
    const abre = new Date(dia); abre.setHours(...hora(c.inicio), 0, 0);
    const fecha = new Date(dia); fecha.setHours(...hora(c.fim), 0, 0);
    total += Math.max(0, Math.min(agora, fecha.getTime()) - Math.max(desde, abre.getTime())) / 60000;
  }
  return Math.floor(total);
}

export type SituacaoDaInatividade = "ok" | "perto" | "estourado" | "neutro";
export interface Inatividade {
  /** tempo parado, curto: "35 min", "3 h", "12 d" */
  texto: string;
  /** frase de uma linha: "Esperando há 7 min", "Sem contato há 30 h", "Último contato há 2 h" */
  frase: string;
  /** como está o prazo, quando há o que cobrar: "faltam 23 min do SLA", "SLA estourado há 2 h" */
  sla?: string;
  /** o relógio do SLA, de frente para trás: "Faltam 23 min", "Vence agora" ou "Atrasado há 2 h"; só quando há prazo */
  relogio?: string;
  /** minutos que faltam para o prazo (negativo quando já estourou); só quando há prazo */
  restaMinutos?: number;
  /** o que está sendo contado e como está o SLA */
  detalhe: string;
  situacao: SituacaoDaInatividade;
}

interface Entrada {
  lead: any;
  atividades: AtividadeDeContato[] | null | undefined;
  /** Configurações › CRM › SLA (prazo por prioridade) */
  regras: unknown;
  /** Configurações › CRM › SLA, "Cliente esperando resposta" */
  resposta?: Partial<SlaResposta> | null;
  agora?: number;
}

const instante = (v: unknown) => { const t = v ? new Date(v as string).getTime() : NaN; return Number.isFinite(t) ? t : 0; };

/**
 * Há quanto tempo o negócio está parado, comparado ao SLA da empresa:
 * 1) cliente esperando resposta no WhatsApp; 2) ainda sem o primeiro contato; 3) tempo desde o último contato.
 */
export function inatividadeDoLead({ lead, atividades, regras, resposta, agora = Date.now() }: Entrada): Inatividade {
  const doLead = (atividades || []).filter((a) => (a.leadId ?? a.lead_id) === lead?.id);
  const contato = Math.max(mapaDeUltimoContato(doLead).get(lead?.id) ?? 0, instante(lead?.last_contact_at));
  const chegada = instante(momentoDeChegada(lead)) || instante(lead?.updated_at);
  const referencia = contato || chegada;
  const minutos = referencia ? Math.max(0, (agora - referencia) / 60000) : null;
  const texto = minutos === null ? "—" : duracaoCurta(minutos);
  const base = contato ? "Desde o último contato" : "Sem nenhum contato";
  const frase = minutos === null ? "Sem data de contato" : `${contato ? "Último contato" : "Sem contato"} há ${texto}`;
  if (!isLeadOpen(lead?.status)) return { texto, frase, detalhe: `${base} · negócio encerrado`, situacao: "neutro" };

  const prioridade = lead?.priority || "Média";
  const regra = Array.isArray(regras) ? (regras as RegraDeSla[]).find((r) => r.priority === prioridade) : undefined;
  const limite = regra?.active && regra.limitHours > 0 ? regra.limitHours * 60 : null;
  const julgar = (passados: number, prazo: number, antecedencia: number) => {
    const resta = prazo - passados;
    const relogio = resta < 0 ? `Atrasado há ${duracaoCurta(-resta)}` : resta < 1 ? "Vence agora" : `Faltam ${duracaoCurta(resta)}`;
    return resta < 0
      ? { situacao: "estourado" as const, sla: `SLA estourado há ${duracaoCurta(-resta)}`, relogio, resta }
      : { situacao: resta <= antecedencia ? ("perto" as const) : ("ok" as const), sla: `faltam ${duracaoCurta(resta)} do SLA`, relogio, resta };
  };

  const espera = mapaDeEsperandoResposta(doLead).get(lead?.id);
  if (espera && instante(lead?.last_contact_at) <= espera.desde) {
    const parado = Math.max(0, (agora - espera.desde) / 60000);
    const c = { ...SLA_RESPOSTA_PADRAO, ...(resposta || {}) };
    const r = c.ativo ? julgar(minutosNoExpediente(espera.desde, agora, c), c.minutos, 0) : limite !== null ? julgar(parado, limite, regra!.alertBeforeMinutes || 0) : null;
    return { texto: duracaoCurta(parado), frase: `Esperando há ${duracaoCurta(parado)}`, sla: r?.sla, relogio: r?.relogio, restaMinutos: r?.resta, detalhe: `Cliente esperando resposta${r ? ` · ${r.sla}` : ""}`, situacao: r?.situacao ?? "perto" };
  }
  if (minutos === null) return { texto, frase, detalhe: "Sem data para contar", situacao: "neutro" };
  if (limite === null) return { texto, frase, detalhe: `${base} · SLA ${prioridade} desligado`, situacao: "neutro" };
  const r = julgar(minutos, limite, regra!.alertBeforeMinutes || 0);
  return { texto, frase, sla: r.sla, relogio: r.relogio, restaMinutos: r.resta, detalhe: `${base} · ${r.sla} (${prioridade}: ${regra!.limitHours} h)`, situacao: r.situacao };
}

// SLA de primeiro contato (Configurações › CRM › SLA): a mesma conta para o cartão do funil, os detalhes do lead e a
// prévia da configuração. Sem React, para poder testar.

export interface RegraDeSla { priority: string; limitHours: number; alertBeforeMinutes: number; active: boolean }

export type FaseDoSla = "prazo" | "perto" | "estourado" | "atendido";

export interface SituacaoDoSla {
  fase: FaseDoSla;
  /** minutos que faltam (prazo e perto) ou minutos de atraso (estourado); 0 quando já atendido */
  minutos: number;
}

interface Entrada {
  regras: unknown;
  prioridade?: string | null;
  status?: string | null;
  /** quando o lead chegou */
  criadoEm: string | number | Date | null | undefined;
  /** já houve atividade, reunião ou tarefa com ele */
  teveContato: boolean;
  agora?: number;
}

const DIAS_DE_HISTORICO = 30; // mais antigo que isso, o histórico não é confiável

/** `null` quando não há o que cobrar: sem regra ativa, lead encerrado, sem data ou antigo demais. */
export function situacaoDoSla({ regras, prioridade, status, criadoEm, teveContato, agora = Date.now() }: Entrada): SituacaoDoSla | null {
  if (!Array.isArray(regras) || status === "Fechado" || status === "Perdido") return null;
  const regra = (regras as RegraDeSla[]).find((r) => r.priority === (prioridade || "Média"));
  const criado = criadoEm === null || criadoEm === undefined || criadoEm === "" ? NaN : new Date(criadoEm).getTime();
  if (!regra?.active || !(regra.limitHours > 0) || !Number.isFinite(criado)) return null;
  const passados = (agora - criado) / 60000;
  if (passados > DIAS_DE_HISTORICO * 24 * 60) return null;
  if (teveContato) return { fase: "atendido", minutos: 0 };
  const resta = regra.limitHours * 60 - passados;
  if (resta < 0) return { fase: "estourado", minutos: Math.floor(-resta) };
  return { fase: resta <= (regra.alertBeforeMinutes || 0) ? "perto" : "prazo", minutos: Math.ceil(resta) };
}

export function teveContatoComOLead(leadId: string, atividades: any[] | undefined, reunioes: any[] | undefined, tarefas: any[] | undefined): boolean {
  const doLead = (x: any) => (x?.leadId ?? x?.lead_id) === leadId;
  // Registro automático do sistema (etapa mudada, aviso interno) não é contato com o cliente.
  const contato = (a: any) => doLead(a) && !["sistema", "outro"].includes(String(a?.type ?? "").trim().toLowerCase());
  return !!(atividades?.some(contato) || reunioes?.some(doLead) || tarefas?.some(doLead));
}

/** Quando o lead chegou: a data de cadastro, com a hora quando o registro foi criado nesse mesmo dia. */
export function momentoDeChegada(lead: { date?: string | null; created_at?: string | null } | null | undefined): string | null {
  const data = lead?.date || ""; const criado = lead?.created_at || "";
  if (criado && (!data || criado.slice(0, 10) === data.slice(0, 10))) return criado;
  return data || criado || null;
}

export function duracaoCurta(minutos: number): string {
  if (minutos < 60) return `${Math.max(0, Math.round(minutos))} min`;
  if (minutos < 48 * 60) return `${Math.floor(minutos / 60)} h`;
  return `${Math.floor(minutos / 1440)} d`;
}

/** O texto curto do selo. */
export function textoDoSla(s: SituacaoDoSla): string {
  if (s.fase === "atendido") return "Atendido";
  if (s.fase === "estourado") return s.minutos < 1 ? "Estourou agora" : `Atrasado há ${duracaoCurta(s.minutos)}`;
  return `Faltam ${duracaoCurta(s.minutos)}`;
}

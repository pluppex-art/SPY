// Há quantos dias o negócio está SEM CONTATO de verdade (abas Vazamentos e Ruptura da Central de Receita).
// `timeIdle` dos cards vem de `updated_at`, que qualquer edição ou ajuste em lote zera; aqui vale o contato registrado:
// a atividade mais recente do negócio (WhatsApp, ligação, reunião, nota…) ou `last_contact_at`. Sem nenhum, conta do cadastro.
import { isLeadOpen } from "./leadStatus.js";

export interface AtividadeDeContato { leadId?: string | null; lead_id?: string | null; type?: string | null; created_at?: string | null }
export interface LeadComContato { id: string; last_contact_at?: string | null; created_at?: string | null; updated_at?: string | null }

/** Registros automáticos do sistema (mudança de etapa, cards unificados) não são contato com o cliente. */
const NAO_E_CONTATO = new Set(["sistema", "outro"]);
const DIA = 86_400_000;

const instante = (v: unknown): number => {
  const t = typeof v === "string" && v ? new Date(v).getTime() : NaN;
  return Number.isFinite(t) ? t : 0;
};

/** Negócio -> instante do contato registrado mais recente. */
export function mapaDeUltimoContato(atividades: readonly AtividadeDeContato[] | null | undefined): Map<string, number> {
  const mapa = new Map<string, number>();
  for (const a of atividades || []) {
    const id = a.leadId ?? a.lead_id;
    if (!id || NAO_E_CONTATO.has(String(a.type ?? "").trim().toLowerCase())) continue;
    const t = instante(a.created_at);
    if (t > (mapa.get(id) ?? 0)) mapa.set(id, t);
  }
  return mapa;
}

export function diasSemContato(lead: LeadComContato, contatos: Map<string, number>, agora = Date.now()): number {
  const contato = Math.max(contatos.get(lead.id) ?? 0, instante(lead.last_contact_at));
  const referencia = contato || instante(lead.created_at) || instante(lead.updated_at);
  return referencia ? Math.max(0, Math.floor((agora - referencia) / DIA)) : 0;
}

export const DIAS_QUENTE_SEM_CONTATO = 2;
export const DIAS_OPORTUNIDADE_PARADA = 30;

/**
 * Separa os negócios EM ABERTO que estão vazando: quentes sem contato há mais de 2 dias e parados há mais de 30.
 * Cada negócio entra em um grupo só (quente tem prioridade), para o total não somar o mesmo valor duas vezes.
 */
export function separarLeadsVazando<T extends LeadComContato & { status?: string | null; scoreIA?: number | null; temperature?: string | null }>(
  leads: readonly T[] | null | undefined, atividades: readonly AtividadeDeContato[] | null | undefined, agora = Date.now(),
): { quentes: Array<T & { diasSemContato: number }>; paradas: Array<T & { diasSemContato: number }> } {
  const contatos = mapaDeUltimoContato(atividades);
  const quentes: Array<T & { diasSemContato: number }> = [];
  const paradas: Array<T & { diasSemContato: number }> = [];
  for (const l of leads || []) {
    if (!isLeadOpen(l.status)) continue;
    const dias = diasSemContato(l, contatos, agora);
    const quente = (l.scoreIA ?? 0) > 70 || String(l.temperature ?? "").toLowerCase() === "quente";
    if (quente && dias > DIAS_QUENTE_SEM_CONTATO) quentes.push({ ...l, diasSemContato: dias });
    else if (dias > DIAS_OPORTUNIDADE_PARADA) paradas.push({ ...l, diasSemContato: dias });
  }
  return { quentes, paradas };
}

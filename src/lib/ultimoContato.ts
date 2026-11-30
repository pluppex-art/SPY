// Há quantos dias o negócio está SEM CONTATO de verdade (abas Vazamentos e Ruptura da Central de Receita).
// `timeIdle` dos cards vem de `updated_at`, que qualquer edição ou ajuste em lote zera; aqui vale o contato registrado:
// a atividade mais recente do negócio (WhatsApp, ligação, reunião, nota…) ou `last_contact_at`. Sem nenhum, conta do cadastro.
import { isLeadOpen } from "./leadStatus.js";

export interface AtividadeDeContato { leadId?: string | null; lead_id?: string | null; type?: string | null; created_at?: string | null; title?: string | null; description?: string | null }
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

/** Negócio -> as atividades dele (para não varrer a lista inteira a cada cartão do funil). */
export function agruparPorLead<T extends AtividadeDeContato>(atividades: readonly T[] | null | undefined): Map<string, T[]> {
  const mapa = new Map<string, T[]>();
  for (const a of atividades || []) {
    const id = a.leadId ?? a.lead_id;
    if (!id) continue;
    const lista = mapa.get(id);
    if (lista) lista.push(a); else mapa.set(id, [a]);
  }
  return mapa;
}

export function diasSemContato(lead: LeadComContato, contatos: Map<string, number>, agora = Date.now()): number {
  const contato = Math.max(contatos.get(lead.id) ?? 0, instante(lead.last_contact_at));
  const referencia = contato || instante(lead.created_at) || instante(lead.updated_at);
  return referencia ? Math.max(0, Math.floor((agora - referencia) / DIA)) : 0;
}

/** Palavras de quem só está encerrando a conversa; "sim" e "pode" ficam de fora porque pedem uma ação da loja. */
const ENCERRAMENTO = new Set(("ok okay obg obgd obrigado obrigada brigado brigada muito muitissimo certo certinho entendi entendido valeu vlw blz beleza show " +
  "combinado perfeito otimo top massa joia amem tmj ta bom esta tudo bem de por nada eu que agradeco agradecido agradecida imagina disponha mas entao").split(" "));
/** Sem uma destas, a frase pode ser outra coisa ("tudo bem?" abre conversa). */
const FECHA_SOZINHA = /\b(ok|okay|obg|obgd|obrigad[oa]|brigad[oa]|certo|certinho|entendi|entendido|valeu|vlw|blz|beleza|show|combinado|perfeito|agradeco|disponha|de nada|por nada|ta bom)\b/;

export function ehSoEncerramento(mensagem: unknown): boolean {
  if (typeof mensagem !== "string" || !mensagem.trim()) return false;
  const limpa = mensagem.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
  if (limpa.includes("?")) return false;
  const texto = limpa.replace(/[^a-z0-9]+/g, " ").trim();
  // Só emoji (👍, 🙏): nada a responder. Pontuação solta não conta.
  if (!texto) return /\p{Extended_Pictographic}/u.test(mensagem);
  return texto.split(" ").every((p) => ENCERRAMENTO.has(p) || /^k{2,}$/.test(p)) && FECHA_SOZINHA.test(texto);
}

/** Atendimento da loja: mensagem enviada, ligação, reunião ou e-mail. Anotação interna não responde o cliente. */
const ATENDE = new Set(["whatsapp", "ligação", "ligacao", "meeting", "reunião", "reuniao", "email", "e-mail"]);

export interface EsperaDoCliente { desde: number; mensagem: string }

/** Negócio -> última mensagem do cliente que ainda não teve atendimento depois dela. */
export function mapaDeEsperandoResposta(atividades: readonly AtividadeDeContato[] | null | undefined): Map<string, EsperaDoCliente> {
  const doCliente = new Map<string, EsperaDoCliente>();
  const atendido = new Map<string, number>();
  for (const a of atividades || []) {
    const id = a.leadId ?? a.lead_id;
    const tipo = String(a.type ?? "").trim().toLowerCase();
    if (!id || !ATENDE.has(tipo)) continue;
    const t = instante(a.created_at);
    if (tipo === "whatsapp" && /do cliente/i.test(String(a.title ?? ""))) {
      if (t > (doCliente.get(id)?.desde ?? 0)) doCliente.set(id, { desde: t, mensagem: String(a.description ?? "") });
    } else if (t > (atendido.get(id) ?? 0)) atendido.set(id, t);
  }
  for (const [id, e] of doCliente) if ((atendido.get(id) ?? 0) >= e.desde || ehSoEncerramento(e.mensagem)) doCliente.delete(id);
  return doCliente;
}

export const DIAS_QUENTE_SEM_CONTATO = 2;
export const DIAS_OPORTUNIDADE_PARADA = 30;
export const HORAS_ESPERANDO_RESPOSTA = 24;

type LeadVazando = LeadComContato & { status?: string | null; scoreIA?: number | null; temperature?: string | null };
export type ComDias<T> = T & { diasSemContato: number };

/**
 * Separa os negócios EM ABERTO que estão vazando: cliente esperando resposta (de 24 h a 30 dias), quentes sem contato há mais
 * de 2 dias e parados há mais de 30. Cada negócio entra em um grupo só, nessa ordem, para o total não somar o mesmo valor duas vezes.
 */
export function separarLeadsVazando<T extends LeadVazando>(
  leads: readonly T[] | null | undefined, atividades: readonly AtividadeDeContato[] | null | undefined, agora = Date.now(),
): { esperando: Array<ComDias<T> & { ultimaMensagem: string }>; quentes: Array<ComDias<T>>; paradas: Array<ComDias<T>> } {
  const contatos = mapaDeUltimoContato(atividades);
  const esperas = mapaDeEsperandoResposta(atividades);
  const esperando: Array<ComDias<T> & { ultimaMensagem: string }> = [];
  const quentes: Array<ComDias<T>> = [];
  const paradas: Array<ComDias<T>> = [];
  for (const l of leads || []) {
    if (!isLeadOpen(l.status)) continue;
    const dias = diasSemContato(l, contatos, agora);
    const espera = esperas.get(l.id);
    // last_contact_at posterior à mensagem = alguém atendeu por fora do histórico.
    const horas = espera && instante(l.last_contact_at) <= espera.desde ? (agora - espera.desde) / 3_600_000 : 0;
    const quente = (l.scoreIA ?? 0) > 70 || String(l.temperature ?? "").toLowerCase() === "quente";
    if (espera && horas >= HORAS_ESPERANDO_RESPOSTA && horas <= DIAS_OPORTUNIDADE_PARADA * 24) {
      esperando.push({ ...l, diasSemContato: Math.floor(horas / 24), ultimaMensagem: espera.mensagem });
    } else if (quente && dias > DIAS_QUENTE_SEM_CONTATO) quentes.push({ ...l, diasSemContato: dias });
    else if (dias > DIAS_OPORTUNIDADE_PARADA) paradas.push({ ...l, diasSemContato: dias });
  }
  return { esperando, quentes, paradas };
}

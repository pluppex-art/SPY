/**
 * Quem ganhou é cliente: leva a etiqueta "Ganho" e não sai de Ganho. A saída exige administrador/gestor e uma
 * justificativa escrita, que fica registrada no negócio (customFields.saidaGanho -> historico_saidas_ganho).
 * A mesma regra vale no banco (gatilho leads_trava_saida_ganho), para n8n, integrações e SQL não contornarem a tela.
 */
import { isLeadWon } from "./leadStatus.js";

/** `papelDaEtapa`: devolve "Fechado" quando o id da etapa é a coluna Ganho (mapaPapelPorEtapa). Sem ele, só o status conta. */
export function saiDoGanho(
  atual: { status?: string | null } | undefined,
  mudancas: { status?: string | null; stageId?: string | null },
  papelDaEtapa?: (stageId: string) => string | undefined,
): boolean {
  if (!atual || !isLeadWon(atual.status)) return false;
  if (mudancas.status !== undefined && !isLeadWon(mudancas.status)) return true;
  // Mudou só de etapa (status não veio junto): sair da coluna Ganho também é sair de Ganho.
  if (papelDaEtapa && mudancas.stageId && mudancas.status === undefined) return papelDaEtapa(mudancas.stageId) !== "Fechado";
  return false;
}

export const MIN_JUSTIFICATIVA_GANHO = 8;

export function justificativaValida(texto: string | null | undefined): boolean {
  return String(texto ?? "").trim().length >= MIN_JUSTIFICATIVA_GANHO;
}

/** Marca que acompanha a mudança e que o banco confere. `tipo: "venda_desfeita"` = proposta excluída (fluxo automático da tela). */
export function marcaSaidaGanho(motivo: string, por: string, tipo: "manual" | "venda_desfeita" = "manual", agora = new Date()) {
  return { motivo: motivo.trim(), por, tipo, em: agora.toISOString() };
}

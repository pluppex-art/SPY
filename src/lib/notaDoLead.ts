// Nota do lead que aparece nas telas. Sem React, para poder testar.
import { isLeadWon } from "./leadStatus.js";

/**
 * Venda ganha é 100: a nota mede a chance de fechar, e ela já fechou. Mensagens que chegam depois da venda (entrega,
 * troca, dúvida) faziam o Assessor Secreto recalcular a nota para baixo.
 */
export function notaDoLead(lead: { status?: string | null; scoreIA?: number | null; score_ia?: number | null }): number {
  if (isLeadWon(lead.status)) return 100;
  return lead.scoreIA ?? lead.score_ia ?? 50;
}

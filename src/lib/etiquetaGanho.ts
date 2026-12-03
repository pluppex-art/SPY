/**
 * Quem ganhou é cliente: leva a etiqueta "Ganho" e não sai de Ganho. As exceções são desfazer a venda
 * (excluir a proposta que a fechou) e o administrador corrigindo um ganho lançado por engano.
 */
import { isLeadWon } from "./leadStatus.js";

export function saiDoGanho(atual: { status?: string | null } | undefined, mudancas: { status?: string | null }): boolean {
  return !!atual && isLeadWon(atual.status) && mudancas.status !== undefined && !isLeadWon(mudancas.status);
}

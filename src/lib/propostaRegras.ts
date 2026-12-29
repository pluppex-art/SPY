/** Regras puras da proposta (sem tela), para poder testar. */

export type FormaPagamento = "unico" | "entrada_recorrencia" | "recorrencia";

/** Status que não contam como negócio em andamento. */
const STATUS_QUE_NAO_CONTAM = ["Recusada", "Rascunho", "Cancelada"];

/**
 * Forma de pagamento padrão de uma proposta nova: sem item recorrente, "Entrada + recorrência" cobraria só a
 * entrada (a parcela mensal é a soma dos itens recorrentes), então o padrão é "Pagamento único".
 */
export function formaPagamentoPadrao(recurringTotal: number): FormaPagamento {
  return recurringTotal > 0 ? "entrada_recorrencia" : "unico";
}

/** Quanto do total da proposta o plano de pagamento escolhido deixa sem cobrança (0 quando fecha certo). */
export function faltaCobrarNoPagamento(
  forma: FormaPagamento, recurringTotal: number, totalProposta: number, totalEmNMeses: number,
): number {
  if (forma === "unico" || recurringTotal > 0) return 0;
  return Math.max(0, totalProposta - totalEmNMeses);
}

/** O lead só troca o valor digitado pelo das propostas quando existe ao menos uma proposta que conta. */
export function leadTemPropostaQueConta(leadId: string, propostas: Array<{ lead_id?: string | null; status?: string }>): boolean {
  return propostas.some((p) => p.lead_id === leadId && !STATUS_QUE_NAO_CONTAM.includes(String(p.status)));
}

/**
 * Valor gravado em `proposals.valor`. Com item recorrente é a mensalidade, e o resto do sistema mede o desconto da
 * proposta comparando essa mensalidade com a dos itens (e aplica a mesma proporção em todos os itens). Por isso o
 * desconto geral entra na mensalidade na mesma proporção que vale para o total: abater o desconto inteiro só da
 * mensalidade (R$ 197 − R$ 10) encolhia também os itens pontuais (R$ 944 virava R$ 896,08).
 */
export function valorGravadoDaProposta(recurringTotal: number, totalProposta: number, subtotal: number): number {
  if (recurringTotal <= 0) return totalProposta;
  const proporcao = subtotal > 0 ? Math.min(1, Math.max(0, totalProposta / subtotal)) : 1;
  return recurringTotal * proporcao;
}

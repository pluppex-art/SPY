/**
 * Quanto de uma venda entrou em DINHEIRO (o que vai para a gaveta do caixa).
 * - Dinheiro puro: o total da venda.
 * - Misto: só a parte "Dinheiro: R$ X" da descrição gravada na venda.
 * - Qualquer outra forma (Pix, cartão, crediário): zero.
 */
export function dinheiroDaVenda(forma: string | null | undefined, valorTotal: number): number {
  const f = String(forma ?? "").trim();
  if (!f) return 0;
  if (/^misto\b/i.test(f)) {
    const m = f.match(/dinheiro:\s*R\$\s*(-?[\d.]+(?:,\d+)?)/i);
    if (!m) return 0;
    const txt = m[1];
    // "1.234,50" (pt-BR) ou "40.5"/"40" (como o campo numérico entrega)
    const n = txt.includes(",") ? Number(txt.replace(/\./g, "").replace(",", ".")) : Number(txt);
    return Number.isFinite(n) && n > 0 ? Math.min(n, Math.max(0, valorTotal)) : 0;
  }
  return /dinheiro/i.test(f) ? Math.max(0, valorTotal) : 0;
}

/** Texto do motivo gravado no fechamento: guarda o esperado, o contado e a diferença (a tabela não tem coluna para isso). */
export function motivoDoFechamento(esperado: number, contado: number | null): string {
  const brl = (n: number) => `R$ ${n.toFixed(2).replace(".", ",")}`;
  if (contado === null) return "Fechamento de Turno com Conferência (valor contado não informado)";
  const dif = Math.round((contado - esperado) * 100) / 100;
  const rotulo = dif === 0 ? "sem diferença" : dif > 0 ? `sobra ${brl(dif)}` : `falta ${brl(-dif)}`;
  return `Fechamento de Turno com Conferência · esperado ${brl(esperado)} · contado ${brl(contado)} · ${rotulo}`;
}

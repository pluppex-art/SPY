// Taxa do cartão (Stripe) repassada ao cliente: o que cai na conta, depois de o Stripe descontar a taxa dele, é o valor cheio.
// Só o cartão paga taxa: o Pix não entra aqui. A conta é a mesma na tela e no servidor.
export type TaxaCartao = { percentual: number; fixaCents: number };

/** Taxa padrão do Stripe no Brasil para cartão (conferida em pagamentos de teste: 3,99% + R$ 0,39). */
export const TAXA_CARTAO_PADRAO: TaxaCartao = { percentual: 3.99, fixaCents: 39 };

/** Lê a taxa do ambiente (TAXA_CARTAO_PERCENTUAL e TAXA_CARTAO_FIXA_CENTS); com percentual 0, não há repasse. */
export function taxaCartaoDoAmbiente(env: Record<string, string | undefined> = process.env): TaxaCartao {
  const p = Number(String(env.TAXA_CARTAO_PERCENTUAL ?? "").replace(",", "."));
  const f = Number(env.TAXA_CARTAO_FIXA_CENTS);
  return {
    percentual: env.TAXA_CARTAO_PERCENTUAL?.trim() && Number.isFinite(p) && p >= 0 && p < 30 ? p : TAXA_CARTAO_PADRAO.percentual,
    fixaCents: env.TAXA_CARTAO_FIXA_CENTS?.trim() && Number.isFinite(f) && f >= 0 && f <= 1000 ? Math.round(f) : TAXA_CARTAO_PADRAO.fixaCents,
  };
}

/** Quanto somar ao valor para o cliente cobrir a taxa: (valor + fixa) ÷ (1 − %), arredondado para cima. */
export function taxaDoCartaoCents(baseCents: number, taxa: TaxaCartao): number {
  if (!(baseCents > 0) || taxa.percentual <= 0) return 0;
  return Math.max(0, Math.ceil((baseCents + taxa.fixaCents) / (1 - taxa.percentual / 100)) - Math.round(baseCents));
}

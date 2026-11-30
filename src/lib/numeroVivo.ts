// Entende um indicador já formatado ("R$ 1.234,50", "58,8%", 12) para ele poder contar até o valor.
// Só aceita UM número no formato brasileiro, com no máximo um prefixo e uma unidade curta; qualquer outra coisa
// (datas, "12/20", "2h 30min") fica parada, porque contar mostraria um número que não existe.

export interface NumeroLido {
  prefixo: string;
  sufixo: string;
  valor: number;
  casas: number;
  milhar: boolean;
}

const FORMATO = /^([^\d]{0,6}?)(\d{1,3}(?:\.\d{3})+|\d+)(,\d{1,2})?(\s?(?:%|mil|mi|dias?|h|min)?)$/;

export function lerNumero(texto: string | number): NumeroLido | null {
  if (typeof texto === "number") {
    if (!Number.isSafeInteger(texto)) return null;
    return { prefixo: texto < 0 ? "-" : "", sufixo: "", valor: Math.abs(texto), casas: 0, milhar: false };
  }
  const m = FORMATO.exec(texto);
  if (!m) return null;
  const [, prefixo, inteiro, decimais = "", sufixo] = m;
  const valor = Number(inteiro.replace(/\./g, "") + decimais.replace(",", "."));
  if (!Number.isFinite(valor)) return null;
  return { prefixo, sufixo, valor, casas: Math.max(0, decimais.length - 1), milhar: inteiro.includes(".") };
}

/** Escreve um valor intermediário no mesmo formato do número lido. */
export function escreverNumero(lido: NumeroLido, valor: number): string {
  const numero = valor.toLocaleString("pt-BR", { minimumFractionDigits: lido.casas, maximumFractionDigits: lido.casas, useGrouping: lido.milhar });
  return `${lido.prefixo}${numero}${lido.sufixo}`;
}

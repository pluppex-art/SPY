// "Há quantos dias sem comprar" (Central de Receita › Ruptura). Sem React, para poder testar.

export const OPCOES_SEM_COMPRAR = [3, 7, 15, 30, 60, 90] as const;
const PADRAO = 30;

/**
 * O prazo que a aba abre: 30 dias; em empresa nova, onde ninguém está há tanto tempo sem comprar, o maior prazo
 * menor que já mostra alguém (para a tela não ficar vazia por falta de histórico).
 */
export function prazoInicialSemComprar(diasDosClientes: number[]): number {
  const candidatos = OPCOES_SEM_COMPRAR.filter((n) => n <= PADRAO).reverse();
  return candidatos.find((n) => diasDosClientes.some((d) => d >= n)) ?? PADRAO;
}

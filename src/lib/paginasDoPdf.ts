/** Onde quebrar as páginas de uma captura de tela sem partir um cartão ou uma linha no meio. */
export type Bloco = { topo: number; base: number };

/** Devolve os trechos [início, fim] de cada página. A primeira pode ser menor, por causa do cabeçalho. */
export function fatiarEmPaginas(total: number, alturaPagina: number, blocos: Bloco[], alturaPrimeira = alturaPagina): Array<[number, number]> {
  const paginas: Array<[number, number]> = [];
  if (alturaPagina <= 0 || alturaPrimeira <= 0) return paginas;
  let inicio = 0;
  while (total - inicio > 1) {
    const altura = paginas.length ? alturaPagina : alturaPrimeira;
    let fim = Math.min(total, inicio + altura);
    // Recua até antes do bloco cortado, sem deixar a página quase vazia. Bloco maior que a página é cortado mesmo.
    const minimo = inicio + altura * 0.25;
    for (let mudou = fim < total; mudou; ) {
      mudou = false;
      for (const b of blocos) {
        if (b.topo < fim && b.base > fim && b.topo >= minimo) { fim = b.topo; mudou = true; }
      }
    }
    paginas.push([inicio, fim]);
    inicio = fim;
  }
  return paginas;
}

// Quais janelas (modais) estão abertas e em que ordem. Serve para duas coisas:
//  - o Esc fecha só a janela de CIMA (antes fechava todas as abertas de uma vez);
//  - a rolagem do fundo é travada pela primeira janela e liberada só quando a ÚLTIMA fecha.
const pilha: string[] = [];

/** Registra a janela como a mais de cima. Devolve true se ela é a primeira (nenhuma outra estava aberta). */
export function abrirJanela(id: string): boolean {
  const primeira = pilha.length === 0;
  if (!pilha.includes(id)) pilha.push(id);
  return primeira;
}

/** Tira a janela da pilha. Devolve true se não sobrou nenhuma aberta. */
export function fecharJanela(id: string): boolean {
  const i = pilha.indexOf(id);
  if (i >= 0) pilha.splice(i, 1);
  return pilha.length === 0;
}

export const ehJanelaDeCima = (id: string): boolean => pilha[pilha.length - 1] === id;
export const janelasAbertas = (): number => pilha.length;

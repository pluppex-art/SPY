// Regras para o funil mostrado no Pipeline e o marcado na sidebar (?funil=) serem sempre o mesmo.

/** Correção automática quando a lista de funis muda: só troca pelo 1º se a escolha atual (ou a do endereço) não valer. */
export function corrigirFunil(atual: string, pool: { id: string }[], todos: { id: string }[], naUrl: string | null): string {
  if (atual === "__todos__" || pool.length === 0) return atual;
  // O funil pedido pelo menu vale mesmo que a aba (comercial/SDR) ainda não tenha trocado neste desenho da tela.
  if (atual && atual === naUrl && todos.some((f) => f.id === atual)) return atual;
  return pool.some((f) => f.id === atual) ? atual : pool[0].id;
}

/** O que gravar em ?funil= (null = não mexer). Endereço que mudou sozinho (clique no menu) manda na tela, não o contrário. */
export function funilParaUrl(escolhido: string, anterior: string, naUrl: string | null): string | null {
  if (!escolhido || escolhido === naUrl) return null;
  return !naUrl || escolhido !== anterior ? escolhido : null;
}

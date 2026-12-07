/**
 * O texto de /build-id.txt indica uma versão publicada diferente da que a aba está rodando?
 * Só vale um id de verdade: se vier uma página HTML (rewrite do servidor) ou vazio, não é versão nova.
 */
export function haVersaoNova(publicado: string, daAba: string): boolean {
  const id = publicado.trim();
  return /^[A-Za-z0-9_-]{6,64}$/.test(id) && id !== daAba;
}

// Depois de uma publicação, os arquivos antigos (código no nome) somem do servidor. A aba que ficou aberta ainda
// pede o arquivo velho e falha, com um texto diferente em cada navegador. A saída é recarregar uma vez.
const ARQUIVO_VELHO = /Failed to fetch dynamically imported module|error loading dynamically imported module|Importing a module script failed|Unable to preload CSS|is not a valid JavaScript MIME type/i;
const CHAVE = "spy_chunk_reload_at";
const ESPERA_MS = 10_000;

export const erroDeArquivoVelho = (mensagem: string) => ARQUIVO_VELHO.test(mensagem);

/** Já recarregamos há pouco? Se o erro voltou, não é versão velha: é problema de verdade. */
export function acabouDeRecarregar(): boolean {
  try { return Date.now() - Number(sessionStorage.getItem(CHAVE) || 0) < ESPERA_MS; } catch { return true; }
}

/** Recarrega a página, no máximo uma vez a cada 10 s. Devolve true se está recarregando. */
export function recarregarParaVersaoNova(): boolean {
  if (acabouDeRecarregar()) return false;
  try { sessionStorage.setItem(CHAVE, String(Date.now())); } catch { return false; }
  window.location.reload();
  return true;
}

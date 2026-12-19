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
const JANELA_MS = 60_000; // tentativas contadas dentro de 1 minuto
const TENTATIVAS = 2;      // recarrega até 2 vezes antes de considerar problema de verdade
const ESPERA_MS = 3_000;   // e não recarrega de novo em menos de 3 s (a publicação pode levar uns segundos para chegar em todos os servidores)

export const erroDeArquivoVelho = (mensagem: string) => ARQUIVO_VELHO.test(mensagem);

function tentativas(): number[] {
  try {
    const l = JSON.parse(sessionStorage.getItem(CHAVE) || "[]");
    return (Array.isArray(l) ? l : [Number(l)]).map(Number).filter((t) => Date.now() - t < JANELA_MS);
  } catch { return [TENTATIVAS, TENTATIVAS].map(() => Date.now()); }
}

/** Já recarregamos as vezes que dá? Se o erro continua depois disso, não é versão velha: é problema de verdade. */
export function acabouDeRecarregar(): boolean {
  return tentativas().length >= TENTATIVAS;
}

/** Recarrega a página (no máximo 2 vezes por minuto, com 3 s entre elas). Devolve true se está recarregando. */
export function recarregarParaVersaoNova(): boolean {
  const t = tentativas();
  if (t.length >= TENTATIVAS || (t.length && Date.now() - Math.max(...t) < ESPERA_MS)) return false;
  try { sessionStorage.setItem(CHAVE, JSON.stringify([...t, Date.now()])); } catch { return false; }
  window.location.reload();
  return true;
}

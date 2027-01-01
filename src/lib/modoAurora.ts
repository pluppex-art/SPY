/**
 * Modo Aurora: o SPY aberto dentro da moldura do app da Aurora (aurora.spycrm.com.br).
 * Liga quando o endereço traz `embed=aurora` E a página está dentro de outra página. Guarda na sessão da aba,
 * porque a navegação interna do SPY perde o `?embed=aurora` do endereço. Só muda o que aparece na tela
 * (esconde menus repetidos); não muda login, permissões nem dados.
 */
const CHAVE = "spy.modoAurora";

type Ambiente = { search: string; dentroDeMoldura: boolean; guardado: string | null };

export function calcularModoAurora({ search, dentroDeMoldura, guardado }: Ambiente): boolean {
  if (!dentroDeMoldura) return false; // aberto direto no navegador nunca entra no modo
  if (new URLSearchParams(search).get("embed") === "aurora") return true;
  return guardado === "1";
}

function dentroDeMoldura(): boolean {
  try { return window.self !== window.top; } catch { return true; } // acesso negado ao topo = está em moldura de outro site
}

let valor: boolean | null = null;

export function estaNoModoAurora(): boolean {
  if (valor !== null) return valor;
  if (typeof window === "undefined") return false;
  let guardado: string | null = null;
  try { guardado = window.sessionStorage.getItem(CHAVE); } catch { /* armazenamento bloqueado: segue só pelo endereço */ }
  valor = calcularModoAurora({ search: window.location.search, dentroDeMoldura: dentroDeMoldura(), guardado });
  if (valor) { try { window.sessionStorage.setItem(CHAVE, "1"); } catch { /* ignora */ } }
  return valor;
}

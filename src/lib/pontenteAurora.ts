/**
 * Ponte entre o SPY (dentro da moldura) e o app da Aurora. Troca só o tipo da tela e o caminho dela, sem dados de
 * cliente. Cada lado só aceita mensagem vinda do outro endereço combinado.
 */
const ORIGENS_DA_AURORA = new Set(["https://aurora.spycrm.com.br", "http://localhost:5180"]);

export interface TelaAtual { spyAurora: 1; tipo: "tela"; caminho: string; modulo: string | null }

export function origemDaAuroraValida(origem: string): boolean {
  return ORIGENS_DA_AURORA.has(origem);
}

/** Só caminhos internos do app (/app/...), sem endereço externo, sem // e sem barra invertida. */
export function caminhoInternoValido(c: unknown): c is string {
  return typeof c === "string" && c.length <= 300 && /^\/app(\/|$|\?)/.test(c) && !c.includes("//") && !c.includes("\\") && !/[\u0000-\u001f]/.test(c);
}

export function montarTela(pathname: string, modulo: string | null): TelaAtual {
  return { spyAurora: 1, tipo: "tela", caminho: pathname.slice(0, 300), modulo };
}

/** Lê o comando "abrir tela" enviado pela Aurora; devolve o caminho ou null se a mensagem não for válida. */
export function lerComandoAbrir(origem: string, dados: unknown): string | null {
  if (!origemDaAuroraValida(origem)) return null;
  const d = dados as { spyAurora?: unknown; tipo?: unknown; caminho?: unknown } | null;
  if (!d || d.spyAurora !== 1 || d.tipo !== "abrir") return null;
  return caminhoInternoValido(d.caminho) ? d.caminho : null;
}

/** A Aurora pede para mostrar o menu de módulos do SPY (a lista já respeita módulos da empresa e cargo da pessoa). */
export function lerComandoMenu(origem: string, dados: unknown): boolean {
  if (!origemDaAuroraValida(origem)) return false;
  const d = dados as { spyAurora?: unknown; tipo?: unknown } | null;
  return !!d && d.spyAurora === 1 && d.tipo === "menu";
}

/** Envia para a Aurora (a página que contém esta moldura). Só nos dois endereços combinados. */
export function avisarAuroraDaTela(tela: TelaAtual): void {
  if (typeof window === "undefined" || window.parent === window) return;
  const ref = document.referrer ? new URL(document.referrer).origin : "";
  const alvo = origemDaAuroraValida(ref) ? ref : "https://aurora.spycrm.com.br";
  try { window.parent.postMessage(tela, alvo); } catch { /* moldura sem permissão: ignora */ }
}

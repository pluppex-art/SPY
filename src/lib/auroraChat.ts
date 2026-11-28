/** Textos do balão de chat da Aurora (saudação, atalhos e negrito das respostas). */

/** Primeiro nome para cumprimentar: "GUSTAVO HENRIQUE" vira "Gustavo". */
export function primeiroNome(nome?: string | null): string {
  const primeiro = nome?.trim().split(/\s+/)[0] ?? "";
  if (!primeiro || primeiro.includes("@")) return "";
  return primeiro.charAt(0).toLocaleUpperCase("pt-BR") + primeiro.slice(1).toLocaleLowerCase("pt-BR");
}

export function saudacaoDaAurora(nome?: string | null): string {
  const primeiro = primeiroNome(nome);
  return `Olá${primeiro ? `, ${primeiro}` : ""}! Sou a Aurora. Como posso ajudar? Escreva, fale ou escolha um atalho.`;
}

export const ATALHOS_AURORA = ["Resuma o meu dia", "Quais tarefas estão atrasadas?", "Quais leads estão sem contato?", "Quais são as próximas reuniões?"];

export interface Trecho { texto: string; negrito: boolean }

const NEGRITO = /\*\*(?=\S)([^\n]*?\S)\*\*|\*(?=[^\s*])([^*\n]*?[^\s*])?\*/g;

/** Separa o que a Aurora marcou como negrito (*assim* ou **assim**); títulos "## " viram negrito. */
export function trechosDaResposta(resposta: string): Trecho[] {
  const texto = resposta.replace(/^#{1,6}[ \t]+(.+)$/gm, (_m, titulo: string) => `**${titulo.replace(/\*+/g, "")}**`);
  const trechos: Trecho[] = [];
  let fim = 0;
  for (const m of texto.matchAll(NEGRITO)) {
    const conteudo = m[1] ?? m[2];
    if (!conteudo) continue;
    if (m.index > fim) trechos.push({ texto: texto.slice(fim, m.index), negrito: false });
    trechos.push({ texto: conteudo, negrito: true });
    fim = m.index + m[0].length;
  }
  if (fim < texto.length) trechos.push({ texto: texto.slice(fim), negrito: false });
  return trechos;
}

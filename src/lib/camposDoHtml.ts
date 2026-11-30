/**
 * Caixinhas de edição de um HTML pronto: acha os textos (título, parágrafo, item, botão), os links e as imagens e troca
 * só o trecho alterado. Todo o resto do HTML do cliente fica exatamente como estava.
 */
import { semEntidades } from "./emailHtml.js";

export type ChaveDaParte = "texto" | "link" | "imagem" | "descricao";
export interface Parte { chave: ChaveDaParte; valor: string; inicio: number; fim: number }
export interface Campo { id: string; rotulo: string; partes: Parte[] }

const TOKEN = /<!--[\s\S]*?(?:-->|$)|<![^>]*>|<\/?[a-zA-Z][^\s/>]*(?:"[^"]*"|'[^']*'|[^'">])*>/g;
const SEM_CONTEUDO = new Set(["area", "base", "br", "col", "embed", "hr", "img", "input", "link", "meta", "source", "track", "wbr"]);
const IGNORADOS = new Set(["head", "style", "script", "title", "noscript", "template"]);
const NEGRITO = new Set(["strong", "b"]);

interface Pedaco { tipo: "texto" | "tag" | "outro"; inicio: number; fim: number; nome: string; fecha: boolean; bruto: string }

function separar(html: string): Pedaco[] {
  const out: Pedaco[] = []; let ate = 0;
  const texto = (a: number, b: number) => { if (b > a) out.push({ tipo: "texto", inicio: a, fim: b, nome: "", fecha: false, bruto: html.slice(a, b) }); };
  for (const m of html.matchAll(TOKEN)) {
    const i = m.index!; texto(ate, i); ate = i + m[0].length;
    const tag = /^<(\/?)([a-zA-Z][^\s/>]*)/.exec(m[0]);
    out.push({ tipo: tag ? "tag" : "outro", inicio: i, fim: ate, nome: tag?.[2].toLowerCase() ?? "", fecha: tag?.[1] === "/", bruto: m[0] });
  }
  texto(ate, html.length);
  return out;
}

/** Posição de um atributo dentro do HTML (com as aspas, para trocar tudo). */
function atributo(p: Pedaco, nome: string): { valor: string; inicio: number; fim: number } | null {
  const m = new RegExp(`([\\s/]${nome}\\s*=\\s*)("[^"]*"|'[^']*'|[^\\s>"']+)`, "i").exec(p.bruto);
  if (!m) return null;
  const inicio = p.inicio + m.index + m[1].length;
  return { valor: semEntidades(m[2].replace(/^["']|["']$/g, "")), inicio, fim: inicio + m[2].length };
}

const rotuloDe = (pilha: string[]) => {
  for (let i = pilha.length - 1; i >= 0; i--) {
    const n = pilha[i];
    if (/^h[1-6]$/.test(n)) return n === "h1" ? "Título (H1)" : n === "h2" ? "Subtítulo (H2)" : `Título (${n.toUpperCase()})`;
    if (n === "a" || n === "button") return "Botão ou link";
    if (n === "li") return "Item de lista";
    if (n === "p") return "Texto";
  }
  return "Texto";
};

/** Texto do HTML → o que aparece na caixinha (espaços do código viram um só; <br> vira linha nova; negrito vira **). */
const paraCaixa = (trecho: string) => semEntidades(
  trecho.replace(/\s+/g, " ").replace(/ ?<br\b[^>]*> ?/gi, "\n").replace(/<(?:strong|b)>([\s\S]*?)<\/(?:strong|b)>/gi, "**$1**"),
).replace(/ /g, " ").trim();

export function camposDoHtml(html: string): Campo[] {
  const pedacos = separar(String(html ?? ""));
  const campos: Campo[] = [];
  const pilha: { nome: string; tag: Pedaco }[] = [];
  const linkUsado = new Set<number>();
  const novo = (rotulo: string, partes: Parte[]) => campos.push({ id: `campo${campos.length}`, rotulo, partes });
  const linkAberto = () => { for (let i = pilha.length - 1; i >= 0; i--) if (pilha[i].nome === "a") return pilha[i].tag; return null; };
  const parteDoLink = (): Parte | null => {
    const a = linkAberto(); if (!a || linkUsado.has(a.inicio)) return null;
    const h = atributo(a, "href");
    if (!h || /\{\{/.test(h.valor)) return null; // o link de sair da lista não é para mexer
    linkUsado.add(a.inicio);
    return { chave: "link", ...h };
  };

  /** Quantos pedaços formam um trecho em negrito simples a partir de i (0 = não é). */
  const negritoEm = (i: number) => {
    const abre = pedacos[i];
    if (abre?.tipo !== "tag" || abre.fecha || !NEGRITO.has(abre.nome) || !/^<(?:strong|b)\s*>$/i.test(abre.bruto)) return 0;
    for (let j = i + 1; j < pedacos.length; j++) {
      const p = pedacos[j];
      if (p.tipo === "tag" && p.fecha && p.nome === abre.nome) return j - i + 1;
      if (p.tipo !== "texto" && !(p.tipo === "tag" && p.nome === "br")) return 0;
    }
    return 0;
  };

  for (let i = 0; i < pedacos.length; i++) {
    const p = pedacos[i];
    if (pilha.some((x) => IGNORADOS.has(x.nome))) {
      if (p.tipo === "tag" && p.fecha) { const k = pilha.map((x) => x.nome).lastIndexOf(p.nome); if (k >= 0) pilha.length = k; }
      continue;
    }
    // Um trecho corrido: texto, quebras de linha e negritos simples.
    let j = i; let temTexto = false;
    while (j < pedacos.length) {
      const q = pedacos[j]; const n = negritoEm(j);
      if (q.tipo === "texto") { temTexto ||= !!paraCaixa(q.bruto); j++; }
      else if (q.tipo === "tag" && q.nome === "br") j++;
      else if (n) { temTexto ||= pedacos.slice(j + 1, j + n - 1).some((x) => x.tipo === "texto" && !!paraCaixa(x.bruto)); j += n; }
      else break;
    }
    if (j > i) {
      if (temTexto) {
        let a = pedacos[i].inicio; let b = pedacos[j - 1].fim;
        // Espaços e quebras nas pontas ficam fora, para não mudar o espaçamento do modelo.
        const ponta = /^(?:\s|<br\b[^>]*>)+/i.exec(html.slice(a, b)); if (ponta) a += ponta[0].length;
        for (let m; (m = /(?:\s|<br\b[^>]*>)+$/i.exec(html.slice(a, b))); ) b -= m[0].length;
        const link = parteDoLink();
        novo(rotuloDe(pilha.map((x) => x.nome)), [{ chave: "texto", valor: paraCaixa(html.slice(a, b)), inicio: a, fim: b }, ...(link ? [link] : [])]);
      }
      i = j - 1; continue;
    }
    if (p.tipo !== "tag") continue;
    if (p.fecha) { const k = pilha.map((x) => x.nome).lastIndexOf(p.nome); if (k >= 0) pilha.length = k; continue; }
    if (p.nome === "img") {
      const src = atributo(p, "src");
      // Pixel de contagem (1x1) não é imagem do e-mail.
      if (src && !/^1(px)?$/.test(atributo(p, "width")?.valor ?? "")) {
        const alt = atributo(p, "alt"); const link = parteDoLink();
        novo("Imagem", [{ chave: "imagem", ...src }, ...(alt ? [{ chave: "descricao" as const, ...alt }] : []), ...(link ? [link] : [])]);
      }
    }
    if (!SEM_CONTEUDO.has(p.nome) && !/\/\s*>$/.test(p.bruto)) {
      // Parágrafo e item abertos sem fechamento terminam quando o próximo começa.
      if ((p.nome === "p" || p.nome === "li") && pilha[pilha.length - 1]?.nome === p.nome) pilha.pop();
      pilha.push({ nome: p.nome, tag: p });
    }
  }
  return campos;
}

const escapar = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

function paraHtml(chave: ChaveDaParte, valor: string): string {
  if (chave !== "texto") return `"${escapar(valor.trim()).replace(/"/g, "&quot;")}"`;
  return escapar(valor.trim()).replace(/\*\*([^*\n]+)\*\*/g, "<strong>$1</strong>").replace(/\r?\n/g, "<br>");
}

/**
 * Troca uma parte de um campo. Devolve o HTML novo e os campos com as posições ajustadas — a lista continua a mesma
 * mesmo que a pessoa apague todo o texto de uma caixinha.
 */
export function trocarCampo(html: string, campos: Campo[], id: string, chave: ChaveDaParte, valor: string): { html: string; campos: Campo[] } {
  const parte = campos.find((c) => c.id === id)?.partes.find((p) => p.chave === chave);
  if (!parte) return { html, campos };
  const trecho = paraHtml(chave, valor);
  const diferenca = trecho.length - (parte.fim - parte.inicio);
  return {
    html: html.slice(0, parte.inicio) + trecho + html.slice(parte.fim),
    campos: campos.map((c) => ({
      ...c,
      partes: c.partes.map((p) => (p === parte ? { ...p, valor, fim: p.inicio + trecho.length }
        : p.inicio >= parte.fim ? { ...p, inicio: p.inicio + diferenca, fim: p.fim + diferenca } : p)),
    })),
  };
}

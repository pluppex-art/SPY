/**
 * Cartão de link (WhatsApp, Facebook, LinkedIn…) das páginas dos clientes. Esses leitores não rodam JavaScript:
 * sem isto, todo link mostraria o título e a imagem do SPY. Só eles recebem este HTML (ver vercel.json);
 * quem abre no navegador continua vendo a página normal.
 */
import { tituloDoHtml } from "../src/lib/paginaHtml.js";

const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);

function metaDoHtml(html: string, nome: string): string {
  for (const m of html.matchAll(/<meta\b[^>]*>/gi)) {
    const tag = m[0];
    if (new RegExp(`\\b(?:property|name)\\s*=\\s*["']${nome}["']`, "i").test(tag)) return /\bcontent\s*=\s*"([^"]*)"|\bcontent\s*=\s*'([^']*)'/i.exec(tag)?.slice(1).find(Boolean) ?? "";
  }
  return "";
}

/** Só https ou arquivo do próprio sistema ("/lp/…"), que vira endereço completo. */
function enderecoDaImagem(u: string, origem: string): string {
  if (/^https:\/\//i.test(u)) return u;
  return /^\/(?!\/)/.test(u) ? origem + u : "";
}

export function cartaoDaPagina(p: { nome: string; empresa: string; html: string; favicon?: string }, origem: string, caminho: string): string {
  const titulo = metaDoHtml(p.html, "og:title") || tituloDoHtml(p.html) || p.nome;
  const descricao = metaDoHtml(p.html, "og:description") || metaDoHtml(p.html, "description");
  // A imagem escolhida na página; sem ela, a primeira imagem da página e depois o ícone. Nunca a do SPY.
  const imagem = [metaDoHtml(p.html, "og:image"), /<img\b[^>]*?\ssrc\s*=\s*["']([^"']+)["']/i.exec(p.html)?.[1] ?? "", p.favicon ?? ""]
    .map((u) => enderecoDaImagem(u.replace(/&amp;/g, "&"), origem)).find(Boolean) ?? "";
  // Título e descrição vêm do HTML, então já podem ter "&amp;": desfaz antes de escapar.
  const limpo = (s: string) => esc(s.replace(/&quot;/g, '"').replace(/&amp;/g, "&"));
  const meta = (k: string, v: string) => (v ? `<meta ${k.startsWith("og:") ? "property" : "name"}="${k}" content="${v}">` : "");
  return `<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><title>${limpo(titulo)}</title>`
    + meta("description", limpo(descricao)) + meta("og:type", "website") + meta("og:url", esc(origem + caminho))
    + meta("og:site_name", limpo(p.empresa)) + meta("og:title", limpo(titulo)) + meta("og:description", limpo(descricao))
    + meta("og:image", esc(imagem)) + meta("twitter:card", imagem ? "summary_large_image" : "summary")
    + `</head><body><a href="${esc(origem + caminho)}">${limpo(titulo)}</a></body></html>`;
}

export const LEITOR_DE_LINK = /^WhatsApp\/|facebookexternalhit|Facebot|Twitterbot|LinkedInBot|Slackbot|TelegramBot|Discordbot|SkypeUriPreview/i;

/**
 * E-mail montado em cartões, no visual dos e-mails do S.P.Y. (faixa colorida, título grande, destaque e botão), com a
 * logo e a cor da empresa. O corpo gravado é o HTML pronto; os cartões vão junto, num comentário, para voltar a editar.
 */
export type TipoDeCartao = "etiqueta" | "titulo" | "subtitulo" | "texto" | "destaque" | "botao" | "imagem";
export interface Cartao {
  id: string; tipo: TipoDeCartao;
  /** Texto do cartão (no botão, o que está escrito nele; na imagem, a descrição). */
  texto: string;
  /** Destaque: o rótulo pequeno em cima do valor. */
  rotulo?: string;
  /** Botão: para onde leva. Imagem: o endereço da imagem. */
  url?: string;
  /** Imagem: link ao clicar. */
  link?: string;
}
export interface Marca { nome: string; cor?: string | null; logo?: string | null }

export const TIPOS_DE_CARTAO: { tipo: TipoDeCartao; nome: string; exemplo: string }[] = [
  { tipo: "etiqueta", nome: "Etiqueta", exemplo: "Novidade" },
  { tipo: "titulo", nome: "Título (H1)", exemplo: "Sua vaga está confirmada" },
  { tipo: "subtitulo", nome: "Subtítulo (H2)", exemplo: "Sábado, às 9h" },
  { tipo: "texto", nome: "Texto", exemplo: "Olá, {{primeiro_nome}}!\n\nEscreva aqui a sua mensagem." },
  { tipo: "destaque", nome: "Destaque", exemplo: "14 de novembro, 9h" },
  { tipo: "botao", nome: "Botão", exemplo: "Quero saber mais" },
  { tipo: "imagem", nome: "Imagem", exemplo: "Descrição da imagem" },
];
const TIPOS = new Set(TIPOS_DE_CARTAO.map((t) => t.tipo));
export const MAX_CARTOES = 40;

let contador = 0;
export const novoCartao = (tipo: TipoDeCartao, dados: Partial<Cartao> = {}): Cartao => ({ texto: "", ...dados, tipo, id: `c${Date.now().toString(36)}${(contador++).toString(36)}` });
/** Ponto de partida de um e-mail novo: cartões vazios (cartão vazio não aparece no e-mail). */
export const cartoesIniciais = (): Cartao[] => (["etiqueta", "titulo", "subtitulo", "texto", "destaque", "botao"] as TipoDeCartao[]).map((t) => novoCartao(t));

const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

/** "www.site.com" vira "https://www.site.com"; o que não é endereço de internet ou de e-mail é ignorado. */
export function enderecoDoLink(v: string | undefined): string | null {
  const t = String(v ?? "").trim();
  if (!t || /\s/.test(t)) return null;
  if (/^(https?:\/\/[^<>"']+|mailto:[^<>"']+|tel:\+?[\d()-]+)$/i.test(t)) return t;
  return /^[a-z0-9-]+(\.[a-z0-9-]+)+([/?#][^<>"']*)?$/i.test(t) ? `https://${t}` : null;
}
const enderecoDeImagem = (v: string | undefined) => { const u = enderecoDoLink(v); return u && /^https?:/i.test(u) ? u : null; };

/** O cartão aparece no e-mail? */
export const cartaoPreenchido = (c: Cartao) =>
  c.tipo === "botao" ? !!c.texto.trim() && !!enderecoDoLink(c.url)
    : c.tipo === "imagem" ? !!enderecoDeImagem(c.url)
      : c.tipo === "destaque" ? !!(c.texto.trim() || c.rotulo?.trim()) : !!c.texto.trim();

// Cores: a da empresa, escurecida quando é clara demais para letra branca.
const HEX = /^#[0-9a-f]{6}$/i;
const rgb = (h: string) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
const misturar = (a: string, b: string, q: number) => { const y = rgb(b); return `#${rgb(a).map((v, i) => Math.round(v + (y[i] - v) * q).toString(16).padStart(2, "0")).join("")}`; };
const clara = (h: string) => { const [r, g, b] = rgb(h); return (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255 > 0.55; };

const FONTE = "Arial,Helvetica,sans-serif";

/** **negrito**, [texto](https://…) e quebras de linha; o resto é texto puro. */
function formatar(texto: string, cor: string): string {
  const links: string[] = [];
  return esc(texto.replace(/\u0000/g, "").replace(/\r\n/g, "\n").trim())
    .replace(/\[([^\]\n]{1,120})\]\(((?:https?:\/\/|mailto:)[^\s)]+)\)/g, (_m, l: string, u: string) => `\u0000${links.push(`<a href="${u}" style="color:${cor}">${l}</a>`) - 1}\u0000`)
    .replace(/https?:\/\/[^\s<\u0000]*[^\s<\u0000.,;:!?)]/g, (u) => `\u0000${links.push(`<a href="${u}" style="color:${cor}">${u}</a>`) - 1}\u0000`)
    .replace(/\*\*([^*\n]{1,300})\*\*/g, "<strong>$1</strong>")
    .replace(/\u0000(\d+)\u0000/g, (_m, i) => links[Number(i)] ?? "")
    .replace(/\n/g, "<br>");
}

const MARCA_CARTOES = /<!--spy:cartoes ([A-Za-z0-9\-_.!~*'()%]*)-->\n?/;
export const semMarcaDeCartoes = (html: string) => html.replace(new RegExp(MARCA_CARTOES.source, "g"), "");

/** Cartões guardados no corpo, ou null quando o corpo não foi montado em cartões. */
export function lerModelo(html: string): Cartao[] | null {
  const m = MARCA_CARTOES.exec(String(html ?? ""));
  if (!m) return null;
  try {
    const lista = JSON.parse(decodeURIComponent(m[1]));
    if (!Array.isArray(lista)) return null;
    const txt = (v: unknown) => (typeof v === "string" ? v : "");
    return lista.slice(0, MAX_CARTOES).filter((c) => TIPOS.has(c?.tipo)).map((c) => novoCartao(c.tipo, {
      texto: txt(c.texto), ...(c.rotulo ? { rotulo: txt(c.rotulo) } : {}), ...(c.url ? { url: txt(c.url) } : {}), ...(c.link ? { link: txt(c.link) } : {}),
    }));
  } catch { return null; }
}

/** HTML do e-mail a partir dos cartões; vazio enquanto nenhum cartão tem conteúdo. */
export function renderModelo(cartoes: Cartao[], marca: Marca): string {
  const visiveis = cartoes.filter(cartaoPreenchido);
  if (!visiveis.length) return "";
  const base = HEX.test(marca.cor || "") ? marca.cor! : "#7C3AED";
  const cor = clara(base) ? misturar(base, "#000000", 0.45) : base;
  const escuro = misturar(cor, "#000000", 0.22);
  const nome = esc(marca.nome || "Sua empresa");
  const logo = /^https:\/\/[^\s"'<>]+$/i.test(marca.logo || "") ? marca.logo! : null;

  const bloco = (c: Cartao): string => {
    switch (c.tipo) {
      case "etiqueta": return `<table role="presentation" cellspacing="0" cellpadding="0" style="margin:0 0 20px"><tr><td style="background:${misturar(cor, "#ffffff", 0.86)};border-radius:999px;padding:8px 18px;font-family:${FONTE};font-size:13px;font-weight:800;letter-spacing:.8px;text-transform:uppercase;color:${cor}">${esc(c.texto.trim())}</td></tr></table>`;
      case "titulo": return `<h1 style="margin:0 0 12px;font-family:${FONTE};font-size:34px;line-height:1.15;font-weight:800;letter-spacing:-.5px;color:#111827">${formatar(c.texto, cor)}</h1>`;
      case "subtitulo": return `<h2 style="margin:0 0 18px;font-family:${FONTE};font-size:23px;line-height:1.3;font-weight:800;color:${cor}">${formatar(c.texto, cor)}</h2>`;
      case "texto": return c.texto.replace(/\r\n/g, "\n").trim().split(/\n{2,}/).map((p) => `<p style="margin:0 0 18px;font-family:${FONTE};font-size:16px;line-height:1.65;color:#374151">${formatar(p, cor)}</p>`).join("\n");
      case "destaque": return `<table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="margin:4px 0 22px;background:${misturar(cor, "#ffffff", 0.93)};border-radius:18px"><tr><td style="padding:20px 24px;font-family:${FONTE}">${c.rotulo?.trim() ? `<div style="font-size:11px;letter-spacing:1.5px;text-transform:uppercase;color:#6b7280">${esc(c.rotulo.trim())}</div>` : ""}${c.texto.trim() ? `<div style="margin-top:4px;font-size:20px;line-height:1.35;font-weight:800;color:#111827">${formatar(c.texto, cor)}</div>` : ""}</td></tr></table>`;
      case "botao": return `<table role="presentation" cellspacing="0" cellpadding="0" style="margin:6px auto 24px"><tr><td align="center" style="background:${cor};border-radius:12px"><a href="${esc(enderecoDoLink(c.url)!)}" style="display:inline-block;padding:15px 34px;font-family:${FONTE};font-size:16px;font-weight:800;color:#ffffff;text-decoration:none">${esc(c.texto.trim())}</a></td></tr></table>`;
      case "imagem": {
        const img = `<img src="${esc(enderecoDeImagem(c.url)!)}" alt="${esc(c.texto.trim())}" width="520" style="display:block;width:100%;max-width:520px;height:auto;margin:0 auto;border:0;border-radius:14px">`;
        const link = enderecoDoLink(c.link);
        return `<div style="margin:4px 0 22px">${link ? `<a href="${esc(link)}">${img}</a>` : img}</div>`;
      }
    }
  };
  const topo = logo
    ? `<table role="presentation" cellspacing="0" cellpadding="0"><tr><td style="background:#ffffff;border-radius:12px;padding:10px 16px"><img src="${esc(logo)}" alt="${nome}" style="display:block;max-height:44px;max-width:200px;border:0"></td></tr></table>`
    : `<div style="font-family:${FONTE};font-size:24px;font-weight:800;letter-spacing:2px;color:#ffffff">${nome}</div>`;
  const dados = encodeURIComponent(JSON.stringify(cartoes.slice(0, MAX_CARTOES).map(({ id: _id, ...c }) => c)));

  return `<!--spy:cartoes ${dados}-->
<!doctype html>
<html lang="pt-BR">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>${nome}</title>
</head>
<body style="margin:0;padding:0;background:#f2f3f7">
<table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background:#f2f3f7"><tr><td align="center" style="padding:24px 12px">
<table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:600px;background:#ffffff;border-radius:18px;overflow:hidden">
<tr><td style="background:${cor};background-image:linear-gradient(135deg,${escuro} 0%,${cor} 100%);padding:24px 32px">${topo}</td></tr>
<tr><td style="padding:32px 32px 12px">
${visiveis.map(bloco).join("\n")}
</td></tr>
<tr><td align="center" style="padding:18px 32px 24px;border-top:1px solid #e5e7eb;font-family:${FONTE};font-size:12px;line-height:1.6;color:#6b7280">Você recebeu este e-mail de ${nome}.<br><a href="{{descadastro}}" style="color:#6b7280">Não quero mais receber</a></td></tr>
</table>
</td></tr></table>
</body>
</html>`;
}

/** Só o texto dos cartões, para as dicas de entrega. */
export const textoDosCartoes = (cartoes: Cartao[]) =>
  cartoes.filter(cartaoPreenchido).map((c) => (c.tipo === "botao" ? `${c.texto} ${enderecoDoLink(c.url)}` : c.tipo === "imagem" ? c.texto : [c.rotulo, c.texto].filter(Boolean).join(" "))).join("\n\n");

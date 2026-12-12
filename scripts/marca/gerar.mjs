/**
 * Gera todas as artes da logo a partir dos vetores oficiais do Manual de Marca 10.0 (dezembro/2026): o símbolo do S
 * dentro da mira aberta, as letras "SPY" e a assinatura "INTELIGÊNCIA COMERCIAL". Os arquivos de fontes-v10/ saíram
 * do próprio PDF do manual, sem redesenhar. (O agente secreto da versão 6.0 virou mascote do sistema e vive em
 * Agente.tsx; ele não entra na logo.)
 *   node scripts/marca/gerar.mjs
 * Como o manual é aplicado aqui:
 *   - o nome é "SPY · Inteligência Comercial": toda logo horizontal leva a assinatura; só o símbolo sozinho (ícones,
 *     favicon) e a versão "sem assinatura" ficam sem ela;
 *   - símbolo sempre em cor chapada, sem degradê. Dentro do sistema o símbolo usa a cor de cada empresa; o laranja
 *     fica só na página de recuperação, que tem tema âmbar.
 */
import { chromium } from "playwright";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const AQUI = path.dirname(fileURLToPath(import.meta.url));
const PUBLIC = path.join(AQUI, "..", "..", "public");
// o desenho de cada fonte, sem a casca <svg>; a cor sai do desenho para ser aplicada por camada
const miolo = (nome, camada) => fs.readFileSync(path.join(AQUI, "fontes-v10", nome), "utf8")
  .replace(/^[\s\S]*?<svg[^>]*>/, "").replace(/<\/svg>\s*$/, "").replace(/fill="#[0-9A-Fa-f]{6}"/, `fill="__${camada}__"`).trim();
const SIMBOLO = miolo("simbolo.svg", "COR");
const LETRAS = miolo("letras.svg", "TEXTO");
const ASSINATURA = miolo("assinatura.svg", "TEXTO");

const ROXO_SPY = "#7A2BFF"; // Ultravioleta
const NOITE = "#0F0B1A"; // Grafite
const LARANJA = "#F97316";
const LADO = 176.35; // o símbolo é um quadrado
const LARGURA_NOME = 314.7, ALTURA_LETRAS = 89.36;

const svg = (w, h, corpo) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" width="${w}" height="${h}">${corpo}</svg>`;
/** Pinta as camadas do desenho: símbolo (cor) e letras (texto). null esconde a camada. */
const pintar = (d, { cor = ROXO_SPY, texto = NOITE } = {}) => (cor === null && d.includes("__COR__") || texto === null && d.includes("__TEXTO__")) ? "" : d.replaceAll("__COR__", cor ?? "none").replaceAll("__TEXTO__", texto ?? "none");

/** Logo horizontal, 521,4 x 176,35: símbolo à esquerda; à direita as letras e, se houver, a assinatura (como na página 6 do manual). */
const LARGURA_H = LADO + 29.2 + LARGURA_NOME; // respiro entre símbolo e letras: 29,2
function horizontal({ assinatura = true, ...camadas } = {}) {
  const x = LADO + 29.2;
  const letras = assinatura ? 29.1 : (LADO - ALTURA_LETRAS) / 2;
  return `<g>${pintar(SIMBOLO, camadas)}</g><g transform="translate(${x} ${letras})">${pintar(LETRAS, camadas)}</g>` +
    (assinatura ? `<g transform="translate(${x} ${(128.6).toFixed(2)})">${pintar(ASSINATURA, camadas)}</g>` : "");
}
/** Horizontal em 720x320, encostada à esquerda e centrada na altura. */
const cheiaDesenho = (opcoes = {}) => {
  const k = 700 / LARGURA_H;
  return `<g transform="translate(10 ${((320 - LADO * k) / 2).toFixed(2)}) scale(${k.toFixed(4)})">${horizontal(opcoes)}</g>`;
};
const cheia = (opcoes = {}) => svg(720, 320, cheiaDesenho(opcoes));

/** Símbolo centrado num quadrado de lado L, sobre fundo opcional. `parte` = quanto do lado o desenho ocupa. */
function quadrado(L, parte, { fundo = NOITE, raio = 0, ...camadas } = {}) {
  const k = (L * parte) / LADO;
  const bg = fundo ? `<rect width="${L}" height="${L}" rx="${raio}" fill="${fundo}"/>` : "";
  return svg(L, L, `${bg}<g transform="translate(${((L - LADO * k) / 2).toFixed(2)} ${((L - LADO * k) / 2).toFixed(2)}) scale(${k.toFixed(4)})">${pintar(SIMBOLO, camadas)}</g>`);
}

// ---------- o que vai para public/ ----------
const mascara = { cor: "#fff", texto: null };
const escuro = { cor: null, texto: "#fff" };
const claro = { cor: null, texto: NOITE };
const tela = (w, h, larguraLogo, fundo = NOITE) => {
  const k = larguraLogo / 700;
  return svg(w, h, `<rect width="${w}" height="${h}" fill="${fundo}"/><g transform="translate(${(w - 720 * k) / 2} ${(h - 320 * k) / 2}) scale(${k.toFixed(4)})">${cheiaDesenho({ cor: ROXO_SPY, texto: "#fff" })}</g>`);
};
// ícone de app do manual: tudo branco sobre o roxo
const app = (L, parte) => quadrado(L, parte, { fundo: ROXO_SPY, cor: "#fff" });

const artes = {
  // camadas do componente <Logo>: a máscara é pintada com a cor da empresa
  "logo-full-color.webp": cheia({ assinatura: false, ...mascara }),
  "logo-full-white.webp": cheia({ assinatura: false, ...escuro }),
  "logo-full-dark.webp": cheia({ assinatura: false, ...claro }),
  "logo-icon-color.webp": quadrado(256, 1, { fundo: null, ...mascara }),
  "logo-icon-white.webp": quadrado(256, 1, { fundo: null, ...escuro }),
  "logo-icon-dark.webp": quadrado(256, 1, { fundo: null, ...claro }),
  // as mesmas camadas com "Inteligência Comercial" (<Logo assinatura>)
  "logo-assinatura-color.webp": cheia({ assinatura: true, ...mascara }),
  "logo-assinatura-white.webp": cheia({ assinatura: true, ...escuro }),
  "logo-assinatura-dark.webp": cheia({ assinatura: true, ...claro }),
  // páginas públicas
  "logo-topbar.webp": cheia({ assinatura: true, cor: ROXO_SPY, texto: "#fff" }),
  "logo-topbar-laranja.webp": cheia({ assinatura: true, cor: LARANJA, texto: "#fff" }),
  "logo-full.png": tela(1280, 720, 760),
  "logo-icon.png": quadrado(512, 0.72),
  "spy-icon.png": quadrado(512, 0.72), // recortado em círculo nas páginas
  "spy-og-banner.png": tela(1200, 630, 780),
  // favicon: o símbolo sobre grafite. Ícones de app: branco sobre roxo
  "favicon-16x16.png": quadrado(16, 0.94, { raio: 3 }),
  "favicon-32x32.png": quadrado(32, 0.9, { raio: 7 }),
  "apple-touch-icon.png": app(180, 0.72),
  "pwa-192.png": app(192, 0.72),
  "pwa-512.png": app(512, 0.72),
  "pwa-maskable-512.png": app(512, 0.54), // dentro da área segura do Android
};

// a marca embutida nos e-mails (server/emailAssets.ts): branca sobre a cor da empresa, grafite no claro
const doEmail = {
  // logo oficial inteira, branca, do cabeçalho e do rodapé (720x268: a horizontal sem a sobra de cima e de baixo)
  "logo-white": svg(720, 268, `<g transform="translate(0 -26)">${cheiaDesenho({ assinatura: true, cor: "#fff", texto: "#fff" })}</g>`),
  "mark-white": quadrado(144, 1, { fundo: null, cor: "#fff" }),
  "mark-dark": quadrado(144, 1, { fundo: null, cor: NOITE }),
};

const navegador = await chromium.launch();
const pagina = await navegador.newPage();
const desenhar = async (nome, desenho) => {
  const url = await pagina.evaluate(async ({ desenho, tipo }) => {
    const img = new Image();
    img.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(desenho)}`;
    await img.decode();
    const c = Object.assign(document.createElement("canvas"), { width: img.width, height: img.height });
    c.getContext("2d").drawImage(img, 0, 0);
    return c.toDataURL(tipo, 1); // qualidade 1 em WebP = sem perda
  }, { desenho, tipo: nome.endsWith(".webp") ? "image/webp" : "image/png" });
  return url.split(",")[1];
};
for (const [nome, desenho] of Object.entries(artes)) fs.writeFileSync(path.join(PUBLIC, nome), Buffer.from(await desenhar(nome, desenho), "base64"));
const EMAIL = path.join(AQUI, "..", "..", "server", "emailAssets.ts");
let modulo = fs.readFileSync(EMAIL, "utf8");
for (const [chave, desenho] of Object.entries(doEmail)) {
  const alvo = new RegExp(`("${chave}":\\s*")[A-Za-z0-9+/=]+(")`);
  if (!alvo.test(modulo)) throw new Error(`não achei "${chave}" em emailAssets.ts`);
  const png = await desenhar(`${chave}.png`, desenho);
  modulo = modulo.replace(alvo, (_, antes, depois) => antes + png + depois);
}
fs.writeFileSync(EMAIL, modulo);
await navegador.close();

fs.writeFileSync(path.join(PUBLIC, "spy-favicon.svg"), quadrado(256, 0.8, { raio: 58 }));
fs.writeFileSync(path.join(PUBLIC, "logo-spy-inteligencia-comercial.svg"), cheia({ assinatura: true, cor: ROXO_SPY, texto: NOITE }));
// logo em vetor para os vídeos de venda
fs.writeFileSync(path.join(AQUI, "..", "vsl", "logo.svg"), cheia({ assinatura: false, cor: ROXO_SPY, texto: "#fff" }));
console.log(`${Object.keys(artes).length + 2} artes geradas`);

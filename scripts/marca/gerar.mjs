/**
 * Gera todas as artes da logo a partir do vetor oficial (Manual de Marca 2.0, nov/2026).
 *   node scripts/marca/gerar.mjs
 * Duas decisões nossas sobre o pacote oficial (28/11/2026):
 *   - a logo vai só com o símbolo e "SPY", sem a assinatura "Sistema Operacional Autônomo";
 *   - o sistema é roxo. O laranja do manual fica só na página de recuperação, que tem tema âmbar.
 */
import { chromium } from "playwright";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const AQUI = path.dirname(fileURLToPath(import.meta.url));
const PUBLIC = path.join(AQUI, "..", "..", "public");
const oficial = fs.readFileSync(path.join(AQUI, "fontes", "logo-oficial.svg"), "utf8");
// o primeiro texto branco do vetor oficial é a palavra "SPY" (em curvas)
const SPY = oficial.match(/<path fill="#FFFFFF" transform="translate\(236\.00 104\.42\)" d="([^"]+)"/)[1];

const ROXO = ["#B57BFF", "#8B3CF7", "#6616E4"];
const LARANJA = ["#FFB02E", "#FF7A18", "#F0480A"];
const NOITE = "#0B0C0E";
const GRAFITE = "#15171A";

const CHAPEU = [
  "M69.6 79L72 65Q75 56 88 54Q100 59 112 54Q125 56 128 65L130.4 79Z",
  "M68.4 86L68 90H132L131.6 86Z",
  "M49 99Q49 90 66 89H134Q151 90 151 99Q151 108 134 108H66Q49 108 49 99Z",
];
const OLHOS = "M66 117L93 123Q89 133 77 133Q66 130 66 117ZM134 117L107 123Q111 133 123 133Q134 130 134 117Z";

const degrade = (cores) => `<defs><linearGradient id="spy" gradientUnits="userSpaceOnUse" x1="30" y1="20" x2="170" y2="180"><stop offset="0" stop-color="${cores[0]}"/><stop offset=".55" stop-color="${cores[1]}"/><stop offset="1" stop-color="${cores[2]}"/></linearGradient></defs>`;

/** Símbolo num quadro de 200x200. `reduzido` = traço grosso, para 16 a 32 px. cor/olhos = null esconde a camada. */
function simbolo({ reduzido = false, cor = "url(#spy)", olhos = "#fff" } = {}) {
  const chapeu = cor ? CHAPEU.map((d) => `<path fill="${cor}" d="${d}"/>`).join("") : "";
  const rosto = chapeu + (olhos ? `<path fill="${olhos}" d="${OLHOS}"/>` : "");
  const mira = !cor ? "" : `<circle cx="100" cy="100" r="80" fill="none" stroke="${cor}" stroke-width="${reduzido ? 14 : 9}"/><path fill="${cor}" d="${reduzido
    ? "M91 0h18v26H91zM91 174h18v26H91zM0 91h26v18H0zM174 91h26v18h-26z"
    : "M94 6h12v28H94zM94 166h12v28H94zM6 94h28v12H6zM166 94h28v12h-28z"}"/>`;
  return mira + (reduzido ? `<g transform="translate(100 100) scale(1.22) translate(-100 -96)">${rosto}</g>` : rosto);
}

const svg = (w, h, corpo, cores = ROXO) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" width="${w}" height="${h}">${degrade(cores)}${corpo}</svg>`;

/** Logo horizontal em 720x320: símbolo à esquerda e "SPY" centrado na altura dele. */
function horizontal({ cor = "url(#spy)", olhos = "#fff", texto = "#fff" } = {}) {
  const s = 280 / 188; // o desenho ocupa de 6 a 194 no quadro do símbolo
  const t = 376 / 184.2; // largura de "SPY" no vetor: de 4 a 188,2
  const palavra = texto ? `<path fill="${texto}" transform="translate(${(334 - 4 * t).toFixed(2)} ${(160 + 31.65 * t).toFixed(2)}) scale(${t.toFixed(4)})" d="${SPY}"/>` : "";
  return `<g transform="translate(${(10 - 6 * s).toFixed(2)} ${(20 - 6 * s).toFixed(2)}) scale(${s.toFixed(4)})">${simbolo({ cor, olhos })}</g>${palavra}`;
}

/** Símbolo centrado num quadrado de lado L ocupando a fração `parte`, sobre fundo opcional. */
function quadrado(L, parte, { reduzido = false, fundo = NOITE, raio = 0, cores = ROXO, ...camadas } = {}) {
  const miolo = reduzido ? 200 : 188;
  const k = (L * parte) / miolo;
  const bg = fundo ? `<rect width="${L}" height="${L}" rx="${raio}" fill="${fundo}"/>` : "";
  return svg(L, L, `${bg}<g transform="translate(${L / 2} ${L / 2}) scale(${k.toFixed(4)}) translate(-100 -100)">${simbolo({ reduzido, ...camadas })}</g>`, cores);
}

// ---------- o que vai para public/ ----------
const mascara = { cor: "#fff", olhos: null };
const escuro = { cor: null, olhos: "#fff" };
const claro = { cor: null, olhos: GRAFITE };
const cheia = (opcoes, cores) => svg(720, 320, horizontal(opcoes), cores);
const tela = (w, h, larguraLogo, fundo = NOITE) => {
  const k = larguraLogo / 700;
  return svg(w, h, `<rect width="${w}" height="${h}" fill="${fundo}"/><g transform="translate(${(w - 720 * k) / 2} ${(h - 320 * k) / 2}) scale(${k.toFixed(4)})">${horizontal()}</g>`);
};

const artes = {
  // camadas do componente <Logo>: a máscara é pintada com a cor da empresa
  "logo-full-color.webp": cheia({ ...mascara, texto: null }),
  "logo-full-white.webp": cheia({ ...escuro, texto: "#fff" }),
  "logo-full-dark.webp": cheia({ ...claro, texto: GRAFITE }),
  "logo-icon-color.webp": quadrado(256, 0.94, { reduzido: true, fundo: null, ...mascara }),
  "logo-icon-white.webp": quadrado(256, 0.94, { reduzido: true, fundo: null, ...escuro }),
  "logo-icon-dark.webp": quadrado(256, 0.94, { reduzido: true, fundo: null, ...claro }),
  // páginas públicas
  "logo-topbar.webp": cheia({}),
  "logo-topbar-laranja.webp": cheia({}, LARANJA),
  "logo-full.png": tela(1280, 720, 760),
  "logo-icon.png": quadrado(512, 0.72),
  "spy-icon.png": quadrado(512, 0.72),
  "spy-og-banner.png": tela(1200, 630, 780),
  // favicon e ícones de app (abaixo de 48 px: símbolo reduzido)
  "favicon-16x16.png": quadrado(16, 0.9, { reduzido: true, raio: 3 }),
  "favicon-32x32.png": quadrado(32, 0.86, { reduzido: true, raio: 6 }),
  "apple-touch-icon.png": quadrado(180, 0.76),
  "pwa-192.png": quadrado(192, 0.76),
  "pwa-512.png": quadrado(512, 0.76),
  "pwa-maskable-512.png": quadrado(512, 0.62), // dentro da área segura do Android
};

const navegador = await chromium.launch();
const pagina = await navegador.newPage();
for (const [nome, desenho] of Object.entries(artes)) {
  const url = await pagina.evaluate(async ({ desenho, tipo }) => {
    const img = new Image();
    img.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(desenho)}`;
    await img.decode();
    const c = Object.assign(document.createElement("canvas"), { width: img.width, height: img.height });
    c.getContext("2d").drawImage(img, 0, 0);
    return c.toDataURL(tipo, 1); // qualidade 1 em WebP = sem perda
  }, { desenho, tipo: nome.endsWith(".webp") ? "image/webp" : "image/png" });
  fs.writeFileSync(path.join(PUBLIC, nome), Buffer.from(url.split(",")[1], "base64"));
}
await navegador.close();

fs.writeFileSync(path.join(PUBLIC, "spy-favicon.svg"), quadrado(256, 0.76, { reduzido: true, raio: 48 }));
// logo em vetor para os vídeos de venda
fs.writeFileSync(path.join(AQUI, "..", "vsl", "logo.svg"), cheia({}));
console.log(`${Object.keys(artes).length + 2} artes geradas`);

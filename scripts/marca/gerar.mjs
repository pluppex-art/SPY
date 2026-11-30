/**
 * Gera todas as artes da logo a partir dos vetores oficiais do Brand Kit (nov/2026, "detetive na mira com a seta").
 *   node scripts/marca/gerar.mjs
 * Decisões nossas sobre o pacote oficial (30/11/2026):
 *   - a logo vai só com o símbolo e "SPY", sem a assinatura "Sistema Operacional Autônomo";
 *   - o sistema é roxo. O laranja do kit fica só na página de recuperação, que tem tema âmbar.
 */
import { chromium } from "playwright";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const AQUI = path.dirname(fileURLToPath(import.meta.url));
const PUBLIC = path.join(AQUI, "..", "..", "public");
const fonte = (nome) => fs.readFileSync(path.join(AQUI, "fontes", nome), "utf8");
// as peças do desenho (mira, seta, chapéu, rosto) e a palavra "SPY" em curvas, copiadas sem redesenhar
const PECAS = fonte("spy-simbolo-cor.svg").match(/<(path|rect)\b[^>]*\/>/g);
const SPY = fonte("spy-horizontal-sem-assinatura-cor.svg").match(/<g transform="translate\(0 58\.47\)"><path d="([^"]+)"/)[1];

const ROXO = { gradiente: ["#B57BFF", "#6616E4"], seta: "#AC6DFF" };
const LARANJA = { gradiente: ["#FFA62B", "#EE5A0E"], seta: "#FF9A26" };
const NOITE = "#0E0F11";
const GRAFITE = "#15171A";

const degrade = (c) => `<defs><linearGradient id="spy" gradientUnits="userSpaceOnUse" x1="40" y1="30" x2="165" y2="175"><stop offset="0" stop-color="${c.gradiente[0]}"/><stop offset="1" stop-color="${c.gradiente[1]}"/></linearGradient></defs>`;

/** Símbolo no quadro "10 -6 190 194" do kit. cor/olhos = null esconde a camada; seta = cor chapada da ponta. */
function simbolo({ cor = "url(#spy)", seta = ROXO.seta, olhos = "#fff" } = {}) {
  return PECAS.map((peca) => {
    const rosto = peca.includes("#FFFFFF");
    if (rosto) return olhos ? peca.replaceAll("#FFFFFF", olhos) : "";
    if (!cor) return "";
    return peca.replace(/url\(#[\w-]+\)/g, cor).replaceAll("#FF9A26", cor === "url(#spy)" ? seta : cor);
  }).join("");
}

const svg = (w, h, corpo, cores = ROXO) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" width="${w}" height="${h}">${degrade(cores)}${corpo}</svg>`;

/** Logo horizontal em 720x320, nas proporções do kit (432,91 x 194), encostada à esquerda. */
function horizontal({ cor = "url(#spy)", seta = ROXO.seta, olhos = "#fff", texto = "#fff" } = {}) {
  const k = 1.55;
  const palavra = texto ? `<g transform="translate(0 58.47)"><path fill="${texto}" d="${SPY}"/></g>` : "";
  return `<g transform="translate(10 ${((320 - 194 * k) / 2).toFixed(2)}) scale(${k})"><g transform="translate(-10 6)">${simbolo({ cor, seta, olhos })}</g>${palavra}</g>`;
}

/** Símbolo centrado num quadrado de lado L ocupando a fração `parte`, sobre fundo opcional. */
function quadrado(L, parte, { fundo = NOITE, raio = 0, cores = ROXO, ...camadas } = {}) {
  const k = (L * parte) / 194;
  const bg = fundo ? `<rect width="${L}" height="${L}" rx="${raio}" fill="${fundo}"/>` : "";
  return svg(L, L, `${bg}<g transform="translate(${L / 2} ${L / 2}) scale(${k.toFixed(4)}) translate(-105 -91)">${simbolo({ seta: cores.seta, ...camadas })}</g>`, cores);
}

// ---------- o que vai para public/ ----------
const mascara = { cor: "#fff", olhos: null };
const escuro = { cor: null, olhos: "#fff" };
const claro = { cor: null, olhos: GRAFITE };
const cheia = (opcoes = {}, cores = ROXO) => svg(720, 320, horizontal({ seta: cores.seta, ...opcoes }), cores);
const tela = (w, h, larguraLogo, fundo = NOITE) => {
  const k = larguraLogo / 700;
  return svg(w, h, `<rect width="${w}" height="${h}" fill="${fundo}"/><g transform="translate(${(w - 720 * k) / 2} ${(h - 320 * k) / 2}) scale(${k.toFixed(4)})">${horizontal()}</g>`);
};

const artes = {
  // camadas do componente <Logo>: a máscara é pintada com a cor da empresa
  "logo-full-color.webp": cheia({ ...mascara, texto: null }),
  "logo-full-white.webp": cheia({ ...escuro, texto: "#fff" }),
  "logo-full-dark.webp": cheia({ ...claro, texto: GRAFITE }),
  "logo-icon-color.webp": quadrado(256, 0.94, { fundo: null, ...mascara }),
  "logo-icon-white.webp": quadrado(256, 0.94, { fundo: null, ...escuro }),
  "logo-icon-dark.webp": quadrado(256, 0.94, { fundo: null, ...claro }),
  // páginas públicas
  "logo-topbar.webp": cheia({}),
  "logo-topbar-laranja.webp": cheia({}, LARANJA),
  "logo-full.png": tela(1280, 720, 760),
  "logo-icon.png": quadrado(512, 0.72),
  "spy-icon.png": quadrado(512, 0.66), // recortado em círculo nas páginas: a ponta da seta precisa caber
  "spy-og-banner.png": tela(1200, 630, 780),
  // favicon e ícones de app, no modelo de app-icon/ do kit
  "favicon-16x16.png": quadrado(16, 0.92, { raio: 3 }),
  "favicon-32x32.png": quadrado(32, 0.88, { raio: 7 }),
  "apple-touch-icon.png": quadrado(180, 0.78),
  "pwa-192.png": quadrado(192, 0.78),
  "pwa-512.png": quadrado(512, 0.78),
  "pwa-maskable-512.png": quadrado(512, 0.58), // dentro da área segura do Android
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

fs.writeFileSync(path.join(PUBLIC, "spy-favicon.svg"), quadrado(256, 0.78, { raio: 58 }));
// logo em vetor para os vídeos de venda
fs.writeFileSync(path.join(AQUI, "..", "vsl", "logo.svg"), cheia({}));
console.log(`${Object.keys(artes).length + 2} artes geradas`);

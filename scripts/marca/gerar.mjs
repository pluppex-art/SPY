/**
 * Gera todas as artes da logo a partir dos vetores oficiais do Manual de Marca 6.0 (30/11/2026): mira de anel fechado
 * com quatro marcas, chapéu, olhos alegres e sorriso. Os arquivos de fontes/ são os do manual, sem redesenhar.
 *   node scripts/marca/gerar.mjs
 * Como o manual é aplicado aqui:
 *   - o nome é "SPY · Inteligência Comercial": toda logo horizontal leva a assinatura (pedido do dono em
 *     04/12/2026); só o símbolo sozinho (ícones, favicon) e os vídeos já gravados vão sem ela;
 *   - dentro do sistema a mira e o chapéu usam a cor de cada empresa. O laranja fica só na página de recuperação,
 *     que tem tema âmbar.
 */
import { chromium } from "playwright";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const AQUI = path.dirname(fileURLToPath(import.meta.url));
const PUBLIC = path.join(AQUI, "..", "..", "public");
// o desenho de cada fonte, sem a casca <svg> e sem o degradê dela
const miolo = (nome) => fs.readFileSync(path.join(AQUI, "fontes", nome), "utf8")
  .replace(/^[\s\S]*?<svg[^>]*>/, "").replace(/<\/svg>\s*$/, "").replace(/<defs>[\s\S]*?<\/defs>/, "");
const SIMBOLO = miolo("spy-simbolo-cor.svg");
const SEM_ASSINATURA = miolo("spy-horizontal-sem-assinatura-cor.svg");
const PRINCIPAL = miolo("spy-horizontal-cor.svg");
const INICIO_DO_NOME = /(?=<g transform="translate\(251\.20 )/; // daqui em diante são as letras e a assinatura
if (SEM_ASSINATURA.split(INICIO_DO_NOME).length !== 2 || PRINCIPAL.split(INICIO_DO_NOME).length !== 2) throw new Error("as fontes da logo mudaram de formato");

const ROXO = { gradiente: ["#C4B5FD", "#7C3AED"] }; // o degradê do símbolo em fundo escuro
const LARANJA = { gradiente: ["#F6A847", "#E2652A"] };
const ROXO_SPY = "#7C3AED";
const AMEIXA = "#1E1535";
const NOITE = "#0F0B1A";

const degrade = (c) => `<defs><linearGradient id="spy" gradientUnits="userSpaceOnUse" x1="70" y1="50" x2="330" y2="370"><stop offset="0" stop-color="${c.gradiente[0]}"/><stop offset="1" stop-color="${c.gradiente[1]}"/></linearGradient></defs>`;

/** Pinta as camadas do desenho: mira e chapéu (cor), olhos e sorriso (olhos), letras (texto). null esconde a camada. */
function pintar(desenho, { cor = "url(#spy)", olhos = "#fff", texto = "#fff" } = {}) {
  const [figura, ...nome] = desenho.split(INICIO_DO_NOME);
  return figura.replaceAll("url(#g)", cor ?? "none").replaceAll(AMEIXA, olhos ?? "none") + nome.join("").replaceAll(AMEIXA, texto ?? "none");
}

const svg = (w, h, corpo, cores = ROXO) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" width="${w}" height="${h}">${degrade(cores)}${corpo}</svg>`;

/** Logo horizontal em 720x320, encostada à esquerda. A arte ocupa 645,84 x 228,48 nas duas versões. */
function horizontal({ assinatura = false, ...camadas } = {}) {
  const k = 700 / 645.84;
  const topo = assinatura ? -148.32 : -169.24;
  return `<g transform="translate(10 ${((320 - 228.48 * k) / 2).toFixed(2)}) scale(${k.toFixed(4)}) translate(-1.36 ${(-topo).toFixed(2)})">${pintar(assinatura ? PRINCIPAL : SEM_ASSINATURA, camadas)}</g>`;
}

/** Símbolo centrado num quadrado de lado L, sobre fundo opcional. `parte` = quanto do lado o desenho ocupa. */
function quadrado(L, parte, { fundo = NOITE, raio = 0, cores = ROXO, ...camadas } = {}) {
  const k = (L * parte) / 358;
  const bg = fundo ? `<rect width="${L}" height="${L}" rx="${raio}" fill="${fundo}"/>` : "";
  return svg(L, L, `${bg}<g transform="translate(${L / 2} ${L / 2}) scale(${k.toFixed(4)}) translate(-200 -200)">${pintar(SIMBOLO, camadas)}</g>`, cores);
}

// ---------- o que vai para public/ ----------
const mascara = { cor: "#fff", olhos: null };
const escuro = { cor: null, olhos: "#fff" };
const claro = { cor: null, olhos: AMEIXA };
const cheia = (opcoes = {}, cores = ROXO) => svg(720, 320, horizontal({ assinatura: true, ...opcoes }), cores);
const tela = (w, h, larguraLogo, fundo = NOITE) => {
  const k = larguraLogo / 700;
  return svg(w, h, `<rect width="${w}" height="${h}" fill="${fundo}"/><g transform="translate(${(w - 720 * k) / 2} ${(h - 320 * k) / 2}) scale(${k.toFixed(4)})">${horizontal({ assinatura: true })}</g>`);
};
// ícone de app do manual: tudo branco sobre o roxo
const app = (L, parte) => quadrado(L, parte, { fundo: ROXO_SPY, cor: "#fff", olhos: "#fff" });

const artes = {
  // camadas do componente <Logo>: a máscara é pintada com a cor da empresa
  "logo-full-color.webp": cheia({ ...mascara, texto: null }),
  "logo-full-white.webp": cheia({ ...escuro, texto: "#fff" }),
  "logo-full-dark.webp": cheia({ ...claro, texto: AMEIXA }),
  "logo-icon-color.webp": quadrado(256, 0.94, { fundo: null, ...mascara }),
  "logo-icon-white.webp": quadrado(256, 0.94, { fundo: null, ...escuro }),
  "logo-icon-dark.webp": quadrado(256, 0.94, { fundo: null, ...claro }),
  // as mesmas camadas com "Inteligência Comercial" (<Logo assinatura>)
  "logo-assinatura-color.webp": cheia({ assinatura: true, ...mascara, texto: null }),
  "logo-assinatura-white.webp": cheia({ assinatura: true, ...escuro, texto: "#fff" }),
  "logo-assinatura-dark.webp": cheia({ assinatura: true, ...claro, texto: AMEIXA }),
  // páginas públicas
  "logo-topbar.webp": cheia({}),
  "logo-topbar-laranja.webp": cheia({}, LARANJA),
  "logo-full.png": tela(1280, 720, 760),
  "logo-icon.png": quadrado(512, 0.72),
  "spy-icon.png": quadrado(512, 0.72), // recortado em círculo nas páginas
  "spy-og-banner.png": tela(1200, 630, 780),
  // favicon: o símbolo sobre noite. Ícones de app: branco sobre roxo
  "favicon-16x16.png": quadrado(16, 0.94, { raio: 3 }),
  "favicon-32x32.png": quadrado(32, 0.9, { raio: 7 }),
  "apple-touch-icon.png": app(180, 0.76),
  "pwa-192.png": app(192, 0.76),
  "pwa-512.png": app(512, 0.76),
  "pwa-maskable-512.png": app(512, 0.58), // dentro da área segura do Android
};

// a marca embutida nos e-mails (server/emailAssets.ts): branca sobre a cor da empresa, ameixa no claro
const doEmail = {
  // logo oficial inteira, branca, do cabeçalho e do rodapé (720x268: a horizontal sem a sobra de cima e de baixo)
  "logo-white": svg(720, 268, `<g transform="translate(0 -26)">${horizontal({ assinatura: true, cor: "#fff", olhos: "#fff", texto: "#fff" })}</g>`),
  "mark-white": quadrado(144, 1.04, { fundo: null, cor: "#fff", olhos: "#fff" }),
  "mark-dark": quadrado(144, 1.04, { fundo: null, cor: AMEIXA, olhos: AMEIXA }),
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
// logo em vetor para os vídeos de venda
fs.writeFileSync(path.join(AQUI, "..", "vsl", "logo.svg"), cheia({ assinatura: false }));
console.log(`${Object.keys(artes).length + 2} artes geradas`);

import pngjs from "pngjs";

/**
 * Logo com letras claras some em fundo claro; com letras escuras, em fundo escuro. Como a tela de assinar
 * segue o tema do aparelho do cliente, a logo transparente ganha o fundo que ela precisa.
 * Imagem opaca (ou que não seja PNG) já traz o próprio fundo e devolve null.
 */
type Fundo = { cor: "#17111F" | "#FFFFFF"; largura: number; altura: number } | null;
const lidos = new Map<string, Fundo>(); // abrir uma logo grande leva tempo

export function corDeFundo(logo: string): Fundo {
  const pronto = lidos.get(logo);
  if (pronto !== undefined) return pronto;
  const fundo = analisar(logo);
  if (lidos.size > 20) lidos.clear();
  lidos.set(logo, fundo);
  return fundo;
}

function analisar(logo: string): Fundo {
  const base = /^data:image\/png;base64,(.+)$/.exec(logo)?.[1];
  if (!base) return null;
  try {
    const { data, width, height } = pngjs.PNG.sync.read(Buffer.from(base, "base64"));
    let visiveis = 0, claros = 0, escuros = 0;
    for (let i = 0; i < data.length; i += 4) {
      if (data[i + 3] < 128) continue;
      const luz = (0.2126 * data[i] + 0.7152 * data[i + 1] + 0.0722 * data[i + 2]) / 255;
      visiveis++;
      if (luz > 0.8) claros++; else if (luz < 0.2) escuros++;
    }
    if (!visiveis || visiveis > width * height * 0.95) return null;
    const cor = claros > visiveis * 0.2 ? "#17111F" : escuros > visiveis * 0.2 ? "#FFFFFF" : null;
    return cor && { cor, largura: width, altura: height };
  } catch {
    return null;
  }
}

/** A logo dentro de um cartão com o fundo certo (SVG); sem necessidade de fundo, devolve a própria logo. */
export function logoComFundo(logo: string): string {
  const f = corDeFundo(logo);
  if (!f) return logo;
  const m = Math.round(f.altura * 0.12), L = f.largura + 2 * m, A = f.altura + 2 * m;
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${L} ${A}" width="${L}" height="${A}"><rect width="${L}" height="${A}" rx="${Math.round(A * 0.12)}" fill="${f.cor}"/><image x="${m}" y="${m}" width="${f.largura}" height="${f.altura}" href="${logo}"/></svg>`;
  return `data:image/svg+xml;base64,${Buffer.from(svg).toString("base64")}`;
}

/** Salva em PDF um pedaço da tela como ele aparece (cartões e gráficos), no tema claro e fatiado em páginas A4. */
import { toCanvas } from "html-to-image";
import { fatiarEmPaginas, type Bloco } from "./paginasDoPdf";
import { capa, corDe, geradoEm, rodapes, MARGEM, RODAPE, TOPO_CAPA, TOPO_PAGINA } from "./molduraPdf";

// Marque com data-fora-do-pdf o que não deve sair (filtros, botões).
const CSS_CAPTURA = `
[data-capturando-pdf], [data-capturando-pdf] * { animation: none !important; transition: none !important; box-shadow: none !important; }
[data-capturando-pdf] [data-fora-do-pdf] { display: none !important; }`;

const proximoQuadro = () => new Promise<void>((r) => requestAnimationFrame(() => r()));
const esperar = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));

/** Linhas de tabela, gráficos e caixas com borda arredondada: o que não deve ser partido entre páginas. */
function blocosDe(el: HTMLElement): Bloco[] {
  const topo = el.getBoundingClientRect().top;
  const blocos: Bloco[] = [];
  el.querySelectorAll<HTMLElement>("*").forEach((filho) => {
    if (filho instanceof SVGElement) return;
    const estilo = getComputedStyle(filho);
    const caixa = parseFloat(estilo.borderTopLeftRadius) >= 8 && (parseFloat(estilo.borderTopWidth) > 0 || estilo.backgroundColor !== "rgba(0, 0, 0, 0)");
    if (!caixa && !filho.matches("tr, .recharts-responsive-container")) return;
    const r = filho.getBoundingClientRect();
    if (r.height > 0) blocos.push({ topo: Math.floor(r.top - topo), base: Math.ceil(r.bottom - topo) });
  });
  return blocos;
}

export async function baixarTelaEmPdf(el: HTMLElement, { titulo, detalhe, rodape, arquivo }: { titulo: string; detalhe: string; rodape: string; arquivo: string }) {
  const raiz = document.documentElement;
  const escuro = raiz.classList.contains("dark");
  const estilo = document.createElement("style");
  estilo.textContent = CSS_CAPTURA;
  document.head.appendChild(estilo);
  el.setAttribute("data-capturando-pdf", "");
  if (escuro) raiz.classList.remove("dark");

  let captura: HTMLCanvasElement;
  let blocos: Bloco[];
  let largura: number;
  let altura: number;
  let fundo: string;
  const marca = corDe(getComputedStyle(raiz).getPropertyValue("--color-primary-blue"));
  try {
    await document.fonts?.ready;
    // Os gráficos se redesenham quando o tema ou a largura mudam.
    await esperar(escuro ? 600 : 100);
    await proximoQuadro();
    largura = Math.ceil(el.scrollWidth);
    altura = Math.ceil(el.scrollHeight);
    blocos = blocosDe(el);
    fundo = getComputedStyle(raiz).getPropertyValue("--color-surface").trim() || "#ffffff";
    captura = await toCanvas(el, {
      width: largura,
      height: altura,
      backgroundColor: fundo,
      // Celulares recusam imagens acima de ~16 milhões de pixels.
      pixelRatio: Math.min(2, Math.sqrt(16_000_000 / (largura * altura))),
      // A margem automática que centraliza o painel empurraria a cópia para fora da imagem.
      style: { margin: "0" },
    });
  } finally {
    el.removeAttribute("data-capturando-pdf");
    estilo.remove();
    if (escuro) raiz.classList.add("dark");
  }

  const { default: jsPDF } = await import("jspdf");
  const deitado = largura >= 900;
  const pdf = new jsPDF({ unit: "mm", format: "a4", orientation: deitado ? "landscape" : "portrait" });
  const folhaL = pdf.internal.pageSize.getWidth();
  const folhaA = pdf.internal.pageSize.getHeight();
  const util = folhaL - 2 * MARGEM;
  const pxPorMm = largura / util;
  const paginas = fatiarEmPaginas(altura, (folhaA - TOPO_PAGINA - RODAPE) * pxPorMm, blocos, (folhaA - TOPO_CAPA - RODAPE) * pxPorMm);
  const escala = captura.width / largura;
  const corDoFundo = corDe(fundo, [255, 255, 255]);

  paginas.forEach(([de, ate], i) => {
    if (i > 0) pdf.addPage();
    // A folha ganha a cor do fundo da tela, para a imagem não parecer um retângulo colado.
    pdf.setFillColor(...corDoFundo);
    pdf.rect(0, 0, folhaL, folhaA, "F");
    if (i === 0) capa(pdf, marca, { titulo, detalhe, gerado: geradoEm() });
    const recorte = document.createElement("canvas");
    const y = Math.round(de * escala);
    recorte.width = captura.width;
    recorte.height = Math.max(1, Math.min(captura.height - y, Math.round((ate - de) * escala)));
    recorte.getContext("2d")!.drawImage(captura, 0, y, recorte.width, recorte.height, 0, 0, recorte.width, recorte.height);
    pdf.addImage(recorte.toDataURL("image/jpeg", 0.92), "JPEG", MARGEM, i === 0 ? TOPO_CAPA : TOPO_PAGINA, util, (recorte.height / recorte.width) * util, undefined, "FAST");
  });
  rodapes(pdf, marca, rodape);
  pdf.save(`${arquivo}.pdf`);
}

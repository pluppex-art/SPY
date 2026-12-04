/** Salva em PDF um pedaço da tela como ele aparece (cartões e gráficos), no tema claro e fatiado em páginas A4. */
import { toCanvas } from "html-to-image";
import { fatiarEmPaginas, type Bloco } from "./paginasDoPdf";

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

export async function baixarTelaEmPdf(el: HTMLElement, { titulo, detalhe, arquivo }: { titulo: string; detalhe: string; arquivo: string }) {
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
  const margem = 8, cabecalho = 14, rodape = 5;
  const util = folhaL - 2 * margem;
  const pxPorMm = largura / util;
  const alturaPagina = (folhaA - 2 * margem - rodape) * pxPorMm;
  const paginas = fatiarEmPaginas(altura, alturaPagina, blocos, alturaPagina - cabecalho * pxPorMm);
  const escala = captura.width / largura;

  paginas.forEach(([de, ate], i) => {
    if (i > 0) pdf.addPage();
    if (i === 0) {
      pdf.setFontSize(14);
      pdf.setTextColor(15, 23, 42);
      pdf.text(titulo, margem, margem + 5);
      pdf.setFontSize(9);
      pdf.setTextColor(100, 116, 139);
      pdf.text(detalhe, margem, margem + 10);
    }
    const recorte = document.createElement("canvas");
    const y = Math.round(de * escala);
    recorte.width = captura.width;
    recorte.height = Math.max(1, Math.min(captura.height - y, Math.round((ate - de) * escala)));
    recorte.getContext("2d")!.drawImage(captura, 0, y, recorte.width, recorte.height, 0, 0, recorte.width, recorte.height);
    pdf.addImage(recorte.toDataURL("image/jpeg", 0.92), "JPEG", margem, margem + (i === 0 ? cabecalho : 0), util, (recorte.height / recorte.width) * util, undefined, "FAST");
    pdf.setFontSize(8);
    pdf.setTextColor(100, 116, 139);
    pdf.text(`Página ${i + 1} de ${paginas.length}`, folhaL - margem, folhaA - 4, { align: "right" });
  });
  pdf.save(`${arquivo}.pdf`);
}

/** Cabeçalho e rodapé dos PDFs do sistema: o da tela ("Exportar PDF") e o que a Aurora entrega. */
import type { jsPDF } from "jspdf";

export type Cor = [number, number, number];
export const LARANJA_SPY: Cor = [232, 121, 43];
export const MARGEM = 10;
/** Altura ocupada no topo (mm): faixa grande na primeira página, filete nas outras. */
export const TOPO_CAPA = 30;
export const TOPO_PAGINA = 10;
export const RODAPE = 12;

/** "#e8792b" ou "rgb(232, 121, 43)" → [232, 121, 43]. */
export function corDe(texto: string, padrao: Cor = LARANJA_SPY): Cor {
  const t = texto.trim();
  const hex = /^#([0-9a-f]{6})$/i.exec(t)?.[1];
  if (hex) return [0, 2, 4].map((i) => parseInt(hex.slice(i, i + 2), 16)) as Cor;
  const rgb = /^rgba?\(\s*(\d+)[,\s]+(\d+)[,\s]+(\d+)/.exec(t);
  return rgb ? [Number(rgb[1]), Number(rgb[2]), Number(rgb[3])] : padrao;
}

export function capa(pdf: jsPDF, cor: Cor, { titulo, detalhe, gerado }: { titulo: string; detalhe: string; gerado: string }) {
  const largura = pdf.internal.pageSize.getWidth();
  pdf.setFillColor(...cor);
  pdf.rect(0, 0, largura, 24, "F");
  pdf.setTextColor(255, 255, 255);
  pdf.setFont("helvetica", "bold");
  pdf.setFontSize(17);
  pdf.text(titulo, MARGEM, 11);
  pdf.setFontSize(9);
  pdf.text("SPY · Inteligência Comercial", largura - MARGEM, 11, { align: "right" });
  pdf.setFont("helvetica", "normal");
  pdf.text(detalhe, MARGEM, 18);
  pdf.text(gerado, largura - MARGEM, 18, { align: "right" });
}

/** Aplica filete e rodapé numerado em todas as páginas, depois do conteúdo pronto. */
export function rodapes(pdf: jsPDF, cor: Cor, esquerda: string) {
  const total = pdf.getNumberOfPages();
  const largura = pdf.internal.pageSize.getWidth();
  const altura = pdf.internal.pageSize.getHeight();
  for (let i = 1; i <= total; i++) {
    pdf.setPage(i);
    if (i > 1) {
      pdf.setFillColor(...cor);
      pdf.rect(0, 0, largura, 3, "F");
    }
    pdf.setDrawColor(226, 232, 240);
    pdf.setLineWidth(0.3);
    pdf.line(MARGEM, altura - 9, largura - MARGEM, altura - 9);
    pdf.setFont("helvetica", "normal");
    pdf.setFontSize(8);
    pdf.setTextColor(100, 116, 139);
    pdf.text(esquerda, MARGEM, altura - 4.5);
    pdf.text(`Página ${i} de ${total}`, largura - MARGEM, altura - 4.5, { align: "right" });
  }
}

export const geradoEm = (quando = new Date()) =>
  `Gerado em ${quando.toLocaleString("pt-BR", { timeZone: "America/Sao_Paulo", dateStyle: "short", timeStyle: "short" })}`;

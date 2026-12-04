/** Moldura dos PDFs, no mesmo desenho dos e-mails do SPY: faixa em degradê com a logo, título em duas cores e rodapé. */
import type { jsPDF } from "jspdf";
import { MARCA_BRANCA } from "./marcaBranca.js";

export type Cor = [number, number, number];
export const LARANJA_SPY: Cor = [232, 121, 43];
export const TEXTO: Cor = [15, 23, 42];
export const APAGADO: Cor = [100, 116, 139];
export const BORDA: Cor = [226, 232, 240];
export const MARGEM = 10;
/** Altura ocupada no topo (mm): capa na primeira página, filete nas outras. */
export const TOPO_CAPA = 52;
export const TOPO_PAGINA = 10;
export const RODAPE = 18;

export const misturar = (a: Cor, b: Cor, q: number): Cor => a.map((v, i) => Math.round(v + (b[i] - v) * q)) as Cor;
/** Tom bem claro da cor, para fundos. */
export const clarear = (c: Cor, forca = 0.1): Cor => misturar([255, 255, 255], c, forca);

/** "#e8792b" ou "rgb(232, 121, 43)" → [232, 121, 43]. */
export function corDe(texto: string, padrao: Cor = LARANJA_SPY): Cor {
  const t = (texto || "").trim();
  const hex = /^#([0-9a-f]{6})$/i.exec(t)?.[1];
  if (hex) return [0, 2, 4].map((i) => parseInt(hex.slice(i, i + 2), 16)) as Cor;
  const rgb = /^rgba?\(\s*(\d+)[,\s]+(\d+)[,\s]+(\d+)/.exec(t);
  return rgb ? [Number(rgb[1]), Number(rgb[2]), Number(rgb[3])] : padrao;
}

function degrade(pdf: jsPDF, cor: Cor, y: number, altura: number) {
  const largura = pdf.internal.pageSize.getWidth();
  const escura = misturar(cor, [0, 0, 0], 0.22);
  const faixas = 60;
  for (let i = 0; i < faixas; i++) {
    pdf.setFillColor(...misturar(escura, cor, i / (faixas - 1)));
    pdf.rect((largura / faixas) * i, y, largura / faixas + 0.4, altura, "F");
  }
}

function marca(pdf: jsPDF, x: number, y: number, lado: number) {
  pdf.addImage(MARCA_BRANCA, "PNG", x, y, lado, lado, "marca-spy", "FAST");
  pdf.setTextColor(255, 255, 255);
  pdf.setFont("helvetica", "bold");
  pdf.setFontSize(lado * 1.5);
  pdf.text("SPY", x + lado + 3, y + lado * 0.55, { charSpace: 0.8 });
  pdf.setFont("helvetica", "normal");
  pdf.setFontSize(lado * 0.6);
  pdf.text("INTELIGÊNCIA COMERCIAL", x + lado + 3, y + lado * 0.9, { charSpace: 0.4 });
}

export interface Capa {
  /** Primeira parte do título (escura) e a segunda (na cor da marca), como nos e-mails. */
  titulo: string;
  destaque: string;
  dados: { rotulo: string; valor: string }[];
  gerado: string;
}

export function capa(pdf: jsPDF, cor: Cor, { titulo, destaque, dados, gerado }: Capa) {
  const largura = pdf.internal.pageSize.getWidth();
  degrade(pdf, cor, 0, 22);
  marca(pdf, MARGEM, 4.5, 13);
  pdf.setFont("helvetica", "bold");
  pdf.setFontSize(9);
  pdf.text("RELATÓRIO", largura - MARGEM, 10, { align: "right" });
  pdf.setFont("helvetica", "normal");
  pdf.setFontSize(8);
  pdf.text(gerado, largura - MARGEM, 15.5, { align: "right" });

  pdf.setFont("helvetica", "bold");
  pdf.setFontSize(20);
  pdf.setTextColor(...TEXTO);
  pdf.text(titulo, MARGEM, 33);
  const recuo = pdf.getTextWidth(`${titulo} `);
  pdf.setTextColor(...cor);
  pdf.text(destaque, MARGEM + recuo, 33);

  // Cartão de dados (empresa, período), como no e-mail.
  pdf.setFillColor(...clarear(cor, 0.08));
  pdf.roundedRect(MARGEM, 37, largura - 2 * MARGEM, 12, 3, 3, "F");
  const coluna = (largura - 2 * MARGEM) / Math.max(1, dados.length);
  dados.forEach((d, i) => {
    const x = MARGEM + i * coluna + 5;
    if (i > 0) {
      pdf.setDrawColor(...clarear(cor, 0.3));
      pdf.setLineWidth(0.3);
      pdf.line(x - 5, 39, x - 5, 47);
    }
    pdf.setFont("helvetica", "normal");
    pdf.setFontSize(6.5);
    pdf.setTextColor(...APAGADO);
    pdf.text(d.rotulo.toUpperCase(), x, 41.5, { charSpace: 0.3 });
    pdf.setFont("helvetica", "bold");
    pdf.setFontSize(10);
    pdf.setTextColor(...TEXTO);
    pdf.text((pdf.splitTextToSize(d.valor, coluna - 8) as string[])[0] ?? "", x, 46.5);
  });
}

/** Aplica o filete e o rodapé numerado em todas as páginas, depois do conteúdo pronto. */
export function rodapes(pdf: jsPDF, cor: Cor, empresa: string) {
  const total = pdf.getNumberOfPages();
  const largura = pdf.internal.pageSize.getWidth();
  const altura = pdf.internal.pageSize.getHeight();
  for (let i = 1; i <= total; i++) {
    pdf.setPage(i);
    if (i > 1) degrade(pdf, cor, 0, 3);
    degrade(pdf, cor, altura - 14, 14);
    marca(pdf, MARGEM, altura - 11.5, 9);
    pdf.setFont("helvetica", "normal");
    pdf.setFontSize(8);
    if (empresa) pdf.text(empresa, largura / 2, altura - 5.8, { align: "center" });
    pdf.text(`Página ${i} de ${total}`, largura - MARGEM, altura - 5.8, { align: "right" });
  }
}

export const geradoEm = (quando = new Date()) =>
  `Gerado em ${quando.toLocaleString("pt-BR", { timeZone: "America/Sao_Paulo", dateStyle: "short", timeStyle: "short" })}`;

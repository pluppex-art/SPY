// Recibo da mensalidade do SPY, gerado aqui mesmo (jsPDF): o cliente vê tudo pelo SPY, o Stripe só cobra.
import { jsPDF } from "jspdf";
import { formatBRL } from "../src/lib/dinheiro.js";
import { LOGO_DO_RECIBO } from "./logoDoRecibo.js";

export interface DadosDoRecibo {
  numero: string;
  empresa: string;
  plano: string;
  valorCents: number;
  pagoEm: string; // ISO
  forma: string;
  referencia: string;
}

const dataBr = (iso: string) => {
  const d = new Date(iso);
  return Number.isFinite(d.getTime()) ? new Intl.DateTimeFormat("pt-BR", { timeZone: "America/Sao_Paulo", day: "2-digit", month: "2-digit", year: "numeric" }).format(d) : "";
};

/** Número curto e estável do recibo, tirado do id do pagamento. */
export const numeroDoRecibo = (id: string) => `SPY-${String(id).replace(/[^A-Za-z0-9]/g, "").slice(-8).toUpperCase()}`;

export function gerarReciboPdf(d: DadosDoRecibo): Buffer {
  const doc = new jsPDF({ unit: "mm", format: "a4" });
  const GRAFITE: [number, number, number] = [15, 11, 26]; // #0F0B1A
  const ULTRAVIOLETA: [number, number, number] = [122, 43, 255]; // #7A2BFF
  const TEXTO: [number, number, number] = [30, 27, 40];
  const SUAVE: [number, number, number] = [110, 105, 125];
  // Faixa da marca: logo oficial (Manual 10.0) sobre o Grafite, e o título do documento.
  doc.setFillColor(...GRAFITE); doc.rect(0, 0, 210, 44, "F");
  try { doc.addImage(LOGO_DO_RECIBO, "PNG", 12, 4, 80, 32); } catch { /* sem logo: segue com o texto */ }
  doc.setTextColor(255, 255, 255); doc.setFont("helvetica", "bold"); doc.setFontSize(20);
  doc.text("RECIBO", 196, 20, { align: "right" });
  doc.setFont("helvetica", "normal"); doc.setFontSize(10); doc.setTextColor(200, 190, 255);
  doc.text(`Nº ${d.numero}`, 196, 28, { align: "right" });
  doc.setFillColor(...ULTRAVIOLETA); doc.rect(0, 44, 210, 2, "F");

  let y = 66;
  const linha = (rotulo: string, valor: string) => {
    doc.setFont("helvetica", "bold"); doc.setFontSize(8.5); doc.setTextColor(...SUAVE); doc.text(rotulo.toUpperCase(), 14, y);
    doc.setFont("helvetica", "normal"); doc.setFontSize(11); doc.setTextColor(...TEXTO);
    const linhas = doc.splitTextToSize(valor || "-", 130) as string[];
    doc.text(linhas, 62, y); y += Math.max(1, linhas.length) * 6 + 5;
  };
  linha("Cliente", d.empresa);
  linha("Descrição", `Mensalidade do SPY · ${d.plano}`);
  linha("Forma de pagamento", d.forma);
  linha("Pago em", dataBr(d.pagoEm));

  y += 4;
  doc.setFillColor(245, 241, 255); doc.roundedRect(14, y, 182, 26, 3, 3, "F");
  doc.setFillColor(...ULTRAVIOLETA); doc.rect(14, y, 2, 26, "F");
  doc.setFont("helvetica", "bold"); doc.setFontSize(9); doc.setTextColor(...SUAVE); doc.text("VALOR PAGO", 24, y + 16);
  doc.setFontSize(20); doc.setTextColor(...ULTRAVIOLETA); doc.text(formatBRL(d.valorCents / 100), 188, y + 17, { align: "right" });
  y += 40;

  doc.setFont("helvetica", "normal"); doc.setFontSize(9); doc.setTextColor(...SUAVE);
  doc.text("Recebemos o valor acima. Este recibo comprova o pagamento da mensalidade.", 14, y);
  doc.text(`Referência do pagamento: ${d.referencia}`, 14, y + 6);

  doc.setDrawColor(225, 220, 240); doc.line(14, 280, 196, 280);
  doc.setFontSize(8.5); doc.text("SPY · Inteligência Comercial  ·  www.spycrm.com.br", 105, 286, { align: "center" });
  return Buffer.from(doc.output("arraybuffer"));
}

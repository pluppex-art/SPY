// Recibo da mensalidade do SPY, gerado aqui mesmo (jsPDF): o cliente vê tudo pelo SPY, o Stripe só cobra.
import { jsPDF } from "jspdf";
import { formatBRL } from "../src/lib/dinheiro.js";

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
  const roxo: [number, number, number] = [122, 43, 255];
  doc.setFillColor(...roxo); doc.rect(0, 0, 210, 26, "F");
  doc.setTextColor(255, 255, 255); doc.setFont("helvetica", "bold"); doc.setFontSize(16);
  doc.text("SPY · Inteligência Comercial", 14, 16);
  doc.setFontSize(11); doc.text("RECIBO", 196, 16, { align: "right" });
  doc.setTextColor(30, 30, 40);
  let y = 44;
  const linha = (rotulo: string, valor: string) => {
    doc.setFont("helvetica", "bold"); doc.setFontSize(10); doc.text(rotulo, 14, y);
    doc.setFont("helvetica", "normal"); doc.text(doc.splitTextToSize(valor || "-", 130) as string[], 60, y); y += 8;
  };
  linha("Recibo nº", d.numero);
  linha("Cliente", d.empresa);
  linha("Descrição", `Mensalidade do SPY · ${d.plano}`);
  linha("Forma de pagamento", d.forma);
  linha("Pago em", dataBr(d.pagoEm));
  y += 4;
  doc.setDrawColor(220, 220, 230); doc.line(14, y, 196, y); y += 12;
  doc.setFont("helvetica", "bold"); doc.setFontSize(12); doc.text("Valor pago", 14, y);
  doc.setFontSize(16); doc.text(formatBRL(d.valorCents / 100), 196, y, { align: "right" });
  y += 18;
  doc.setFont("helvetica", "normal"); doc.setFontSize(9); doc.setTextColor(110, 110, 125);
  doc.text(`Referência do pagamento: ${d.referencia}`, 14, y);
  doc.text("Recebemos o valor acima. Este recibo comprova o pagamento da mensalidade.", 14, y + 6);
  return Buffer.from(doc.output("arraybuffer"));
}

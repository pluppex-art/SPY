// Recibo da mensalidade do SPY, gerado aqui mesmo (jsPDF): o cliente vê tudo pelo SPY, o Stripe só cobra.
import { jsPDF } from "jspdf";
import autoTable from "jspdf-autotable";
import { formatBRL } from "../src/lib/dinheiro.js";
import { LOGO_DO_RECIBO } from "./logoDoRecibo.js";

export interface DadosDoRecibo {
  /** RECIBO = pago; FATURA = cobrança que o cartão não aprovou (em aberto). Padrão: RECIBO. */
  tipo?: "RECIBO" | "FATURA" | "REEMBOLSO";
  numero: string;
  empresa: string;
  plano: string;
  valorCents: number;
  pagoEm: string; // ISO
  forma: string;
  referencia: string;
  /** Cartão (ex.: "Visa •••• 4242"), motivo da recusa e próxima tentativa, quando o Stripe informou. */
  cartao?: string;
  motivo?: string;
  proximaTentativa?: string; // ISO
  /** Reembolso: data do pagamento original. */
  pagamentoOriginal?: string; // ISO
  /** Fatura em aberto para pagar por Pix: QR Code (PNG em data URI) e o "copia e cola". */
  pix?: { qrPng: string; copiaECola: string; expiraEm?: string };
  /** Quem emite (dados da empresa dona do SPY); vazio = a seção não aparece. */
  emitente?: { nome: string; documento?: string; endereco?: string; contato?: string };
  cliente?: { responsavel?: string; documento?: string; email?: string; telefone?: string; endereco?: string };
}

const dataBr = (iso: string) => {
  const d = new Date(iso);
  return Number.isFinite(d.getTime()) ? new Intl.DateTimeFormat("pt-BR", { timeZone: "America/Sao_Paulo", day: "2-digit", month: "2-digit", year: "numeric" }).format(d) : "";
};

/** Número curto e estável do recibo, tirado do id do pagamento. */
export const numeroDoRecibo = (id: string, prefixo = "SPY") => `${prefixo}-${String(id).replace(/[^A-Za-z0-9]/g, "").slice(-8).toUpperCase()}`;

/** Quem emite e quem recebe o documento: empresa dona do SPY (Dados da empresa) e o cadastro da compra do cliente. Nunca lança: sem dado, a seção some. */
export async function contextoDoDocumento(db: any, tenantId: string): Promise<Pick<DadosDoRecibo, "empresa" | "emitente" | "cliente">> {
  const plataforma = process.env.SPY_FORM_TENANT_ID || process.env.AXIS_FORM_TENANT_ID || "";
  const [{ data: t }, { data: pedido }, { data: emp }, { data: cobr }] = await Promise.all([
    db.from("tenants").select("name").eq("id", tenantId).maybeSingle(),
    db.from("checkout_orders").select("nome,email,telefone,documento").eq("tenant_id", tenantId).order("created_at", { ascending: false }).limit(1).maybeSingle(),
    plataforma ? db.from("app_settings").select("value").eq("tenant_id", plataforma).eq("key", "empresa_dados").maybeSingle() : Promise.resolve({ data: null }),
    db.from("app_settings").select("value").eq("tenant_id", tenantId).eq("key", "dados_de_cobranca").maybeSingle(),
  ]);
  const dc: any = (cobr as any)?.value ?? null; // o que o próprio cliente cadastrou no portal vale mais que o cadastro da compra
  const p: any = pedido ?? {}, em: any = (emp as any)?.value ?? {};
  const texto = (v: unknown) => String(v ?? "").trim();
  return {
    empresa: String((t as any)?.name || "Cliente SPY"),
    emitente: texto(em.razaoSocial || em.nomeFantasia) ? { nome: texto(em.razaoSocial || em.nomeFantasia), documento: texto(em.cnpj), endereco: texto(em.endereco), contato: [em.emailContato, em.telefoneContato].map(texto).filter(Boolean).join(" · ") } : undefined,
    cliente: dc?.nome
      ? { responsavel: texto(dc.nome), documento: texto(dc.documento), email: texto(dc.email), telefone: texto(dc.telefone), endereco: [[dc.endereco, dc.numero].map(texto).filter(Boolean).join(", "), texto(dc.complemento), texto(dc.bairro), [dc.cidade, dc.uf].map(texto).filter(Boolean).join("/"), dc.cep ? `CEP ${texto(dc.cep)}` : ""].filter(Boolean).join(" · ") }
      : { responsavel: texto(p.nome), documento: texto(p.documento), email: texto(p.email), telefone: texto(p.telefone) },
  };
}

const soDigitos = (v: unknown) => String(v ?? "").replace(/\D/g, "");
/** CPF 000.000.000-00 / CNPJ 00.000.000/0000-00; qualquer outra coisa volta como veio. */
export function documentoFormatado(v: unknown): string {
  const d = soDigitos(v);
  if (d.length === 11) return d.replace(/(\d{3})(\d{3})(\d{3})(\d{2})/, "$1.$2.$3-$4");
  if (d.length === 14) return d.replace(/(\d{2})(\d{3})(\d{3})(\d{4})(\d{2})/, "$1.$2.$3/$4-$5");
  return String(v ?? "").trim();
}

/** Mês de referência: do dia do pagamento até o mesmo dia do mês seguinte (a mensalidade é mensal). */
function periodoDoMes(iso: string): string {
  const ini = new Date(iso);
  if (!Number.isFinite(ini.getTime())) return "";
  const fim = new Date(ini); fim.setUTCMonth(fim.getUTCMonth() + 1); fim.setUTCDate(fim.getUTCDate() - 1);
  return `${dataBr(ini.toISOString())} a ${dataBr(fim.toISOString())}`;
}

export function gerarReciboPdf(d: DadosDoRecibo): Buffer {
  const fatura = d.tipo === "FATURA";
  const reembolso = d.tipo === "REEMBOLSO";
  const doc = new jsPDF({ unit: "mm", format: "a4" });
  const GRAFITE: [number, number, number] = [15, 11, 26]; // #0F0B1A
  const ULTRAVIOLETA: [number, number, number] = [122, 43, 255]; // #7A2BFF
  const TEXTO: [number, number, number] = [30, 27, 40];
  const SUAVE: [number, number, number] = [110, 105, 125];
  const LILAS: [number, number, number] = [245, 241, 255];
  // Faixa da marca: logo oficial (Manual 10.0) sobre o Grafite, e o título do documento.
  doc.setFillColor(...GRAFITE); doc.rect(0, 0, 210, 44, "F");
  try { doc.addImage(LOGO_DO_RECIBO, "PNG", 12, 4, 80, 32); } catch { /* sem logo: segue com o texto */ }
  doc.setTextColor(255, 255, 255); doc.setFont("helvetica", "bold"); doc.setFontSize(20);
  doc.text(fatura ? "FATURA" : reembolso ? "REEMBOLSO" : "RECIBO", 196, 20, { align: "right" });
  doc.setFont("helvetica", "normal"); doc.setFontSize(10); doc.setTextColor(200, 190, 255);
  doc.text(`Nº ${d.numero}`, 196, 28, { align: "right" });
  doc.setFillColor(...ULTRAVIOLETA); doc.rect(0, 44, 210, 2, "F");

  // Resumo: valor, data, forma e situação lado a lado.
  let y = 56;
  doc.setFillColor(...LILAS); doc.roundedRect(14, y, 182, 24, 3, 3, "F");
  doc.setFillColor(...ULTRAVIOLETA); doc.rect(14, y, 2, 24, "F");
  const resumo: [string, string][] = [[fatura ? "VALOR A PAGAR" : reembolso ? "VALOR REEMBOLSADO" : "VALOR PAGO", formatBRL(d.valorCents / 100)], [fatura ? "EMITIDA EM" : reembolso ? "REEMBOLSADO EM" : "PAGO EM", dataBr(d.pagoEm)], ["FORMA", d.pix ? "Pix" : d.cartao || d.forma], ["SITUAÇÃO", fatura ? "Em aberto" : reembolso ? "Reembolsado" : "Pago"]];
  const colX = [22, 76, 124, 166];
  resumo.forEach(([rot, val], i) => {
    doc.setFont("helvetica", "bold"); doc.setFontSize(7.5); doc.setTextColor(...SUAVE); doc.text(rot, colX[i], y + 9);
    doc.setFontSize(i === 0 ? 14 : 10.5); doc.setTextColor(...(i === 0 ? ULTRAVIOLETA : TEXTO)); doc.text(val, colX[i], y + 17);
  });
  y += 36;

  // Emitente e cliente em duas colunas.
  const bloco = (titulo: string, linhas: (string | undefined)[], x: number) => {
    doc.setFont("helvetica", "bold"); doc.setFontSize(8); doc.setTextColor(...ULTRAVIOLETA); doc.text(titulo, x, y);
    doc.setFont("helvetica", "normal"); doc.setFontSize(10); doc.setTextColor(...TEXTO);
    let yy = y + 6;
    for (const l of linhas.filter(Boolean) as string[]) {
      const partes = doc.splitTextToSize(l, 84) as string[];
      doc.text(partes, x, yy); yy += partes.length * 5;
    }
    return yy;
  };
  const e = d.emitente, c = d.cliente;
  const fimEmitente = e ? bloco("EMITENTE", [e.nome, e.documento ? `CNPJ ${documentoFormatado(e.documento)}` : "", e.endereco, e.contato], 14) : y;
  const fimCliente = bloco("CLIENTE", [d.empresa, c?.responsavel, c?.documento ? `${soDigitos(c.documento).length === 11 ? "CPF" : "CNPJ"} ${documentoFormatado(c.documento)}` : "", c?.email, c?.telefone, c?.endereco], e ? 108 : 14);
  y = Math.max(fimEmitente, fimCliente) + 8;

  // Itens: descrição, período, quantidade e valor.
  autoTable(doc, {
    startY: y, theme: "plain", margin: { left: 14, right: 14 },
    head: [["Descrição", "Período", "Qtd.", "Valor"]],
    body: [[reembolso ? `Reembolso · Mensalidade do SPY · ${d.plano}` : `Mensalidade do SPY · ${d.plano}`, reembolso ? (d.pagamentoOriginal ? `Pago em ${dataBr(d.pagamentoOriginal)}` : "") : periodoDoMes(d.pagoEm), "1", formatBRL(d.valorCents / 100)]],
    headStyles: { fillColor: GRAFITE, textColor: [255, 255, 255], fontSize: 8.5, fontStyle: "bold" },
    didParseCell: (h: any) => { if (h.section === "head" && h.column.index === 3) h.cell.styles.halign = "right"; if (h.section === "head" && h.column.index === 2) h.cell.styles.halign = "center"; },
    styles: { fontSize: 10, textColor: TEXTO, cellPadding: 3.2 },
    columnStyles: { 1: { cellWidth: 46 }, 2: { cellWidth: 14, halign: "center" }, 3: { cellWidth: 32, halign: "right" } },
    alternateRowStyles: { fillColor: LILAS },
  });
  y = ((doc as any).lastAutoTable?.finalY ?? y + 20) + 6;

  // Totais, à direita.
  const total = (rot: string, val: string, forte = false) => {
    doc.setFont("helvetica", forte ? "bold" : "normal"); doc.setFontSize(forte ? 12 : 10); doc.setTextColor(...(forte ? ULTRAVIOLETA : TEXTO));
    doc.text(rot, 130, y); doc.text(val, 196, y, { align: "right" }); y += forte ? 9 : 7;
  };
  total("Subtotal", formatBRL(d.valorCents / 100));
  total("Total", formatBRL(d.valorCents / 100));
  doc.setDrawColor(225, 220, 240); doc.line(130, y - 4, 196, y - 4);
  total(fatura ? "Valor a pagar" : reembolso ? "Valor reembolsado" : "Valor pago", formatBRL(d.valorCents / 100), true);

  y += 8;
  doc.setFont("helvetica", "normal"); doc.setFontSize(9); doc.setTextColor(...SUAVE);
  if (fatura && d.pix) {
    doc.setFont("helvetica", "bold"); doc.setFontSize(11); doc.setTextColor(...ULTRAVIOLETA); doc.text("Pague por Pix", 14, y);
    try { doc.addImage(d.pix.qrPng, "PNG", 14, y + 4, 44, 44); } catch { /* sem QR: o copia e cola abaixo continua valendo */ }
    doc.setFont("helvetica", "normal"); doc.setFontSize(9.5); doc.setTextColor(...TEXTO);
    const passos = ["1. Abra o app do seu banco e escolha Pix.", "2. Aponte a câmera para o QR Code ao lado,", "    ou use a opção Pix Copia e Cola.", "3. Confira o valor e confirme. O acesso é liberado sozinho."];
    passos.forEach((t, i) => doc.text(t, 66, y + 12 + i * 6));
    if (d.pix.expiraEm) { doc.setTextColor(...SUAVE); doc.text(`Este Pix vale até ${dataBr(d.pix.expiraEm)}.`, 66, y + 12 + passos.length * 6 + 2); }
    doc.setFont("helvetica", "bold"); doc.setFontSize(8); doc.setTextColor(...ULTRAVIOLETA); doc.text("PIX COPIA E COLA", 14, y + 56);
    doc.setFont("courier", "normal"); doc.setFontSize(7.5); doc.setTextColor(...TEXTO);
    doc.text(doc.splitTextToSize(d.pix.copiaECola, 182) as string[], 14, y + 61);
    doc.setFont("helvetica", "normal"); doc.setFontSize(9); doc.setTextColor(...SUAVE);
    doc.text(`Referência da cobrança: ${d.referencia}`, 14, y + 61 + (doc.splitTextToSize(d.pix.copiaECola, 182) as string[]).length * 3.4 + 6);
  } else if (fatura) {
    const l = ["O cartão não aprovou esta cobrança. Seu acesso continua ativo por enquanto."];
    if (d.motivo) l.push(`Motivo informado: ${d.motivo}.${d.cartao ? ` Cartão: ${d.cartao}.` : ""}`);
    l.push("Para regularizar: entre no SPY, abra Meu plano › Cobrança da assinatura e clique em Trocar cartão.");
    l.push(d.proximaTentativa ? `Vamos tentar cobrar de novo em ${dataBr(d.proximaTentativa)}. Se preferir pagar por Pix, fale com a gente.` : "Tentamos cobrar de novo nos próximos dias. Se preferir pagar por Pix, fale com a gente.");
    l.push(`Referência da cobrança: ${d.referencia}`);
    l.forEach((t, i) => doc.text(t, 14, y + i * 6));
  } else if (reembolso) {
    doc.text("Devolvemos o valor acima ao mesmo cartão usado no pagamento.", 14, y);
    doc.text("Ele costuma aparecer na fatura do cartão em alguns dias úteis, dependendo do banco.", 14, y + 6);
    doc.text(`Referência do pagamento original: ${d.referencia}`, 14, y + 12);
    doc.text("Para dúvidas, fale com a gente pelo e-mail ou WhatsApp do SPY.", 14, y + 18);
  } else {
    doc.text("Recebemos o valor acima. Este recibo comprova o pagamento da mensalidade.", 14, y);
    doc.text(`Referência do pagamento: ${d.referencia}`, 14, y + 6);
    doc.text("Para dúvidas sobre este pagamento, fale com a gente pelo e-mail ou WhatsApp do SPY.", 14, y + 12);
  }

  doc.setDrawColor(225, 220, 240); doc.line(14, 280, 196, 280);
  doc.setFontSize(8.5); doc.text("SPY · Inteligência Comercial  ·  www.spycrm.com.br  ·  Documento gerado eletronicamente", 105, 286, { align: "center" });
  return Buffer.from(doc.output("arraybuffer"));
}

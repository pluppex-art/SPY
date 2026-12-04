/** Desenha em PDF o relatório que vem pronto da função `spy_relatorio` do banco (indicadores, gráficos e tabelas). */
import { jsPDF } from "jspdf";
import autoTable from "jspdf-autotable";
import { dataBR, formatarValor, type AbaRelatorio, type GraficoRelatorio, type Relatorio } from "./relatorio.js";
import { capa, geradoEm, rodapes, LARANJA_SPY, MARGEM, RODAPE, TOPO_CAPA, TOPO_PAGINA } from "./molduraPdf.js";

const MAX_LINHAS = 40;
const COR = LARANJA_SPY;

export function pdfDoRelatorio(r: Relatorio): jsPDF {
  const pdf = new jsPDF({ unit: "mm", format: "a4" });
  const largura = pdf.internal.pageSize.getWidth();
  const altura = pdf.internal.pageSize.getHeight();
  const util = largura - 2 * MARGEM;
  const fim = altura - RODAPE;
  let y = TOPO_CAPA;

  const garantir = (preciso: number) => {
    if (y + preciso <= fim) return;
    pdf.addPage();
    y = TOPO_PAGINA;
  };
  const texto = (t: string, x: number, yy: number, tamanho: number, cor: [number, number, number], negrito = false, opcoes?: { align: "right" | "center" }) => {
    pdf.setFont("helvetica", negrito ? "bold" : "normal");
    pdf.setFontSize(tamanho);
    pdf.setTextColor(...cor);
    pdf.text(t, x, yy, opcoes);
  };
  const cortar = (t: string, max: number) => {
    const linhas = pdf.splitTextToSize(t, max) as string[];
    return linhas.length > 1 ? `${linhas[0].slice(0, -1)}…` : linhas[0] ?? "";
  };

  const cartoes = (aba: AbaRelatorio) => {
    const porLinha = 4, folga = 3, alto = 22;
    const w = (util - folga * (porLinha - 1)) / porLinha;
    for (let i = 0; i < aba.cards.length; i += porLinha) {
      garantir(alto + folga);
      aba.cards.slice(i, i + porLinha).forEach((c, j) => {
        const x = MARGEM + j * (w + folga);
        pdf.setFillColor(248, 250, 252);
        pdf.setDrawColor(226, 232, 240);
        pdf.setLineWidth(0.3);
        pdf.roundedRect(x, y, w, alto, 2, 2, "FD");
        pdf.setFillColor(...(c.alerta ? ([225, 29, 72] as [number, number, number]) : COR));
        pdf.rect(x, y + 4, 1, alto - 8, "F");
        pdf.setFontSize(7);
        texto(cortar(c.titulo.toUpperCase(), w - 7), x + 4, y + 6, 7, [100, 116, 139], true);
        texto(formatarValor(c.valor, c.formato), x + 4, y + 13.5, 13, [15, 23, 42], true);
        pdf.setFontSize(7);
        if (c.detalhe) texto(cortar(c.detalhe, w - 7), x + 4, y + 18.5, 7, c.alerta ? [225, 29, 72] : [100, 116, 139]);
      });
      y += alto + folga;
    }
  };

  const grafico = (g: GraficoRelatorio) => {
    if (!g.pontos.some((p) => g.series.some((s) => Number(p[s.chave])))) return;
    // Barras deitadas: uma linha por ponto e por série.
    const cores: [number, number, number][] = g.series.length === 1 ? [COR] : [[42, 120, 214], [235, 104, 52]];
    const pontos = g.pontos.slice(0, 31);
    const maior = Math.max(1, ...pontos.flatMap((p) => g.series.map((s) => Math.abs(Number(p[s.chave]) || 0))));
    const alturaDoPonto = Math.max(5.5, g.series.length * 3.5 + 1.5);
    garantir(Math.min(fim - TOPO_PAGINA, 12 + pontos.length * alturaDoPonto));
    texto(g.titulo, MARGEM, y + 4, 10, [15, 23, 42], true);
    if (g.series.length > 1) {
      g.series.forEach((s, i) => {
        const x = largura - MARGEM - (g.series.length - i) * 32;
        pdf.setFillColor(...cores[i % cores.length]);
        pdf.rect(x, y + 1.5, 3, 3, "F");
        texto(s.titulo, x + 4.5, y + 4, 7.5, [100, 116, 139]);
      });
    }
    y += 8;
    const inicioBarra = MARGEM + 45;
    const maxBarra = util - 45 - 32;
    for (const p of pontos) {
      garantir(alturaDoPonto);
      pdf.setFontSize(8);
      texto(cortar(String(p.rotulo || "Não informado"), 43), MARGEM, y + 3, 8, [51, 65, 85]);
      g.series.forEach((s, i) => {
        const v = Number(p[s.chave]) || 0;
        const w = (Math.abs(v) / maior) * maxBarra;
        pdf.setFillColor(...(v < 0 ? ([225, 29, 72] as [number, number, number]) : cores[i % cores.length]));
        if (w > 0) pdf.rect(inicioBarra, y + i * 3.5 + 0.5, Math.max(w, 0.6), 3, "F");
        texto(formatarValor(v, g.formato), inicioBarra + Math.max(w, 0.6) + 2, y + i * 3.5 + 3, 7, [100, 116, 139]);
      });
      y += alturaDoPonto;
    }
    y += 4;
  };

  for (const area of r.areas) {
    garantir(40);
    texto(area.titulo, MARGEM, y + 6, 14, [15, 23, 42], true);
    pdf.setFillColor(...COR);
    pdf.rect(MARGEM, y + 8.5, 14, 1, "F");
    y += 14;
    for (const aba of area.abas) {
      if (!aba.cards.length && !aba.graficos.length && !aba.tabelas.some((t) => t.linhas.length)) continue;
      if (area.abas.length > 1) {
        garantir(30);
        texto(aba.titulo.toUpperCase(), MARGEM, y + 4, 9, [100, 116, 139], true);
        y += 7;
      }
      cartoes(aba);
      y += 2;
      aba.graficos.forEach(grafico);
      for (const t of aba.tabelas) {
        if (!t.linhas.length) continue;
        garantir(28);
        texto(t.titulo, MARGEM, y + 4, 10, [15, 23, 42], true);
        const direita = (f: string) => f === "moeda" || f === "numero" || f === "percentual";
        autoTable(pdf, {
          startY: y + 6,
          margin: { left: MARGEM, right: MARGEM, top: TOPO_PAGINA, bottom: RODAPE },
          head: [t.colunas.map((c) => c.titulo)],
          body: t.linhas.slice(0, MAX_LINHAS).map((l) => t.colunas.map((c) => formatarValor(l[c.chave], c.formato))),
          styles: { fontSize: 7.5, cellPadding: 1.8, textColor: [30, 41, 59] },
          headStyles: { fillColor: COR, textColor: 255, fontStyle: "bold" },
          alternateRowStyles: { fillColor: [248, 250, 252] },
          didParseCell: (d) => { if (direita(t.colunas[d.column.index].formato)) d.cell.styles.halign = "right"; },
        });
        y = (pdf as any).lastAutoTable.finalY + 3;
        const nota = t.linhas.length > MAX_LINHAS ? `Mostrando ${MAX_LINHAS} linhas. A lista completa está no SPY, em Gerar relatório.` : t.nota;
        if (nota) {
          garantir(5);
          texto(nota, MARGEM, y + 2, 7, [100, 116, 139]);
          y += 4;
        }
        y += 4;
      }
    }
  }
  for (const aviso of r.avisos ?? []) {
    garantir(8);
    texto(aviso, MARGEM, y + 4, 8, [100, 116, 139]);
    y += 6;
  }

  pdf.setPage(1);
  capa(pdf, COR, {
    titulo: r.areas.length === 1 ? `Relatório · ${r.areas[0].titulo}` : "Relatório geral",
    detalhe: [r.empresa, r.filial, `Período: ${dataBR(r.periodo.inicio)} a ${dataBR(r.periodo.fim)}`].filter(Boolean).join("  ·  "),
    gerado: geradoEm(),
  });
  rodapes(pdf, COR, `SPY · Inteligência Comercial  ·  ${r.empresa}`);
  return pdf;
}

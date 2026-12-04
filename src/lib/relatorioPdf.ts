/** Desenha em PDF o relatório que vem pronto da função `spy_relatorio` do banco (indicadores, gráficos e tabelas). */
import { jsPDF } from "jspdf";
import autoTable from "jspdf-autotable";
import { dataBR, formatarValor, type AbaRelatorio, type GraficoRelatorio, type Relatorio } from "./relatorio.js";
import { capa, clarear, corDe, geradoEm, rodapes, APAGADO, BORDA, MARGEM, RODAPE, TEXTO, TOPO_CAPA, TOPO_PAGINA, type Cor } from "./molduraPdf.js";

const MAX_LINHAS = 40;
const VERMELHO: Cor = [225, 29, 72];
/** As cores dos ícones, na mesma sequência dos cartões da tela (a primeira é a da empresa). */
const CORES_CARTAO: Cor[] = [[59, 130, 246], [147, 51, 234], [34, 160, 107], [99, 102, 241]];
const SINAL: Record<string, string> = { moeda: "R$", percentual: "%", data: "D", texto: "T", numero: "#" };

export function pdfDoRelatorio(r: Relatorio, corDaEmpresa?: string | null, titulo?: string, maxLinhas = MAX_LINHAS): jsPDF {
  const COR = corDe(corDaEmpresa || "");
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

  /** Caixa branca arredondada com sombra leve, como os cartões da tela. */
  const caixa = (x: number, yy: number, w: number, h: number) => {
    pdf.setFillColor(236, 240, 245);
    pdf.roundedRect(x + 0.3, yy + 0.8, w, h, 3.5, 3.5, "F");
    pdf.setFillColor(255, 255, 255);
    pdf.setDrawColor(...BORDA);
    pdf.setLineWidth(0.25);
    pdf.roundedRect(x, yy, w, h, 3.5, 3.5, "FD");
  };

  const cartoes = (aba: AbaRelatorio) => {
    const porLinha = 3, folga = 4, alto = 32;
    const w = (util - folga * (porLinha - 1)) / porLinha;
    for (let i = 0; i < aba.cards.length; i += porLinha) {
      garantir(alto + folga);
      aba.cards.slice(i, i + porLinha).forEach((c, j) => {
        const x = MARGEM + j * (w + folga);
        const tom = c.alerta ? VERMELHO : [COR, ...CORES_CARTAO][(i + j) % (CORES_CARTAO.length + 1)];
        caixa(x, y, w, alto);
        pdf.setFillColor(...clarear(tom, 0.12));
        pdf.circle(x + 9, y + 8.5, 4.5, "F");
        texto(c.alerta ? "!" : SINAL[c.formato] ?? "#", x + 9, y + 9.9, 8, tom, true, { align: "center" });
        pdf.setFontSize(7);
        // Título longo ocupa duas linhas em vez de sair cortado.
        const nome = pdf.splitTextToSize(c.titulo.toUpperCase(), w - 21) as string[];
        if (nome.length < 2) texto(nome[0] ?? "", x + 16.5, y + 9.7, 7, APAGADO, true);
        else {
          texto(nome[0], x + 16.5, y + 7.9, 7, APAGADO, true);
          texto(cortar(nome.slice(1).join(" "), w - 21), x + 16.5, y + 11.3, 7, APAGADO, true);
        }
        texto(formatarValor(c.valor, c.formato), x + 5, y + 21.5, 15, TEXTO, true);
        pdf.setFontSize(7.5);
        if (c.detalhe) texto(cortar(c.detalhe, w - 10), x + 5, y + 27.5, 7.5, tom, true);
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
        pdf.setFillColor(241, 245, 249);
        pdf.roundedRect(inicioBarra, y + i * 3.5 + 0.8, maxBarra, 2.4, 1.2, 1.2, "F");
        pdf.setFillColor(...(v < 0 ? VERMELHO : cores[i % cores.length]));
        if (w > 0) pdf.roundedRect(inicioBarra, y + i * 3.5 + 0.8, Math.max(w, 2.4), 2.4, 1.2, 1.2, "F");
        texto(formatarValor(v, g.formato), inicioBarra + maxBarra + 2, y + i * 3.5 + 3, 7, [100, 116, 139]);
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
          head: [t.colunas.map((c) => c.titulo.toUpperCase())],
          theme: "plain",
          body: t.linhas.slice(0, maxLinhas).map((l) => t.colunas.map((c) => formatarValor(l[c.chave], c.formato))),
          styles: { fontSize: 8, cellPadding: 2.4, textColor: TEXTO, lineColor: BORDA, lineWidth: { bottom: 0.2 } },
          headStyles: { fillColor: [248, 250, 252], textColor: APAGADO, fontStyle: "bold", fontSize: 6.8 },
          didParseCell: (d) => { if (direita(t.colunas[d.column.index].formato)) d.cell.styles.halign = "right"; },
        });
        y = (pdf as any).lastAutoTable.finalY + 3;
        const nota = t.linhas.length > maxLinhas ? `Mostrando ${maxLinhas} linhas. A lista completa está no SPY, em Gerar relatório.` : t.nota;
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
    titulo: "Relatório",
    destaque: titulo || (r.areas.length === 1 ? `de ${r.areas[0].titulo}` : "geral"),
    dados: [
      { rotulo: "Empresa", valor: [r.empresa, r.filial].filter(Boolean).join(" · ") },
      { rotulo: "Período", valor: r.periodo.inicio || r.periodo.fim ? `${dataBR(r.periodo.inicio) || "início"} a ${dataBR(r.periodo.fim) || "hoje"}` : "Todos os registros" },
    ],
    gerado: geradoEm(),
  });
  rodapes(pdf, COR, r.empresa);
  return pdf;
}

// Contrato de licença do SPY em papel timbrado (Manual de Marca 10.0). O texto vem de ./textoContratoSpy.ts, igual ao do
// jurídico; aqui só entram o desenho da página, os dados do cliente e as cláusulas que forem ajustadas antes do envio.

import { PDFDocument, PDFFont, PDFPage, StandardFonts, rgb } from "pdf-lib";
import { aplicarValores, lerValores, type ValoresContrato } from "../../src/lib/valoresContrato.js";
import { LOGO_SPY_PNG } from "./logoSpy.js";
import { ACORDO, CLAUSULAS, FECHO, PREAMBULO } from "./textoContratoSpy.js";

/** Empresas que vendem a licença do SPY (SPY | IA e Negócio Fora da Curva): só nelas o modelo aparece. */
export const TENANTS_COM_CONTRATO_SPY = ["27ef95ee-84dd-499e-9f25-cd9baecb5fe4", "85917b01-b7c6-4ca6-95cb-6afe8393f72f"];

export type Pessoa = { nome: string; email: string; cpf?: string };
export type DadosContrato = {
  contratante: { razaoSocial: string; cnpj: string; responsavel: string; cpf: string; endereco: string; cidadeUf: string; email: string };
  /** AAAA-MM-DD */
  data: string;
  valores: ValoresContrato;
  /** Só as cláusulas alteradas: id → texto. */
  clausulas: Record<string, string>;
};

/** Limpa o que veio da tela. Cláusula travada só muda para quem é administrador da empresa. */
export function lerDadosContrato(bruto: any, admin: boolean): { ok: boolean; erro?: string; dados: DadosContrato } {
  const t = (v: unknown, max = 200) => String(v ?? "").trim().slice(0, max);
  const c = bruto?.contratante ?? {};
  const dados: DadosContrato = {
    contratante: { razaoSocial: t(c.razaoSocial), cnpj: t(c.cnpj, 30), responsavel: t(c.responsavel), cpf: t(c.cpf, 20), endereco: t(c.endereco, 300), cidadeUf: t(c.cidadeUf), email: t(c.email) },
    data: /^\d{4}-\d{2}-\d{2}$/.test(t(bruto?.data)) ? t(bruto.data) : new Date().toISOString().slice(0, 10),
    valores: lerValores(bruto?.valores),
    clausulas: {},
  };
  for (const cl of CLAUSULAS) {
    const texto = bruto?.clausulas?.[cl.id];
    if (typeof texto !== "string" || texto.trim() === aplicarValores(cl.id, cl.texto, dados.valores).trim()) continue;
    if (!cl.editavel && !admin) return { ok: false, erro: `A cláusula ${cl.id} só pode ser alterada por um administrador.`, dados };
    if (!texto.trim() || texto.length > 8000) return { ok: false, erro: `Revise o texto da cláusula ${cl.id}.`, dados };
    dados.clausulas[cl.id] = texto.trim();
  }
  if (!dados.contratante.razaoSocial) return { ok: false, erro: "Informe a razão social (ou o nome) do contratante.", dados };
  return { ok: true, dados };
}

export type CampoAssinatura = { type: "SIGNATURE"; identifier: number; page: number; positionX: number; positionY: number; width: number; height: number };

const [L, A] = [595.28, 841.89]; // A4
const MARGEM = 56;
const UTIL = L - 2 * MARGEM;
const VIOLETA = rgb(0x7a / 255, 0x2b / 255, 1);
const GRAFITE = rgb(0x0f / 255, 0x0b / 255, 0x1a / 255);
const CINZA = rgb(0.42, 0.4, 0.48);
const LILAS = rgb(0.955, 0.935, 1);
const MESES = ["Janeiro", "Fevereiro", "Março", "Abril", "Maio", "Junho", "Julho", "Agosto", "Setembro", "Outubro", "Novembro", "Dezembro"];
/** Mantém o que a fonte padrão do PDF sabe escrever (inclui aspas curvas, travessão e marcador). */
const limpar = (s: string) => s.replace(/\s+/g, " ").replace(/[^\x20-\x7E\xA0-\xFF“”‘’–—•…]/g, "").trim();

/**
 * Gera o contrato. `assinantes` na ordem: contratada, contratante e, se houver, até duas testemunhas.
 * `campos[i]` é onde o i-ésimo assina (posições em % da página, Y a partir do topo).
 */
export async function gerarContratoSpy(dados: DadosContrato, assinantes: Pessoa[] = [], assinaturaSalva = ""): Promise<{ bytes: Uint8Array; campos: CampoAssinatura[][] }> {
  const doc = await PDFDocument.create();
  doc.setTitle(`Contrato de licença SPY — ${dados.contratante.razaoSocial}`);
  const fonte = await doc.embedFont(StandardFonts.Helvetica);
  const negrito = await doc.embedFont(StandardFonts.HelveticaBold);
  const logo = await doc.embedPng(Buffer.from(LOGO_SPY_PNG, "base64"));

  let pagina!: PDFPage;
  let y = 0;
  // O PDF desenha sem ajuste entre pares de letras; medir letra a letra evita palavras encostadas.
  const medir = (s: string, font: PDFFont, size: number) => Array.from(s).reduce((t, ch) => t + font.widthOfTextAtSize(ch, size), 0);
  const escrever = (texto: string, x: number, yy: number, size = 10, font: PDFFont = fonte, color = GRAFITE) => pagina.drawText(texto, { x, y: yy, size, font, color });
  const aDireita = (texto: string, yy: number, size: number, font: PDFFont, color = CINZA) => escrever(texto, L - MARGEM - medir(texto, font, size), yy, size, font, color);
  const novaPagina = () => {
    pagina = doc.addPage([L, A]);
    pagina.drawRectangle({ x: 0, y: A - 8, width: L, height: 8, color: VIOLETA });
    pagina.drawImage(logo, { x: MARGEM - 4, y: A - 78, width: 135, height: 60 });
    aDireita("NFC CONSULTORIA EMPRESARIAL LTDA", A - 44, 8.5, negrito, GRAFITE);
    aDireita("CNPJ 66.869.018/0001-32  •  Palmas - TO", A - 57, 8, fonte);
    pagina.drawLine({ start: { x: MARGEM, y: A - 88 }, end: { x: L - MARGEM, y: A - 88 }, thickness: 0.6, color: VIOLETA, opacity: 0.45 });
    y = A - 116;
  };
  const garantir = (altura: number) => { if (y - altura < 70) novaPagina(); };

  const quebrar = (texto: string, largura: number, size: number, font: PDFFont) => {
    const linhas: string[] = [];
    let atual = "";
    for (const palavra of limpar(texto).split(" ")) {
      const tentativa = atual ? `${atual} ${palavra}` : palavra;
      if (atual && medir(tentativa, font, size) > largura) { linhas.push(atual); atual = palavra; }
      else atual = tentativa;
    }
    if (atual) linhas.push(atual);
    return linhas;
  };
  const paragrafo = (texto: string, { recuo = 0, numero = "", noNumero = 0, size = 9.8, font = fonte, depois = 6 } = {}) => {
    const linhas = quebrar(texto, UTIL - recuo, size, font);
    garantir(Math.min(linhas.length, 2) * 14);
    linhas.forEach((linha, i) => {
      garantir(14);
      if (i === 0 && numero) escrever(numero, MARGEM + noNumero, y, size, negrito);
      const palavras = linha.split(" ");
      // Justificado: a sobra vira espaço entre as palavras (menos na última linha).
      if (i < linhas.length - 1 && palavras.length > 1) {
        const soma = palavras.reduce((s, p) => s + medir(p, font, size), 0);
        const espaco = (UTIL - recuo - soma) / (palavras.length - 1);
        let x = MARGEM + recuo;
        for (const p of palavras) { escrever(p, x, y, size, font); x += medir(p, font, size) + espaco; }
      } else escrever(linha, MARGEM + recuo, y, size, font);
      y -= 14;
    });
    y -= depois;
  };

  novaPagina();
  for (const linha of ["CONTRATO DE LICENÇA DE USO", "DO SISTEMA SPY"]) {
    escrever(linha, (L - medir(linha, negrito, 15)) / 2, y, 15, negrito);
    y -= 20;
  }
  pagina.drawRectangle({ x: L / 2 - 24, y: y + 6, width: 48, height: 2.5, color: VIOLETA });
  y -= 16;
  paragrafo(PREAMBULO, { depois: 14 });

  // Quadro com os dados do contratante.
  const c = dados.contratante;
  const linhas: [string, string][] = [["Razão Social", c.razaoSocial], ["CNPJ", c.cnpj], ["Nome do Responsável", c.responsavel], ["CPF", c.cpf], ["Endereço", c.endereco], ["Cidade/UF", c.cidadeUf], ["E-mail", c.email]];
  const COL = 128;
  garantir(22 + linhas.length * 20);
  pagina.drawRectangle({ x: MARGEM, y: y - 8, width: UTIL, height: 22, color: VIOLETA });
  escrever("DADOS DO CONTRATANTE", MARGEM + 10, y - 1, 9, negrito, rgb(1, 1, 1));
  y -= 8;
  for (const [rotulo, valor] of linhas) {
    const partes = valor ? quebrar(valor, UTIL - COL - 18, 9.5, fonte) : [""];
    const h = Math.max(1, partes.length) * 13 + 7;
    garantir(h);
    pagina.drawRectangle({ x: MARGEM, y: y - h, width: COL, height: h, color: LILAS });
    pagina.drawRectangle({ x: MARGEM, y: y - h, width: UTIL, height: h, borderColor: VIOLETA, borderWidth: 0.4, borderOpacity: 0.4 });
    escrever(rotulo, MARGEM + 10, y - 13.5, 8.5, negrito);
    partes.forEach((p, i) => escrever(p, MARGEM + COL + 10, y - 13.5 - i * 13, 9.5));
    y -= h;
  }
  y -= 22;
  paragrafo(ACORDO, { depois: 12 });

  for (const cl of CLAUSULAS) {
    garantir(62); // o título nunca fica sozinho no fim da página
    y -= 6;
    escrever(limpar(cl.titulo), MARGEM, y, 10.5, negrito, VIOLETA);
    y -= 19;
    // Numeração jurídica: 1.1, 1.2…; linha iniciada por "- " é subitem (4.1.1).
    let item = 0;
    let subitem = 0;
    for (const bruto of (dados.clausulas[cl.id] ?? aplicarValores(cl.id, cl.texto, dados.valores)).split("\n")) {
      const linha = bruto.trim();
      if (!linha) continue;
      if (linha.startsWith("¶")) paragrafo(linha.slice(1));
      else if (linha.startsWith("- ")) paragrafo(linha.slice(2), { numero: `${cl.id}.${Math.max(item, 1)}.${++subitem}`, noNumero: 28, recuo: 60 });
      else { subitem = 0; paragrafo(linha, { numero: `${cl.id}.${++item}`, recuo: 28 }); }
    }
  }

  // Fecho + assinaturas juntos na mesma página.
  const campos: CampoAssinatura[][] = [];
  garantir(380);
  y -= 8;
  paragrafo(FECHO, { depois: 12 });
  const [ano, mes, dia] = dados.data.split("-");
  escrever(limpar(`Palmas - TO, ${dia} de ${MESES[Number(mes) - 1] ?? ""} de ${ano}`), MARGEM, y, 10);
  y -= 22;
  const largura = (UTIL - 32) / 2;
  // Assinatura salva da contratada: já sai desenhada e ela não precisa abrir o link.
  const salva = assinaturaSalva ? await doc.embedPng(assinaturaSalva) : null;
  const assinatura = (i: number, x: number, nome: string, papel: string) => {
    const base = y - 56;
    pagina.drawLine({ start: { x, y: base }, end: { x: x + largura, y: base }, thickness: 0.8, color: GRAFITE });
    const nomes = quebrar(nome, largura, 9, negrito).slice(0, 2);
    nomes.forEach((p, j) => escrever(p, x, base - 13 - j * 11, 9, negrito));
    escrever(limpar(papel), x, base - 14 - nomes.length * 11, 8.5, fonte, CINZA);
    if (i === 0 && salva) {
      const t = salva.scaleToFit(largura - 20, 42);
      pagina.drawImage(salva, { x: x + (largura - t.width) / 2, y: base + 2, width: t.width, height: t.height });
      campos[i] = [];
    } else if (assinantes[i]) {
      campos[i] = [{ type: "SIGNATURE", identifier: 0, page: doc.getPageCount(), positionX: (x / L) * 100, positionY: ((A - base - 46) / A) * 100, width: (largura / L) * 100, height: (44 / A) * 100 }];
    }
  };
  // Sempre a empresa primeiro e o cliente logo abaixo, como no contrato do jurídico.
  const centro = (L - largura) / 2;
  assinatura(0, centro, "NFC CONSULTORIA EMPRESARIAL LTDA", "CONTRATADA");
  y -= 96;
  assinatura(1, centro, c.razaoSocial, "CONTRATANTE");
  y -= 112;
  escrever("Testemunhas", MARGEM, y, 10, negrito);
  y -= 4;
  [0, 1].forEach((n) => {
    const t = assinantes[2 + n];
    assinatura(2 + n, MARGEM + n * (largura + 32), t?.nome || "Nome:", `CPF: ${t?.cpf || "______________________"}`);
  });

  const total = doc.getPageCount();
  doc.getPages().forEach((p, i) => {
    pagina = p;
    pagina.drawLine({ start: { x: MARGEM, y: 46 }, end: { x: L - MARGEM, y: 46 }, thickness: 0.6, color: VIOLETA, opacity: 0.45 });
    escrever("SPY  •  Inteligência Comercial  •  NFC Consultoria Empresarial Ltda", MARGEM, 32, 7.5, fonte, CINZA);
    aDireita(`Página ${i + 1} de ${total}`, 32, 7.5, negrito);
  });

  return { bytes: await doc.save(), campos };
}

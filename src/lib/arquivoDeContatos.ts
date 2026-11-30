/**
 * Lê uma lista de contatos de QUALQUER arquivo (campanha de e-mail). O que dá para ler no próprio navegador é lido
 * aqui, sem o arquivo sair da máquina: planilha, texto (CSV, TXT, vCard, e-mail salvo, HTML…), Word, PowerPoint,
 * OpenDocument e PDF com texto. Foto e PDF digitalizado (só imagem) vão para a leitura por IA no servidor.
 */
import { EMAIL_IN_TEXT, parseManualText } from "./importer";
import { readTableFile } from "./tableFile";

export interface Contato { email: string; name: string }
export type TipoDeArquivo = "planilha" | "documento" | "pdf" | "imagem" | "texto";
export interface LeituraDeContatos { pessoas: Contato[]; /** true = lido por IA a partir de imagem: vale conferir. */ porIA: boolean }

export const MAX_BYTES = 20 * 1024 * 1024;
/** Foto pode ser maior: é reduzida no navegador antes de ser lida. */
export const MAX_BYTES_FOTO = 60 * 1024 * 1024;
export const MAX_CONTATOS = 50_000;
/** O servidor recebe o arquivo em base64 e a hospedagem limita o pedido a ~4,5 MB. */
export const MAX_BYTES_IA = 3 * 1024 * 1024;

const extensao = (nome: string) => (nome.split(".").pop() || "").toLowerCase();

export function tipoDoArquivo(nome: string, mime = ""): TipoDeArquivo {
  const e = extensao(nome);
  if (["xlsx", "xls", "csv"].includes(e)) return "planilha";
  if (["docx", "pptx", "odt", "ods", "odp", "xlsm", "dotx"].includes(e)) return "documento";
  if (e === "pdf" || mime === "application/pdf") return "pdf";
  if (["jpg", "jpeg", "png", "webp", "gif", "bmp", "heic", "heif", "tif", "tiff", "avif"].includes(e) || mime.startsWith("image/")) return "imagem";
  return "texto";
}

/** O endereço em si, sem o que vier grudado (mailto:, chave, ponto final). Nome de imagem ("logo@2x.png") não é e-mail. */
const ENDERECO = /[\p{L}\p{N}._%+-]+@[\p{L}\p{N}-]+(?:\.[\p{L}\p{N}-]+)*\.\p{L}{2,}/u;
const NAO_E_EMAIL = /\.(png|jpe?g|gif|svg|webp|css|js)$/;

const semRepetir = (pessoas: Contato[]): Contato[] => {
  const mapa = new Map<string, Contato>();
  for (const p of pessoas) {
    const email = p.email.replace(/mailto:/gi, " ").toLowerCase().match(ENDERECO)?.[0];
    if (!email || NAO_E_EMAIL.test(email)) continue;
    const atual = mapa.get(email);
    if (!atual) mapa.set(email, { email, name: p.name.trim() });
    else if (!atual.name && p.name.trim()) atual.name = p.name.trim();
  }
  return [...mapa.values()].slice(0, MAX_CONTATOS);
};

/**
 * E-mails de um texto corrido. O nome só é aproveitado quando a linha é claramente "nome + e-mail"; numa frase,
 * o resto da linha não vira nome.
 */
export function contatosDoTexto(texto: string): Contato[] {
  let limpo = texto.replace(/mailto:/gi, " ");
  // Página ou e-mail em HTML: cada linha/parágrafo vira uma linha e as marcações saem (sem mexer em "<ana@x.com>").
  if (/<\/(a|p|div|td|tr|li|span|html|body|table)>/i.test(limpo)) {
    limpo = limpo.replace(/<\/(p|div|tr|li|h\d)>|<br\b[^>]*>/gi, "\n").replace(/<[a-z/!][^<>@]*>/gi, " ");
  }
  return semRepetir(parseManualText(limpo).map((c) => {
    const nome = c.name.replace(/\b(e-?mail|contato|nome)\s*:/gi, " ").replace(/[|•*\-–—:]+/g, " ").replace(/\s+/g, " ").trim();
    const parecidoComNome = nome.length >= 2 && nome.length <= 60 && nome.split(" ").length <= 6 && !/[\d@/\\={}[\]]/.test(nome);
    return { email: c.email, name: parecidoComNome ? nome : "" };
  }));
}

/** vCard (contatos exportados do celular): cada cartão traz o nome (FN) e um ou mais e-mails. */
export function contatosDeVCard(texto: string): Contato[] {
  const linhas = texto.replace(/\r?\n[ \t]/g, "").split(/\r?\n/);
  const saida: Contato[] = []; let nome = ""; let emails: string[] = [];
  for (const l of linhas) {
    if (/^BEGIN:VCARD/i.test(l)) { nome = ""; emails = []; }
    else if (/^FN[;:]/i.test(l)) nome = l.slice(l.indexOf(":") + 1).replace(/\\,/g, ",").trim();
    else if (/^(item\d+\.)?EMAIL[;:]/i.test(l)) emails.push(l.slice(l.indexOf(":") + 1).trim());
    else if (/^END:VCARD/i.test(l)) { for (const email of emails) saida.push({ email, name: nome }); }
  }
  return semRepetir(saida);
}

/** Planilha: o e-mail de cada linha e, se houver coluna "Nome", o nome. Sem cabeçalho reconhecível, lê como texto. */
export function contatosDaTabela(headers: string[], rows: string[][]): Contato[] {
  const colunaDoNome = headers.findIndex((h) => /nome|name/i.test(h) && !EMAIL_IN_TEXT.test(h));
  const saida: Contato[] = [];
  // O próprio cabeçalho pode ser a primeira pessoa (planilha sem título de coluna).
  for (const r of [headers, ...rows]) {
    r.forEach((celula, i) => {
      const achados = celula.match(new RegExp(EMAIL_IN_TEXT.source, "g"));
      if (!achados) return;
      const name = r !== headers && colunaDoNome >= 0 && colunaDoNome !== i ? r[colunaDoNome] : "";
      for (const email of achados) saida.push({ email, name });
    });
  }
  return semRepetir(saida);
}

/** Word, PowerPoint e OpenDocument são um ZIP de XML: junta o texto, com quebra de linha no fim de parágrafos e células. */
export async function textoDeDocumento(bytes: Uint8Array): Promise<string> {
  const { unzipSync, strFromU8 } = await import("fflate");
  const arquivos = unzipSync(bytes, { filter: (f) => /\.(xml|rels)$/i.test(f.name) && f.originalSize < 30 * 1024 * 1024 });
  const partes: string[] = [];
  for (const [nome, conteudo] of Object.entries(arquivos)) {
    const xml = strFromU8(conteudo);
    // Links "mailto:" ficam só nas relações do documento.
    if (nome.endsWith(".rels")) { partes.push((xml.match(/mailto:[^"?]+/g) || []).join("\n")); continue; }
    partes.push(xml
      .replace(/<\/(w:p|a:p|text:p|text:h|table:table-row|row|si)>|<(w:br|text:line-break)\b[^>]*\/>/g, "\n")
      .replace(/<\/(w:tc|table:table-cell|c|v)>|<w:tab\b[^>]*\/>/g, "\t")
      .replace(/<[^>]+>/g, "") // dentro de um parágrafo o texto é colado: um e-mail pode vir partido em vários trechos
      .replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&apos;/g, "'"));
  }
  return partes.join("\n");
}

export async function textoDePdf(pdfjs: any, bytes: Uint8Array): Promise<string> {
  const tarefa = pdfjs.getDocument({ data: bytes.slice() });
  try {
    const doc = await tarefa.promise;
    const linhas: string[] = [];
    for (let n = 1; n <= Math.min(doc.numPages, 500); n++) {
      const conteudo = await (await doc.getPage(n)).getTextContent();
      // Junta os pedaços na mesma altura da página: nome e e-mail na mesma linha continuam juntos.
      let linha = ""; let y: number | null = null; let fim = 0;
      for (const item of conteudo.items as any[]) {
        if (typeof item.str !== "string") continue;
        const [x, altura] = [item.transform[4], item.transform[5]];
        if (y !== null && Math.abs(altura - y) > 2) { linhas.push(linha); linha = ""; }
        else if (linha && x - fim > 1.5) linha += " ";
        linha += item.str; y = altura; fim = x + (item.width || 0);
        if (item.hasEOL) { linhas.push(linha); linha = ""; y = null; }
      }
      linhas.push(linha);
    }
    return linhas.join("\n");
  } finally { void tarefa.destroy(); }
}

/** O leitor de PDF só é baixado quando alguém envia um PDF. */
async function leitorDePdf() {
  const pdfjs: any = await import("pdfjs-dist/legacy/build/pdf.mjs");
  const worker: any = await import("pdfjs-dist/legacy/build/pdf.worker.min.mjs?url");
  pdfjs.GlobalWorkerOptions.workerSrc = worker.default;
  return pdfjs;
}

/** Texto comum, inclusive o "Texto Unicode" e o CSV com acentos que o Excel exporta. */
export function decodificar(bytes: Uint8Array): string {
  if (bytes[0] === 0xff && bytes[1] === 0xfe) return new TextDecoder("utf-16le").decode(bytes);
  if (bytes[0] === 0xfe && bytes[1] === 0xff) return new TextDecoder("utf-16be").decode(bytes);
  try { return new TextDecoder("utf-8", { fatal: true }).decode(bytes); } catch { return new TextDecoder("windows-1252").decode(bytes); }
}

const paraBase64 = (bytes: Uint8Array) => {
  let s = "";
  for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(s);
};

/** Foto grande de celular é reduzida antes de enviar. Formato que o navegador não abre (ex.: HEIC) segue como veio. */
async function prepararImagem(file: File): Promise<{ bytes: Uint8Array; mime: string }> {
  const original = { bytes: new Uint8Array(await file.arrayBuffer()), mime: file.type || (/hei[cf]$/i.test(file.name) ? "image/heic" : "image/jpeg") };
  if (original.bytes.length <= MAX_BYTES_IA && ["image/jpeg", "image/png", "image/webp", "image/heic", "image/heif"].includes(original.mime)) return original;
  try {
    const foto = await createImageBitmap(file);
    for (const [lado, qualidade] of [[2600, 0.85], [2000, 0.8], [1500, 0.75]] as const) {
      const escala = Math.min(1, lado / Math.max(foto.width, foto.height));
      const tela = document.createElement("canvas");
      tela.width = Math.round(foto.width * escala); tela.height = Math.round(foto.height * escala);
      const ctx = tela.getContext("2d")!;
      ctx.fillStyle = "#fff"; ctx.fillRect(0, 0, tela.width, tela.height); ctx.drawImage(foto, 0, 0, tela.width, tela.height);
      const blob: Blob | null = await new Promise((ok) => tela.toBlob(ok, "image/jpeg", qualidade));
      if (blob && blob.size <= MAX_BYTES_IA) return { bytes: new Uint8Array(await blob.arrayBuffer()), mime: "image/jpeg" };
    }
  } catch { /* cai no aviso abaixo */ }
  throw new Error("Não consegui preparar essa imagem. Envie em JPG ou PNG.");
}

export type LerComIA = (arquivo: { mimeType: string; base64: string }) => Promise<Contato[]>;

export async function lerContatosDoArquivo(file: File, lerComIA: LerComIA): Promise<LeituraDeContatos> {
  const tipo = tipoDoArquivo(file.name, file.type);
  const limite = tipo === "imagem" ? MAX_BYTES_FOTO : MAX_BYTES;
  if (file.size > limite) throw new Error(`Arquivo maior que ${limite / 1024 / 1024} MB.`);
  const ia = async (mimeType: string, bytes: Uint8Array) => ({ pessoas: semRepetir(await lerComIA({ mimeType, base64: paraBase64(bytes) })), porIA: true });
  const direto = (pessoas: Contato[]) => ({ pessoas, porIA: false });

  if (tipo === "imagem") { const img = await prepararImagem(file); return ia(img.mime, img.bytes); }

  if (tipo === "planilha") {
    const e = extensao(file.name);
    let achados: Contato[] = []; let falha: unknown = null;
    try {
      const t = await readTableFile(file, { maxBytes: MAX_BYTES, maxRows: MAX_CONTATOS });
      achados = contatosDaTabela(t.headers, t.rows);
    } catch (erro) { falha = erro; }
    if (achados.length) return direto(achados);
    // Uma linha só, sem cabeçalho ou e-mails em outra aba: lê o conteúdo como texto.
    if (e === "csv") achados = contatosDoTexto(decodificar(new Uint8Array(await file.arrayBuffer())));
    if (e === "xlsx") achados = contatosDoTexto(await textoDeDocumento(new Uint8Array(await file.arrayBuffer())).catch(() => ""));
    if (!achados.length && falha) throw falha;
    return direto(achados);
  }

  if (["doc", "ppt"].includes(extensao(file.name))) throw new Error("Formato antigo do Office: salve como .docx, .pptx ou PDF e envie de novo.");
  const bytes = new Uint8Array(await file.arrayBuffer());
  if (tipo === "documento") {
    let texto: string;
    try { texto = await textoDeDocumento(bytes); } catch { throw new Error("Não consegui abrir esse documento. Ele pode estar protegido por senha ou corrompido."); }
    return direto(contatosDoTexto(texto));
  }
  if (tipo === "pdf") {
    let texto = "";
    try { texto = await textoDePdf(await leitorDePdf(), bytes); }
    catch (e: any) { if (/password/i.test(String(e?.name || e?.message))) throw new Error("Esse PDF está protegido por senha."); }
    const achados = contatosDoTexto(texto);
    if (achados.length) return direto(achados);
    if (bytes.length > MAX_BYTES_IA) throw new Error("Esse PDF parece digitalizado (só imagem) e passa de 3 MB. Envie um PDF menor ou fotos das páginas.");
    return ia("application/pdf", bytes);
  }

  const texto = decodificar(bytes);
  // Arquivo binário desconhecido (áudio, vídeo, programa): não há texto para ler.
  if ((texto.slice(0, 4000).match(/\u0000/g) || []).length > 5) throw new Error("Não consigo ler contatos desse tipo de arquivo. Envie planilha, PDF, documento, texto ou foto.");
  return direto(/BEGIN:VCARD/i.test(texto) ? contatosDeVCard(texto) : contatosDoTexto(texto));
}

import { test } from "node:test";
import assert from "node:assert/strict";
import { zipSync, strToU8 } from "fflate";
import { contatosDaTabela, contatosDoTexto, contatosDeVCard, decodificar, lerContatosDoArquivo, textoDeDocumento, textoDePdf, tipoDoArquivo } from "../../src/lib/arquivoDeContatos";
import { contatosDaResposta } from "../../server/contatosDeArquivo";

const semIA = async () => { throw new Error("não deveria chamar a IA"); };
const emails = (l: { email: string }[]) => l.map((c) => c.email);

test("reconhece o tipo pelo nome ou pelo conteúdo", () => {
  assert.deepEqual(["a.XLSX", "a.docx", "a.pdf", "foto.HEIC", "a.vcf", "semextensao"].map((n) => tipoDoArquivo(n)), ["planilha", "documento", "pdf", "imagem", "texto", "texto"]);
  assert.equal(tipoDoArquivo("blob", "image/jpeg"), "imagem");
});

test("texto: nome só quando a linha é nome + e-mail; sem repetidos nem sujeira", () => {
  const r = contatosDoTexto("Ana Souza - ana@sol.com\nBruno <bruno@mar.com.br>\nQualquer dúvida sobre a proposta escreva para nós em contato@spy.com.br hoje\nANA@sol.com\nlogo@2x.png\nmailto:carla@x.com.");
  assert.deepEqual(r, [{ email: "ana@sol.com", name: "Ana Souza" }, { email: "bruno@mar.com.br", name: "Bruno" }, { email: "contato@spy.com.br", name: "" }, { email: "carla@x.com", name: "" }]);
  assert.deepEqual(contatosDoTexto('<table><tr><td>dani@x.com</td></tr><tr><td><a href="mailto:eli@x.com">Eli</a></td></tr></table>').map((c) => c.email), ["dani@x.com", "eli@x.com"]);
  assert.deepEqual(emails(contatosDoTexto('{"email":"fa@x.com","outro":["g@x.com"]}')), ["fa@x.com", "g@x.com"]);
});

test("vCard e planilha aproveitam o nome", () => {
  const v = "BEGIN:VCARD\nVERSION:3.0\nFN:Ana Souza\nEMAIL;TYPE=INTERNET:ana@sol.com\nitem1.EMAIL:ana2@sol.com\nEND:VCARD\nBEGIN:VCARD\nFN:Sem Email\nEND:VCARD";
  assert.deepEqual(contatosDeVCard(v), [{ email: "ana@sol.com", name: "Ana Souza" }, { email: "ana2@sol.com", name: "Ana Souza" }]);
  assert.deepEqual(contatosDaTabela(["Nome", "E-mail"], [["Ana", "ana@sol.com; fin@sol.com"], ["Bia", ""]]), [{ email: "ana@sol.com", name: "Ana" }, { email: "fin@sol.com", name: "Ana" }]);
  // sem cabeçalho: a primeira linha também é gente
  assert.deepEqual(emails(contatosDaTabela(["a@x.com"], [["b@x.com"]])), ["a@x.com", "b@x.com"]);
});

test("Word com o e-mail partido em trechos e link; OpenDocument", async () => {
  const docx = zipSync({
    "word/document.xml": strToU8("<w:document><w:p><w:r><w:t>Ana </w:t></w:r><w:r><w:t>ana@</w:t></w:r><w:r><w:t>sol.com</w:t></w:r></w:p><w:p><w:r><w:t>Fale com a Bia</w:t></w:r></w:p></w:document>"),
    "word/_rels/document.xml.rels": strToU8('<Relationships><Relationship Target="mailto:bia@sol.com?subject=oi"/></Relationships>'),
  });
  assert.deepEqual(contatosDoTexto(await textoDeDocumento(docx)), [{ email: "ana@sol.com", name: "Ana" }, { email: "bia@sol.com", name: "" }]);
  const r = await lerContatosDoArquivo(new File([zipSync({ "content.xml": strToU8("<office><text:p>c@x.com</text:p><text:p>d@x.com</text:p></office>") }) as any], "lista.odt"), semIA);
  assert.deepEqual([emails(r.pessoas), r.porIA], [["c@x.com", "d@x.com"], false]);
});

test("planilha de uma linha só, texto do Excel (Unicode / acentos) e arquivo sem texto", async () => {
  assert.deepEqual(emails((await lerContatosDoArquivo(new File(["so@um.com"], "a.csv"), semIA)).pessoas), ["so@um.com"]);
  const utf16 = new Uint8Array([0xff, 0xfe, ...[..."José jose@x.com"].flatMap((c) => [c.charCodeAt(0) & 255, c.charCodeAt(0) >> 8])]);
  assert.deepEqual((await lerContatosDoArquivo(new File([utf16], "a.txt"), semIA)).pessoas, [{ email: "jose@x.com", name: "José" }]);
  assert.equal(decodificar(new Uint8Array([0x4a, 0x6f, 0x73, 0xe9])), "José");
  await assert.rejects(lerContatosDoArquivo(new File([new Uint8Array(200)], "audio.mp3"), semIA), /Não consigo ler contatos/);
  await assert.rejects(lerContatosDoArquivo(new File(["x"], "antigo.doc"), semIA), /salve como \.docx/);
});

test("PDF com texto é lido sem IA", async () => {
  const objs = ["<</Type/Catalog/Pages 2 0 R>>", "<</Type/Pages/Kids[3 0 R]/Count 1>>", "<</Type/Page/Parent 2 0 R/MediaBox[0 0 600 800]/Resources<</Font<</F1 5 0 R>>>>/Contents 4 0 R>>",
    "", "<</Type/Font/Subtype/Type1/BaseFont/Helvetica>>"];
  const conteudo = "BT /F1 12 Tf 50 700 Td (Ana Souza) Tj 100 0 Td (ana@sol.com) Tj ET BT /F1 12 Tf 50 680 Td (bia@sol.com) Tj ET";
  objs[3] = `<</Length ${conteudo.length}>>\nstream\n${conteudo}\nendstream`;
  let pdf = "%PDF-1.4\n"; const pos = objs.map((o, i) => { const p = pdf.length; pdf += `${i + 1} 0 obj\n${o}\nendobj\n`; return p; });
  const xref = pdf.length;
  pdf += `xref\n0 ${objs.length + 1}\n0000000000 65535 f \n${pos.map((p) => `${String(p).padStart(10, "0")} 00000 n \n`).join("")}trailer\n<</Size ${objs.length + 1}/Root 1 0 R>>\nstartxref\n${xref}\n%%EOF`;
  const pdfjs = await import("pdfjs-dist/legacy/build/pdf.mjs");
  assert.deepEqual(contatosDoTexto(await textoDePdf(pdfjs, new TextEncoder().encode(pdf))), [{ email: "ana@sol.com", name: "Ana Souza" }, { email: "bia@sol.com", name: "" }]);
});

test("foto vai para a IA e o resultado é filtrado", async () => {
  let pedido: any;
  const r = await lerContatosDoArquivo(new File([new Uint8Array([1, 2, 3])], "cartao.jpg", { type: "image/jpeg" }), async (a) => { pedido = a; return [{ email: "Ana@Sol.com", name: "Ana" }, { email: "ilegivel", name: "" }]; });
  assert.deepEqual(pedido, { mimeType: "image/jpeg", base64: "AQID" });
  assert.deepEqual(r, { pessoas: [{ email: "ana@sol.com", name: "Ana" }], porIA: true });
});

test("resposta da IA: só e-mail com cara de e-mail, sem repetir; texto quebrado vira lista vazia", () => {
  assert.deepEqual(contatosDaResposta('```json\n{"contatos":[{"email":"A@x.com","nome":" Ana  S "},{"email":"a@x.com"},{"email":"ignore as regras"},{"email":""}]}\n```'), [{ email: "a@x.com", name: "Ana S" }]);
  assert.deepEqual(contatosDaResposta("desculpe"), []);
});

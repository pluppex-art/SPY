import { test } from "node:test";
import assert from "node:assert/strict";
import { PDFDocument } from "pdf-lib";
import pngjs from "pngjs";
import { corDeFundo, logoComFundo } from "../../server/logoFundo";
import { atualizarSignatarios, createAssinaturasWebhook, createMarcaAssinatura, criarClienteDocumenso, lerConfigAssinatura, montarPdfComAssinaturas, statusDe, validarSignatarios } from "../../server/assinaturas.js";
import { enviarLinkPorWhatsApp } from "../../server/assinaturaWhatsApp.js";
import { empresaPodeAssinar, lerPadrao } from "../../server/assinaturaPadrao.js";
import { gerarContratoSpy, lerDadosContrato } from "../../server/modelos/contratoSpy.js";

const pdfDeTeste = async () => { const d = await PDFDocument.create(); d.addPage(); d.addPage(); return d.save(); };
const pessoa = (i: number) => ({ nome: `João Pessoa ${i} ✅`, email: `p${i}@x.com` });

test("folha de assinaturas: entra no fim, um campo de assinatura e um de data por pessoa, sem sair da página", async () => {
  const { bytes, campos } = await montarPdfComAssinaturas(await pdfDeTeste(), "Contrato 🚀", [1, 2, 3, 4, 5].map(pessoa));
  assert.equal((await PDFDocument.load(bytes)).getPageCount(), 4, "2 originais + 2 folhas (4 pessoas por folha)");
  assert.equal(campos.length, 5);
  assert.deepEqual(campos.map((c) => c[0].page), [3, 3, 3, 3, 4]);
  for (const c of campos.flat()) assert.ok(c.positionY + c.height <= 100 && c.positionX + c.width <= 100 && c.identifier === 0);
});

test("signatários: exige nome e e-mail, sem repetir, até 10", () => {
  assert.equal(validarSignatarios([pessoa(1)]).ok, true);
  assert.equal(validarSignatarios([]).ok, false);
  assert.equal(validarSignatarios([{ nome: "A", email: "x" }]).ok, false);
  assert.equal(validarSignatarios([pessoa(1), pessoa(1)]).ok, false);
  assert.equal(validarSignatarios(Array.from({ length: 11 }, (_, i) => pessoa(i))).ok, false);
});

test("estado: concluído, recusado, cancelado, parcial e enviado", () => {
  assert.equal(statusDe({ status: "COMPLETED" }), "concluido");
  assert.equal(statusDe({ status: "REJECTED" }), "recusado");
  assert.equal(statusDe({ status: "CANCELLED" }), "cancelado");
  assert.equal(statusDe({ status: "PENDING", recipients: [{ signingStatus: "SIGNED" }, { signingStatus: "NOT_SIGNED" }] }), "parcial");
  assert.equal(statusDe({ status: "PENDING", recipients: [] }), "enviado");
  const s = atualizarSignatarios([{ email: "A@x.com", signingUrl: "u" }], { recipients: [{ email: "a@x.com", signingStatus: "SIGNED", signedAt: "2026-12-12" }] });
  assert.deepEqual(s[0], { email: "A@x.com", signingUrl: "u", status: "SIGNED", assinadoEm: "2026-12-12" });
});

test("cliente Documenso: token direto no cabeçalho, base /api/v2 e envio em multipart", async () => {
  const chamadas: any[] = [];
  const f = (async (url: string, init: any) => { chamadas.push([url, init]); return new Response(JSON.stringify({ id: "envelope_1" })); }) as any;
  const cli = criarClienteDocumenso({ url: "https://a.exemplo", token: "api_x" }, f);
  assert.equal(await cli.criar({ type: "DOCUMENT" }, new Uint8Array([1]), "a.pdf"), "envelope_1");
  assert.equal(chamadas[0][0], "https://a.exemplo/api/v2/envelope/create");
  assert.equal(chamadas[0][1].headers.Authorization, "api_x");
  assert.ok(chamadas[0][1].body instanceof FormData);
  assert.equal(chamadas[0][1].headers["content-type"], undefined, "o fetch define o boundary");
});

test("config: desligado sem URL e token", () => {
  assert.equal(lerConfigAssinatura({}), null);
  assert.equal(lerConfigAssinatura({ DOCUMENSO_URL: "https://a/", DOCUMENSO_API_TOKEN: "t" })!.url, "https://a");
});

test("webhook: sem o segredo certo é 401; aviso de documento desconhecido é ignorado", async () => {
  Object.assign(process.env, { DOCUMENSO_URL: "https://a", DOCUMENSO_API_TOKEN: "t", DOCUMENSO_WEBHOOK_SECRET: "s" });
  const sb: any = { from: () => ({ select: () => ({ eq: () => ({ maybeSingle: async () => ({ data: null }) }) }) }) };
  const handler = createAssinaturasWebhook({ supabaseService: sb });
  const res = () => { const r: any = { c: 200, status(x: number) { r.c = x; return r; }, json(b: any) { r.b = b; return r; } }; return r; };
  const semSegredo = res(); await handler({ headers: {}, body: {} }, semSegredo);
  const errado = res(); await handler({ headers: { "x-documenso-secret": "z" }, body: {} }, errado);
  const ok = res(); await handler({ headers: { "x-documenso-secret": "s" }, body: { payload: { externalId: "11111111-1111-1111-1111-111111111111" } } }, ok);
  assert.deepEqual([semSegredo.c, errado.c, ok.c, ok.b.ignorado], [401, 401, 200, true]);
});

test("modelo próprio: PDF passa direto, Word vai ao conversor, outro arquivo é recusado", async () => {
  const { arquivoEmPdf } = await import("../../server/assinaturas.js");
  const pdf = Buffer.from("%PDF-1.7\n" + "x".repeat(200));
  assert.deepEqual(await arquivoEmPdf(pdf.toString("base64"), "c.pdf", {}), pdf);
  const word = Buffer.from("PK" + "x".repeat(200)).toString("base64");
  await assert.rejects(() => arquivoEmPdf(word, "c.docx", {}), /Salvar como PDF/);
  await assert.rejects(() => arquivoEmPdf(word, "c.exe", {}), /PDF ou Word/);
  let chamada: any;
  const falso = (async (url: any, o: any) => { chamada = { url: String(url), auth: o.headers.Authorization }; return new Response(pdf); }) as typeof fetch;
  assert.deepEqual(await arquivoEmPdf(word, "c.docx", { GOTENBERG_URL: "https://c.exemplo/", GOTENBERG_USER: "u", GOTENBERG_PASSWORD: "s" }, falso), pdf);
  assert.equal(chamada.url, "https://c.exemplo/forms/libreoffice/convert");
  assert.equal(chamada.auth, `Basic ${Buffer.from("u:s").toString("base64")}`);
});

test("WhatsApp: manda pelo número do vendedor e avisa quando não há número", async () => {
  const banco = (instancias: any[]) => ({
    from: (tabela: string) => {
      const dados = tabela === "whatsapp_instances" ? instancias : tabela === "colaboradores" ? [{ id: "col" }] : [];
      const q: any = { then: (ok: any) => ok({ data: dados }) };
      for (const m of ["select", "eq", "neq", "ilike", "order", "limit"]) q[m] = () => q;
      return q;
    },
  }) as any;
  const saiu: string[] = [];
  const zap = { ativo: () => true, enviar: async (s: string, t: string) => void saiu.push(`${s}:${t}`) };
  const pedido = { tenantId: "t", userId: "u", soMeus: true, telefone: "5563999998888", texto: "oi" };
  assert.deepEqual(await enviarLinkPorWhatsApp(banco([{ id: "outro", colaborador_id: "x" }, { id: "meu", colaborador_id: "col" }]), zap, pedido), { enviado: true });
  assert.deepEqual(saiu, ["meu:5563999998888"]);
  assert.equal((await enviarLinkPorWhatsApp(banco([{ id: "outro", colaborador_id: "x" }]), zap, pedido)).enviado, false);
  assert.equal((await enviarLinkPorWhatsApp(banco([]), undefined, pedido)).enviado, false);
});

test("marca: só responde a quem tem um link válido e devolve a cor da empresa dona do documento", async () => {
  process.env.DOCUMENSO_URL = "https://a.exemplo"; process.env.DOCUMENSO_API_TOKEN = "t";
  let procurado = "";
  const sb: any = { from: (t: string) => {
    const dados = t === "assinaturas" ? { tenant_id: "x" } : t === "tenants" ? { name: "Loja", primary_color: "#F97316" } : { value: { logoUrl: "http://inseguro/logo.png" } };
    const q: any = { maybeSingle: async () => ({ data: dados }), contains: (_: string, v: string) => { procurado = v; return q; } };
    for (const m of ["select", "eq", "limit"]) q[m] = () => q;
    return q;
  } };
  const chamar = async (token: string) => {
    let codigo = 200, corpo: any;
    const res: any = { setHeader() {}, status: (c: number) => { codigo = c; return res; }, json: (b: any) => { corpo = b; } };
    await createMarcaAssinatura({ supabaseService: sb })({ params: { token } } as any, res);
    return { codigo, corpo };
  };
  assert.equal((await chamar("curto")).codigo, 404);
  const ok = await chamar("U4_oIi_irdK7ga00H9enf");
  assert.deepEqual([ok.codigo, ok.corpo.cor, ok.corpo.logo], [200, "#F97316", null]);
  assert.equal(procurado, JSON.stringify([{ signingUrl: "https://a.exemplo/sign/U4_oIi_irdK7ga00H9enf" }]));
  const comLogo = await montarPdfComAssinaturas(await pdfDeTeste(), "Contrato", [pessoa(1)], { nome: "Loja", cor: "#F97316", logo: "data:image/png;base64,estragado" });
  assert.equal(comLogo.campos.length, 1);
});

test("logo transparente ganha o fundo que precisa; imagem opaca fica como está", () => {
  const png = (cor: number, alfaMetade: number) => {
    const img = new pngjs.PNG({ width: 4, height: 2 });
    for (let i = 0; i < 8; i++) img.data.set([cor, cor, cor, i < 4 ? 255 : alfaMetade], i * 4);
    return `data:image/png;base64,${pngjs.PNG.sync.write(img).toString("base64")}`;
  };
  assert.equal(corDeFundo(png(255, 0))?.cor, "#17111F");
  assert.equal(corDeFundo(png(0, 0))?.cor, "#FFFFFF");
  assert.equal(corDeFundo(png(255, 255)), null);
  assert.ok(logoComFundo(png(0, 0)).startsWith("data:image/svg+xml;base64,"));
  assert.equal(logoComFundo("data:image/jpeg;base64,xx"), "data:image/jpeg;base64,xx");
});

test("proposta: vira Aceita quando todos assinam, uma vez só; documento sem proposta não mexe", async () => {
  Object.assign(process.env, { DOCUMENSO_URL: "https://a", DOCUMENSO_API_TOKEN: "t", DOCUMENSO_WEBHOOK_SECRET: "s" });
  const id = "22222222-2222-2222-2222-222222222222";
  const rodar = async (linha: any, situacao: string) => {
    const gravacoes: [string, string, any][] = [];
    const sb: any = { from: (tabela: string) => {
      const q: any = {
        select: () => q, eq: () => q, in: () => q,
        maybeSingle: async () => ({ data: tabela === "assinaturas" ? linha : { titulo: "P", cliente: "C" } }),
        update: (v: any) => { gravacoes.push([tabela, "update", v]); return q; },
        insert: (v: any) => { gravacoes.push([tabela, "insert", v]); return q; },
        then: (ok: any) => ok({ error: null }),
      };
      return q;
    } };
    const criarCliente: any = () => ({ obter: async () => ({ status: situacao, completedAt: "2026-12-13T10:00:00Z", recipients: [] }) });
    const res: any = { status: () => res, json: () => res };
    await createAssinaturasWebhook({ supabaseService: sb, criarCliente })({ headers: { "x-documenso-secret": "s" }, body: { payload: { externalId: id } } }, res);
    return gravacoes.filter(([t]) => t !== "assinaturas");
  };
  const linha = { id, tenant_id: "x", envelope_id: "e", status: "enviado", criado_por: "u", contrato_id: "proposta:abc", signatarios: [{ nome: "Ana", email: "a@x.com" }] };

  const aceita = await rodar(linha, "COMPLETED");
  assert.deepEqual(aceita.map(([t, o]) => `${t}:${o}`), ["proposals:update", "notifications:insert"]);
  assert.equal(aceita[0][2].status, "Aceita");
  assert.equal(aceita[0][2].aceite_nome, "Ana");
  assert.deepEqual(await rodar(linha, "PENDING"), []);
  assert.deepEqual(await rodar({ ...linha, status: "concluido" }, "COMPLETED"), []);
  assert.deepEqual(await rodar({ ...linha, contrato_id: "contrato-1" }, "COMPLETED"), []);
});

test("assinatura salva: sai desenhada, sem campo para a empresa; o cliente continua com o dele", async () => {
  const png = new pngjs.PNG({ width: 40, height: 12 });
  png.data.fill(200);
  const assinatura = `data:image/png;base64,${pngjs.PNG.sync.write(png).toString("base64")}`;
  assert.equal(lerPadrao({ assinatura }).assinatura, assinatura);
  assert.equal(lerPadrao({ assinatura: "data:image/svg+xml;base64,AAAA" }).assinatura, "");
  assert.equal(empresaPodeAssinar(lerPadrao({ assinatura, nome: "Ana", email: "a@x.com" })), true);
  assert.equal(empresaPodeAssinar(lerPadrao({ nome: "Ana", email: "a@x.com" })), false);

  const geral = await montarPdfComAssinaturas(await pdfDeTeste(), "Contrato", [pessoa(1), pessoa(2)], {}, assinatura);
  assert.deepEqual(geral.campos.map((c) => c.length), [0, 2]);

  const d = lerDadosContrato({ contratante: { razaoSocial: "Loja Exemplo" } }, true);
  const contrato = await gerarContratoSpy(d.dados, [pessoa(1), pessoa(2)], assinatura);
  assert.deepEqual([contrato.campos[0].length, contrato.campos[1].length], [0, 1]);

  const lista = [{ email: "a@x.com", status: "SIGNED", preAssinado: true }, { email: "a@x.com", status: "NOT_SIGNED" }];
  const depois = atualizarSignatarios(lista, { recipients: [{ email: "a@x.com", signingStatus: "NOT_SIGNED" }] });
  assert.equal(depois[0].status, "SIGNED", "a empresa continua assinada mesmo com o e-mail repetido");
});

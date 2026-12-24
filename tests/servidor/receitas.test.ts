import { test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { PDFDocument } from "pdf-lib";
import express from "express";
import { conferirAssinado, gerarPdf, registrarReceitas } from "../../server/receitas.ts";
import { bancoDeMentira } from "./_bancoPortal.ts";

const dados = { clinica: "Clínica Teste", paciente: "Paciente Fictício 😀", texto: `Dipirona 500 mg\n${"palavra ".repeat(900)}${"x".repeat(300)}`, profissional: "Dra. Exemplo", registro: "CRM-TO 0000", data: "24/12/2026", codigo: "abc" };

/** Assina de verdade (CMS destacado, como no PDF) com um certificado de teste, num acréscimo ao fim do arquivo. */
function assinar(original: Buffer, organizacao: string) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "receita-"));
  const arq = (n: string) => path.join(dir, n);
  try {
    execFileSync("openssl", ["req", "-x509", "-newkey", "rsa:2048", "-nodes", "-days", "1", "-subj", `/O=${organizacao}/CN=Teste`, "-keyout", arq("k"), "-out", arq("c")], { stdio: "ignore" });
    const buraco = 8000;
    const cabeca = "\n10 0 obj\n<< /Type /Sig /SubFilter /ETSI.CAdES.detached /ByteRange [0 AAAAAAAAAA BBBBBBBBBB CCCCCCCCCC] /Contents ";
    const fim = " >>\nendobj\n%%EOF\n";
    const b = original.length + cabeca.length, c = b + buraco + 2, d = fim.length;
    const n = (v: number) => String(v).padEnd(10, " ");
    const antes = Buffer.concat([original, Buffer.from(cabeca.replace("AAAAAAAAAA", n(b)).replace("BBBBBBBBBB", n(c)).replace("CCCCCCCCCC", n(d)), "latin1")]);
    fs.writeFileSync(arq("dados"), Buffer.concat([antes, Buffer.from(fim)]));
    execFileSync("openssl", ["cms", "-sign", "-binary", "-md", "sha256", "-in", arq("dados"), "-signer", arq("c"), "-inkey", arq("k"), "-outform", "DER", "-out", arq("s")], { stdio: "ignore" });
    const hex = fs.readFileSync(arq("s")).toString("hex").padEnd(buraco, "0");
    return Buffer.concat([antes, Buffer.from(`<${hex}>`), Buffer.from(fim)]);
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
}

test("gera o PDF mesmo com texto longo, palavra gigante e emoji", async () => {
  const pdf = await gerarPdf(dados);
  assert.ok((await PDFDocument.load(pdf)).getPageCount() >= 2);
});

test("aceita só a receita gerada aqui, assinada por inteiro com certificado ICP-Brasil", async () => {
  const original = await gerarPdf(dados);
  const assinada = assinar(original, "ICP-Brasil");
  assert.equal(conferirAssinado(assinada, original), null);
  assert.match(conferirAssinado(original, original)!, /não é a receita/);
  assert.match(conferirAssinado(assinada, await gerarPdf({ ...dados, texto: "outra" }))!, /não é a receita/);
  assert.match(conferirAssinado(Buffer.concat([original, Buffer.from("\n%%EOF")]), original)!, /não tem assinatura/);
  assert.match(conferirAssinado(Buffer.concat([assinada, Buffer.from("remendo")]), original)!, /não cobre/);
  const mexida = Buffer.from(assinada);
  mexida[original.length + 1] = mexida[original.length + 1] === 49 ? 50 : 49;
  assert.match(conferirAssinado(mexida, original)!, /não confere/);
  assert.match(conferirAssinado(assinar(original, "Gov-Br"), original)!, /ICP-Brasil/);
});

test("do começo ao fim: gera, recebe assinada, manda o link; cancelar derruba o link", async () => {
  const T = "11111111-1111-4111-8111-111111111111";
  const db: any = bancoDeMentira({
    pacientes: [{ id: "p1", tenant_id: T, nome: "Paciente Fictício", cpf: "", telefone: "(63) 99999-8888" }],
    tenants: [{ id: T, name: "Clínica" }], paciente_receitas: [], users: [{ id: "u1", tenant_id: T, active: true }],
    whatsapp_instances: [{ id: "w", tenant_id: T, status: "CONNECTED", colaborador_id: null, finalidade: "vendas" }],
  });
  const arquivos = new Map<string, Buffer>();
  db.storage = { from: () => ({
    upload: async (c: string, b: Buffer) => { arquivos.set(c, b); return { error: null }; },
    download: async (c: string) => ({ data: new Blob([new Uint8Array(arquivos.get(c)!)]), error: null }),
  }) };
  const app = express(); app.use(express.json());
  const enviados: string[][] = [];
  registrarReceitas(app, { requireUser: (req: any, _r, next) => { req.supabase = db; req.user = { id: "u1" }; next(); }, supabaseService: db, publicAppUrl: "https://x", enviar: async (...a) => { enviados.push(a); } });
  const srv = app.listen(0);
  const base = `http://127.0.0.1:${(srv.address() as any).port}/api`;
  const post = (u: string, corpo: any = {}, tipo = "application/json") => fetch(base + u, { method: "POST", headers: { "Content-Type": tipo }, body: tipo === "application/json" ? JSON.stringify(corpo) : corpo });
  try {
    assert.equal((await post("/clinica/receitas", { pacienteId: "p1", texto: "x", profissional: "Dra" })).status, 400);
    const { id } = await (await post("/clinica/receitas", { pacienteId: "p1", texto: "Dipirona", profissional: "Dra. Exemplo", registro: "CRM 1" })).json();
    const token = db.tabelas.paciente_receitas[0].token;
    assert.equal((await fetch(`${base}/public-receita/${token}`)).status, 404); // sem assinatura não há link
    assert.equal((await post(`/clinica/receitas/${id}/enviar`)).status, 409);
    const original = Buffer.from(await (await fetch(`${base}/clinica/receitas/${id}/pdf`)).arrayBuffer());
    assert.equal((await post(`/clinica/receitas/${id}/assinada`, new Uint8Array(original), "application/pdf")).status, 400);
    const assinada = assinar(original, "ICP-Brasil");
    assert.equal((await post(`/clinica/receitas/${id}/assinada`, new Uint8Array(assinada), "application/pdf")).status, 200);
    assert.equal((await post(`/clinica/receitas/${id}/enviar`)).status, 200);
    assert.equal(enviados[0][1], "5563999998888"); assert.ok(enviados[0][2].includes(token));
    assert.ok(Buffer.from(await (await fetch(`${base}/public-receita/${token}`)).arrayBuffer()).equals(assinada));
    assert.equal((await post(`/clinica/receitas/${id}/cancelar`)).status, 200);
    assert.equal((await fetch(`${base}/public-receita/${token}`)).status, 404);
  } finally { srv.close(); }
});

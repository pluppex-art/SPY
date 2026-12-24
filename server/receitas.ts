/**
 * Receituário com assinatura digital.
 *  1. O SPY gera o PDF da receita e guarda o original em depósito privado.
 *  2. O profissional baixa, assina com o certificado ICP-Brasil dele (no aplicativo do próprio certificado) e devolve.
 *  3. O SPY só aceita o arquivo que começa igual ao original e traz uma assinatura que cobre o documento inteiro.
 *  4. O paciente recebe um link para baixar o PDF assinado.
 * A conferência daqui NÃO valida a cadeia do certificado: a prova oficial é o validar.iti.gov.br (a tela avisa).
 * O SPY não guarda certificado nem senha. Receita de controle especial (notificação) não é coberta.
 */
import { createHash, randomBytes, randomUUID } from "node:crypto";
import express, { type Express, type RequestHandler } from "express";
import rateLimit from "express-rate-limit";
import type { SupabaseClient } from "@supabase/supabase-js";
import { PDFDocument, StandardFonts, rgb } from "pdf-lib";
import { sessaoDaEmpresa } from "./confirmacaoConsulta.js";

export const BUCKET_RECEITAS = "receitas";
export const MAX_PDF = 4 * 1024 * 1024; // a Vercel corta pedidos acima de 4,5 MB
const DIAS_DO_LINK = 90;
const TOKEN = /^[A-Za-z0-9_-]{43}$/;
const COLUNAS = "id, tenant_id, paciente_id, texto, profissional, registro, caminho, caminho_assinado, token, criado_em, assinada_em, enviada_em, cancelada_em";

/** As fontes padrão do PDF só conhecem o alfabeto latino: o que não couber vira "?" em vez de derrubar a geração. */
const latino = (s: string) => s.normalize("NFC").replace(/\r/g, "").replace(/\t/g, " ").replace(/[^\n\x20-\x7e\xa0-\xff–—‘’“”•…]/g, "?");

export async function gerarPdf(d: { clinica: string; paciente: string; cpf?: string; texto: string; profissional: string; registro: string; data: string; codigo: string }) {
  const doc = await PDFDocument.create();
  const [normal, negrito] = [await doc.embedFont(StandardFonts.Helvetica), await doc.embedFont(StandardFonts.HelveticaBold)];
  const M = 56, LARGURA = 595 - 2 * M;
  let pagina = doc.addPage([595, 842]), y = 842 - M;
  const linha = (t: string, tam = 11, fonte = normal, cor = rgb(0.1, 0.1, 0.12)) => {
    if (y < 150) { pagina = doc.addPage([595, 842]); y = 842 - M; }
    pagina.drawText(t, { x: M, y, size: tam, font: fonte, color: cor });
    y -= tam * 1.5;
  };
  const paragrafo = (t: string, tam = 11, fonte = normal) => {
    for (const bruto of latino(t).split("\n")) {
      let atual = "";
      for (let palavra of bruto.split(" ")) {
        // Palavra maior que a linha é cortada.
        while (fonte.widthOfTextAtSize(palavra, tam) > LARGURA) {
          let n = palavra.length;
          while (fonte.widthOfTextAtSize(palavra.slice(0, n), tam) > LARGURA) n--;
          if (atual) { linha(atual, tam, fonte); atual = ""; }
          linha(palavra.slice(0, n), tam, fonte);
          palavra = palavra.slice(n);
        }
        const junto = atual ? `${atual} ${palavra}` : palavra;
        if (fonte.widthOfTextAtSize(junto, tam) > LARGURA) { linha(atual, tam, fonte); atual = palavra; } else atual = junto;
      }
      linha(atual, tam, fonte);
    }
  };
  paragrafo(d.clinica, 16, negrito);
  y -= 6;
  paragrafo("Receituário", 13, negrito);
  y -= 8;
  paragrafo(`Paciente: ${d.paciente}${d.cpf ? `   CPF: ${d.cpf}` : ""}`);
  paragrafo(`Data: ${d.data}`);
  y -= 14;
  paragrafo(d.texto, 12);
  y -= 30;
  paragrafo(d.profissional, 11, negrito);
  paragrafo(d.registro);
  pagina.drawText(latino(`Documento ${d.codigo}. Válido somente com assinatura digital ICP-Brasil. Confira em validar.iti.gov.br`), { x: M, y: 40, size: 8, font: normal, color: rgb(0.4, 0.4, 0.45) });
  return Buffer.from(await doc.save());
}

/** Devolve null se o arquivo é a receita original assinada; senão, o motivo da recusa. */
export function conferirAssinado(assinado: Buffer, original: Buffer): string | null {
  if (assinado.length <= original.length || !assinado.subarray(0, original.length).equals(original))
    return "Este arquivo não é a receita gerada aqui. Baixe de novo, assine e envie sem imprimir nem salvar por cima.";
  const texto = assinado.toString("latin1");
  const ultimo = [...texto.matchAll(/\/ByteRange\s*\[\s*(\d+)\s+(\d+)\s+(\d+)\s+(\d+)\s*\]/g)].at(-1);
  if (!ultimo || !/\/SubFilter\s*\/(adbe\.pkcs7\.detached|ETSI\.CAdES\.detached)/.test(texto)) return "O arquivo não tem assinatura digital.";
  const [a, b, c, d] = ultimo.slice(1).map(Number);
  if (a !== 0 || b <= 0 || c <= b || c + d !== assinado.length) return "A assinatura não cobre o documento inteiro. Assine de novo.";
  const contem = /^<([0-9a-fA-F]+)>$/.exec(texto.slice(b, c).trim());
  if (!contem) return "Assinatura em formato não reconhecido.";
  const cms = Buffer.from(contem[1], "hex");
  const parte = [assinado.subarray(0, b), assinado.subarray(c)];
  const confere = ["sha256", "sha384", "sha512"].some((alg) => { const h = createHash(alg); parte.forEach((p) => h.update(p)); return cms.includes(h.digest()); });
  if (!confere) return "A assinatura não confere com o conteúdo do arquivo.";
  return cms.includes("ICP-Brasil") ? null : "A assinatura não é de um certificado ICP-Brasil (a do gov.br, por exemplo, não serve para receita).";
}

interface Deps {
  requireUser: RequestHandler;
  supabaseService: SupabaseClient | null;
  publicAppUrl: string;
  enviar: (session: string, telefone: string, texto: string) => Promise<unknown>;
}

export function registrarReceitas(app: Express, { requireUser, supabaseService: db, publicAppUrl, enviar }: Deps) {
  const limite = (n: number) => rateLimit({ windowMs: 60_000, limit: n, standardHeaders: true, legacyHeaders: false });
  const equipe = [requireUser, limite(60), ((_q, res, next) => (db ? next() : res.status(503).json({ error: "Servidor indisponível." }))) as RequestHandler];
  const linkDe = (r: any) => `${publicAppUrl}/api/public-receita/${r.token}`;
  const vencida = (r: any) => !r.assinada_em || Date.parse(r.assinada_em) + DIAS_DO_LINK * 86_400_000 < Date.now();
  const publico = (r: any) => ({
    id: r.id, texto: r.texto, profissional: r.profissional, registro: r.registro, criadaEm: r.criado_em, assinadaEm: r.assinada_em, enviadaEm: r.enviada_em,
    canceladaEm: r.cancelada_em, link: !r.cancelada_em && !vencida(r) ? linkDe(r) : null,
  });
  /** Com o login de quem pede: a RLS só devolve o que é da empresa dele. */
  const minha = async (req: any) => (await req.supabase.from("paciente_receitas").select(COLUNAS).eq("id", req.params.id).maybeSingle()).data as any;
  const baixar = async (caminho: string) => {
    const { data, error } = await db!.storage.from(BUCKET_RECEITAS).download(caminho);
    if (error || !data) throw new Error(error?.message || "arquivo não encontrado");
    return Buffer.from(await data.arrayBuffer());
  };
  const guardar = async (caminho: string, pdf: Buffer) => {
    const { error } = await db!.storage.from(BUCKET_RECEITAS).upload(caminho, pdf, { contentType: "application/pdf" });
    if (error) throw new Error(error.message);
  };
  const mandarPdf = (res: any, pdf: Buffer, nome: string) => {
    res.setHeader("Content-Type", "application/pdf");
    res.setHeader("Content-Disposition", `attachment; filename="${nome}"`);
    res.setHeader("Cache-Control", "no-store");
    res.send(pdf);
  };
  const falhou = (res: any, onde: string, e: any) => { console.error(`[receitas] ${onde}:`, e?.message); res.status(500).json({ error: "Não foi possível concluir. Tente de novo." }); };

  app.get("/api/clinica/receitas", ...equipe, async (req: any, res) => {
    res.setHeader("Cache-Control", "no-store");
    const { data, error } = await req.supabase.from("paciente_receitas").select(COLUNAS).eq("paciente_id", String(req.query.pacienteId || "")).order("criado_em", { ascending: false }).limit(100);
    if (error) return falhou(res, "lista", error);
    res.json({ receitas: (data || []).map(publico) });
  });

  app.post("/api/clinica/receitas", ...equipe, async (req: any, res) => {
    try {
      const campo = (v: unknown, max: number) => String(v ?? "").trim().slice(0, max);
      const texto = campo(req.body?.texto, 4000), profissional = campo(req.body?.profissional, 120), registro = campo(req.body?.registro, 60);
      if (!texto || !profissional || !registro) return res.status(400).json({ error: "Preencha a receita, o nome e o registro (CRM, CRO) do profissional." });
      const { data: p } = await req.supabase.from("pacientes").select("id, tenant_id, nome, cpf").eq("id", String(req.body?.pacienteId || "")).maybeSingle();
      if (!p) return res.status(404).json({ error: "Paciente não encontrado." });
      const id = randomUUID();
      const { data: t } = await db!.from("tenants").select("name").eq("id", p.tenant_id).maybeSingle();
      const caminho = `${p.tenant_id}/${id}.pdf`;
      await guardar(caminho, await gerarPdf({
        clinica: (t as any)?.name || "", paciente: p.nome, cpf: p.cpf || "", texto, profissional, registro, codigo: id.slice(0, 8),
        data: new Date().toLocaleDateString("pt-BR", { timeZone: "America/Sao_Paulo" }),
      }));
      const { error } = await db!.from("paciente_receitas").insert({ id, tenant_id: p.tenant_id, paciente_id: p.id, texto, profissional, registro, caminho, token: randomBytes(32).toString("base64url"), criado_por: req.user.id });
      if (error) throw new Error(error.message);
      res.status(201).json({ id });
    } catch (e) { falhou(res, "criar", e); }
  });

  app.get("/api/clinica/receitas/:id/pdf", ...equipe, async (req: any, res) => {
    try {
      const r = await minha(req);
      if (!r) return res.status(404).json({ error: "Receita não encontrada." });
      mandarPdf(res, await baixar(r.caminho), `receita-${r.id.slice(0, 8)}.pdf`);
    } catch (e) { falhou(res, "baixar", e); }
  });

  app.post("/api/clinica/receitas/:id/assinada", ...equipe, express.raw({ type: "application/pdf", limit: MAX_PDF }), async (req: any, res) => {
    try {
      const r = await minha(req);
      if (!r) return res.status(404).json({ error: "Receita não encontrada." });
      if (r.cancelada_em || r.assinada_em) return res.status(409).json({ error: "Esta receita já foi assinada ou cancelada." });
      if (!Buffer.isBuffer(req.body)) return res.status(400).json({ error: "Envie o PDF assinado." });
      const problema = conferirAssinado(req.body, await baixar(r.caminho));
      if (problema) return res.status(400).json({ error: problema });
      const caminho = `${r.tenant_id}/${r.id}-assinada.pdf`;
      await guardar(caminho, req.body);
      const { error } = await db!.from("paciente_receitas").update({ caminho_assinado: caminho, assinada_em: new Date().toISOString() }).eq("id", r.id).eq("tenant_id", r.tenant_id);
      if (error) throw new Error(error.message);
      res.json({ ok: true });
    } catch (e) { falhou(res, "assinada", e); }
  });

  app.post("/api/clinica/receitas/:id/enviar", ...equipe, async (req: any, res) => {
    try {
      const r = await minha(req);
      if (!r) return res.status(404).json({ error: "Receita não encontrada." });
      if (r.cancelada_em || vencida(r)) return res.status(409).json({ error: "Só dá para enviar uma receita assinada e dentro do prazo do link." });
      const { data: p } = await req.supabase.from("pacientes").select("nome, telefone").eq("id", r.paciente_id).maybeSingle();
      const digitos = String(p?.telefone || "").replace(/\D/g, "").replace(/^0+/, "");
      if (digitos.length < 10) return res.status(400).json({ error: "O paciente não tem WhatsApp no cadastro." });
      const sessao = await sessaoDaEmpresa(db!, r.tenant_id);
      if (!sessao) return res.status(409).json({ error: "Nenhum WhatsApp conectado. Copie o link e envie você." });
      await enviar(sessao, digitos.length <= 11 ? `55${digitos}` : digitos, `Olá, ${String(p.nome).split(" ")[0]}! Sua receita assinada por ${r.profissional}:\n${linkDe(r)}`);
      await db!.from("paciente_receitas").update({ enviada_em: new Date().toISOString() }).eq("id", r.id).eq("tenant_id", r.tenant_id);
      res.json({ ok: true });
    } catch (e) { falhou(res, "enviar", e); }
  });

  // Cancelar derruba o link; o arquivo fica guardado (é registro clínico).
  app.post("/api/clinica/receitas/:id/cancelar", ...equipe, async (req: any, res) => {
    const r = await minha(req);
    if (!r) return res.status(404).json({ error: "Receita não encontrada." });
    const { error } = await db!.from("paciente_receitas").update({ cancelada_em: new Date().toISOString() }).eq("id", r.id).eq("tenant_id", r.tenant_id);
    if (error) return falhou(res, "cancelar", error);
    res.json({ ok: true });
  });

  app.get("/api/public-receita/:token", limite(30), async (req, res) => {
    const nao = () => res.status(404).json({ error: "Receita não encontrada ou link vencido." });
    try {
      if (!db || !TOKEN.test(req.params.token)) return nao();
      const { data: r } = await db.from("paciente_receitas").select(COLUNAS).eq("token", req.params.token).maybeSingle();
      if (!r || (r as any).cancelada_em || vencida(r)) return nao();
      mandarPdf(res, await baixar((r as any).caminho_assinado), "receita-assinada.pdf");
    } catch (e) { falhou(res, "público", e); }
  });
}

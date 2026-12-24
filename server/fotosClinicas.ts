/**
 * Fotos clínicas do paciente.
 *  - O arquivo vai do navegador direto para o depósito privado, por um endereço de envio assinado (o original, sem
 *    recompressão e sem passar pelo limite de 4,5 MB da função).
 *  - Para ver ou baixar, o servidor gera endereços temporários. Nada é público.
 *  - Apagar tira da tela, mas o arquivo fica guardado (é registro clínico).
 */
import { randomUUID } from "node:crypto";
import type { Express, RequestHandler } from "express";
import rateLimit from "express-rate-limit";
import type { SupabaseClient } from "@supabase/supabase-js";

export const BUCKET_FOTOS = "fotos-clinicas";
export const TAMANHO_MAXIMO = 25 * 1024 * 1024;
export const TIPOS_DE_FOTO: Record<string, string> = { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp", "image/heic": "heic", "image/heif": "heif" };
const MOMENTOS = ["antes", "durante", "depois", "outro"];
const VALIDADE_VER = 300;
const COLUNAS = "id, tenant_id, paciente_id, caminho, nome, mime, tamanho, momento, data_foto, observacao, criado_em";

export function conferirArquivo(mime: unknown, tamanho: unknown): string | null {
  if (typeof mime !== "string" || !Object.prototype.hasOwnProperty.call(TIPOS_DE_FOTO, mime)) return "Envie uma foto em JPG, PNG, WEBP ou HEIC.";
  const n = Number(tamanho);
  if (!Number.isFinite(n) || n <= 0) return "Arquivo vazio.";
  return n > TAMANHO_MAXIMO ? "A foto passa de 25 MB." : null;
}

interface Deps { requireUser: RequestHandler; supabaseService: SupabaseClient | null }

export function registrarFotosClinicas(app: Express, { requireUser, supabaseService: db }: Deps) {
  const limite = rateLimit({ windowMs: 60_000, limit: 240, standardHeaders: true, legacyHeaders: false });
  const publico = (f: any, url: string | null) => ({ id: f.id, nome: f.nome, mime: f.mime, tamanho: f.tamanho, momento: f.momento, data: f.data_foto, observacao: f.observacao, url });
  /** Lida com o login de quem pede: a RLS só devolve o que é da empresa dele. */
  const minhaFoto = async (req: any) => (await req.supabase.from("paciente_fotos").select(COLUNAS).eq("id", req.params.id).is("excluida_em", null).maybeSingle()).data;

  app.get("/api/clinica/fotos", requireUser, limite, async (req: any, res) => {
    if (!db) return res.status(503).json({ error: "Servidor indisponível." });
    res.setHeader("Cache-Control", "no-store");
    const { data, error } = await req.supabase.from("paciente_fotos").select(COLUNAS).eq("paciente_id", String(req.query.pacienteId || ""))
      .eq("pronta", true).is("excluida_em", null).order("data_foto", { ascending: false }).limit(200);
    if (error) { console.error("[fotos] lista:", error.message); return res.status(500).json({ error: "Não foi possível carregar as fotos." }); }
    const fotos = data || [];
    const { data: assinadas } = fotos.length ? await db.storage.from(BUCKET_FOTOS).createSignedUrls(fotos.map((f: any) => f.caminho), VALIDADE_VER) : { data: [] as any[] };
    res.json({ fotos: fotos.map((f: any) => publico(f, assinadas?.find((a: any) => a.path === f.caminho)?.signedUrl ?? null)) });
  });

  app.post("/api/clinica/fotos", requireUser, limite, async (req: any, res) => {
    if (!db) return res.status(503).json({ error: "Servidor indisponível." });
    const { pacienteId, nome, mime, tamanho, momento, dataFoto, observacao, consentimento } = req.body || {};
    if (consentimento !== true) return res.status(400).json({ error: "Confirme que o paciente autorizou as fotos." });
    const problema = conferirArquivo(mime, tamanho);
    if (problema) return res.status(400).json({ error: problema });
    const { data: paciente } = await req.supabase.from("pacientes").select("id, tenant_id").eq("id", String(pacienteId || "")).maybeSingle();
    if (!paciente) return res.status(404).json({ error: "Paciente não encontrado." });
    const id = randomUUID();
    // Nome do arquivo no depósito não leva nada do paciente além dos códigos internos.
    const caminho = `${paciente.tenant_id}/${String(paciente.id).replace(/[^A-Za-z0-9_-]/g, "_")}/${id}.${TIPOS_DE_FOTO[mime]}`;
    const { data: envio, error: semEnvio } = await db.storage.from(BUCKET_FOTOS).createSignedUploadUrl(caminho);
    if (semEnvio || !envio) { console.error("[fotos] endereço de envio:", semEnvio?.message); return res.status(500).json({ error: "Não foi possível preparar o envio." }); }
    const data = String(dataFoto || "");
    const { error } = await db.from("paciente_fotos").insert({
      id, tenant_id: paciente.tenant_id, paciente_id: paciente.id, caminho, mime, tamanho: Number(tamanho),
      nome: String(nome || "").trim().slice(0, 120), momento: MOMENTOS.includes(momento) ? momento : "outro",
      ...(/^\d{4}-\d{2}-\d{2}$/.test(data) && !Number.isNaN(Date.parse(data)) ? { data_foto: data } : {}),
      observacao: String(observacao || "").trim().slice(0, 300), consentimento_em: new Date().toISOString(), criado_por: req.user.id,
    });
    if (error) { console.error("[fotos] registrar:", error.message); return res.status(500).json({ error: "Não foi possível registrar a foto." }); }
    res.status(201).json({ id, caminho, token: envio.token });
  });

  // Depois do envio: só aparece na tela o que de fato chegou ao depósito.
  app.post("/api/clinica/fotos/:id/confirmar", requireUser, limite, async (req: any, res) => {
    if (!db) return res.status(503).json({ error: "Servidor indisponível." });
    const f: any = await minhaFoto(req);
    if (!f) return res.status(404).json({ error: "Foto não encontrada." });
    const corte = f.caminho.lastIndexOf("/");
    const { data: achados } = await db.storage.from(BUCKET_FOTOS).list(f.caminho.slice(0, corte), { search: f.caminho.slice(corte + 1), limit: 1 });
    const tamanho = Number((achados?.[0] as any)?.metadata?.size || 0);
    if (!tamanho) return res.status(409).json({ error: "O arquivo não chegou. Envie de novo." });
    const { error } = await db.from("paciente_fotos").update({ pronta: true, tamanho }).eq("id", f.id).eq("tenant_id", f.tenant_id);
    if (error) return res.status(500).json({ error: "Não foi possível concluir o envio." });
    res.json({ ok: true });
  });

  app.get("/api/clinica/fotos/:id/baixar", requireUser, limite, async (req: any, res) => {
    if (!db) return res.status(503).json({ error: "Servidor indisponível." });
    const f: any = await minhaFoto(req);
    if (!f) return res.status(404).json({ error: "Foto não encontrada." });
    const { data, error } = await db.storage.from(BUCKET_FOTOS).createSignedUrl(f.caminho, 60, { download: f.nome || true });
    if (error || !data) return res.status(500).json({ error: "Não foi possível baixar." });
    res.json({ url: data.signedUrl });
  });

  app.delete("/api/clinica/fotos/:id", requireUser, limite, async (req: any, res) => {
    if (!db) return res.status(503).json({ error: "Servidor indisponível." });
    const f: any = await minhaFoto(req);
    if (!f) return res.status(404).json({ error: "Foto não encontrada." });
    const { error } = await db.from("paciente_fotos").update({ excluida_em: new Date().toISOString(), excluida_por: req.user.id }).eq("id", f.id).eq("tenant_id", f.tenant_id);
    if (error) return res.status(500).json({ error: "Não foi possível apagar." });
    res.json({ ok: true });
  });
}

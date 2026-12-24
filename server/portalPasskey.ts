/**
 * Face ID no portal do paciente (passkey / WebAuthn). É um atalho: o primeiro acesso continua sendo pelo código.
 *  - Ativar exige estar dentro do portal; entrar depois não pede telefone nem código.
 *  - O aparelho sempre confere a pessoa (Face ID, digital ou senha do aparelho). Aqui só fica a chave pública.
 *  - Cada desafio vale 5 min e uma única vez.
 *  - Só funciona nos endereços do SPY; a chave criada num endereço não abre em outro.
 */
import type { Express, Request, Response } from "express";
import type { SupabaseClient } from "@supabase/supabase-js";
import { generateAuthenticationOptions, generateRegistrationOptions, verifyAuthenticationResponse, verifyRegistrationResponse } from "@simplewebauthn/server";
import { createHmac } from "node:crypto";

const MAX_APARELHOS = 5;
const DESAFIO_MS = 5 * 60_000;

interface Deps {
  db: SupabaseClient | null;
  publicAppUrl: string;
  segredo: string;
  limite: (n: number) => any;
  /** Portal ligado e empresa válida; já responde o erro. */
  abrir: (req: Request, res: Response) => Promise<string | null>;
  /** Sessão válida; já responde o erro. */
  entrou: (req: Request, res: Response) => Promise<{ tenantId: string; telefone: string; pacientes: any[] } | null>;
  pacientesDoTelefone: (tenantId: string, chave: string) => Promise<any[]>;
  nomeDaClinica: (tenantId: string) => Promise<{ name?: string } | null>;
  novaSessao: (tenantId: string, chave: string) => Promise<string | null>;
}

export function registrarPasskeys(app: Express, deps: Deps) {
  const { db, publicAppUrl, segredo, limite, abrir, entrou } = deps;

  /** Endereço de onde o navegador está falando, se for um dos nossos. */
  const site = (req: Request) => {
    try {
      const origem = new URL(String(req.headers.origin || ""));
      const permitidos = [new URL(publicAppUrl).hostname, "teste.spycrm.com.br", "localhost"];
      return permitidos.includes(origem.hostname) ? { origem: origem.origin, dominio: origem.hostname } : null;
    } catch { return null; }
  };
  const semSite = (res: Response) => res.status(400).json({ error: "Face ID não funciona neste endereço." });
  const falhou = (res: Response, onde: string, e: any) => {
    console.error(`[portal] face id ${onde}:`, e?.message);
    return res.status(500).json({ error: "Face ID indisponível agora. Entre com o código." });
  };

  const guardarDesafio = async (tenantId: string, desafio: string, telefone: string | null) => {
    await db!.from("paciente_passkey_desafios").delete().lt("expira_em", new Date().toISOString());
    const { data, error } = await db!.from("paciente_passkey_desafios")
      .insert({ tenant_id: tenantId, desafio, telefone, expira_em: new Date(Date.now() + DESAFIO_MS).toISOString() }).select("id").single();
    if (error) throw new Error(error.message);
    return (data as any).id as string;
  };
  /** Apaga e devolve numa só operação: o mesmo desafio não serve duas vezes. */
  const usarDesafio = async (tenantId: string, id: unknown, telefone: string | null) => {
    const { data } = await db!.from("paciente_passkey_desafios").delete().eq("id", String(id || "")).eq("tenant_id", tenantId).select("desafio, telefone, expira_em").maybeSingle();
    const d: any = data;
    return d && Date.parse(d.expira_em) > Date.now() && (d.telefone ?? null) === telefone ? (d.desafio as string) : null;
  };
  const doTelefone = async (tenantId: string, telefone: string) =>
    ((await db!.from("paciente_passkeys").select("credencial_id").eq("tenant_id", tenantId).eq("telefone", telefone).limit(MAX_APARELHOS)).data || []) as any[];

  app.post("/api/public-portal/:tenant/face/ativar", limite(10), async (req, res) => {
    const s = await entrou(req, res);
    if (!s) return;
    const onde = site(req);
    if (!onde) return semSite(res);
    try {
      const ja = await doTelefone(s.tenantId, s.telefone);
      const nomes = [...new Set(s.pacientes.map((p) => String(p.nome || "").trim().split(/\s+/)[0]))].join(" e ");
      const clinica = (await deps.nomeDaClinica(s.tenantId))?.name || "Portal do paciente";
      const opcoes = await generateRegistrationOptions({
        rpName: clinica,
        rpID: onde.dominio,
        // Mesmo identificador para o mesmo paciente: reativar no aparelho troca a chave em vez de acumular.
        userID: new Uint8Array(createHmac("sha256", segredo).update(`passkey|${s.tenantId}|${s.telefone}`).digest()),
        userName: `${nomes} · ${clinica}`,
        userDisplayName: nomes,
        attestationType: "none",
        excludeCredentials: ja.map((c) => ({ id: c.credencial_id })),
        authenticatorSelection: { residentKey: "required", userVerification: "required", authenticatorAttachment: "platform" },
      });
      res.json({ opcoes, desafioId: await guardarDesafio(s.tenantId, opcoes.challenge, s.telefone) });
    } catch (e) { falhou(res, "ativar", e); }
  });

  app.post("/api/public-portal/:tenant/face/ativar/concluir", limite(10), async (req, res) => {
    const s = await entrou(req, res);
    if (!s) return;
    const onde = site(req);
    if (!onde) return semSite(res);
    try {
      const desafio = await usarDesafio(s.tenantId, req.body?.desafioId, s.telefone);
      if (!desafio) return res.status(400).json({ error: "Demorou demais. Toque em ativar de novo." });
      const v = await verifyRegistrationResponse({
        response: req.body?.resposta, expectedChallenge: desafio, expectedOrigin: onde.origem, expectedRPID: onde.dominio, requireUserVerification: true,
      }).catch(() => null);
      if (!v?.verified || !v.registrationInfo) return res.status(400).json({ error: "Não foi possível ativar o Face ID." });
      if ((await doTelefone(s.tenantId, s.telefone)).length >= MAX_APARELHOS) return res.status(409).json({ error: "Já há muitos aparelhos. Remova o Face ID e ative de novo." });
      const c = v.registrationInfo.credential;
      const { error } = await db!.from("paciente_passkeys").insert({
        tenant_id: s.tenantId, telefone: s.telefone, paciente_ids: s.pacientes.map((p) => String(p.id)),
        credencial_id: c.id, chave_publica: Buffer.from(c.publicKey).toString("base64url"), contador: c.counter,
      });
      if (error) throw new Error(error.message);
      res.json({ ok: true, mensagem: "Face ID ativado neste aparelho." });
    } catch (e) { falhou(res, "concluir", e); }
  });

  app.post("/api/public-portal/:tenant/face/entrar", limite(20), async (req, res) => {
    const tenantId = await abrir(req, res);
    if (!tenantId) return;
    const onde = site(req);
    if (!onde) return semSite(res);
    try {
      // Sem lista de chaves: o aparelho oferece a dele, e a resposta não revela quem é paciente.
      const opcoes = await generateAuthenticationOptions({ rpID: onde.dominio, userVerification: "required" });
      res.json({ opcoes, desafioId: await guardarDesafio(tenantId, opcoes.challenge, null) });
    } catch (e) { falhou(res, "pedir", e); }
  });

  app.post("/api/public-portal/:tenant/face/entrar/concluir", limite(10), async (req, res) => {
    const tenantId = await abrir(req, res);
    if (!tenantId) return;
    const onde = site(req);
    if (!onde) return semSite(res);
    const errado = () => res.status(401).json({ error: "Face ID não reconhecido. Entre com o código." });
    try {
      const desafio = await usarDesafio(tenantId, req.body?.desafioId, null);
      if (!desafio) return errado();
      const { data } = await db!.from("paciente_passkeys").select("id, telefone, paciente_ids, credencial_id, chave_publica, contador")
        .eq("tenant_id", tenantId).eq("credencial_id", String(req.body?.resposta?.id || "")).maybeSingle();
      const k: any = data;
      if (!k) return errado();
      const v = await verifyAuthenticationResponse({
        response: req.body.resposta, expectedChallenge: desafio, expectedOrigin: onde.origem, expectedRPID: onde.dominio, requireUserVerification: true,
        credential: { id: k.credencial_id, publicKey: new Uint8Array(Buffer.from(k.chave_publica, "base64url")), counter: Number(k.contador) },
      }).catch(() => null);
      if (!v?.verified) return errado();
      // Se o número passou para outra pessoa no cadastro, o aparelho antigo não abre os dados dela.
      const hoje = await deps.pacientesDoTelefone(tenantId, k.telefone);
      if (!hoje.some((p) => k.paciente_ids.includes(String(p.id)))) return errado();
      await db!.from("paciente_passkeys").update({ contador: v.authenticationInfo.newCounter, usado_em: new Date().toISOString() }).eq("id", k.id);
      const sessao = await deps.novaSessao(tenantId, k.telefone);
      if (!sessao) throw new Error("sessão não gravada");
      res.json({ sessao });
    } catch (e) { falhou(res, "entrar", e); }
  });

  /** Aparelho perdido ou vendido: apaga as chaves de todos os aparelhos deste número. */
  app.post("/api/public-portal/:tenant/face/remover", limite(5), async (req, res) => {
    const s = await entrou(req, res);
    if (!s) return;
    const { error } = await db!.from("paciente_passkeys").delete().eq("tenant_id", s.tenantId).eq("telefone", s.telefone);
    if (error) return falhou(res, "remover", error);
    res.json({ ok: true, mensagem: "Face ID removido de todos os aparelhos." });
  });
}

/**
 * Voz no prontuário: o áudio ditado vai para o Whisper da VPS própria (pela porta de entrada no n8n, que é quem o
 * alcança) e volta como texto. Sem IA paga e sem serviço de terceiro.
 * O áudio é dado de saúde: não é gravado aqui, não vai para log e o fluxo do n8n não guarda execuções.
 * Não há senha fixa: o login da pessoa segue junto e o fluxo confere no Supabase se é um usuário do SPY.
 */
import express, { type Express, type RequestHandler } from "express";
import rateLimit from "express-rate-limit";

export const MAX_AUDIO = 4 * 1024 * 1024; // a Vercel corta pedidos acima de 4,5 MB

interface Deps {
  requireUser: RequestHandler;
  url: string;
  buscar?: typeof fetch;
}

export function registrarVozProntuario(app: Express, { requireUser, url, buscar = fetch }: Deps) {
  const ligada = !!url;
  const limite = (n: number) => rateLimit({ windowMs: 60_000, limit: n, standardHeaders: true, legacyHeaders: false });

  app.get("/api/clinica/voz", requireUser, limite(60), (_req, res) => { res.json({ ligada }); });

  app.post("/api/clinica/voz/transcrever", requireUser, limite(10), express.raw({ type: "audio/*", limit: MAX_AUDIO }), async (req, res) => {
    if (!ligada) return res.status(503).json({ error: "O ditado por voz ainda não foi ligado." });
    const audio = req.body as Buffer;
    if (!Buffer.isBuffer(audio) || audio.length < 100) return res.status(400).json({ error: "Não chegou áudio. Grave de novo." });
    const tipo = String(req.headers["content-type"] || "audio/webm").split(";")[0];
    try {
      const r = await buscar(url, { method: "POST", headers: { Authorization: String(req.headers.authorization || ""), "Content-Type": tipo }, body: new Uint8Array(audio), signal: AbortSignal.timeout(285_000) });
      if (!r.ok) throw new Error(`transcritor respondeu ${r.status}`);
      const texto = String(((await r.json()) as any)?.text || "").trim();
      if (!texto) return res.status(422).json({ error: "Não entendi nada no áudio. Grave de novo, mais perto do microfone." });
      res.json({ texto });
    } catch (e: any) {
      console.error("[voz] transcrever:", e?.message);
      res.status(502).json({ error: "O transcritor não respondeu. Tente de novo em instantes." });
    }
  });
}

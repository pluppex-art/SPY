// Chamada interna do Assessor Secreto (n8n) quando a conversa de um contato cita produto: abre ou reaproveita o negócio de recompra.
// Autenticada pelo mesmo segredo interno das automações (vault). Só age em empresas com a recompra ligada (ver recompraCliente.ts).
import crypto from "crypto";
import type { Express } from "express";
import { aplicarRecompra } from "./recompraCliente.js";
import type { Mensagem } from "./classificadorEtapa.js";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function registerRecompraRoutes(app: Express, { supabaseService }: { supabaseService: any }) {
  app.post("/api/assessor/recompra", async (req: any, res: any) => {
    if (!supabaseService) return res.status(503).json({ error: "Serviço indisponível." });
    const token = String(req.headers.authorization || "").replace(/^Bearer\s+/i, "");
    const { data: expectedRaw } = await supabaseService.rpc("get_automation_internal_secret" as any);
    const a = Buffer.from(token), b = Buffer.from(String(expectedRaw || ""));
    if (!b.length || a.length !== b.length || !crypto.timingSafeEqual(a, b)) return res.status(401).json({ error: "Não autorizado." });

    const { tenantId, telefone, email, mensagens } = req.body || {};
    if (!UUID.test(String(tenantId))) return res.status(400).json({ error: "Dados inválidos." });
    const msgs: Mensagem[] = (Array.isArray(mensagens) ? mensagens : []).slice(-40)
      .map((m: any) => ({ autor: (m?.autor === "vendedor" ? "vendedor" : "cliente") as Mensagem["autor"], texto: String(m?.texto ?? "").slice(0, 2000) }))
      .filter((m: any) => m.texto.trim());
    if (!msgs.length) return res.json({ ok: true, acao: "nada", motivo: "sem mensagens" });
    try {
      const r = await aplicarRecompra(supabaseService, String(tenantId), { telefone: String(telefone ?? ""), email: String(email ?? ""), mensagens: msgs });
      return res.json({ ok: r.acao !== "erro", ...r });
    } catch (err: any) {
      console.error("[recompra]", err?.message);
      return res.status(500).json({ error: "Falha ao tratar a recompra." });
    }
  });
}

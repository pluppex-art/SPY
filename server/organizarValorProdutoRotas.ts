// Chamada interna (n8n/IA ou rotina do SPY): organiza valor e produto de um lead. Mesmo segredo interno das automações (vault).
import crypto from "crypto";
import type { Express } from "express";
import { organizarLead } from "./organizarValorProduto.js";
import type { Mensagem } from "./classificadorEtapa.js";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function registerOrganizarValorProdutoRoutes(app: Express, { supabaseService }: { supabaseService: any }) {
  app.post("/api/assessor/organizar-valor-produto", async (req: any, res: any) => {
    if (!supabaseService) return res.status(503).json({ error: "Serviço indisponível." });
    const token = String(req.headers.authorization || "").replace(/^Bearer\s+/i, "");
    const { data: expectedRaw } = await supabaseService.rpc("get_automation_internal_secret" as any);
    const a = Buffer.from(token), b = Buffer.from(String(expectedRaw || ""));
    if (!b.length || a.length !== b.length || !crypto.timingSafeEqual(a, b)) return res.status(401).json({ error: "Não autorizado." });
    const { tenantId, leadId, valorDetectado, mensagens } = req.body || {};
    if (!UUID.test(String(tenantId)) || !UUID.test(String(leadId))) return res.status(400).json({ error: "Dados inválidos." });
    const msgs: Mensagem[] = (Array.isArray(mensagens) ? mensagens : []).slice(-40)
      .map((m: any) => ({ autor: (m?.autor === "vendedor" ? "vendedor" : "cliente") as Mensagem["autor"], texto: String(m?.texto ?? "").slice(0, 2000) }))
      .filter((m: any) => m.texto.trim());
    try {
      const r = await organizarLead(supabaseService, String(tenantId), String(leadId), { valorDetectado: Number(valorDetectado) || null, mensagens: msgs });
      return res.json({ ok: r.acao !== "erro", ...r });
    } catch (err: any) {
      console.error("[organizar-valor-produto]", err?.message);
      return res.status(500).json({ error: "Falha ao organizar valor e produto." });
    }
  });
}

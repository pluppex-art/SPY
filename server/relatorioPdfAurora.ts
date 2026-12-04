/**
 * GET /api/relatorios/pdf/:token — o link que a Aurora entrega.
 * O token é criado pela função `spy_relatorio_pdf_link` do banco (só a chave de serviço pode chamar) e vale 24 horas.
 * Empresa, áreas e período vêm sempre da linha gravada, nunca do endereço.
 */
import type { Express } from "express";
import { pdfDoRelatorio } from "../src/lib/relatorioPdf.js";
import { recortarRelatorio } from "../src/lib/recorteRelatorio.js";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function registerRelatorioPdfRoutes(app: Express, { supabaseService, hasSupabaseService }: { supabaseService: any; hasSupabaseService: boolean }) {
  app.get("/api/relatorios/pdf/:token", async (req, res) => {
    const vencido = () => res.status(410).type("text/plain; charset=utf-8").send("Este link não vale mais. Peça um novo relatório para a Aurora.");
    try {
      if (!hasSupabaseService) return res.status(503).json({ error: "Relatório indisponível no momento." });
      const token = String(req.params.token || "").replace(/\.pdf$/i, "");
      if (!UUID.test(token)) return vencido();
      const { data: link, error } = await supabaseService.from("relatorio_links").select("tenant_id,areas,inicio,fim,expira_em").eq("token", token).maybeSingle();
      if (error) throw new Error(error.message);
      if (!link || new Date(link.expira_em).getTime() < Date.now()) return vencido();
      const { data, error: erroDoRelatorio } = await supabaseService.rpc("spy_relatorio", {
        p_tenant: link.tenant_id, p_area: link.areas, p_inicio: link.inicio, p_fim: link.fim, p_filial: null,
      });
      if (erroDoRelatorio) throw new Error(erroDoRelatorio.message);
      const { data: empresa } = await supabaseService.from("tenants").select("primary_color").eq("id", link.tenant_id).maybeSingle();
      // "?tipo=" só reduz o que aparece; empresa, áreas e período continuam vindo da linha gravada.
      const recorte = recortarRelatorio(data, typeof req.query.tipo === "string" ? req.query.tipo.slice(0, 80) : "", typeof req.query.aba === "string" ? req.query.aba.slice(0, 60) : undefined);
      res.setHeader("Content-Type", "application/pdf");
      res.setHeader("Content-Disposition", `inline; filename="relatorio-spy-${link.fim}.pdf"`);
      res.setHeader("Cache-Control", "private, no-store");
      res.send(Buffer.from(pdfDoRelatorio(recorte.relatorio, empresa?.primary_color, recorte.titulo).output("arraybuffer")));
    } catch (err: any) {
      console.error("[relatorio pdf]", err?.message);
      res.status(500).json({ error: "Não foi possível gerar o PDF." });
    }
  });
}

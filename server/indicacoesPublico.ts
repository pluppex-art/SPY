/**
 * Link do parceiro (/indicacao/:codigo): a pessoa indicada deixa o contato, vira lead do vendedor que cuida do parceiro
 * e fica registrada em `indicacoes`. Rota aberta: só devolve nome da empresa e primeiro nome do parceiro.
 */
import { randomUUID } from "crypto";
import type { Express } from "express";
import { upsertLead } from "./leadUpsert.js";

const CODIGO = /^[a-z0-9_-]{2,60}$/;
const txt = (v: unknown, max: number) => String(v ?? "").trim().slice(0, max);

async function parceiroDoCodigo(db: any, code: string) {
  if (!CODIGO.test(code)) return null;
  const { data } = await db.from("afiliados").select("id, tenant_id, name, code, commission_type, commission_rate, vendedor_id, vendedor_nome")
    .eq("code", code).eq("status", "Ativo").is("arquivado_em", null).limit(2);
  return data?.length === 1 ? data[0] : null; // código repetido entre empresas não é aceito
}

export async function registrarIndicado(db: any, parceiro: any, b: any): Promise<{ ok: true } | { ok: false; erro: string }> {
  const nome = txt(b?.nome, 200), telefone = txt(b?.telefone, 30), email = txt(b?.email, 200), empresa = txt(b?.empresa, 200);
  if (!nome) return { ok: false, erro: "Informe o nome." };
  const digitos = telefone.replace(/\D/g, "");
  if (digitos.length < 10 || digitos.length > 13) return { ok: false, erro: "Informe o WhatsApp com DDD." };
  if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) return { ok: false, erro: "E-mail inválido." };

  const lead = await upsertLead(db, parceiro.tenant_id, {
    name: nome, phone: telefone, email, company: empresa, source: `Indicação: ${parceiro.name}`, papel: "entrada", publico: true,
    nota: `Indicado por ${parceiro.name} (link ${parceiro.code}).`,
  });
  if (lead.criado && parceiro.vendedor_nome) await db.from("leads").update({ seller: parceiro.vendedor_nome }).eq("id", lead.id);

  const { data: ja } = await db.from("indicacoes").select("id").eq("tenant_id", parceiro.tenant_id).eq("affiliate_id", parceiro.id).eq("lead_id", lead.id).limit(1);
  if (ja?.length) return { ok: true };
  const { error } = await db.from("indicacoes").insert({
    id: randomUUID(), tenant_id: parceiro.tenant_id, affiliate_id: parceiro.id, affiliate_code: parceiro.code,
    referrer_type: "afiliado", referrer_name: parceiro.name, referred_name: nome,
    referred_contact: [telefone, email].filter(Boolean).join(" · "),
    commission_value: parceiro.commission_type === "fixo" ? Number(parceiro.commission_rate) || 0 : 0,
    status: "Pendente", date_indicated: new Date().toLocaleDateString("en-CA", { timeZone: "America/Sao_Paulo" }),
    vendedor_id: parceiro.vendedor_id || null, vendedor_nome: parceiro.vendedor_nome || null, lead_id: lead.id,
    notes: [empresa && `Empresa: ${empresa}.`, !lead.criado && "Já era contato antes desta indicação."].filter(Boolean).join(" ") || null,
  });
  if (error) throw new Error(error.message);
  return { ok: true };
}

export function registrarRotasIndicacaoPublica(app: Express, { supabaseService: db, limiter }: { supabaseService: any; limiter: any }) {
  app.get("/api/public/indicacao/:code", limiter, async (req: any, res: any) => {
    try {
      if (!db) return res.status(503).json({ error: "Indisponível no momento." });
      const p = await parceiroDoCodigo(db, String(req.params.code || "").toLowerCase());
      if (!p) return res.status(404).json({ error: "Este link de indicação não está mais ativo." });
      const { data: t } = await db.from("tenants").select("name").eq("id", p.tenant_id).maybeSingle();
      res.json({ empresa: t?.name || "", indicador: String(p.name).split(" ")[0] });
    } catch (e: any) {
      console.error("[indicacao/ver]", e?.message);
      res.status(500).json({ error: "Não foi possível abrir agora. Tente novamente em instantes." });
    }
  });

  app.post("/api/public/indicacao/:code", limiter, async (req: any, res: any) => {
    try {
      if (!db) return res.status(503).json({ error: "Indisponível no momento." });
      if (req.body?.website) return res.json({ success: true }); // isca para robôs
      const p = await parceiroDoCodigo(db, String(req.params.code || "").toLowerCase());
      if (!p) return res.status(404).json({ error: "Este link de indicação não está mais ativo." });
      const r = await registrarIndicado(db, p, req.body);
      if (r.ok === false) return res.status(400).json({ error: r.erro });
      res.json({ success: true });
    } catch (e: any) {
      console.error("[indicacao/enviar]", e?.message);
      res.status(500).json({ error: "Não foi possível enviar agora. Tente novamente em instantes." });
    }
  });
}

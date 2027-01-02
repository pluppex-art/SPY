// POST /api/leads/:id/mover — move um lead para outra etapa do funil da própria empresa.
//
// Existe para a Aurora (app no celular) mover lead sem abrir o SPY. Escreve com o token de QUEM pediu, então a RLS
// (escopo "próprios dados") e os gatilhos do banco valem como se a pessoa tivesse arrastado o card no SPY:
//   * closed_at acompanha a etapa (leads_set_closed_at);
//   * "negócio ganho não sai de Ganho sem justificativa" (leads_trava_saida_ganho) barra com 403;
//   * automações de "entrou na etapa" (trg_automacao_lead_etapa) e webhooks disparam como sempre.
// Além disso registra a mudança no histórico do lead, o que o arrastar do SPY não faz.
// Não recalcula a nota do lead (no SPY isso é feito pelo navegador, depois de mover).

import type { Express, NextFunction, Request, Response } from "express";

export type FunilEtapas = { id: string; etapas: unknown };
export type EtapaResolvida = { funilId: string; indice: number; nome: string };

/** Nome da etapa, venha ela como texto ou como objeto {name|nome}. */
export function nomeDaEtapa(e: unknown): string {
  if (typeof e === "string") return e;
  const o = e as { name?: unknown; nome?: unknown } | null;
  const n = o?.name ?? o?.nome;
  return typeof n === "string" ? n : "";
}

/**
 * `stageId` = `<funilId>-<índice da etapa>`. Devolve a etapa se o funil existe na lista (a da empresa do lead) e o índice
 * aponta para uma etapa existente; senão null. Aceita funil com "-" no id (usa o último "-" como separador).
 */
export function resolverEtapa(funis: FunilEtapas[], stageId: unknown): EtapaResolvida | null {
  if (typeof stageId !== "string") return null;
  const corte = stageId.lastIndexOf("-");
  if (corte <= 0) return null;
  const funilId = stageId.slice(0, corte);
  const txt = stageId.slice(corte + 1);
  if (!/^\d+$/.test(txt)) return null;
  const indice = Number(txt);
  const funil = funis.find((f) => f.id === funilId);
  const etapas = Array.isArray(funil?.etapas) ? (funil!.etapas as unknown[]) : [];
  if (!funil || indice >= etapas.length) return null;
  return { funilId, indice, nome: nomeDaEtapa(etapas[indice]) || `Etapa ${indice + 1}` };
}

type Deps = { requireUser: (req: Request, res: Response, next: NextFunction) => unknown };

export function registrarRotaMoverEtapa(app: Express, { requireUser }: Deps) {
  app.post("/api/leads/:id/mover", requireUser, async (req: any, res: Response) => {
    const leadId = String(req.params.id ?? "");
    const stageId = req.body?.stageId;
    if (!leadId || leadId.length > 80) return res.status(400).json({ error: "Lead inválido." });
    if (typeof stageId !== "string" || stageId.length > 120) return res.status(422).json({ error: "Informe a etapa de destino." });

    const db = req.supabase;
    const { data: lead, error: eLead } = await db.from("leads").select('id,name,tenant_id,"stageId"').eq("id", leadId).maybeSingle();
    if (eLead) { console.error("[leads/mover] ler lead:", eLead.message); return res.status(500).json({ error: "Não foi possível ler o lead." }); }
    if (!lead) return res.status(404).json({ error: "Lead não encontrado." });

    const { data: funis, error: eFunis } = await db.from("crm_funis").select("id,etapas").eq("tenant_id", lead.tenant_id);
    if (eFunis) { console.error("[leads/mover] funis:", eFunis.message); return res.status(500).json({ error: "Não foi possível ler os funis." }); }
    const destino = resolverEtapa((funis ?? []) as FunilEtapas[], stageId);
    if (!destino) return res.status(422).json({ error: "Essa etapa não existe nos funis da empresa." });
    const origem = resolverEtapa((funis ?? []) as FunilEtapas[], lead.stageId);

    if (lead.stageId === stageId) return res.json({ ok: true, stageId, etapa: destino.nome, anterior: destino.nome, semMudanca: true });

    const { data: atualizado, error: eUp } = await db.from("leads").update({ stageId }).eq("id", leadId).eq("tenant_id", lead.tenant_id).select("id");
    if (eUp) {
      if (eUp.code === "42501") return res.status(403).json({ error: "Este negócio está em Ganho e só um administrador, com justificativa, pode tirá-lo de lá." });
      console.error("[leads/mover] gravar:", eUp.message);
      return res.status(500).json({ error: "Não foi possível mover o lead." });
    }
    if (!atualizado?.length) return res.status(403).json({ error: "Você não tem permissão para mover este lead." });

    // Histórico: falha aqui não desfaz a mudança de etapa (a etapa é o que importa), só fica no log.
    const { data: quem } = await db.from("users").select("name").eq("id", req.user.id).maybeSingle();
    const { error: eAtiv } = await db.from("lead_activities").insert({
      id: crypto.randomUUID(), tenant_id: lead.tenant_id, lead_id: leadId, type: "Etapa",
      title: `Moveu de ${origem?.nome ?? "outra etapa"} para ${destino.nome}`.slice(0, 255),
      description: null, date: new Date().toISOString(), seller: (quem?.name ?? "").slice(0, 255) || null,
    });
    if (eAtiv) console.warn("[leads/mover] histórico:", eAtiv.message);

    res.json({ ok: true, stageId, etapa: destino.nome, anterior: origem?.nome ?? null });
  });
}

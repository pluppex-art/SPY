// Cliente que quer outro produto: abre um negócio novo, ligado ao cliente, na etapa Diagnostico (e só quando a conversa cita
// um produto do catálogo). Regras combinadas em 23/12/2026:
//  * só com produto do catálogo (conversa de suporte, ou "quero comprar" sem produto, vira só nota);
//  * no máximo um negócio aberto por cliente: se já existe um aberto, o produto novo entra nele como interesse;
//  * o negócio ganho antigo não se mexe (fica em Ganho, protegido pela trava); o novo carrega `recompra_de`;
//  * se o cliente tem um negócio perdido/desqualificado e nenhum aberto, esse é reaberto em vez de criar mais um;
//  * só vale para empresas com app_settings 'recompra_cliente' = {"ativa": true} (hoje: SPY | IA).
// A decisão (decidirRecompra) é função pura e testada sozinha; aplicarRecompra faz a gravação.

import { randomUUID } from "crypto";
import type { SupabaseClient } from "@supabase/supabase-js";
import { comNota, etapaDoFunil, phoneVariants, type Etapa } from "./leadUpsert.js";
import { lerProdutoValor, type ProdutoCatalogo } from "./leitorProdutoValor.js";
import type { Mensagem } from "./classificadorEtapa.js";

export const CHAVE_RECOMPRA = "recompra_cliente";

const GANHOS = ["Fechado", "Ganho", "Ganhou"];
const PERDIDOS = ["Perdido", "Desqualificado"];

export type LeadResumo = {
  id: string; status?: string | null; created_at?: string | null; closed_at?: string | null; updated_at?: string | null;
  customFields?: Record<string, any> | null; deleted_at?: string | null;
};

export type Decisao =
  | { acao: "nada"; motivo: string }
  | { acao: "somar_interesse"; leadId: string; motivo: string }
  | { acao: "reabrir"; leadId: string; baseId: string; motivo: string }
  | { acao: "abrir"; baseId: string; motivo: string };

const ehGanho = (s?: string | null) => !!s && GANHOS.includes(s);
const ehPerdido = (s?: string | null) => !!s && PERDIDOS.includes(s);
const ts = (v?: string | null) => (v ? Date.parse(v) || 0 : 0);

/** Decide o que fazer com um cliente que falou de produto. Pura: não grava nada. */
export function decidirRecompra(a: { ativa: boolean; produtoIds: string[]; leads: LeadResumo[] }): Decisao {
  if (!a.ativa) return { acao: "nada", motivo: "recompra desligada nesta empresa" };
  if (!a.produtoIds.length) return { acao: "nada", motivo: "a conversa não cita produto do catálogo" };
  // Cópia visual e excluídos não contam como negócio do cliente.
  const leads = a.leads.filter((l) => !l.deleted_at && !l.customFields?.copia_visual);
  const ganhos = leads.filter((l) => ehGanho(l.status));
  if (!ganhos.length) return { acao: "nada", motivo: "o contato ainda não é cliente (nenhum negócio ganho)" };

  const abertos = leads.filter((l) => !ehGanho(l.status) && !ehPerdido(l.status));
  if (abertos.length) {
    const alvo = [...abertos].sort((x, y) => ts(y.updated_at ?? y.created_at) - ts(x.updated_at ?? x.created_at))[0];
    return { acao: "somar_interesse", leadId: alvo.id, motivo: "já existe negócio aberto deste cliente" };
  }
  const base = [...ganhos].sort((x, y) => ts(y.closed_at ?? y.created_at) - ts(x.closed_at ?? x.created_at))[0];
  const perdidos = leads.filter((l) => ehPerdido(l.status));
  if (perdidos.length) {
    const alvo = [...perdidos].sort((x, y) => ts(y.updated_at ?? y.created_at) - ts(x.updated_at ?? x.created_at))[0];
    return { acao: "reabrir", leadId: alvo.id, baseId: base.id, motivo: "reabre o negócio perdido do cliente" };
  }
  return { acao: "abrir", baseId: base.id, motivo: "cliente com produto novo e nenhum negócio aberto" };
}

const COLS = "id,name,email,phone,company,cnpj,city,state,seller,seller_id,status,stageId,pipelineId,productIds,clientId,clientName,created_at,updated_at,closed_at,deleted_at,customFields,notes";

/** Posição da etapa Diagnostico no funil do negócio ganho. */
async function etapaDiagnostico(db: SupabaseClient, tenantId: string, stageIdBase: string): Promise<Etapa | null> {
  const { data: funis } = await db.from("crm_funis").select("id,etapas,etapas_config").eq("tenant_id", tenantId);
  const f = (funis || []).find((x: any) => String(stageIdBase || "").startsWith(`${x.id}-`)) as any;
  if (!f) return null;
  const nomes: string[] = Array.isArray(f.etapas_config) && f.etapas_config.length > 0 ? f.etapas_config.map((e: any) => String(e.nome)) : (Array.isArray(f.etapas) ? f.etapas.map(String) : []);
  const i = nomes.findIndex((n) => /diagn[oó]stic/i.test(n));
  if (i < 0) return null;
  return etapaDoFunil(db, tenantId, String(f.id), i);
}

const uniao = (a: unknown, b: string[]): string[] => [...new Set([...(Array.isArray(a) ? a.map(String) : []), ...b])];

export type ResultadoRecompra = { acao: Decisao["acao"] | "erro"; leadId?: string; motivo: string };

/** Lê a conversa, acha produtos do catálogo e, se for o caso, abre/reaproveita o negócio do cliente. */
export async function aplicarRecompra(
  db: SupabaseClient, tenantId: string,
  e: { telefone?: string; email?: string; mensagens: Mensagem[] },
): Promise<ResultadoRecompra> {
  const { data: cfg } = await db.from("app_settings").select("value").eq("tenant_id", tenantId).eq("key", CHAVE_RECOMPRA).maybeSingle();
  const ativa = (cfg as any)?.value?.ativa === true;
  if (!ativa) return { acao: "nada", motivo: "recompra desligada nesta empresa" };

  const vs = phoneVariants(e.telefone);
  const mail = String(e.email || "").trim().toLowerCase();
  if (!vs.length && !mail) return { acao: "nada", motivo: "sem telefone nem e-mail" };

  const { data: prods } = await db.from("products").select("id,name,price").eq("tenant_id", tenantId).is("deleted_at", null).neq("active", false).limit(2000);
  const catalogo: ProdutoCatalogo[] = (prods || []).map((p: any) => ({ id: String(p.id), nome: String(p.name || ""), preco: p.price == null ? null : Number(p.price) }));
  const leitura = lerProdutoValor(e.mensagens, catalogo);
  const interesse = leitura.produtosInteresse.filter((p) => p.autor === "cliente");
  const produtoIds = [...new Set(interesse.map((p) => p.id))];
  const nomesProd = [...new Set(interesse.map((p) => p.nome))];

  let leads: any[] = [];
  if (vs.length) {
    const { data } = await db.from("leads").select(COLS).eq("tenant_id", tenantId).is("deleted_at", null).in("phone_digits", vs).limit(50);
    leads = data || [];
  }
  if (!leads.length && mail) {
    const { data } = await db.from("leads").select(COLS).eq("tenant_id", tenantId).is("deleted_at", null).ilike("email", mail.replace(/[\\%_]/g, "\\$&")).limit(50);
    leads = data || [];
  }

  const d = decidirRecompra({ ativa, produtoIds, leads });
  if (d.acao === "nada") return { acao: "nada", motivo: d.motivo };
  const agora = new Date().toISOString();
  const nota = `Cliente atual falou de ${nomesProd.join(", ")}. Negócio de recompra ${d.acao === "somar_interesse" ? "somado ao que já estava aberto" : "aberto"} automaticamente.`;

  try {
    if (d.acao === "somar_interesse") {
      const l = leads.find((x) => x.id === d.leadId)!;
      const cf = { ...(l.customFields || {}), produtosInteresseIds: uniao(l.customFields?.produtosInteresseIds, produtoIds) };
      const { error } = await db.from("leads").update({ customFields: cf, productIds: uniao(l.productIds, produtoIds), notes: comNota(l.notes, nota), updated_at: agora }).eq("id", l.id);
      if (error) throw new Error(error.message);
      return { acao: d.acao, leadId: l.id, motivo: d.motivo };
    }

    const base = leads.find((x) => x.id === d.baseId)!;
    const etapa = await etapaDiagnostico(db, tenantId, String(base.stageId || ""));
    if (!etapa) return { acao: "nada", motivo: "o funil do cliente não tem etapa Diagnostico" };

    if (d.acao === "reabrir") {
      const l = leads.find((x) => x.id === d.leadId)!;
      const cf = { ...(l.customFields || {}), produtosInteresseIds: uniao(l.customFields?.produtosInteresseIds, produtoIds), recompra: true, recompra_de: base.id };
      const { error } = await db.from("leads").update({ stageId: etapa.stageId, pipelineId: etapa.pipelineId, status: etapa.status, customFields: cf, productIds: uniao(l.productIds, produtoIds), notes: comNota(l.notes, nota), updated_at: agora }).eq("id", l.id);
      if (error) throw new Error(error.message);
      return { acao: d.acao, leadId: l.id, motivo: d.motivo };
    }

    const id = randomUUID();
    const { error } = await db.from("leads").insert({
      id, tenant_id: tenantId, name: base.name, email: base.email || "", phone: base.phone || "", mobile_wa: base.phone || "", company: base.company || "", cnpj: base.cnpj || "",
      city: base.city || null, state: base.state || null, seller: base.seller || "", seller_id: base.seller_id || null,
      clientId: base.clientId || null, clientName: base.clientName || null,
      source: "Cliente atual", status: etapa.status, stageId: etapa.stageId, pipelineId: etapa.pipelineId, priority: "Alta", value: 0, scoreIA: 60,
      productIds: produtoIds, notes: comNota("", nota), date: agora.split("T")[0],
      customFields: { recompra: true, recompra_de: base.id, produtosInteresseIds: produtoIds },
    });
    if (error) throw new Error(error.message);
    return { acao: "abrir", leadId: id, motivo: d.motivo };
  } catch (err: any) {
    return { acao: "erro", motivo: String(err?.message || err).slice(0, 300) };
  }
}

// Organiza valor e produto do lead sem inventar nada. Combinado em 24/12/2026:
//  * valor achado (na conversa, pela IA ou digitado) e lead sem produto: procura no catálogo da empresa um produto com esse preço;
//    se há um só, indica o produto; se há vários ou nenhum, deixa uma pendência escrita no lead para uma pessoa resolver;
//  * produto no lead e lead sem valor: o valor passa a ser a soma dos preços do catálogo (só quando todos têm preço);
//  * produto sem preço no catálogo e valor no lead: guarda uma sugestão de preço (não mexe no catálogo);
//  * lead ganho nunca é mexido; valor que já existe nunca é trocado; nunca grava 0.
// Só vale para empresas com app_settings 'organizar_valor_produto' = {"ativa": true}. A decisão é função pura (testada sozinha).

import type { SupabaseClient } from "@supabase/supabase-js";
import { lerProdutoValor, type ProdutoCatalogo } from "./leitorProdutoValor.js";
import type { Mensagem } from "./classificadorEtapa.js";

export const CHAVE_ORGANIZAR = "organizar_valor_produto";
const GANHOS = ["Fechado", "Ganho", "Ganhou"];
const positivo = (x: unknown): number => { const n = Number(x); return Number.isFinite(n) && n > 0 ? Math.round(n * 100) / 100 : 0; };

export type LeadParaOrganizar = { value?: unknown; status?: string | null; productIds?: string[] | null; closed_at?: string | null };
export type DecisaoOrganizar =
  | { acao: "nada"; motivo: string }
  | { acao: "indicar_produto"; productIds: string[]; value: number | null; motivo: string }
  | { acao: "preencher_valor"; value: number; motivo: string }
  | { acao: "pendencia"; texto: string; motivo: string }
  | { acao: "sugerir_preco"; produtoId: string; valor: number; motivo: string };

export function decidirOrganizacao(a: { valorDetectado?: number | null; lead: LeadParaOrganizar; catalogo: ProdutoCatalogo[] }): DecisaoOrganizar {
  const { lead, catalogo } = a;
  if (GANHOS.includes(String(lead.status || "")) || lead.closed_at) return { acao: "nada", motivo: "lead ganho não é mexido" };
  const atual = positivo(lead.value);
  const detectado = positivo(a.valorDetectado);
  const valor = detectado || atual;
  const ids = [...new Set((lead.productIds || []).map(String))];
  const doLead = catalogo.filter((p) => ids.includes(p.id));

  if (!doLead.length) {
    if (!valor) return { acao: "nada", motivo: "sem valor e sem produto: nada a comparar" };
    const iguais = catalogo.filter((p) => positivo(p.preco) === valor);
    const novoValor = atual ? null : valor;
    if (iguais.length === 1) return { acao: "indicar_produto", productIds: [iguais[0].id], value: novoValor, motivo: `o valor R$ ${valor} é o preço de "${iguais[0].nome}"` };
    if (iguais.length > 1) return { acao: "pendencia", texto: `Valor R$ ${valor} serve para mais de um produto (${iguais.map((p) => p.nome).join(", ")}): escolha o produto.`, motivo: "mais de um produto com esse preço" };
    return { acao: "pendencia", texto: `Valor R$ ${valor} não bate com nenhum produto do catálogo: indique o produto ou ajuste o preço no catálogo.`, motivo: "nenhum produto com esse preço" };
  }

  if (!valor) {
    const todosComPreco = doLead.every((p) => positivo(p.preco) > 0);
    if (!todosComPreco) return { acao: "pendencia", texto: `O produto ${doLead.filter((p) => !positivo(p.preco)).map((p) => `"${p.nome}"`).join(", ")} está sem preço no catálogo: cadastre o preço.`, motivo: "produto sem preço" };
    const soma = Math.round(doLead.reduce((s, p) => s + positivo(p.preco), 0) * 100) / 100;
    return { acao: "preencher_valor", value: soma, motivo: "valor veio do preço do catálogo" };
  }

  if (doLead.length === 1 && !positivo(doLead[0].preco)) return { acao: "sugerir_preco", produtoId: doLead[0].id, valor, motivo: "produto sem preço: guarda sugestão" };
  return { acao: "nada", motivo: "valor e produto já estão preenchidos" };
}

export type ResultadoOrganizar = { acao: DecisaoOrganizar["acao"] | "erro"; leadId?: string; motivo: string };

/** Aplica a decisão num lead. `valorDetectado` vem da IA/n8n; se faltar e houver mensagens, o leitor por regra procura o preço dito pelo vendedor. */
export async function organizarLead(
  db: SupabaseClient, tenantId: string, leadId: string,
  e: { valorDetectado?: number | null; mensagens?: Mensagem[] } = {},
): Promise<ResultadoOrganizar> {
  const { data: cfg } = await db.from("app_settings").select("value").eq("tenant_id", tenantId).eq("key", CHAVE_ORGANIZAR).maybeSingle();
  if ((cfg as any)?.value?.ativa !== true) return { acao: "nada", motivo: "organização de valor e produto desligada nesta empresa" };

  const { data: lead } = await db.from("leads").select("id,value,status,productIds,closed_at,customFields,deleted_at").eq("tenant_id", tenantId).eq("id", leadId).maybeSingle();
  if (!lead || (lead as any).deleted_at) return { acao: "nada", motivo: "lead não encontrado" };
  const { data: prods } = await db.from("products").select("id,name,price").eq("tenant_id", tenantId).is("deleted_at", null).neq("active", false).limit(2000);
  const catalogo: ProdutoCatalogo[] = (prods || []).map((p: any) => ({ id: String(p.id), nome: String(p.name || ""), preco: p.price == null ? null : Number(p.price) }));

  let valorDetectado = positivo(e.valorDetectado);
  if (!valorDetectado && e.mensagens?.length) valorDetectado = positivo(lerProdutoValor(e.mensagens, catalogo).valorNegocio?.valor);

  const d = decidirOrganizacao({ valorDetectado, lead: lead as any, catalogo });
  if (d.acao === "nada") return { acao: "nada", leadId, motivo: d.motivo };

  const cf: Record<string, any> = { ...((lead as any).customFields || {}) };
  const upd: Record<string, any> = { updated_at: new Date().toISOString() };
  if (d.acao === "indicar_produto") { upd.productIds = [...new Set([...(((lead as any).productIds || []) as string[]), ...d.productIds])]; if (d.value) upd.value = d.value; delete cf.organizar_valor_produto; }
  else if (d.acao === "preencher_valor") { upd.value = d.value; delete cf.organizar_valor_produto; }
  else if (d.acao === "pendencia") cf.organizar_valor_produto = { pendente: d.texto, em: upd.updated_at };
  else if (d.acao === "sugerir_preco") cf.sugestao_preco_produto = { produtoId: d.produtoId, valor: d.valor, em: upd.updated_at };
  upd.customFields = cf;
  const { error } = await db.from("leads").update(upd).eq("tenant_id", tenantId).eq("id", leadId);
  if (error) return { acao: "erro", leadId, motivo: error.message };
  return { acao: d.acao, leadId, motivo: d.motivo };
}

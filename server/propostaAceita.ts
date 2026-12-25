// Proposta aceita (assinatura eletrônica concluída ou aceite pelo link público): o servidor passa a fazer sozinho o que antes só
// acontecia quando alguém abria o sistema (rotina syncAcceptedProposal do DataContext): cria o contrato, gera as cobranças a
// receber, atualiza valor/produtos do lead e leva o negócio para Ganho.
//
// Só vale para empresas com app_settings 'proposta_aceita_automatica' = {"ativa": true}. As demais seguem como antes (o navegador
// faz). As contas batem com as do navegador: mesmas funções de src/lib/saleCalculator, mesma ordem de lançamentos.
// Duplicidade: o contrato é a trava (índice único contracts_proposal_id_unique). Quem cria o contrato primeiro, navegador ou
// servidor, é o único que gera as cobranças; o outro vê o contrato e não faz nada.

import { randomUUID } from "crypto";
import type { SupabaseClient } from "@supabase/supabase-js";
import { OPEN_ENDED_BATCH_CYCLES, addMonthsClamped, getProposalDiscountRatio, splitInstallments } from "../src/lib/saleCalculator.js";
import { atualizarLeadPorId } from "./leadUpsert.js";

export const CHAVE_PROPOSTA_AUTOMATICA = "proposta_aceita_automatica";

const norm = (s: any) => String(s ?? "").trim().toLowerCase();
const normCategoria = (s: string) => String(s || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/\s+/g, " ").trim().toLowerCase();
const num = (v: any) => Number(v) || 0;
const r2 = (v: number) => Math.round(v * 100) / 100;
const isoValido = (v: any) => (typeof v === "string" && /^\d{4}-\d{2}-\d{2}/.test(v) ? v.slice(0, 10) : null);
const isoLocal = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
/** Hoje no horário de Brasília (AAAA-MM-DD). */
export const hojeBrasilia = (agora = Date.now()) => new Date(agora - 3 * 3600_000).toISOString().slice(0, 10);

export type CalculoProposta = {
  planLabel: string; contractMonths: number | undefined;
  recurringTotalFinal: number; oneTimeTotalFinal: number; monthlyMrr: number; semItens: boolean;
};

/** Valores do contrato a partir da proposta e dos itens dela. Pura. `mesesDoProduto`: prazo cadastrado no produto (quando o item não traz). */
export function calcularProposta(prop: any, itens: any[], mesesDoProduto: Record<string, number> = {}): CalculoProposta {
  const semItens = itens.length === 0;
  const recorrente = semItens ? num(prop.valor) : itens.filter((i) => i.billing_type !== "one_time").reduce((s, i) => s + num(i.preco_unitario) * (num(i.quantidade) || 1), 0);
  const avulso = itens.filter((i) => i.billing_type === "one_time").reduce((s, i) => s + num(i.preco_unitario) * (num(i.quantidade) || 1), 0);
  const planLabel = semItens ? (prop.titulo || "Proposta Comercial") : [...new Set(itens.map((i) => i.product_name).filter(Boolean))].join(" + ");
  const doItem = itens.map((i) => num(i.contract_months)).filter((m) => m > 0).sort((a, b) => b - a)[0];
  const doProduto = itens.map((i) => num(mesesDoProduto[i.product_id])).filter((m) => m > 0).sort((a, b) => b - a)[0];
  const contractMonths = doItem ?? doProduto;
  const ratio = semItens ? 1 : getProposalDiscountRatio(prop.valor, itens as any[]);
  const recurringTotalFinal = recorrente * ratio, oneTimeTotalFinal = avulso * ratio;
  const monthlyMrr = contractMonths && contractMonths > 0 ? recurringTotalFinal / contractMonths : !semItens ? recurringTotalFinal / OPEN_ENDED_BATCH_CYCLES : recurringTotalFinal;
  return { planLabel, contractMonths, recurringTotalFinal, oneTimeTotalFinal, monthlyMrr, semItens };
}

/** Data de término do contrato: hoje + meses do prazo. */
export function fimDoContrato(hojeISO: string, meses: number | undefined): string | null {
  if (!meses || meses <= 0) return null;
  return isoLocal(addMonthsClamped(new Date(`${hojeISO}T12:00:00`), meses));
}

export type LancamentoNovo = Record<string, any>;

/** Cobranças a receber da proposta aceita, na mesma ordem e regra do navegador: entrada, mensalidades, implantação (à vista ou parcelada). Pura. */
export function montarLancamentos(prop: any, c: CalculoProposta, hojeISO: string, ctx: { contatoId: string | null; categoriaContrato: string | null; categoriaImplantacao: string | null }): LancamentoNovo[] {
  const pag = (prop.pagamento || {}) as Record<string, any>;
  const metodo = (Array.isArray(pag.metodos) && pag.metodos[0]) || null;
  const obs = pag.observacoes || null;
  const comuns = { counterparty: prop.cliente || null, ...(metodo ? { payment_method: metodo } : {}), ...(obs ? { notes: obs } : {}), competencia_date: hojeISO };
  const base = (e: LancamentoNovo): LancamentoNovo => ({ ...comuns, contato_id: ctx.contatoId, type: "Receber", status: "A Vencer", proposal_id: prop.id, ...e });
  const primeiro = isoValido(pag.primeiroVencimentoParcela) || hojeISO;
  const diaFixo = pag.diaFixoVencimento ? Number(pag.diaDoMes) || 0 : 0;
  const vencimento = (i: number) => {
    const d = addMonthsClamped(new Date(`${primeiro}T12:00:00`), i);
    if (diaFixo > 0) d.setDate(Math.min(diaFixo, new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate()));
    return isoLocal(d);
  };
  const nomeBase = `${prop.titulo} (${prop.cliente})`;
  const saida: LancamentoNovo[] = [];

  const entrada = pag.formaPagamento === "entrada_recorrencia" ? num(pag.valorEntrada) : 0;
  if (entrada > 0) {
    const d = isoValido(pag.dataVencimentoEntrada) || hojeISO;
    saida.push(base({ description: `Entrada: ${nomeBase}`, category: "Contrato / Recorrente", category_id: ctx.categoriaContrato, tags: ["Proposta", "Entrada"], value: entrada, date: d, competencia_date: d }));
  }

  if (c.recurringTotalFinal > 0) {
    const nCiclos = c.semItens ? 1 : c.contractMonths && c.contractMonths > 0 ? c.contractMonths : OPEN_ENDED_BATCH_CYCLES;
    const valorMensal = r2(c.semItens ? c.recurringTotalFinal : c.monthlyMrr);
    const grupo = randomUUID();
    const semPrazo = !c.semItens && !(c.contractMonths && c.contractMonths > 0);
    for (let i = 0; i < nCiclos; i++) {
      const venc = vencimento(i);
      saida.push(base({
        description: c.semItens ? `Contrato: ${nomeBase}` : `Contrato: ${nomeBase} — mensalidade ${i + 1}/${nCiclos}`,
        category: "Contrato / Recorrente", category_id: ctx.categoriaContrato, tags: ["Proposta", "Recorrente"],
        value: valorMensal, date: venc, competencia_date: venc,
        ...(c.semItens ? {} : { is_recurring: true, recurring_frequency: "mensal", recurring_group_id: grupo }),
        ...(semPrazo ? { notes: [obs, `Contrato sem prazo: foram gerados os primeiros ${nCiclos} meses; gere os próximos conforme o contrato seguir.`].filter(Boolean).join(" · ") } : {}),
      }));
    }
  }

  if (c.oneTimeTotalFinal > 0) {
    const nParcelas = pag.formaPagamento === "parcelado" ? Math.max(1, Math.round(Number(pag.parcelas)) || 1) : 1;
    if (nParcelas > 1) {
      const valores = splitInstallments(c.oneTimeTotalFinal, nParcelas);
      const grupoParcelas = randomUUID();
      valores.forEach((v, i) => {
        const venc = vencimento(i);
        saida.push(base({
          description: `Implantação/Setup: ${nomeBase} — parcela ${i + 1}/${nParcelas}`, category: "Implantação / Setup", category_id: ctx.categoriaImplantacao,
          tags: ["Proposta"], value: v, date: venc, competencia_date: venc, installment_group_id: grupoParcelas, installment_number: i + 1, installment_total: nParcelas,
        }));
      });
    } else {
      saida.push(base({ description: `Implantação/Setup: ${nomeBase}`, category: "Implantação / Setup", category_id: ctx.categoriaImplantacao, tags: ["Proposta"], value: c.oneTimeTotalFinal, date: hojeISO, competencia_date: hojeISO }));
    }
  }
  return saida;
}

/** Valor do negócio = soma das propostas dele, menos recusadas, rascunhos e canceladas (mesma regra do navegador). */
export const somaDasPropostas = (propostas: any[]) =>
  propostas.filter((p) => !["Recusada", "Rascunho", "Cancelada"].includes(p.status)).reduce((s, p) => s + num(p.valor), 0);

export async function propostaAutomaticaAtiva(sb: SupabaseClient, tenantId: string): Promise<boolean> {
  const { data } = await sb.from("app_settings").select("value").eq("tenant_id", tenantId).eq("key", CHAVE_PROPOSTA_AUTOMATICA).maybeSingle();
  return (data as any)?.value?.ativa === true;
}

export type Resultado = { feito: boolean; motivo?: string; contrato?: "criado" | "ja_existia"; lancamentos?: number; ganho?: boolean };

/**
 * Efetiva uma proposta que acabou de virar "Aceita". Nunca lança: erro vira log e o navegador continua sendo a rede de segurança.
 */
export async function efetivarPropostaAceita(sb: SupabaseClient, tenantId: string, propostaId: string): Promise<Resultado> {
  try {
    if (!(await propostaAutomaticaAtiva(sb, tenantId))) return { feito: false, motivo: "desligado nesta empresa" };
    const { data: prop } = await sb.from("proposals").select("*").eq("id", propostaId).eq("tenant_id", tenantId).maybeSingle();
    if (!prop || prop.status !== "Aceita") return { feito: false, motivo: "proposta não está aceita" };

    const [{ data: itens }, { data: lead }] = await Promise.all([
      sb.from("proposal_items").select("*").eq("proposal_id", prop.id).eq("tenant_id", tenantId),
      prop.lead_id ? sb.from("leads").select("id, clientId, productIds, status").eq("id", prop.lead_id).eq("tenant_id", tenantId).maybeSingle() : Promise.resolve({ data: null } as any),
    ]);
    const linhas = (itens ?? []) as any[];

    // Prazo cadastrado no produto, só para item sem prazo próprio.
    const ids = [...new Set(linhas.filter((i) => !(num(i.contract_months) > 0)).map((i) => i.product_id).filter(Boolean))];
    const mesesDoProduto: Record<string, number> = {};
    if (ids.length) {
      const { data: prods } = await sb.from("products").select("id, type_attributes").in("id", ids).eq("tenant_id", tenantId);
      for (const p of (prods ?? []) as any[]) { const m = num(p.type_attributes?.contractMonths); if (m > 0) mesesDoProduto[p.id] = m; }
    }

    const hoje = hojeBrasilia();
    const c = calcularProposta(prop, linhas, mesesDoProduto);
    const cliente = prop.cliente || "Cliente";
    const plano = c.planLabel || prop.titulo || "Proposta Comercial";
    let resultado: Resultado = { feito: true };

    // Contrato: a trava de duplicidade. Contrato antigo sem proposal_id, do mesmo cliente e plano, também conta como existente.
    const { data: jaTem } = await sb.from("contracts").select("id").eq("tenant_id", tenantId).eq("proposal_id", prop.id).is("deleted_at", null).maybeSingle();
    const { data: antigo } = jaTem ? { data: null } : await sb.from("contracts").select("id").eq("tenant_id", tenantId).is("proposal_id", null).is("deleted_at", null).eq("notes", `Cliente: ${cliente} | Plano: ${plano}`).limit(1).maybeSingle();
    if (jaTem || antigo) {
      resultado = { feito: true, contrato: "ja_existia", lancamentos: 0 };
    } else {
      const { error } = await sb.from("contracts").insert({
        id: randomUUID(), tenant_id: tenantId, filial_id: prop.filial_id ?? null,
        title: `${plano} - ${cliente}`, value: r2(c.recurringTotalFinal + c.oneTimeTotalFinal), mrr_value: r2(c.monthlyMrr), status: "Ativo",
        proposal_id: prop.id, signed_date: hoje, end_date: fimDoContrato(hoje, c.contractMonths), description: prop.titulo ?? null,
        notes: `Cliente: ${cliente} | Plano: ${plano}`,
      });
      if (error) {
        // O navegador (ou outra chamada) criou o contrato no mesmo instante: ele cuida das cobranças.
        resultado = { feito: true, contrato: "ja_existia", lancamentos: 0, motivo: error.code === "23505" ? undefined : error.message };
        if (error.code !== "23505") console.error("[proposta-aceita] contrato:", error.message);
      } else {
        const { count } = await sb.from("finance_entries").select("id", { count: "exact", head: true }).eq("tenant_id", tenantId).eq("proposal_id", prop.id);
        let feitos = 0;
        if (!count) {
          const { data: cats } = await sb.from("finance_categories").select("id, nome, tipo").eq("tenant_id", tenantId).eq("tipo", "Receita");
          const acha = (nome: string) => ((cats ?? []) as any[]).find((k) => normCategoria(k.nome) === normCategoria(nome))?.id ?? null;
          let contatoId: string | null = (lead as any)?.clientId ?? null;
          if (!contatoId && prop.cliente) {
            const { data: iguais } = await sb.from("clientes").select("id, name").eq("tenant_id", tenantId).ilike("name", String(prop.cliente).trim());
            const certos = ((iguais ?? []) as any[]).filter((k) => norm(k.name) === norm(prop.cliente));
            if (certos.length === 1) contatoId = certos[0].id;
          }
          const novos = montarLancamentos(prop, c, hoje, { contatoId, categoriaContrato: acha("Contrato / Recorrente"), categoriaImplantacao: acha("Implantação / Setup") })
            .map((e) => ({ ...e, id: randomUUID(), tenant_id: tenantId, filial_id: prop.filial_id ?? null }));
          if (novos.length) {
            const { error: eLanc } = await sb.from("finance_entries").insert(novos);
            if (eLanc) console.error("[proposta-aceita] lançamentos:", eLanc.message); else feitos = novos.length;
          }
        }
        resultado = { feito: true, contrato: "criado", lancamentos: feitos };
      }
    }

    // Negócio: valor (soma das propostas), produtos e Ganho. O cliente e a implementação nascem depois, pela rotina do Ganho.
    if (prop.lead_id && lead) {
      const { data: todas } = await sb.from("proposals").select("valor, status").eq("lead_id", prop.lead_id).eq("tenant_id", tenantId);
      const total = somaDasPropostas((todas ?? []) as any[]);
      const produtos = [...new Set([...(((lead as any).productIds as string[]) || []), ...linhas.map((i) => i.product_id).filter(Boolean)])];
      await sb.from("leads").update({ value: total, ...(produtos.length ? { productIds: produtos } : {}), updated_at: new Date().toISOString() }).eq("id", prop.lead_id).eq("tenant_id", tenantId);
      await atualizarLeadPorId(sb, tenantId, prop.lead_id, "ganho", "Proposta aceita: negócio movido para Ganho automaticamente.");
      resultado.ganho = true;
    }
    return resultado;
  } catch (e: any) {
    console.error("[proposta-aceita]", e?.message);
    return { feito: false, motivo: e?.message || "erro" };
  }
}

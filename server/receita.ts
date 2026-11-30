// Painel da Central de Receita para a Aurora (GET /api/receita/painel).
//
// As telas de src/pages/dashboard/ calculam tudo no navegador. Aqui os MESMOS cálculos rodam no
// servidor, usando as mesmas funções de src/lib e src/pages/dashboard sempre que são puras. O que
// está dentro de um componente ou hook React foi espelhado abaixo — mudou a conta na tela, mude aqui:
//   preparo dos dados  -> src/contexts/DataContext.tsx
//   período, funil, ranking, tendência -> useDashboard.ts
//   cada tela          -> MapaDaReceita, PrevisaoDecisao, VendedoresPanel, CentralReceita,
//                         Oportunidades, VazamentosReceita, RupturaReceita, InteligenciaAurora
// Somente leitura.
import type { Express } from "express";
import { formatBRL, lerValorPositivo as num } from "../src/lib/dinheiro.js";
import { isLeadWon, isLeadOpen, isLeadLost, normalizarStatusLead } from "../src/lib/leadStatus.js";
import { mapaPapelPorEtapa, statusPelaEtapa } from "../src/lib/statusPelaEtapa.js";
import { notaDoLead } from "../src/lib/notaDoLead.js";
import { leadDateIso } from "../src/lib/leadDate.js";
import { diaDoGanhoISO, vendasDiretasComoContratos } from "../src/lib/vendasDiretas.js";
import { prepararValor, somarLeads, valorDoLead } from "../src/lib/valorDoLead.js";
import { separarLeadsVazando } from "../src/lib/ultimoContato.js";
import { categoriaDoMotivo } from "../src/lib/motivos.js";
import { prazoInicialSemComprar } from "../src/lib/semComprar.js";
import { normalizarAtividades } from "../src/lib/atividades.js";
import { getMRR, getFaturamentoContratado, getConversionRate, getChurnRate } from "../src/lib/revenueMetrics.js";
import { buildStagesForFunil } from "../src/lib/funilStages.js";
import { FUNIS_DEFAULT } from "../src/pages/settings/sections/crm/funisTypes.js";
import {
  diasDesde, situacaoDe, recomendacaoDe, getComercialFunilStageNames, computeChannelRevenue,
  computeProductRevenue, computeSegmentRevenue, computeVazamentos, buildAuroraAcoes,
} from "../src/pages/dashboard/revenueInsights.js";
import { computeVendedores, resolverPeriodo } from "../src/pages/dashboard/vendedoresMetrics.js";

export const TELAS = ["central", "mapa", "previsao", "vendedores", "oportunidades", "vazamentos", "ruptura", "inteligencia"] as const;
export type Tela = (typeof TELAS)[number];

export interface DadosBrutos {
  leads: any[]; contracts: any[]; proposals: any[]; proposalItems: any[]; products: any[];
  clientes: any[]; atividades: any[]; funis: any[]; colaboradores: any[]; cargos: any[];
}

export interface OpcoesPainel {
  telas: Tela[];
  /** AAAA-MM-DD; null = sem limite. undefined = padrão da tela (mês atual). */
  de?: string | null;
  ate?: string | null;
  tudo?: boolean;
  limite?: number;
  simConversao?: number;
  simRecuperar?: number;
  simNovosLeads?: number;
  agora?: Date;
}

const MESES = ["Jan", "Fev", "Mar", "Abr", "Mai", "Jun", "Jul", "Ago", "Set", "Out", "Nov", "Dez"];
const DIAS_SEMANA = ["Domingo", "Segunda", "Terça", "Quarta", "Quinta", "Sexta", "Sábado"];
const dois = (n: number) => String(n).padStart(2, "0");
/** O servidor roda em UTC; a tela, no horário de Brasília. */
const emBrasilia = (d: Date) => new Date(d.getTime() - 3 * 3600e3);
const isoUTC = (d: Date) => `${d.getUTCFullYear()}-${dois(d.getUTCMonth() + 1)}-${dois(d.getUTCDate())}`;
const dataDe = (v: unknown): Date | null => { if (!v) return null; const d = new Date(String(v)); return Number.isNaN(d.getTime()) ? null : d; };
const dataBR = (iso: string | null | undefined) => (iso && /^\d{4}-\d{2}-\d{2}/.test(iso) ? `${iso.slice(8, 10)}/${iso.slice(5, 7)}/${iso.slice(0, 4)}` : "—");
const brl = (v: number) => formatBRL(v).replace(/ /g, " ");
const um = (n: number) => Math.round(n * 10) / 10;
const pctDe = (a: number, b: number) => (b > 0 ? um((a / b) * 100) : 0);
const soma = (l: any[], campo: string) => l.reduce((s, x) => s + num(x[campo]), 0);
const nomeDoLead = (l: any) => String(l.company || l.clientName || l.name || "Sem nome");

function contratoDaLinha(r: any) {
  const notas = /^Cliente:\s*(.*?)\s*\|\s*Plano:\s*(.*)$/.exec(r.notes || "");
  const partes = typeof r.title === "string" ? r.title.split(" - ") : [];
  const assinado = /^(\d{4})-(\d{2})-(\d{2})/.exec(r.signed_date || "");
  return {
    id: r.id,
    client: notas?.[1] || (partes.length > 1 ? partes.slice(1).join(" - ") : "Cliente"),
    plan: notas?.[2] || partes[0] || "Contrato",
    mrr: r.mrr_value ?? r.value ?? 0,
    totalValue: r.value !== undefined && r.value !== null ? Number(r.value) : undefined,
    status: r.status,
    date: assinado ? `${assinado[3]}/${assinado[2]}/${assinado[1]}` : "",
    proposalId: r.proposal_id ?? null,
    cancelledAt: r.cancelled_at ?? null,
    cancelReason: r.cancel_reason ?? null,
  };
}

/** Mesmo preparo que o DataContext faz antes de entregar os dados às telas. */
export function prepararDados(b: DadosBrutos, agora: Date) {
  const funis = (b.funis || []).map((r: any) => ({ ...r, etapasConfig: r.etapas_config?.length ? r.etapas_config : r.etapasConfig, etapas: r.etapas || [] }));
  const papel = mapaPapelPorEtapa(funis as any);
  const leads = (b.leads || []).map((r: any) => {
    const l = {
      ...r,
      productIds: (r.customFields?.productIds?.length ? r.customFields.productIds : r.productIds) || [],
      scoreIA: notaDoLead(r),
      ...(isLeadWon(r.status) ? { temperature: "quente" } : {}),
      timeIdle: Math.max(0, Math.floor((agora.getTime() - new Date(r.updated_at || r.created_at || agora).getTime()) / 86400000)),
    };
    const status = statusPelaEtapa(normalizarStatusLead(l.status), l.stageId, papel);
    if (status === l.status) return l;
    return {
      ...l, status,
      ...(status === "Fechado" && !isLeadWon(l.status) ? { ganhoPelaEtapa: true } : {}),
      ...(status === "Fechado" ? { scoreIA: 100, temperature: "quente" } : {}),
    };
  });
  const proposals = b.proposals || [];
  const reais = (b.contracts || []).map(contratoDaLinha);
  const lojaMaxdata = reais.length === 0 && leads.some((l: any) => l.source === "Max Data" && l.status === "Fechado");
  const contracts: any[] = reais.length > 0 ? reais
    : vendasDiretasComoContratos(leads.filter((l: any) => l.source === "Max Data"), proposals).map((c: any) => ({ ...c, id: String(c.id).replace(/^ganho-/, "venda-") }));
  const products = (b.products || []).map((p: any) => {
    const ta = p.type_attributes || {};
    return { ...p, typeAttributes: ta, recurrence: p.is_recurring ?? ta.isRecurring, billingCycle: ta.billingCycle, contractMonths: ta.contractMonths, implementationFee: p.implementation_fee ?? ta.implementationFee };
  });
  const atividades = normalizarAtividades<any>(b.atividades || []);
  return { leads, contracts, proposals, proposalItems: b.proposalItems || [], products, clientes: b.clientes || [], atividades, funis, colaboradores: b.colaboradores || [], cargos: b.cargos || [], lojaMaxdata };
}
type Dados = ReturnType<typeof prepararDados>;

const isoDoContrato = (d: string | null | undefined) => { const m = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(d || ""); return m ? `${m[3]}-${m[2]}-${m[1]}` : null; };

/** Espelho de useDashboard(): leads do período, MRR, funil, ranking e tendência. */
function painelBase(d: Dados, de: string | null, ate: string | null, agora: Date) {
  const leads = !de && !ate ? d.leads : d.leads.filter((l: any) => {
    const iso = (l.status === "Fechado" ? diaDoGanhoISO(l) : leadDateIso(l)).slice(0, 10);
    return !!iso && (!de || iso >= de) && (!ate || iso <= ate);
  });
  const contratos = d.contracts;
  const contratosNoPeriodo = !de && !ate ? contratos : contratos.filter((c) => { const iso = isoDoContrato(c.date); return !!iso && (!de || iso >= de) && (!ate || iso <= ate); });
  const totalRevenue = getMRR(contratos as any);
  const faturamentoContratado = getFaturamentoContratado(contratos as any);

  const ctx = prepararValor(d.proposals, d.products);
  const porVendedor = new Map<string, { name: string; deals: number; total: number }>();
  leads.filter((l: any) => l.status === "Fechado").forEach((l: any) => {
    const nome = l.seller || "Sem atribuição";
    const r = porVendedor.get(nome) || { name: nome, deals: 0, total: 0 };
    r.deals += 1; r.total += valorDoLead(l, ctx).valor;
    porVendedor.set(nome, r);
  });
  const salesRanking = [...porVendedor.values()].sort((a, b) => b.total - a.total).slice(0, 8)
    .map((s) => ({ ...s, rate: Math.round((s.deals / Math.max(leads.filter((l: any) => l.seller === s.name).length, 1)) * 100) }));

  const lista: any[] = d.funis.length > 0 ? d.funis : (FUNIS_DEFAULT as any);
  const comercial: any = lista.find((f) => f.tipo === "comercial" && f.ativo !== false) ?? lista.find((f) => f.tipo === "comercial") ?? FUNIS_DEFAULT[0];
  const etapas = buildStagesForFunil(comercial);
  const nomes: string[] = comercial.etapasConfig?.map((s: any) => s.nome) ?? comercial.etapas ?? etapas.map((e: any) => e.name);
  const idDaEtapa = (i: number) => (comercial.id === "funil-comercial-default" ? String(i + 1) : comercial.id === "funil-sdr-ia-default" ? `sdr-${i + 1}` : `${comercial.id}-${i}`);
  const ids = nomes.map((_, i) => idDaEtapa(i));
  const semAcento = (s: string) => (s || "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
  const procura = (re: RegExp) => nomes.findIndex((n) => re.test(semAcento(n)));
  const ganhaPeloNome = [procura(/ganh/), procura(/venda ganh|won/), procura(/fechad|venda/), procura(/fech/)].find((i) => i !== -1) ?? -1;
  const idxGanho = ganhaPeloNome !== -1 ? ganhaPeloNome : nomes.length - 1;
  const doComercial = leads.filter((l: any) => !l.pipelineId || l.pipelineId === "comercial");
  const contagem = new Array(nomes.length).fill(0);
  for (const l of doComercial) { const i = l.status === "Fechado" ? idxGanho : ids.indexOf(l.stageId); contagem[i === -1 ? 0 : i]++; }
  let anterior = doComercial.length || 1;
  const funil = nomes.map((label, i) => {
    const value = contagem[i];
    const drop = i > 0 && anterior > 0 ? Math.round((1 - value / anterior) * 100) : null;
    anterior = value;
    return { label, value, drop };
  });

  // Tendência (diária até 31 dias, mensal acima disso)
  const meioDia = (iso: string) => new Date(iso + "T12:00:00Z");
  const hoje = emBrasilia(agora);
  const fim = ate ? meioDia(ate) : meioDia(isoUTC(hoje));
  const seisMeses = new Date(Date.UTC(fim.getUTCFullYear(), fim.getUTCMonth() - 6, 1, 12));
  const marcas = [
    ...d.leads.map((l: any) => new Date(l.created_at || "").getTime()),
    ...contratos.map((c) => { const iso = isoDoContrato(c.date); return iso ? meioDia(iso).getTime() : NaN; }),
  ].filter((t) => Number.isFinite(t));
  const primeira = marcas.length ? new Date(marcas.reduce((m, t) => Math.min(m, t), Infinity)) : null;
  const primeiroMes = primeira ? new Date(Date.UTC(primeira.getUTCFullYear(), primeira.getUTCMonth(), 1, 12)) : null;
  let inicio = de ? meioDia(de) : primeiroMes && primeiroMes > seisMeses ? primeiroMes : seisMeses;
  const tresMeses = new Date(Date.UTC(fim.getUTCFullYear(), fim.getUTCMonth() - 2, 1, 12));
  if (!de && inicio > tresMeses) inicio = tresMeses;
  const dias = Math.max(0, Math.round((fim.getTime() - inicio.getTime()) / 86400000));
  const ponto = (nome: string, chave: string, tam: number) => {
    const doPonto = leads.filter((l: any) => leadDateIso(l).slice(0, tam) === chave);
    const cs = contratosNoPeriodo.filter((c) => c.status !== "Cancelado" && isoDoContrato(c.date)?.slice(0, tam) === chave);
    return {
      name: nome, vendas: Math.round(soma(cs, "mrr")),
      faturamento: Math.round(cs.reduce((s, c) => { const m = num(c.mrr); return s + Math.max(c.totalValue != null ? Number(c.totalValue) : m, m); }, 0)),
      leads: doPonto.length, fechados: doPonto.filter((l: any) => l.status === "Fechado").length,
    };
  };
  const tendencia: ReturnType<typeof ponto>[] = [];
  if (dias <= 31) {
    for (let i = 0; i <= dias; i++) { const dia = new Date(inicio.getTime() + i * 86400000); const iso = isoUTC(dia); tendencia.push(ponto(`${iso.slice(8)}/${iso.slice(5, 7)}`, iso, 10)); }
  } else {
    let c = new Date(Date.UTC(inicio.getUTCFullYear(), inicio.getUTCMonth(), 1, 12));
    while (c <= fim && tendencia.length < 24) { tendencia.push(ponto(MESES[c.getUTCMonth()], isoUTC(c).slice(0, 7), 7)); c = new Date(Date.UTC(c.getUTCFullYear(), c.getUTCMonth() + 1, 1, 12)); }
  }
  return { de, ate, leads, totalRevenue, faturamentoContratado, salesRanking, funil, tendencia };
}
type Base = ReturnType<typeof painelBase>;

/** Sinais usados por várias telas. */
function sinais(d: Dados, b: Base) {
  const abertos = b.leads.filter((l: any) => isLeadOpen(l.status));
  const emRisco = d.contracts.filter((c) => c.status === "Inadimplente");
  const recuperaveis = abertos.filter((l: any) => (l.scoreIA ?? 0) > 70 && (Number(l.timeIdle) || 0) > 3 && num(l.value) > 0);
  const enviadas = d.proposals.filter((p: any) => p.status === "Enviada");
  const semRetomada = enviadas.filter((p: any) => diasDesde(p.created_at) > 5);
  return { abertos, emRisco, recuperaveis, valorRecuperavel: soma(recuperaveis, "value"), enviadas, semRetomada };
}
const acoes = (d: Dados, s: ReturnType<typeof sinais>, propostas: any[]) => buildAuroraAcoes({
  leadsAbertos: s.abertos, oportunidadesRecuperaveis: s.recuperaveis, recuperavelValue: s.valorRecuperavel,
  contratosEmRisco: s.emRisco, propostasSemFollowUp: propostas, propostasSemFollowUpValue: soma(propostas, "valor"),
});
const textoDaAcao = (a: { titulo: string; subtitulo: string; valor: number }) => `${a.titulo} — ${a.subtitulo} — ${brl(a.valor)}`;
const linhaDoLead = (l: any) => `${nomeDoLead(l)} — ${brl(num(l.value))} — vendedor ${l.seller || "sem vendedor"} — ${l.timeIdle} dia(s) parado — nota IA ${l.scoreIA ?? 0}`;

function telaCentral(d: Dados, b: Base, n: number) {
  const s = sinais(d, b);
  const parados = s.abertos.filter((l: any) => (Number(l.timeIdle) || 0) > 30);
  const quentes = s.abertos.filter((l: any) => (l.scoreIA ?? 0) > 70 && (Number(l.timeIdle) || 0) > 2);
  const vazamentos = computeVazamentos({ contratosEmRisco: s.emRisco, oportunidadesParadas: parados, leadsQuentesParados: quentes, propostasSemFollowUp: s.semRetomada, propostasSemFollowUpValue: soma(s.semRetomada, "valor") });
  const lista = acoes(d, s, s.semRetomada);
  const origens = new Map<string, number>();
  b.leads.forEach((l: any) => origens.set(l.source || "Outros", (origens.get(l.source || "Outros") || 0) + 1));
  return {
    indicadores: {
      "Receita realizada (recorrente)": brl(b.totalRevenue),
      "Total na central de vendas (em aberto)": `${brl(soma(s.abertos, "value"))} em ${s.abertos.length} oportunidade(s)`,
      "Receita em risco": `${brl(soma(s.emRisco, "mrr"))} em ${s.emRisco.length} contrato(s) inadimplente(s)`,
      "Oportunidades recuperáveis": `${s.recuperaveis.length}, somando ${brl(s.valorRecuperavel)}`,
    },
    acoes_recomendadas: lista.map(textoDaAcao),
    impacto_total_das_acoes: brl(lista.reduce((t, a) => t + a.valor, 0)),
    oportunidades_prioritarias: s.abertos.filter((l: any) => num(l.value) > 0).sort((x: any, y: any) => num(y.value) * (y.scoreIA ?? 0) - num(x.value) * (x.scoreIA ?? 0)).slice(0, Math.min(n, 7)).map(linhaDoLead),
    vazamentos: vazamentos.map((v) => `${v.motivo}: ${v.qtd} — ${brl(v.valor)}`),
    origem_dos_leads: [...origens.entries()].sort((x, y) => y[1] - x[1]).slice(0, 6).map(([nome, q]) => `${nome}: ${q} (${pctDe(q, b.leads.length)}%)`),
    funil: b.funil.map((e) => `${e.label}: ${e.value}`),
    ranking_de_vendedores: b.salesRanking.map((v) => `${v.name}: ${v.deals} venda(s), ${brl(v.total)}`),
  };
}

function telaMapa(d: Dados, b: Base, n: number) {
  const oportunidades = b.leads.filter((l: any) => num(l.value) > 0);
  const vendas = b.leads.filter((l: any) => l.status === "Fechado");
  const receitaDasVendas = somarLeads(vendas, prepararValor(d.proposals, d.products)).total;
  const receita = b.faturamentoContratado > 0 ? b.faturamentoContratado : receitaDasVendas;
  const emRisco = d.contracts.filter((c) => c.status === "Inadimplente");
  const risco = soma(emRisco, "mrr");
  return {
    fluxo_da_receita: {
      "Leads": `${b.leads.length}${d.leads.length > b.leads.length ? ` (de ${d.leads.length} no total da empresa)` : ""}`,
      "Oportunidades (com valor)": `${oportunidades.length} (${pctDe(oportunidades.length, b.leads.length)}% dos leads)`,
      "Vendas": `${vendas.length} (${pctDe(vendas.length, oportunidades.length)}% das oportunidades)`,
      "Receita": `${brl(receita)}${vendas.length ? ` — ticket médio ${brl(receita / vendas.length)}` : ""}`,
      "Retenção (receita recorrente)": brl(b.totalRevenue),
      "Em risco": `${brl(risco)} em ${emRisco.length} contrato(s)`,
    },
    canais: computeChannelRevenue(b.leads).slice(0, n).map((c) => `${c.origem}: ${c.leads} lead(s), ${c.fechados} venda(s), ${c.conversao}% de conversão, receita ${brl(c.receita)}, ticket ${brl(c.ticketMedio)}`),
    produtos: computeProductRevenue(d.proposals, d.proposalItems, d.products).map((p) => `${p.produto}: ${brl(p.receita)} (${p.pct}%)`),
    segmentos: computeSegmentRevenue(d.contracts, d.clientes).slice(0, n).map((x) => `${x.segmento}: ${brl(x.receita)} (${x.pct}%)`),
    ranking_de_vendedores: b.salesRanking.map((v) => `${v.name}: ${v.deals} venda(s), ${brl(v.total)}, ${v.rate}% de conversão`),
    funil: b.funil.map((e) => `${e.label}: ${e.value}`),
  };
}

function telaPrevisao(d: Dados, b: Base, o: OpcoesPainel, n: number) {
  const s = sinais(d, b);
  const vendas = b.leads.filter((l: any) => l.status === "Fechado");
  const total = soma(s.abertos, "value");
  const ponderado = s.abertos.reduce((t: number, l: any) => t + num(l.value) * ((l.scoreIA ?? 0) / 100), 0);
  const base = b.totalRevenue + ponderado;
  const aceitas = d.proposals.filter((p: any) => p.status === "Aceita").length;
  const conversaoPropostas = pctDe(aceitas, d.proposals.length);
  const ticket = vendas.length > 0 ? b.faturamentoContratado / vendas.length : 0;
  const [sc, sr, sn] = [o.simConversao ?? 10, o.simRecuperar ?? 5, o.simNovosLeads ?? 50];
  const simulado = base + base * (sc / 100) + sr * ticket + sn * (conversaoPropostas / 100) * ticket;
  return {
    previsao_90_dias: brl(base),
    cenarios: { conservador: brl(b.totalRevenue + ponderado * 0.6), base: brl(base), otimista: brl(b.totalRevenue + total * 0.6) },
    pipeline: { "Em aberto": brl(total), "Ponderado pela nota IA": brl(ponderado), "Receita atual (recorrente)": brl(b.totalRevenue) },
    receita_em_risco: brl(soma(s.emRisco, "mrr")),
    oportunidades_recuperaveis: `${s.recuperaveis.length}, somando ${brl(s.valorRecuperavel)}`,
    probabilidade_de_bater_a_meta: "sem meta de equipe cadastrada",
    indicadores: {
      "Conversão de proposta em fechamento": `${conversaoPropostas}%`,
      "Leads qualificados ativos (nota IA acima de 60)": s.abertos.filter((l: any) => (l.scoreIA ?? 0) > 60).length,
      "Ticket médio dos negócios fechados": brl(ticket),
      "Oportunidades paradas há mais de 30 dias": s.abertos.filter((l: any) => (Number(l.timeIdle) || 0) > 30).length,
    },
    simulador: { premissas: `conversão +${sc}%, recuperar ${sr} negócio(s), ${sn} lead(s) novos`, resultado: brl(simulado), impacto: `${base > 0 ? um(((simulado - base) / base) * 100) : 0}%` },
    mais_perto_de_fechar: [...s.abertos].sort((x: any, y: any) => (y.scoreIA ?? 0) - (x.scoreIA ?? 0)).slice(0, Math.min(n, 6)).map(linhaDoLead),
    acoes_recomendadas: acoes(d, s, s.enviadas).map(textoDaAcao),
    produtos: computeProductRevenue(d.proposals, d.proposalItems, d.products).slice(0, 5).map((p) => `${p.produto}: ${brl(p.receita)}`),
  };
}

function telaVendedores(d: Dados, b: Base, agora: Date) {
  const hoje = emBrasilia(agora);
  const faixa = resolverPeriodo("pagina", b.de, b.ate, hoje);
  const { linhas } = computeVendedores(
    { leads: d.leads, proposals: d.proposals, proposalItems: d.proposalItems, products: d.products, contracts: d.contracts, colaboradores: d.colaboradores, cargos: d.cargos } as any,
    faixa, { produtoId: null },
  );
  const ordem = [...linhas].sort((x, y) => y.receita - x.receita || y.vendas - x.vendas || x.nome.localeCompare(y.nome, "pt-BR"));
  const total = ordem.reduce((s, v) => s + (v.receita || 0), 0);
  return {
    receita_total: brl(total),
    ranking: ordem.map((v) => ({
      vendedor: v.nome, receita: brl(v.receita), parte_do_total: `${pctDe(v.receita, total)}%`, leads: v.leads, oportunidades: v.oportunidades, propostas: v.propostas,
      vendas: v.vendas, ticket_medio: brl(v.ticket), conversao: `${v.conversao}%`,
      meta: v.meta > 0 ? `${brl(v.meta)} (${v.metaPct ?? 0}% atingido)` : "sem meta",
      contra_periodo_anterior: v.tendencia === null || v.tendencia === undefined ? "sem comparação" : `${v.tendencia}%`,
      produtos: (v.produtos || []).slice(0, 5).map((p) => `${p.nome}: ${p.vendas} venda(s), ${brl(p.receita)}`),
    })),
  };
}

function telaOportunidades(d: Dados, b: Base, n: number) {
  const etapas = getComercialFunilStageNames(d.funis);
  const comAtividade = new Set(d.atividades.map((a: any) => a.leadId));
  const todas = b.leads.filter((l: any) => isLeadOpen(l.status)).map((l: any) => {
    const sit = situacaoDe(l);
    return { l, sit, valor: num(l.value), semContato: !comAtividade.has(l.id), recuperavel: (l.scoreIA ?? 0) > 70 && (Number(l.timeIdle) || 0) > 3 && num(l.value) > 0 };
  });
  const ordenar = (x: typeof todas) => [...x].sort((a, c) => c.valor * (c.l.scoreIA ?? 0) - a.valor * (a.l.scoreIA ?? 0));
  const linha = (x: (typeof todas)[number]) => `${linhaDoLead(x.l)} — etapa ${etapas[x.l.stageId] || "—"} — ${x.sit.label} — sugestão: ${recomendacaoDe(x.sit.label)}`;
  const grupos = {
    prioritarias: todas.filter((x) => x.sit.tone === "destructive" || x.sit.tone === "warning"),
    em_risco: todas.filter((x) => x.sit.tone === "destructive"),
    sem_contato: todas.filter((x) => x.semContato),
    recuperaveis: todas.filter((x) => x.recuperavel),
  };
  return {
    totais: {
      "Oportunidades em aberto": todas.length,
      "Valor em aberto": brl(todas.reduce((s, x) => s + x.valor, 0)),
      "Prioritárias": grupos.prioritarias.length, "Em risco": grupos.em_risco.length, "Sem contato": grupos.sem_contato.length, "Recuperáveis": grupos.recuperaveis.length,
      "Probabilidade média (nota IA)": `${todas.length ? Math.round(todas.reduce((s, x) => s + (x.l.scoreIA ?? 0), 0) / todas.length) : 0}%`,
    },
    maiores_em_valor_e_chance: ordenar(todas).slice(0, n).map(linha),
    em_risco: ordenar(grupos.em_risco).slice(0, n).map(linha),
    sem_contato: ordenar(grupos.sem_contato).slice(0, n).map(linha),
    recuperaveis: ordenar(grupos.recuperaveis).slice(0, n).map(linha),
  };
}

function telaVazamentos(d: Dados, n: number) {
  // A tela de vazamentos olha a carteira inteira, sem filtro de período.
  const emRisco = d.contracts.filter((c) => c.status === "Inadimplente");
  const semRetomada = d.proposals.filter((p: any) => p.status === "Enviada" && diasDesde(p.created_at) > 5);
  const ctx = prepararValor(d.proposals, d.products);
  const { esperando, quentes, paradas } = separarLeadsVazando(d.leads as any[], d.atividades as any[]);
  const comValor = (lista: any[]) => lista.map((l) => ({ ...l, value: valorDoLead(l, ctx).valor, estimado: valorDoLead(l, ctx).estimado })).sort((a, b) => b.value - a.value || b.diasSemContato - a.diasSemContato);
  const [e, q, p] = [comValor(esperando), comValor(quentes), comValor(paradas)];
  const lista = computeVazamentos({ contratosEmRisco: emRisco, oportunidadesParadas: p, leadsQuentesParados: q, propostasSemFollowUp: semRetomada, propostasSemFollowUpValue: soma(semRetomada, "valor"), esperandoResposta: e });
  const total = lista.reduce((s, v) => s + v.valor, 0);
  const linha = (l: any) => `${nomeDoLead(l)} — ${brl(l.value)}${l.estimado ? " (estimado)" : ""} — ${l.diasSemContato} dia(s) sem contato — vendedor ${l.seller || "sem vendedor"}`;
  return {
    total_em_vazamento: brl(total),
    por_motivo: lista.map((v) => `${v.motivo}: ${v.qtd} caso(s), ${brl(v.valor)} (${pctDe(v.valor, total)}%)`),
    recuperando_parte: { "conservador (30%)": brl(total * 0.3), "realista (50%)": brl(total * 0.5), "otimista (70%)": brl(total * 0.7) },
    clientes_esperando_resposta: { quantidade: e.length, maiores: e.slice(0, n).map(linha) },
    propostas_sem_retomada: { quantidade: semRetomada.length, maiores: [...semRetomada].sort((a: any, b: any) => num(b.valor) - num(a.valor)).slice(0, n).map((x: any) => `${x.cliente || x.titulo || "Proposta"} — ${brl(num(x.valor))} — há ${diasDesde(x.created_at)} dia(s)`) },
    leads_quentes_sem_contato: { quantidade: q.length, maiores: q.slice(0, n).map(linha) },
    oportunidades_paradas: { quantidade: p.length, maiores: p.slice(0, n).map(linha) },
    clientes_em_risco: { quantidade: emRisco.length, lista: emRisco.slice(0, n).map((c) => `${c.client} — ${brl(num(c.mrr))}`) },
  };
}

function telaRuptura(d: Dados, b: Base, agora: Date, n: number) {
  const contratos = d.contracts.filter((c) => !String(c.id).startsWith("venda-"));
  const dentro = (x: Date | null) => { if (!x) return false; const k = isoUTC(emBrasilia(x)); return (!b.de || k >= b.de) && (!b.ate || k <= b.ate); };
  const cancelados = contratos.filter((c) => c.status === "Cancelado");
  const noPeriodo = cancelados.filter((c) => dentro(dataDe(c.cancelledAt)));
  const ativos = contratos.filter((c) => c.status !== "Cancelado" && c.status !== "Perdido");
  const inadimplentes = contratos.filter((c) => c.status === "Inadimplente");
  const agrupar = (lista: any[], chave: (x: any) => string, campo: string) => {
    const m = new Map<string, { qtd: number; valor: number }>();
    for (const x of lista) { const k = chave(x) || "Não informado"; const r = m.get(k) ?? { qtd: 0, valor: 0 }; r.qtd += 1; r.valor += num(x[campo]); m.set(k, r); }
    return [...m.entries()].sort((x, y) => y[1].qtd - x[1].qtd || y[1].valor - x[1].valor).slice(0, 6).map(([k, r]) => `${k}: ${r.qtd} — ${brl(r.valor)}`);
  };

  // Tempo sem comprar
  const parse = (v: unknown) => { const t = String(v ?? "").trim(); const br = /^(\d{2})\/(\d{2})\/(\d{4})/.exec(t); return dataDe(br ? `${br[3]}-${br[2]}-${br[1]}T12:00:00Z` : t); };
  const norm = (v: unknown) => String(v ?? "").trim().toLowerCase();
  const clientes = new Map<string, { nome: string; ultima: Date; compras: number; valor: number }>();
  const ultimaDoProduto = new Map<string, Date>();
  const marca = (nome: string, x: Date | null, valor: number) => {
    const k = norm(nome);
    if (!k || !x || /^consumidor( final)?$/.test(k)) return;
    const r = clientes.get(k);
    if (!r) clientes.set(k, { nome, ultima: x, compras: 1, valor });
    else { r.compras += 1; r.valor += valor; if (x > r.ultima) r.ultima = x; }
  };
  for (const l of d.leads as any[]) {
    if (!isLeadWon(l.status)) continue;
    const em = diaDoGanhoISO(l);
    const x = parse(em ? `${em}T12:00:00Z` : l.date);
    marca(String(l.clientName || l.company || l.name || ""), x, num(l.value));
    if (x) for (const id of l.productIds || []) { const ant = ultimaDoProduto.get(String(id)); if (!ant || x > ant) ultimaDoProduto.set(String(id), x); }
  }
  for (const c of contratos) marca(String(c.client || ""), parse(c.date), num(c.mrr));
  const dias = (x: Date) => Math.max(0, Math.floor((agora.getTime() - x.getTime()) / 86400000));
  const lista = [...clientes.values()].map((c) => ({ ...c, dias: dias(c.ultima) })).sort((x, y) => y.dias - x.dias);
  const prazo = prazoInicialSemComprar(lista.map((c) => c.dias));
  const parados = lista.filter((c) => c.dias >= prazo);
  const produtos = d.products.filter((p: any) => p.active !== false).map((p: any) => { const u = ultimaDoProduto.get(String(p.id)); return { nome: p.name, dias: u ? dias(u) : null }; });
  const produtosParados = produtos.filter((p) => p.dias === null || p.dias >= prazo).sort((x, y) => (y.dias ?? 1e9) - (x.dias ?? 1e9));

  // Estoque (produtos com controle)
  const estoque = d.products.filter((p: any) => p.active !== false && (Number(p.stockMin) > 0 || Number(p.stockMax) > 0 || Number(p.currentStock) > 0))
    .map((p: any) => { const atual = Number(p.currentStock) || 0; const min = Number(p.stockMin) || 0; const falta = Math.max(0, min - atual); return { nome: p.name, atual, min, falta, custo: falta * (Number(p.cost) || 0), venda: falta * (Number(p.price) || 0) }; });
  const zerados = estoque.filter((p) => p.atual <= 0);
  const abaixo = estoque.filter((p) => p.atual > 0 && p.atual <= p.min);
  const criticos = [...zerados, ...abaixo].sort((x, y) => x.atual - y.atual || y.falta - x.falta);

  // Funil (negócios perdidos no período)
  const perdidos = b.leads.filter((l: any) => isLeadLost(l.status));
  const gargalo = b.funil.reduce<{ label: string; drop: number } | null>((m, e) => (e.drop !== null && e.drop > (m?.drop ?? -1) ? { label: e.label, drop: e.drop } : m), null);

  return {
    tempo_sem_comprar: {
      prazo_considerado_dias: prazo, clientes_com_compra: lista.length, clientes_parados: parados.length,
      valor_em_risco: brl(parados.reduce((s, c) => s + (c.compras > 0 ? c.valor / c.compras : 0), 0)),
      maiores_atrasos: parados.slice(0, n).map((c) => `${c.nome}: ${c.dias} dia(s) sem comprar, ${c.compras} compra(s), ${brl(c.valor)}`),
      cadastrados_sem_nenhuma_compra: d.clientes.filter((c: any) => !clientes.has(norm(c.name))).length,
      produtos_parados: produtosParados.length, exemplos_de_produtos: produtosParados.slice(0, n).map((p) => `${p.nome}: ${p.dias === null ? "nunca vendido" : `${p.dias} dia(s)`}`),
    },
    cancelamentos: contratos.length === 0 ? "a empresa não tem contratos cadastrados" : {
      no_periodo: noPeriodo.length, receita_recorrente_perdida: brl(soma(noPeriodo, "mrr")), taxa: `${pctDe(noPeriodo.length, ativos.length + noPeriodo.length)}%`,
      inadimplentes: `${inadimplentes.length}, ${brl(soma(inadimplentes, "mrr"))}`, cancelados_sem_data: cancelados.filter((c) => !c.cancelledAt).length,
      por_motivo: agrupar(noPeriodo, (c) => categoriaDoMotivo(c.cancelReason), "mrr"), por_plano: agrupar(noPeriodo, (c) => String(c.plan || "Sem plano"), "mrr"),
    },
    estoque: estoque.length === 0 ? "nenhum produto com controle de estoque" : {
      produtos_controlados: estoque.length, em_ruptura: zerados.length, abaixo_do_minimo: abaixo.length, custo_para_repor: brl(criticos.reduce((s, p) => s + p.custo, 0)), venda_parada: brl(criticos.reduce((s, p) => s + p.venda, 0)),
      criticos: criticos.slice(0, n).map((p) => `${p.nome}: ${p.atual} em estoque (mínimo ${p.min})`),
    },
    funil: {
      leads: b.leads.length, perdidos: perdidos.length, valor_perdido: brl(soma(perdidos, "value")), taxa_de_perda: `${pctDe(perdidos.length, b.leads.length)}%`,
      maior_gargalo: gargalo ? `${gargalo.label} (queda de ${gargalo.drop}%)` : "sem gargalo",
      etapas: b.funil.map((e) => `${e.label}: ${e.value}${e.drop !== null ? ` (queda ${e.drop}%)` : ""}`),
      por_motivo: agrupar(perdidos, (l) => categoriaDoMotivo(l.lost_reason), "value"),
      por_origem: agrupar(perdidos, (l) => String(l.source ?? "").trim(), "value"),
      por_vendedor: agrupar(perdidos, (l) => String(l.seller ?? "").trim(), "value"),
      maiores: [...perdidos].sort((x: any, y: any) => num(y.value) - num(x.value)).slice(0, Math.min(n, 8)).map((l: any) => `${nomeDoLead(l)} — ${brl(num(l.value))}`),
    },
  };
}

function telaInteligencia(d: Dados, b: Base) {
  const s = sinais(d, b);
  const canais = computeChannelRevenue(b.leads);
  const produtos = computeProductRevenue(d.proposals, d.proposalItems, d.products);
  const altos = b.leads.filter((l: any) => (l.scoreIA ?? 0) > 80);
  const baixos = b.leads.filter((l: any) => (l.scoreIA ?? 0) <= 80);
  const taxa = (x: any[]) => pctDe(x.filter((l: any) => l.status === "Fechado").length, x.length);
  const porDia = new Array(7).fill(0);
  d.proposals.filter((p: any) => p.status === "Aceita" && p.created_at).forEach((p: any) => { const i = emBrasilia(new Date(p.created_at)).getUTCDay(); if (Number.isFinite(i)) porDia[i]++; });
  const totalAceitas = porDia.reduce((a, c) => a + c, 0);
  const melhor = porDia.map((c, i) => ({ dia: DIAS_SEMANA[i], c, pct: pctDe(c, totalAceitas) })).sort((x, y) => y.c - x.c)[0];
  const primeira = new Map<string, number>();
  d.atividades.forEach((a: any) => { const t = new Date(a.date).getTime(); if (Number.isFinite(t) && (primeira.get(a.leadId) === undefined || t < primeira.get(a.leadId)!)) primeira.set(a.leadId, t); });
  const faixas = [{ nome: "Mesmo dia", min: 0, max: 1, fechados: 0, total: 0 }, { nome: "1 a 3 dias", min: 1, max: 3, fechados: 0, total: 0 }, { nome: "Acima de 3 dias", min: 3, max: Infinity, fechados: 0, total: 0 }];
  b.leads.forEach((l: any) => {
    const criado = new Date(l.created_at || "").getTime(); const t = primeira.get(l.id);
    if (!Number.isFinite(criado) || t === undefined) return;
    const dd = Math.max(0, (t - criado) / 86400000);
    const f = faixas.find((x) => dd >= x.min && dd < x.max);
    if (f) { f.total++; if (l.status === "Fechado") f.fechados++; }
  });
  const insights: string[] = [];
  const media = canais.reduce((a, c) => a + c.fechados, 0) / Math.max(canais.reduce((a, c) => a + c.leads, 0), 1) * 100;
  const canalTop = [...canais].filter((c) => c.leads >= 3).sort((x, y) => y.conversao - x.conversao)[0];
  if (canalTop && canalTop.conversao > media) insights.push(`Leads de ${canalTop.origem} convertem mais: ${canalTop.conversao}% contra ${um(media)}% de média.`);
  if (altos.length >= 3 && taxa(altos) > taxa(baixos)) insights.push(`Nota IA acima de 80 fecha ${taxa(altos)}% das vezes, contra ${taxa(baixos)}% dos demais.`);
  if (melhor && melhor.c >= 2) insights.push(`${melhor.pct}% das propostas aceitas foram criadas em ${melhor.dia}.`);
  if (faixas[0].total >= 3 && faixas[2].total >= 3 && pctDe(faixas[0].fechados, faixas[0].total) > pctDe(faixas[2].fechados, faixas[2].total)) insights.push(`Contato no mesmo dia fecha ${pctDe(faixas[0].fechados, faixas[0].total)}%, contra ${pctDe(faixas[2].fechados, faixas[2].total)}% depois de 3 dias.`);
  if (produtos[0]) insights.push(`${produtos[0].produto} lidera em receita: ${produtos[0].pct}% das propostas aceitas.`);
  const lista = acoes(d, s, s.enviadas);
  return {
    insights: insights.length ? insights : ["ainda não há dados suficientes para um insight"],
    acoes_recomendadas: lista.map(textoDaAcao),
    impacto_total_das_acoes: brl(lista.reduce((t, a) => t + a.valor, 0)),
    clientes: [
      ...(s.emRisco.length ? [`${s.emRisco.length} cliente(s) inadimplente(s), ${brl(soma(s.emRisco, "mrr"))} em risco.`] : []),
      `Nota IA acima de 80 fecha ${taxa(altos)}% (amostra de ${altos.length}), contra ${taxa(baixos)}% dos demais.`,
    ],
    vendas: [
      ...(b.salesRanking[0] ? [`${b.salesRanking[0].name} é quem mais vendeu: ${brl(b.salesRanking[0].total)}.`] : []),
      `${s.enviadas.length} proposta(s) aguardando aceite, ${brl(soma(s.enviadas, "valor"))}.`,
    ],
    marketing: canais.slice(0, 2).map((c) => `${c.origem}: ${c.leads} lead(s), ${c.conversao}% de conversão, ticket ${brl(c.ticketMedio)}.`),
    produtos: produtos.slice(0, 2).map((p) => `${p.produto}: ${brl(p.receita)} (${p.pct}%).`),
    tempo_ate_o_primeiro_contato: faixas.map((f) => `${f.nome}: ${f.total} lead(s), ${pctDe(f.fechados, f.total)}% de conversão`),
  };
}

export function montarPainelReceita(brutos: DadosBrutos, o: OpcoesPainel) {
  const agora = o.agora ?? new Date();
  const d = prepararDados(brutos, agora);
  const hoje = isoUTC(emBrasilia(agora));
  // Igual à tela: abre no mês atual; loja com vendas do Max Data abre em "todo o período".
  const semFiltro = o.tudo || (o.de === undefined && o.ate === undefined && d.leads.some((l: any) => l.source === "Max Data"));
  const de = semFiltro ? null : o.de === undefined ? `${hoje.slice(0, 8)}01` : o.de;
  const ate = semFiltro ? null : o.ate === undefined ? hoje : o.ate;
  const b = painelBase(d, de, ate, agora);
  const n = Math.min(Math.max(o.limite ?? 8, 1), 30);
  const telas: Record<string, unknown> = {};
  for (const t of o.telas) {
    if (t === "central") telas.central_de_receita = telaCentral(d, b, n);
    else if (t === "mapa") telas.mapa_da_receita = telaMapa(d, b, n);
    else if (t === "previsao") telas.previsao_e_decisao = telaPrevisao(d, b, o, n);
    else if (t === "vendedores") telas.vendedores = telaVendedores(d, b, agora);
    else if (t === "oportunidades") telas.oportunidades = telaOportunidades(d, b, n);
    else if (t === "vazamentos") telas.vazamentos_de_receita = telaVazamentos(d, n);
    else if (t === "ruptura") telas.ruptura = telaRuptura(d, b, agora, n);
    else if (t === "inteligencia") telas.inteligencia_aurora = telaInteligencia(d, b);
  }
  const avisos: string[] = [];
  if (d.lojaMaxdata) avisos.push("Loja com vendas do Max Data: no Mapa da Receita a tela usa o resumo do próprio ERP, que pode diferir destes números.");
  if (o.telas.includes("vazamentos")) avisos.push("Vazamentos olha a carteira inteira, sem filtro de período.");
  return {
    periodo: de || ate ? `${dataBR(de)} a ${dataBR(ate)}` : "todo o período",
    base: { leads_da_empresa: d.leads.length, leads_no_periodo: b.leads.length, contratos: d.contracts.length, propostas: d.proposals.length, produtos: d.products.length },
    telas, avisos,
  };
}

interface Deps {
  requireUserOrInternalService: any;
  resolveRequestedTenantId: (req: any, res: any) => Promise<string | null>;
  fetchAllRows: (sb: any, table: string, columns: string, filtros: (q: any) => any) => Promise<any[]>;
}

export async function carregarDadosDaReceita(sb: any, tenantId: string, fetchAllRows: Deps["fetchAllRows"]): Promise<DadosBrutos> {
  const ler = (tabela: string, extra?: (q: any) => any) => fetchAllRows(sb, tabela, "*", (q) => {
    const base = q.eq("tenant_id", tenantId);
    return (extra ? extra(base) : base).order("id", { ascending: true });
  });
  const semArquivados = (q: any) => q.is("arquivado_em", null);
  const [leads, contracts, proposals, proposalItems, products, clientes, atividades, funis, colaboradores, cargos] = await Promise.all([
    ler("leads"), ler("contracts"), ler("proposals", semArquivados), ler("proposal_items"), ler("products", semArquivados), ler("clientes"),
    ler("lead_activities", (q) => q.not("id", "like", "kommo-evt-*")), ler("crm_funis"), ler("colaboradores"), ler("cargos"),
  ]);
  return { leads, contracts, proposals, proposalItems, products, clientes, atividades, funis, colaboradores, cargos };
}

export function registerReceitaRoutes(app: Express, { requireUserOrInternalService, resolveRequestedTenantId, fetchAllRows }: Deps) {
  app.get("/api/receita/painel", requireUserOrInternalService, async (req: any, res: any) => {
    try {
      const tenantId = await resolveRequestedTenantId(req, res);
      if (!tenantId) return;
      const texto = (k: string) => (typeof req.query[k] === "string" ? (req.query[k] as string).trim() : "");
      const pedidas = texto("telas").toLowerCase().split(",").map((s) => s.trim()).filter(Boolean);
      const telas = !pedidas.length || pedidas.includes("todas") ? [...TELAS] : TELAS.filter((t) => pedidas.includes(t));
      if (!telas.length) return res.status(400).json({ error: `Tela não reconhecida. Use: ${TELAS.join(", ")} ou todas.` });
      const data = (k: string) => (/^\d{4}-\d{2}-\d{2}$/.test(texto(k)) ? texto(k) : undefined);
      const numero = (k: string) => (texto(k) !== "" && Number.isFinite(Number(texto(k))) ? Number(texto(k)) : undefined);
      const dados = await carregarDadosDaReceita(req.supabase, tenantId, fetchAllRows);
      return res.json(montarPainelReceita(dados, {
        telas, de: data("from"), ate: data("to"), tudo: texto("periodo") === "tudo",
        limite: numero("limite") ?? (telas.length > 2 ? 5 : 10),
        simConversao: numero("simConversao"), simRecuperar: numero("simRecuperar"), simNovosLeads: numero("simNovosLeads"),
      }));
    } catch (err: any) {
      console.error("[receita/painel]", err?.message);
      return res.status(500).json({ error: "Erro ao calcular a central de receita." });
    }
  });
}

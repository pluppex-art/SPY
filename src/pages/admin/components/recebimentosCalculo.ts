import { useEffect, useState } from "react";
import { PLUPPEX_TENANT_ID, supabase } from "../../../lib/supabase";

/** Um pagamento recebido de um cliente. Os valores são em reais; as datas, "AAAA-MM-DD". */
export type Pagamento = { id: string; data: string; valor: number; origem: string; obs?: string; auto?: boolean };

/** Proposta fechada com o cliente. Valores em reais. */
export type Proposta = { total: number; mensalidade: number; implementacao: number; parcelas: number };

/** Um cliente que paga o SPY. Os meses são "AAAA-MM". */
export type Cliente = {
  id: string;
  nome: string;
  /** responsável / dono (aparece como principal; vem da venda do CRM quando ligada) */
  contato?: string;
  tenantId?: string;
  /** primeiro mês em que paga alguma coisa (ex.: o mês de teste, R$ 300) */
  primeiroMes: string;
  valorPrimeiroMes: number;
  /** mês em que passa a pagar o valor cheio */
  inicioCheio: string;
  valorMensal: number;
  /** último mês cobrado, se o cliente sair */
  fimMes?: string;
  /** mês -> dia em que o pagamento foi marcado à mão ("AAAA-MM-DD"); vale além dos pagamentos abaixo */
  pagos: Record<string, string>;
  /** pagamentos registrados à mão (os do checkout, Stripe e Pix chegam sozinhos, pelo histórico de cobrança) */
  pagamentos?: Pagamento[];
  /** venda fechada (Ganho) no CRM que deu origem ao pagamento: o valor vendido entra como recebido na data do fechamento */
  leadGanhoId?: string;
  /** parceiro: não paga mensalidade (aparece na lista com o status "Parceiro", sem cobrança) */
  /** lead do CRM que ainda não virou venda fechada (só identifica o contato e mostra o estágio; não conta dinheiro) */
  leadId?: string;
  /** o valor da venda ligada é o total do CONTRATO (não dinheiro recebido): não conta como pagamento; o que entrou são as parcelas/entrada */
  contrato?: boolean;
  /** pagamentos automáticos (checkout, Stripe, Pix, marcação ou venda do CRM) que o master excluiu desta conta: não contam aqui, mas nada é apagado do histórico */
  ignorados?: string[];
  /** situação escolhida à mão (sobrepõe a automática): em teste, valor cheio ou cancelado; vale do mês atual em diante */
  situacao?: "teste" | "cheio" | "cancelado";
  parceiro?: boolean;
  /** como a proposta foi fechada: total, mensalidade (valor cheio) e implementação parcelada */
  proposta?: Proposta;
  obs?: string;
};

export const CHAVE = "integracoes_recebimentos_master"; // "integracoes_*" só admin/master enxerga
const MESES = ["janeiro", "fevereiro", "março", "abril", "maio", "junho", "julho", "agosto", "setembro", "outubro", "novembro", "dezembro"];
export const brl = (v: number) => v.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
export const mesAtual = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`; };
export const somaMeses = (m: string, n: number) => { const [a, b] = m.split("-").map(Number); const d = new Date(a, b - 1 + n, 1); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`; };
export const rotuloMes = (m: string) => { const [a, b] = m.split("-").map(Number); return `${MESES[b - 1]} de ${a}`; };
export const curtoMes = (m: string) => { const [a, b] = m.split("-").map(Number); return `${MESES[b - 1].slice(0, 3)}/${String(a).slice(2)}`; };
export const dataBR = (iso: string) => iso.slice(0, 10).split("-").reverse().join("/");

/** O que o cliente deve pagar no mês (0 = nada: ainda não começou ou já saiu). */
export function valorNoMes(c: Cliente, m: string): number {
  if (c.situacao && m >= mesAtual() && m >= c.primeiroMes) return c.situacao === "cancelado" ? 0 : c.situacao === "cheio" ? c.valorMensal : c.valorPrimeiroMes;
  if (m < c.primeiroMes || (c.fimMes && m > c.fimMes)) return 0;
  return m < c.inicioCheio ? c.valorPrimeiroMes : c.valorMensal;
}

const ROTULO_ORIGEM: Record<string, string> = { ganho: "Venda fechada no CRM (Ganho)", checkout_pix: "Checkout (Pix)", manual: "Marcado à mão", stripe: "Stripe", cartao: "Cartão", asaas: "Asaas" };
export const rotuloOrigem = (o: string) => ROTULO_ORIGEM[o] ?? o;

/** Pagamentos confirmados no sistema (checkout, Pix, Stripe, marcação do master), por empresa. Vêm do histórico de cobrança. */
export function usePagamentosAutomaticos(): { porEmpresa: Record<string, Pagamento[]>; pronto: boolean; recarregar: () => void } {
  const [porEmpresa, setPorEmpresa] = useState<Record<string, Pagamento[]>>({});
  const [pronto, setPronto] = useState(false);
  const [n, setN] = useState(0);
  useEffect(() => {
    if (!supabase) return;
    void supabase.from("billing_events").select("id, tenant_id, created_at, amount_cents, payload, gateway_ref").eq("type", "payment_confirmed").order("created_at", { ascending: true }).limit(2000)
      .then(({ data }) => {
        const m: Record<string, Pagamento[]> = {};
        for (const e of (data as any[]) || []) {
          if (!e.tenant_id || !(e.amount_cents > 0)) continue;
          const ref = String(e.gateway_ref || "");
          const origem = e.payload?.source ?? (/^PAYMENT/.test(ref) ? "asaas" : /^(in_|pi_|ch_|cartao)/.test(ref) ? "stripe" : "manual");
          (m[e.tenant_id] ||= []).push({ id: e.id, data: String(e.created_at).slice(0, 10), valor: e.amount_cents / 100, origem, auto: true });
        }
        setPorEmpresa(m);
        setPronto(true);
      });
  }, [n]);
  return { porEmpresa, pronto, recarregar: () => setN((x) => x + 1) };
}

/** Vendas fechadas (Ganho) do CRM do SPY: o que cada cliente comprou, com o valor e a data do fechamento. */
export type Ganho = { id: string; nome: string; empresa: string; valor: number; data: string };
export function useGanhosDoCrm(): { ganhos: Record<string, Ganho>; lista: Ganho[] } {
  const [lista, setLista] = useState<Ganho[]>([]);
  useEffect(() => {
    if (!supabase) return;
    void supabase.from("leads").select("id, name, company, value, closed_at").eq("tenant_id", PLUPPEX_TENANT_ID).eq("status", "Fechado").is("deleted_at", null).order("closed_at", { ascending: false }).limit(300)
      .then(({ data }) => setLista(((data as any[]) || []).map((l) => ({
        id: l.id, nome: String(l.name || "").trim(), empresa: String(l.company || "").trim(),
        valor: typeof l.value === "number" ? l.value : String(l.value ?? "").includes(",") ? Number(String(l.value).replace(/\./g, "").replace(",", ".")) || 0 : Number(l.value) || 0,
        data: String(l.closed_at || "").slice(0, 10),
      }))));
  }, []);
  return { ganhos: Object.fromEntries(lista.map((g) => [g.id, g])), lista };
}

export const normalizaNome = (t: string) => t.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9 ]/g, " ").replace(/\s+/g, " ").trim();

export const pagamentosDoCliente = (c: Cliente, auto: Record<string, Pagamento[]>, ganhos: Record<string, Ganho> = {}, incluirIgnorados = false): Pagamento[] => {
  const fora = new Set(incluirIgnorados ? [] : c.ignorados ?? []);
  const g = c.leadGanhoId ? ganhos[c.leadGanhoId] : undefined;
  const doGanho: Pagamento[] = g && g.valor > 0 && !c.contrato && !fora.has(`ganho-${g.id}`) ? [{ id: `ganho-${g.id}`, data: g.data || mesAtual() + "-01", valor: g.valor, origem: "ganho", obs: `venda de ${g.nome || g.empresa}`, auto: true }] : [];
  // A venda fechada e o pagamento que a confirmou (Pix do checkout, Stripe ou marcado à mão) são o mesmo dinheiro: conta uma vez só (a venda manda).
  const outros = [...(c.tenantId ? auto[c.tenantId] ?? [] : []), ...(c.pagamentos ?? [])].filter((p) => !fora.has(p.id));
  if (g && doGanho.length) { const i = outros.findIndex((p) => Math.abs(p.valor - g.valor) < 0.01); if (i >= 0) outros.splice(i, 1); }
  return [...doGanho, ...outros].sort((a, b) => a.data.localeCompare(b.data));
};

export type Alocacao = {
  /** mês -> como foi pago */
  pagos: Record<string, { data: string; origem: string; adiantado: boolean }>;
  recebido: number;
  /** quanto sobrou pago a mais (adiantado) além dos meses quitados */
  sobra: number;
  /** quanto já entrou para o primeiro mês ainda não quitado (pagamento incompleto) */
  parcial: number;
  /** último mês quitado, e o primeiro mês que volta a cobrar */
  pagoAte: string | null;
  voltaEm: string | null;
};

/**
 * Distribui o que o cliente pagou pelos meses, do primeiro em diante: cada mês consome o seu valor (teste ou cheio)
 * dos pagamentos mais antigos. Assim um pagamento grande (ex.: R$ 11.000) quita vários meses e mostra quando volta a cobrar.
 * Meses marcados à mão (campo "pagos") contam como quitados sem gastar o dinheiro dos pagamentos.
 */
export function alocar(c: Cliente, pagamentos: Pagamento[]): Alocacao {
  const hoje = mesAtual();
  const fila = pagamentos.map((p) => ({ ...p, resta: Math.round(p.valor * 100) }));
  const pagos: Alocacao["pagos"] = {};
  let i = 0;
  let pagoAte: string | null = null;
  let parcial = 0;
  for (let k = 0; k < 120; k++) {
    const m = somaMeses(c.primeiroMes, k);
    if (c.fimMes && m > c.fimMes) break;
    const v = Math.round(valorNoMes(c, m) * 100);
    if (v <= 0) continue;
    if (c.pagos[m]) { pagos[m] = { data: c.pagos[m], origem: "manual", adiantado: m > hoje }; pagoAte = m; continue; }
    const disponivel = fila.slice(i).reduce((t, p) => t + p.resta, 0);
    if (disponivel < v - 5) { parcial = disponivel; break; } // não fechou o mês (tolerância de 5 centavos: valores como 3.988 ÷ 6 não fecham em centavos exatos)
    let precisa = v; let ultima: (typeof fila)[number] | null = null;
    while (precisa > 0 && i < fila.length) {
      const usa = Math.min(fila[i].resta, precisa);
      if (usa > 0) ultima = fila[i];
      fila[i].resta -= usa; precisa -= usa;
      if (fila[i].resta <= 0) i++;
    }
    pagos[m] = { data: ultima?.data ?? "", origem: ultima?.origem ?? "manual", adiantado: m > hoje };
    pagoAte = m;
  }
  const sobra = fila.slice(i).reduce((t, p) => t + p.resta, 0) / 100;
  let voltaEm: string | null = null;
  if (pagoAte) for (let k = 1; k < 120; k++) { const m = somaMeses(pagoAte, k); if (c.fimMes && m > c.fimMes) break; if (valorNoMes(c, m) > 0) { voltaEm = m; break; } }
  return { pagos, recebido: pagamentos.reduce((t, p) => t + p.valor, 0), sobra, parcial: parcial / 100, pagoAte, voltaEm };
}

/**
 * O que entra de dinheiro de um cliente em um mês. Quem pagou vários meses de uma vez (ex.: 12 meses adiantados) conta o dinheiro
 * UMA vez, no mês em que pagou: os meses seguintes, já quitados, não somam de novo ("jaPagoEm"), e o mês do pagamento soma
 * os meses que ele adiantou ("adiantado").
 */
export function movimentoDoMes(c: Cliente, a: Alocacao, m: string): { previsto: number; recebido: number; adiantado: number; jaPagoEm: string | null } {
  const cheio = valorNoMes(c, m);
  const pg = a.pagos[m];
  const mesDoPag = pg?.data ? pg.data.slice(0, 7) : "";
  const jaPagoAntes = !!pg && !!mesDoPag && mesDoPag < m;
  const proprio = jaPagoAntes ? 0 : cheio;
  let adiantado = 0;
  for (const [k, v] of Object.entries(a.pagos)) if (k > m && v.data && v.data.slice(0, 7) === m) adiantado += valorNoMes(c, k);
  adiantado = Math.round(adiantado * 100) / 100;
  return { previsto: proprio + adiantado, recebido: (pg && !jaPagoAntes ? proprio : 0) + adiantado, adiantado, jaPagoEm: jaPagoAntes ? mesDoPag : null };
}

/** Como o valor de um mês se divide na proposta: mensalidade + parcela da implementação (quando há e ainda está no prazo). */
export function detalheDoMes(c: Cliente, m: string): { mensal: number; impl: number; parcela: number; parcelas: number } | null {
  const p = c.proposta;
  if (!p || m < c.primeiroMes) return null;
  const [a1, b1] = c.primeiroMes.split("-").map(Number); const [a2, b2] = m.split("-").map(Number);
  const parcela = (a2 - a1) * 12 + (b2 - b1) + 1;
  const n = Math.max(1, p.parcelas || 1);
  return { mensal: p.mensalidade, impl: p.implementacao > 0 && parcela <= n ? p.implementacao / n : 0, parcela, parcelas: n };
}

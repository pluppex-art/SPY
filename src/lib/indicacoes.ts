/**
 * Parcerias e indicações: o vendedor cadastra o parceiro (tabela `afiliados`), o parceiro divulga o link dele e cada
 * pessoa indicada vira uma linha em `indicacoes`, ligada ao lead. Aqui ficam só as contas, sem banco.
 */
import { nomeConfere, normNome } from "./sellerScope.js";
import { parseCurrencyBR } from "./utils.js";

export interface Parceiro {
  id: string;
  name: string;
  email?: string | null;
  phone?: string | null;
  pix_key?: string | null;
  code: string;
  commission_type: "fixo" | "percentual";
  commission_rate: number;
  status: "Ativo" | "Inativo";
  vendedor_id?: string | null;
  vendedor_nome?: string | null;
  created_at?: string;
}

export type StatusComissao = "Pendente" | "Aprovada" | "Paga" | "Cancelada";

export interface IndicacaoLinha {
  id: string;
  affiliate_id?: string | null;
  affiliate_code?: string | null;
  referrer_name: string;
  referred_name: string;
  referred_contact?: string | null;
  commission_value?: number | null;
  status: StatusComissao;
  date_indicated?: string | null;
  date_paid?: string | null;
  notes?: string | null;
  vendedor_id?: string | null;
  vendedor_nome?: string | null;
  lead_id?: string | null;
}

/** Código do link: primeiro nome + 5 caracteres ao acaso, para não repetir entre empresas. */
export function gerarCodigo(nome: string, aleatorio: () => number = Math.random): string {
  const base = normNome(nome).split(" ")[0]?.slice(0, 20) || "parceiro";
  const abc = "abcdefghjkmnpqrstuvwxyz23456789";
  let fim = "";
  for (let i = 0; i < 5; i++) fim += abc[Math.floor(aleatorio() * abc.length) % abc.length];
  return `${base}-${fim}`;
}

export const linkDoIndicador = (origem: string, code: string) => `${origem.replace(/\/+$/, "")}/indicacao/${encodeURIComponent(code)}`;

export type SituacaoVenda = "Virou cliente" | "Em negociação" | "Não fechou" | "Sem lead";

export function situacaoDaVenda(lead: any): SituacaoVenda {
  if (!lead) return "Sem lead";
  if (lead.status === "Fechado") return "Virou cliente";
  if (lead.status === "Perdido" || lead.status === "Desqualificado") return "Não fechou";
  return "Em negociação";
}

/** Comissão a sugerir: valor já gravado; senão, o combinado com o parceiro (percentual só quando a venda fechou). */
export function comissaoDe(ind: IndicacaoLinha, parceiro: Parceiro | undefined, lead: any): number {
  const gravada = Number(ind.commission_value) || 0;
  if (gravada > 0 || !parceiro) return gravada;
  if (parceiro.commission_type === "fixo") return Number(parceiro.commission_rate) || 0;
  if (situacaoDaVenda(lead) !== "Virou cliente") return 0;
  return Math.round(parseCurrencyBR(lead.value) * (Number(parceiro.commission_rate) || 0)) / 100;
}

/** O registro é deste vendedor? (quem tem cargo "só os próprios dados" vê apenas os seus) */
export function ehDoVendedor(r: { vendedor_id?: string | null; vendedor_nome?: string | null }, user: { id?: string; name?: string } | null | undefined): boolean {
  if (!user) return false;
  if (r.vendedor_id && r.vendedor_id === user.id) return true;
  return nomeConfere(r.vendedor_nome, user.name);
}

export interface IndicadoDoQuadro { id: string; leadId: string | null; nome: string; situacao: SituacaoVenda; valor: number }
export interface IndicadorDoQuadro { chave: string; nome: string; indicados: IndicadoDoQuadro[]; vendas: number; valor: number }
export interface VendedorDoQuadro { chave: string; nome: string; indicadores: IndicadorDoQuadro[]; indicados: number; vendas: number; valor: number }

/** Quadro do dashboard: vendedor → indicador → clientes indicados. `de`/`ate` filtram pela data da indicação. */
export function quadroPorVendedor(indicacoes: IndicacaoLinha[], leads: any[], de: string | null, ate: string | null): VendedorDoQuadro[] {
  const leadPorId = new Map((leads || []).map((l) => [l.id, l]));
  const vendedores: VendedorDoQuadro[] = [];
  for (const ind of indicacoes) {
    if (ind.status === "Cancelada") continue;
    const dia = String(ind.date_indicated || "").slice(0, 10);
    if (dia && ((de && dia < de) || (ate && dia > ate))) continue;
    const nomeVendedor = String(ind.vendedor_nome || "").trim() || "Sem vendedor";
    let v = vendedores.find((x) => x.nome === nomeVendedor || nomeConfere(x.nome, nomeVendedor));
    if (!v) { v = { chave: normNome(nomeVendedor), nome: nomeVendedor, indicadores: [], indicados: 0, vendas: 0, valor: 0 }; vendedores.push(v); }
    const chave = ind.affiliate_id || normNome(ind.referrer_name);
    let p = v.indicadores.find((x) => x.chave === chave);
    if (!p) { p = { chave, nome: ind.referrer_name, indicados: [], vendas: 0, valor: 0 }; v.indicadores.push(p); }
    const lead = ind.lead_id ? leadPorId.get(ind.lead_id) : undefined;
    const situacao = situacaoDaVenda(lead);
    const valor = situacao === "Virou cliente" ? parseCurrencyBR(lead.value) : 0;
    p.indicados.push({ id: ind.id, leadId: ind.lead_id || null, nome: ind.referred_name, situacao, valor });
    v.indicados += 1;
    if (situacao === "Virou cliente") { p.vendas += 1; p.valor += valor; v.vendas += 1; v.valor += valor; }
  }
  const ordem = (a: { valor: number; vendas: number }, b: { valor: number; vendas: number }) => b.valor - a.valor || b.vendas - a.vendas;
  for (const v of vendedores) v.indicadores.sort((a, b) => ordem(a, b) || b.indicados.length - a.indicados.length);
  return vendedores.sort((a, b) => ordem(a, b) || b.indicados - a.indicados);
}

export type ContatoDoSpy = { chave: string; tipo: "Lead" | "Cliente"; nome: string; telefone: string; email: string; empresa: string };

const semAcento = (t: string) => t.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();

/**
 * Quem já está no SPY e combina com o que foi digitado (nome, empresa, e-mail ou telefone), para preencher o indicado.
 * A mesma pessoa como cliente e como lead aparece uma vez só (vale o cliente).
 */
export function buscarContatos(clientes: any[], leads: any[], texto: string, maximo = 6): ContatoDoSpy[] {
  const q = semAcento(texto.trim());
  if (q.length < 2) return [];
  const digitos = /^[\d\s()+.-]+$/.test(q) ? q.replace(/\D/g, "") : "";
  const vistos = new Set<string>();
  const achados: ContatoDoSpy[] = [];
  for (const [tipo, lista] of [["Cliente", clientes], ["Lead", leads]] as const) {
    for (const r of lista || []) {
      const nome = String(r?.name ?? "").trim();
      const email = String(r?.email ?? "").trim();
      const empresa = String(r?.company ?? "").trim();
      let fone = String(r?.phone || r?.mobile_wa || "").replace(/\D/g, "");
      if (fone.length >= 12 && fone.startsWith("55")) fone = fone.slice(2);
      if (!nome || !(semAcento(`${nome} ${empresa} ${email}`).includes(q) || (digitos.length >= 4 && fone.includes(digitos)))) continue;
      const pessoa = fone || email.toLowerCase() || semAcento(nome);
      if (vistos.has(pessoa)) continue;
      vistos.add(pessoa);
      achados.push({ chave: `${tipo}:${r.id}`, tipo, nome, telefone: fone, email, empresa });
      if (achados.length >= maximo) return achados;
    }
  }
  return achados;
}

/** Deixa no PDF só o relatório pedido ("vendedores", "ruptura", "fluxo de caixa"…), tirado da área completa. */
import type { Relatorio } from "./relatorio.js";

/** Cada aba que entra: id, e opcionalmente só algumas tabelas ou cartões dela. */
type Parte = { aba: string; tabelas?: string[]; cards?: string[] };
type Recorte = { quando: RegExp; titulo: string; partes: Parte[] };

const inteira = (aba: string): Parte => ({ aba });

const RECORTES: Recorte[] = [
  { quando: /ruptura/, titulo: "de Ruptura", partes: [
    { aba: "vendas-ganhos", tabelas: ["Motivos de perda"], cards: ["Valor perdido"] },
    { aba: "vendas-contratos", cards: ["Cancelados no período"], tabelas: [] },
    { aba: "varejo-produtos", tabelas: ["Para repor"], cards: [] },
  ] },
  { quando: /mais.?vendid/, titulo: "de Produtos mais vendidos", partes: [{ aba: "varejo-produtos", tabelas: ["Mais vendidos"] }] },
  { quando: /estoque|reposi|repor/, titulo: "de Estoque", partes: [{ aba: "varejo-produtos", tabelas: ["Para repor"] }] },
  { quando: /vendedor|desempenho/, titulo: "de Vendedores", partes: [inteira("vendas-vendedores"), { aba: "varejo-vendedores", tabelas: ["Por vendedor"] }] },
  { quando: /perda|perdid|motivo/, titulo: "de Perdas", partes: [{ aba: "vendas-ganhos", tabelas: ["Motivos de perda"], cards: ["Valor perdido"] }] },
  { quando: /ganho|fechad/, titulo: "de Negócios ganhos", partes: [{ aba: "vendas-ganhos", tabelas: ["Negócios ganhos"], cards: ["Valor ganho"] }] },
  { quando: /funil|pipeline|etapa/, titulo: "do Funil", partes: [inteira("vendas-funil")] },
  { quando: /origem|origens/, titulo: "de Origens", partes: [inteira("vendas-origens")] },
  { quando: /proposta/, titulo: "de Propostas", partes: [inteira("vendas-propostas")] },
  { quando: /contrato/, titulo: "de Contratos", partes: [inteira("vendas-contratos")] },
  { quando: /atrasad|vencid|inadimpl/, titulo: "de Atrasados", partes: [{ aba: "operacoes-tarefas", tabelas: ["Tarefas atrasadas"], cards: ["Atrasadas"] }, inteira("financeiro-atrasados")] },
  { quando: /a.?receber|a.?pagar|contas/, titulo: "de Contas", partes: [inteira("financeiro-resumo"), inteira("financeiro-atrasados"), inteira("financeiro-contas")] },
  { quando: /reuni|agenda/, titulo: "de Agenda", partes: [inteira("operacoes-agenda")] },
  { quando: /fluxo/, titulo: "de Fluxo de caixa", partes: [inteira("financeiro-fluxo")] },
  { quando: /receita/, titulo: "de Receitas", partes: [inteira("financeiro-receitas")] },
  { quando: /despesa/, titulo: "de Despesas", partes: [inteira("financeiro-despesas")] },
  { quando: /resultado|dre\b/, titulo: "de Resultado", partes: [inteira("financeiro-resultado")] },
  { quando: /campanha|tr[aá]fego/, titulo: "de Campanhas", partes: [inteira("marketing-campanhas")] },
  { quando: /conte[uú]do/, titulo: "de Conteúdo", partes: [inteira("marketing-conteudo")] },
  { quando: /tarefa/, titulo: "de Tarefas", partes: [inteira("operacoes-tarefas")] },
  { quando: /ordem|ordens/, titulo: "de Ordens de serviço", partes: [inteira("operacoes-os")] },
];

/** Sem pedido conhecido, ou se a empresa não tiver aquela parte, o relatório sai inteiro. */
export function recortarRelatorio(r: Relatorio, pedido: string | null | undefined, abaId?: string): { relatorio: Relatorio; titulo?: string } {
  // Aba pedida pelo nome ("mensalidades", "corretores"…): vai inteira, com o título dela.
  if (abaId) {
    const areas = r.areas.flatMap((area) => {
      const abas = area.abas.filter((a) => a.id === abaId);
      return abas.length ? [{ ...area, abas }] : [];
    });
    if (areas.length) return { relatorio: { ...r, areas }, titulo: `de ${areas[0].abas[0].titulo}` };
  }
  const p = String(pedido || "").toLowerCase().replace(/_/g, " ");
  const recorte = p && RECORTES.find((x) => x.quando.test(p));
  if (!recorte) return { relatorio: r };
  const areas = r.areas.flatMap((area) => {
    const abas = area.abas.flatMap((aba) => {
      const parte = recorte.partes.find((x) => x.aba === aba.id);
      if (!parte) return [];
      const escolhe = <T extends { titulo: string }>(lista: T[], nomes?: string[]) => (nomes ? lista.filter((i) => nomes.includes(i.titulo)) : lista);
      const parcial = !!parte.tabelas || !!parte.cards;
      return [{ ...aba, tabelas: escolhe(aba.tabelas, parte.tabelas), cards: escolhe(aba.cards, parte.cards), graficos: parcial ? [] : aba.graficos }];
    });
    return abas.length ? [{ ...area, abas }] : [];
  });
  return areas.length ? { relatorio: { ...r, areas }, titulo: recorte.titulo } : { relatorio: r };
}

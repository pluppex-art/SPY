// Loja com vendas importadas do Max Data: os negócios ganhos no próprio sistema (WhatsApp, funil) somam ao PDV.
// Os leads de origem "Max Data" ficam de fora: são as mesmas vendas já contadas na importação.
import { prepararValor, somarLeads } from "../../lib/valorDoLead";

export function somarVendasDoCrm(leads: any[], proposals: any[], products: any[]) {
  const ganhos = leads.filter((l) => l.status === "Fechado" && l.source !== "Max Data");
  return { quantidade: ganhos.length, valor: somarLeads(ganhos, prepararValor(proposals, products)).total };
}

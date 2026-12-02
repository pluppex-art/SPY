/**
 * Produtos que poderiam ser vendidos a um cliente em implantação: compara quantas pessoas a empresa tem com quantas
 * vão usar o sistema e quais Assessores Secretos ficaram de fora. Só afirma o que os dados mostram. Vai para o
 * histórico do cliente (server/oportunidadeNoHistorico.ts); nada é oferecido ao cliente.
 */
export interface SituacaoDaVenda {
  /** `implementations.data.qtd_colaboradores` */
  pessoas?: unknown;
  /** `implementations.data.qtd_usuarios` */
  usuarios?: unknown;
  /** Módulos do ambiente do cliente; null enquanto não há ambiente (não dá para saber o que foi contratado). */
  modulos?: Record<string, unknown> | null;
}

export interface Oportunidade { id: "usuarios" | "agente_vendas" | "agente_interno"; titulo: string; porque: string }

const numero = (v: unknown): number => { const m = /\d+/.exec(String(v ?? "")); return m ? Number(m[0]) : 0; };

export function oportunidadesDaImplantacao(s: SituacaoDaVenda): Oportunidade[] {
  const pessoas = numero(s.pessoas), usuarios = numero(s.usuarios);
  const lista: Oportunidade[] = [];
  const fora = pessoas && usuarios ? Math.max(0, pessoas - usuarios) : 0;
  if (fora > 0) {
    lista.push({ id: "usuarios", titulo: "Usuários adicionais",
      porque: `${pessoas} pessoas na empresa e ${usuarios} ${usuarios === 1 ? "usuário" : "usuários"} no sistema: ${fora} ${fora === 1 ? "pessoa fica" : "pessoas ficam"} de fora.` });
  }
  if (s.modulos) {
    if (s.modulos.agente_secreto !== true) {
      lista.push({ id: "agente_vendas", titulo: "Assessor Secreto de Vendas", porque: "Não está no ambiente: acompanha as conversas de venda no WhatsApp e alimenta o funil sozinho." });
    }
    // Sozinho na empresa, não há grupo de equipe para acompanhar.
    if (s.modulos.agente_interno !== true && pessoas !== 1) {
      lista.push({ id: "agente_interno", titulo: "Assessor Secreto Interno", porque: `Não está no ambiente: acompanha os grupos da equipe${pessoas > 1 ? ` (são ${pessoas} pessoas)` : ""}.` });
    }
  }
  return lista;
}

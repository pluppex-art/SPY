// Monta o envio do contrato a partir da proposta aceita: dados que o cliente digitou + valores dos itens.
import { getProposalDiscountRatio, getProposalMonthlyTotal, getProposalOneTimeTotal, OPEN_ENDED_BATCH_CYCLES } from "../../../lib/saleCalculator";

const centavos = (v: number) => Math.round(v * 100) / 100;

export function contratoDaProposta(proposta: any, itens: any[], clienteCadastrado?: any, lead?: any) {
  const aceite = proposta.condicoes?.aceite ?? {};
  const documento: string = proposta.aceite_documento || clienteCadastrado?.documento || "";
  const empresa = documento.replace(/\D/g, "").length === 14;
  const nome: string = proposta.aceite_nome || proposta.decisor_nome || proposta.cliente || "";
  const razaoSocial: string = aceite.razaoSocial || (empresa || !proposta.aceite_nome ? proposta.cliente : nome) || nome;

  const recorrentes = itens.filter((i) => i.billing_type !== "one_time");
  const desconto = itens.length ? getProposalDiscountRatio(proposta.valor, itens) : 1;
  const mensalidade = centavos(getProposalMonthlyTotal(itens) * desconto);
  const unico = centavos(getProposalOneTimeTotal(itens) * desconto);
  const meses = Math.max(0, ...recorrentes.map((i) => Number(i.contract_months) || 0)) || Number.parseInt(proposta.condicoes?.prazoContratoMeses, 10) || 0;
  // Num item recorrente a quantidade é ciclos × unidades.
  const ciclos = recorrentes.length === 1 ? Number(recorrentes[0].contract_months) || OPEN_ENDED_BATCH_CYCLES : 0;
  const usuarios = ciclos ? Number(recorrentes[0].quantidade) / ciclos : 0;
  const dia = proposta.pagamento?.diaFixoVencimento === false ? 0 : Number(proposta.pagamento?.diaDoMes) || 0;

  const cliente = {
    name: razaoSocial,
    documento,
    logradouro: aceite.endereco || clienteCadastrado?.logradouro,
    ...(aceite.endereco ? {} : { numero: clienteCadastrado?.numero, complemento: clienteCadastrado?.complemento, bairro: clienteCadastrado?.bairro }),
    cep: aceite.cep || clienteCadastrado?.cep,
    city: aceite.cidade || clienteCadastrado?.city,
    state: aceite.uf || clienteCadastrado?.state,
    email: aceite.email || clienteCadastrado?.email || lead?.email || "",
    phone: aceite.telefone || lead?.phone || clienteCadastrado?.phone || "",
  };
  const endereco = [cliente.logradouro, cliente.numero, cliente.complemento, cliente.bairro, cliente.cep && `CEP ${cliente.cep}`, [cliente.city, cliente.state].filter(Boolean).join(" - ")].filter(Boolean).join(", ");

  return {
    cliente,
    nome,
    responsavel: empresa ? nome : "",
    mensalidade: mensalidade || undefined,
    meses: meses || undefined,
    valores: {
      ...(Number.isInteger(usuarios) && usuarios > 0 ? { usuarios } : {}),
      ...(dia >= 1 && dia <= 31 ? { vencimento: dia } : {}),
    },
    unico,
    /** Linhas impressas no documento quando a empresa não tem contrato próprio. */
    contratante: ([
      [empresa ? "Razão social" : "Nome", razaoSocial],
      [empresa ? "CNPJ" : "CPF", documento],
      ["Responsável", empresa ? nome : ""],
      ["Endereço", endereco],
      ["E-mail", cliente.email],
    ] as [string, string][]).filter(([, v]) => v),
  };
}

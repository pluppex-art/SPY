/**
 * "Primeiros passos" de uma empresa nova: o que fazer depois de entrar, na ordem, e o que já está feito.
 * Cada passo é conferido pelos dados da empresa (não há caixinha para marcar na mão).
 */
export interface SituacaoDaEmpresa {
  temDadosDaEmpresa: boolean;
  pessoas: number;
  funis: number;
  produtos: number;
  clientes: number;
  temAgenteDeVendas: boolean;
  temAgenteInterno: boolean;
  /** Falso quando o Assessor está escondido da empresa: o passo de contratar não aparece. */
  ofereceAgente?: boolean;
  /** Situação do WhatsApp de cada pessoa que já tem sessão ("CONNECTED", "DISCONNECTED"…). */
  sessoes: string[];
}

export interface PrimeiroPasso { id: string; titulo: string; comoFazer: string; botao: string; destino: string; feito: boolean }

/** Só empresas criadas a partir daqui veem o quadro: quem já usa o sistema não é interrompido. */
export const PRIMEIROS_PASSOS_DESDE = "2026-11-28";

export function primeirosPassos(s: SituacaoDaEmpresa): PrimeiroPasso[] {
  const passos: PrimeiroPasso[] = [
    { id: "empresa", titulo: "Confira os dados da empresa", comoFazer: "Veja se razão social, CNPJ e endereço estão certos.", botao: "Abrir dados", destino: "/app/configuracoes/empresa/dados", feito: s.temDadosDaEmpresa },
    { id: "equipe", titulo: "Cadastre a sua equipe", comoFazer: "Adicione cada pessoa. Quem vende precisa do cargo Vendedor para usar o Assessor Secreto.", botao: "Abrir equipe", destino: "/app/equipe", feito: s.pessoas >= 2 },
    { id: "funil", titulo: "Confira o funil de vendas", comoFazer: "O funil nasce pelo seu estilo de venda. Ajuste as etapas se precisar.", botao: "Abrir funil", destino: "/app/configuracoes/crm/funis", feito: s.funis > 0 },
    { id: "produtos", titulo: "Cadastre os seus produtos", comoFazer: "Com os produtos e preços, o sistema reconhece o que o cliente pediu.", botao: "Abrir produtos", destino: "/app/produtos", feito: s.produtos > 0 },
  ];
  if (!s.temAgenteDeVendas && !s.temAgenteInterno) {
    if (s.ofereceAgente !== false) passos.push({ id: "agente", titulo: "Adicione o Assessor Secreto", comoFazer: "Ele acompanha as conversas de venda no WhatsApp, cadastra e move os clientes sozinho. É um módulo à parte.", botao: "Ver como adicionar", destino: "/app/modulos", feito: false });
  } else {
    passos.push(
      { id: "sessao", titulo: "Crie a sessão do Assessor Secreto", comoFazer: `Em Equipe, abra a pessoa, vá em Assessores Secretos e toque em Criar sessão.${s.temAgenteInterno ? " A mesma sessão serve para o Agente Interno." : ""}`, botao: "Abrir equipe", destino: "/app/equipe", feito: s.sessoes.length > 0 },
      { id: "conectar", titulo: "Conecte o WhatsApp pelo QR code", comoFazer: "Na mesma tela, toque em Conectar WhatsApp e leia o QR code com o celular da pessoa.", botao: "Abrir equipe", destino: "/app/equipe", feito: s.sessoes.includes("CONNECTED") },
    );
  }
  passos.push({ id: "cliente", titulo: "Veja o primeiro cliente no funil", comoFazer: "Os clientes aparecem na Central de Vendas. Você também pode cadastrar um na mão.", botao: "Abrir Central de Vendas", destino: "/app/crm/pipeline", feito: s.clientes > 0 });
  return passos;
}

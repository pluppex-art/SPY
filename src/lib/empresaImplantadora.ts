/**
 * A empresa que implanta o S.P.Y. nos clientes (a dona do sistema). Só o chatbot DELA pode abrir implementação
 * e criar empresa nova: o chatbot é vendido a qualquer cliente, e o fluxo dele é editado pelo próprio cliente.
 * Sem imports: o navegador e o servidor usam o mesmo arquivo.
 */
export const EMPRESA_IMPLANTADORA = "27ef95ee-84dd-499e-9f25-cd9baecb5fe4";

export const empresaImplanta = (tenantId: string | null | undefined): boolean => tenantId === EMPRESA_IMPLANTADORA;

// Quantas pessoas do cliente vão usar o sistema (leads.customFields.qtd_usuarios). O Assessor Secreto
// anota o que o cliente disser e marca a origem; número digitado por uma pessoa ele não troca.
type Campos = Record<string, unknown>;
const objeto = (c: unknown): Campos => (c && typeof c === "object" && !Array.isArray(c) ? (c as Campos) : {});

export function usuariosDoLead(customFields: unknown): { qtd: number; peloAssessor: boolean } | null {
  const c = objeto(customFields);
  const qtd = Math.floor(Number(c.qtd_usuarios));
  return qtd > 0 ? { qtd, peloAssessor: c.qtd_usuarios_origem === "assessor" } : null;
}

/** Valor digitado na tela: vazio ou zero apaga; o resto mantém os outros campos. */
export function comUsuarios(customFields: unknown, digitado: string): Campos {
  const { qtd_usuarios: _q, qtd_usuarios_origem: _o, ...resto } = objeto(customFields);
  const qtd = Math.floor(Number(digitado));
  return qtd > 0 ? { ...resto, qtd_usuarios: qtd } : resto;
}

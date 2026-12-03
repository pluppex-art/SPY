/**
 * Etiqueta "Indicação <nome>": o Assessor Secreto (n8n) grava em leads.customFields.indicacao
 * quando há indicação cadastrada para o lead ou quando a conversa cita quem indicou.
 */
export interface EtiquetaIndicacao {
  nome: string;
  /** true: existe cadastro em Parcerias e Indicações; false: só foi citado na conversa. */
  cadastrada: boolean;
}

export function etiquetaIndicacao(customFields: unknown): EtiquetaIndicacao | null {
  const dado = (customFields as { indicacao?: { nome?: unknown; cadastrada?: unknown } } | null | undefined)?.indicacao;
  const nome = typeof dado?.nome === "string" ? dado.nome.trim() : "";
  return nome ? { nome, cadastrada: dado!.cadastrada === true } : null;
}

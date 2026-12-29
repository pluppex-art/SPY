/** Dia do vencimento em "aaaa-mm-dd": usa a data normalizada do banco ou lê "dd/mm/aaaa". Vazio quando não dá para saber. */
export function vencimentoIso(e: { date_normalized?: string | null; date?: string | null }): string {
  const n = String(e.date_normalized ?? "").slice(0, 10);
  if (/^\d{4}-\d{2}-\d{2}$/.test(n)) return n;
  const m = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(String(e.date ?? "").trim());
  return m ? `${m[3]}-${m[2]}-${m[1]}` : "";
}

/**
 * Status que a pessoa vê: lançamento "A Vencer" (ou "Pendente") cujo vencimento já passou é "Atrasado" sem ninguém precisar
 * trocar à mão. Só muda o que aparece; o banco guarda o status como foi gravado. Pago e os demais ficam como estão.
 */
export function statusEfetivo(status: string, vencimento: string, hojeIso: string): string {
  if ((status === "A Vencer" || status === "Pendente") && vencimento && vencimento < hojeIso) return "Atrasado";
  return status;
}

/** Hoje no fuso de Brasília, em "aaaa-mm-dd". */
export function hojeBrasilia(agora: Date = new Date()): string {
  return agora.toLocaleDateString("en-CA", { timeZone: "America/Sao_Paulo" });
}

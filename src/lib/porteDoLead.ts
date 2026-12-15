// Porte da empresa do lead pelo número de colaboradores (customFields.colaboradores, preenchido pelo vendedor).
// "Menos de 5" e "5 ou mais" (a ata fala em "abaixo de 5, acima de 5"; 5 exato conta como "5 ou mais").
export const PORTE_MENOS_5 = "Menos de 5";
export const PORTE_5_OU_MAIS = "5 ou mais";
export const PORTES = [PORTE_MENOS_5, PORTE_5_OU_MAIS] as const;

export function leadColaboradores(l: any): number | null {
  const raw = l?.customFields?.colaboradores;
  if (raw === undefined || raw === null || raw === "") return null;
  const n = Number(String(raw).replace(/\D/g, ""));
  return Number.isFinite(n) && String(raw).replace(/\D/g, "") !== "" ? n : null;
}

/** Porte do lead; vazio quando o vendedor ainda não informou a quantidade de colaboradores. */
export function leadPorte(l: any): string {
  const n = leadColaboradores(l);
  if (n === null) return "";
  return n < 5 ? PORTE_MENOS_5 : PORTE_5_OU_MAIS;
}

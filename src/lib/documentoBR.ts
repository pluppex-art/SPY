// CPF e CNPJ: conferência dos dígitos. Usado pelo servidor e pelas telas públicas.
export function documentoValido(raw: string): boolean {
  const d = String(raw || "").replace(/\D/g, "");
  if (/^(\d)\1+$/.test(d)) return false;
  const dig = (base: string, pesos: number[]) => {
    const s = base.split("").reduce((a, c, i) => a + Number(c) * pesos[i], 0) % 11;
    return s < 2 ? 0 : 11 - s;
  };
  if (d.length === 11) {
    const p1 = dig(d.slice(0, 9), [10, 9, 8, 7, 6, 5, 4, 3, 2]);
    const p2 = dig(d.slice(0, 9) + p1, [11, 10, 9, 8, 7, 6, 5, 4, 3, 2]);
    return d.endsWith(`${p1}${p2}`);
  }
  if (d.length === 14) {
    const p1 = dig(d.slice(0, 12), [5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2]);
    const p2 = dig(d.slice(0, 12) + p1, [6, 5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2]);
    return d.endsWith(`${p1}${p2}`);
  }
  return false;
}

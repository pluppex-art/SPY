/** Rótulo curto de eixo em reais: 900, 1,5k, 2k. Só mostra decimal quando o arredondamento repetiria o rótulo vizinho. */
export function eixoMoeda(v: number): string {
  const n = Number(v) || 0;
  const abs = Math.abs(n);
  if (abs < 1000) return String(Math.round(n));
  const k = n / 1000;
  const txt = Number.isInteger(k) ? String(k) : k.toFixed(1).replace(".", ",");
  return `${txt}k`;
}

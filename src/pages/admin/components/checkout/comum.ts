import { apiFetch } from "../../../../lib/apiClient";

export const campo = "w-full bg-[var(--color-surface)] border border-[var(--color-border-default)] rounded-lg px-2.5 py-1.5 text-xs text-[var(--color-text-primary)] outline-none focus:border-[var(--color-primary-blue)]";
export const rotulo = "block text-xs font-semibold text-[var(--color-text-muted)]";

export async function call<T = any>(method: string, url: string, body?: unknown): Promise<T> {
  const res = await apiFetch(url, { method, headers: { "Content-Type": "application/json" }, body: body === undefined ? undefined : JSON.stringify(body) });
  const json = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(json?.error || `Erro ${res.status}`);
  return json as T;
}

/** Centavos -> o que aparece no campo de preço ("985,00"). */
export const emReais = (centavos: number | null | undefined) => ((Number(centavos) || 0) / 100).toFixed(2).replace(".", ",");

/** Executa uma gravação, avisa o resultado e recarrega; devolve se deu certo. */
export type Rodar = (fn: () => Promise<unknown>, ok: string) => Promise<boolean>;

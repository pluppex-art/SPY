/**
 * Comprovantes de pagamento que o Assessor Secreto (n8n) grava em leads.customFields.comprovantes.
 * O arquivo, quando guardado, fica no bucket privado "finance" em <empresa>/comprovantes/...
 */
export interface Comprovante {
  valor: number | null;
  /** data e hora como aparecem no comprovante; sem elas, o horário em que chegou */
  quando: string;
  pagador: string;
  /** caminho no Storage; vazio quando o arquivo não foi guardado */
  caminho: string;
  estornado: boolean;
}

const texto = (v: unknown) => (typeof v === "string" ? v.trim() : "");

export function lerComprovantes(customFields: unknown): Comprovante[] {
  const lista = (customFields as { comprovantes?: unknown } | null | undefined)?.comprovantes;
  if (!Array.isArray(lista)) return [];
  return lista
    .filter((c): c is Record<string, unknown> => !!c && typeof c === "object")
    .map((c) => {
      const valor = Number(c.valor);
      const chegou = new Date(texto(c.criado_em));
      const caminho = texto(c.path);
      return {
        valor: Number.isFinite(valor) && valor > 0 ? valor : null,
        quando: texto(c.quando) || texto(c.data) || (Number.isNaN(chegou.getTime()) ? "" : chegou.toLocaleString("pt-BR", { dateStyle: "short", timeStyle: "short" })),
        pagador: texto(c.pagador),
        caminho: caminho === "-" ? "" : caminho,
        estornado: c.estornado === true,
      };
    });
}

/** Acrescenta um comprovante enviado à mão (ex.: recebido pelo WhatsApp), sem tocar nos demais campos do negócio. */
export function comComprovante(
  customFields: unknown,
  novo: { path: string; valor?: number | null; pagador?: string; quando?: string; estornado?: boolean; nome?: string },
  agora = new Date(),
): Record<string, unknown> {
  const base = customFields && typeof customFields === "object" && !Array.isArray(customFields) ? (customFields as Record<string, unknown>) : {};
  const lista = Array.isArray(base.comprovantes) ? base.comprovantes : [];
  const item: Record<string, unknown> = { path: novo.path, criado_em: agora.toISOString(), manual: true };
  if (novo.valor && novo.valor > 0) item.valor = novo.valor;
  if (novo.pagador) item.pagador = novo.pagador;
  if (novo.quando) item.quando = novo.quando;
  if (novo.estornado) item.estornado = true;
  if (novo.nome) item.nome = novo.nome;
  return { ...base, comprovantes: [...lista, item] };
}

/** Soma o que foi comprovado (estornos ficam de fora) e compara com o valor da venda. */
export function conferirComVenda(comprovantes: Comprovante[], valorVenda: number): { comprovado: number; falta: number; confere: boolean } {
  const comprovado = Math.round(comprovantes.filter((c) => !c.estornado).reduce((t, c) => t + (c.valor ?? 0), 0) * 100) / 100;
  const falta = Math.max(0, Math.round((valorVenda - comprovado) * 100) / 100);
  return { comprovado, falta, confere: valorVenda > 0 && comprovado > 0 && falta === 0 };
}

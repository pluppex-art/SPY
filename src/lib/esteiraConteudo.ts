/**
 * Campos de produção do cartão de conteúdo (Marketing › Conteúdo). Ficam em marketing_content.extras,
 * sem coluna nova no banco. São internos: não entram na "versão" que o cliente aprova.
 */
export type ParaQuem = "" | "pessoal" | "spy" | "cliente";

export const ROTULO_PARA_QUEM: Record<Exclude<ParaQuem, "">, string> = {
  pessoal: "Pluppex (pessoal)",
  spy: "Marca SPY",
  cliente: "Cliente",
};

export interface ResultadoConteudo { alcance: number; salvamentos: number; cliques: number; leads: number }

export interface CamposEsteira {
  paraQuem: ParaQuem;
  gancho: string;
  legenda: string;
  linkVideo: string;
  linkPost: string;
  resultado: ResultadoConteudo;
}

export const LIMITE_GANCHO = 300;
export const LIMITE_LEGENDA = 2200;
export const LIMITE_LINK = 500;

const CAMPOS_RESULTADO: (keyof ResultadoConteudo)[] = ["alcance", "salvamentos", "cliques", "leads"];

export function textoLimitado(v: unknown, max: number): string {
  return typeof v === "string" ? v.slice(0, max) : "";
}

/** Só aceita endereço http(s). Vazio ou inválido volta "" (nunca javascript: ou texto solto). */
export function linkValido(v: unknown): string {
  if (typeof v !== "string") return "";
  const s = v.trim().slice(0, LIMITE_LINK);
  if (!s) return "";
  try {
    const u = new URL(/^https?:\/\//i.test(s) ? s : `https://${s}`);
    return u.protocol === "http:" || u.protocol === "https:" ? u.toString() : "";
  } catch { return ""; }
}

export function numeroDoResultado(v: unknown): number {
  const n = typeof v === "string" ? Number(v.replace(/\./g, "").replace(",", ".")) : Number(v);
  return Number.isFinite(n) && n > 0 ? Math.min(Math.round(n), 1_000_000_000) : 0;
}

export function lerResultado(raw: any): ResultadoConteudo {
  const r = raw && typeof raw === "object" ? raw : {};
  const out = { alcance: 0, salvamentos: 0, cliques: 0, leads: 0 };
  for (const k of CAMPOS_RESULTADO) out[k] = numeroDoResultado(r[k]);
  return out;
}

/** extras (qualquer coisa que esteja no banco) -> campos válidos da esteira. */
export function lerCamposEsteira(extras: any): CamposEsteira {
  const e = extras && typeof extras === "object" ? extras : {};
  return {
    paraQuem: e.paraQuem === "pessoal" || e.paraQuem === "spy" || e.paraQuem === "cliente" ? e.paraQuem : "",
    gancho: textoLimitado(e.gancho, LIMITE_GANCHO),
    legenda: textoLimitado(e.legenda, LIMITE_LEGENDA),
    linkVideo: linkValido(e.linkVideo),
    linkPost: linkValido(e.linkPost),
    resultado: lerResultado(e.resultado),
  };
}

/** Cartão da tela -> o que vai gravar em extras (já saneado). */
export function camposParaGravar(task: any): CamposEsteira {
  return lerCamposEsteira({
    paraQuem: task?.paraQuem, gancho: task?.gancho, legenda: task?.legenda,
    linkVideo: task?.linkVideo, linkPost: task?.linkPost, resultado: task?.resultado,
  });
}

/** Quantos dos itens de produção estão preenchidos (para mostrar no cartão). */
export function itensDaEsteira(c: CamposEsteira): { feitos: number; total: number } {
  const lista = [c.gancho, c.legenda, c.linkVideo, c.linkPost];
  return { feitos: lista.filter(Boolean).length, total: lista.length };
}

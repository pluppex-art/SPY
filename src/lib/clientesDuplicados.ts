/** Regras únicas para achar cliente repetido na base (mesmo documento, e-mail, telefone ou nome). Usado no cadastro manual, no lead ganho, na importação e na tela "Unificar duplicados". */

export type ClienteLike = { id: string; name?: string | null; email?: string | null; phone?: string | null; documento?: string | null; created_at?: string | null };

const digitos = (v: unknown) => String(v ?? "").replace(/\D/g, "");
export const docKey = (v: unknown) => { const d = digitos(v); return d.length === 11 || d.length === 14 ? `doc:${d}` : ""; };
export const emailKey = (v: unknown) => { const e = String(v ?? "").trim().toLowerCase(); return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e) ? `email:${e}` : ""; };
/** Telefone: DDD + 8 últimos dígitos (vale com ou sem +55 e o 9). Sem DDD fica "tel:?" e é resolvido por `chaveadorDe`. */
export const phoneKey = (v: unknown) => {
  let d = digitos(v);
  if (d.length >= 12 && d.startsWith("55")) d = d.slice(2);
  d = d.replace(/^0+/, "");
  return d.length >= 10 ? `tel:${d.slice(0, 2)}${d.slice(-8)}` : d.length >= 8 ? `tel:?${d.slice(-8)}` : "";
};
const SEM_ACENTO = /[\u0300-\u036f]/g;
const nomeNorm = (v: unknown) => String(v ?? "").normalize("NFD").replace(SEM_ACENTO, "").toLowerCase().replace(/[^a-z0-9 ]/g, " ").replace(/\s+/g, " ").trim();
/** Nome só vale como chave quando é específico (2+ palavras ou 6+ letras): evita juntar "Luzia" com outra "Luzia". */
export const nameKey = (v: unknown) => { const n = nomeNorm(v); return n.length >= 6 || n.split(" ").length >= 2 ? `nome:${n}` : ""; };

export type Motivo = "documento" | "e-mail" | "telefone" | "nome";
const ROTULO: Record<string, Motivo> = { doc: "documento", email: "e-mail", tel: "telefone", nome: "nome" };
/** Chaves de cada cadastro, olhando a lista inteira: número SEM DDD só é juntado a um com DDD quando existe um único DDD possível. */
function chaveadorDe(todos: Partial<ClienteLike>[]) {
  const ddds = new Map<string, Set<string>>();
  for (const c of todos) {
    const k = phoneKey(c.phone);
    if (!k || k[4] === "?") continue;
    const fim = k.slice(-8);
    (ddds.get(fim) ?? ddds.set(fim, new Set()).get(fim)!).add(k.slice(4, 6));
  }
  const telefone = (v: unknown) => {
    const k = phoneKey(v);
    const possiveis = k[4] === "?" ? ddds.get(k.slice(-8)) : undefined;
    return possiveis?.size === 1 ? `tel:${[...possiveis][0]}${k.slice(-8)}` : k;
  };
  return {
    telefone,
    chavesDe: (c: Partial<ClienteLike>) => [docKey(c.documento), emailKey(c.email), telefone(c.phone), nameKey(c.name)].filter(Boolean),
  };
}

/** Procura na lista um cliente que seja o mesmo do candidato. Documento, e-mail e telefone são fortes; o nome só conta junto de outro dado igual ou quando o candidato não tem nenhum outro dado. */
export function acharDuplicado<T extends ClienteLike>(lista: T[], candidato: Partial<ClienteLike>, ignorarId?: string): { cliente: T; motivo: Motivo } | null {
  const { telefone, chavesDe } = chaveadorDe([...lista.filter((c) => c.id !== ignorarId), candidato]);
  const fortes = [docKey(candidato.documento), emailKey(candidato.email), telefone(candidato.phone)].filter(Boolean);
  const nome = nameKey(candidato.name);
  for (const c of lista) {
    if (ignorarId && c.id === ignorarId) continue;
    const dele = chavesDe(c);
    const k = fortes.find((x) => dele.includes(x));
    if (k) return { cliente: c, motivo: ROTULO[k.split(":")[0]] };
    if (nome && dele.includes(nome) && fortes.length === 0) return { cliente: c, motivo: "nome" };
  }
  return null;
}

export type GrupoDuplicado<T> = { id: string; itens: T[]; motivos: Motivo[]; forte: boolean };

/** Agrupa os repetidos da lista inteira (união dos que compartilham documento, e-mail, telefone ou nome). "forte" = há documento, e-mail ou telefone em comum; só nome em comum precisa de conferência. */
export function agruparDuplicados<T extends ClienteLike>(lista: T[]): GrupoDuplicado<T>[] {
  const pai = new Map<string, string>();
  const raiz = (x: string): string => { let r = x; while (pai.get(r) !== r) r = pai.get(r)!; while (pai.get(x) !== r) { const n = pai.get(x)!; pai.set(x, r); x = n; } return r; };
  lista.forEach((c) => pai.set(c.id, c.id));
  const { chavesDe } = chaveadorDe(lista);
  const dono = new Map<string, string>();
  const viaForte = new Set<string>();
  for (const c of lista) {
    for (const k of chavesDe(c)) {
      const outro = dono.get(k);
      if (outro === undefined) { dono.set(k, c.id); continue; }
      pai.set(raiz(c.id), raiz(outro));
      if (!k.startsWith("nome:")) viaForte.add(k);
    }
  }
  const grupos = new Map<string, T[]>();
  for (const c of lista) { const r = raiz(c.id); (grupos.get(r) ?? grupos.set(r, []).get(r)!).push(c); }
  const saida: GrupoDuplicado<T>[] = [];
  for (const [id, itens] of grupos) {
    if (itens.length < 2) continue;
    const contagem = new Map<string, number>();
    itens.forEach((c) => chavesDe(c).forEach((k) => contagem.set(k, (contagem.get(k) ?? 0) + 1)));
    const comuns = [...contagem].filter(([, n]) => n > 1).map(([k]) => k);
    const motivos = [...new Set(comuns.map((k) => ROTULO[k.split(":")[0]]))];
    saida.push({ id, itens, motivos, forte: comuns.some((k) => !k.startsWith("nome:")) });
  }
  return saida.sort((a, b) => b.itens.length - a.itens.length);
}

/** Endereço próprio de uma landing page: <slug>.lp.spycrm.com.br (o nome antes do primeiro ponto). */
export const DOMINIO_LP = "lp.spycrm.com.br";
const RESERVADOS = new Set(["www", "app", "api", "teste", "mail", "smtp", "admin", "spy", "lp", "ftp", "blog", "docs", "status", "checkout", "login", "treinamento"]);

export function gerarSlug(texto: string): string {
  return String(texto || "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase()
    .replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 40).replace(/-+$/g, "");
}

/** Slug aceito: 3 a 40 caracteres (letras minúsculas, números e hífen no meio), fora os nomes reservados. */
export function slugValido(slug: string): boolean {
  return /^[a-z0-9]([a-z0-9-]{1,38})[a-z0-9]$/.test(slug) && !RESERVADOS.has(slug);
}

export const enderecoDaPagina = (slug: string) => `${slug}.${DOMINIO_LP}`;

/** Se a página está sendo aberta por um endereço <slug>.lp.spycrm.com.br, devolve o slug. */
export function slugDoEndereco(host: string): string {
  const m = new RegExp(`^([a-z0-9-]+)\\.${DOMINIO_LP.replace(/\./g, "\\.")}$`, "i").exec(String(host || "").trim());
  return m && slugValido(m[1].toLowerCase()) ? m[1].toLowerCase() : "";
}

/** Link de vídeo (YouTube, Vimeo ou arquivo .mp4/.webm) → endereço para incorporar. Só https. Vazio se não reconhecer. */
export function videoParaIncorporar(url: string): { tipo: "iframe" | "video"; src: string } | null {
  let u: URL; try { u = new URL(String(url || "").trim()); } catch { return null; }
  if (u.protocol !== "https:") return null;
  const h = u.hostname.replace(/^www\./, "");
  let id = "";
  if (h === "youtu.be") id = u.pathname.slice(1);
  else if (h === "youtube.com" || h === "m.youtube.com" || h === "youtube-nocookie.com") id = u.searchParams.get("v") || (/^\/(embed|shorts|live)\/([\w-]{6,})/.exec(u.pathname)?.[2] ?? "");
  if (/^[\w-]{6,20}$/.test(id)) return { tipo: "iframe", src: `https://www.youtube-nocookie.com/embed/${id}` };
  if (h === "vimeo.com" || h === "player.vimeo.com") { const v = /(\d{5,})/.exec(u.pathname)?.[1]; if (v) return { tipo: "iframe", src: `https://player.vimeo.com/video/${v}` }; }
  if (/\.(mp4|webm)$/i.test(u.pathname)) return { tipo: "video", src: u.href };
  return null;
}

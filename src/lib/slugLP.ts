/** Endereço próprio de uma landing page: <empresa>.<domínio>/<página>, ex.: negocio-fora-da-curva.spycrm.com.br/convencao. */
export const DOMINIO_LP = "spycrm.com.br";
/** Domínios que abrem páginas de empresas. O primeiro é o que o sistema mostra; os outros também funcionam se o DNS apontar para cá. */
// "lp." vem antes para não ser lido como se "x.lp" fosse o nome da empresa.
export const DOMINIOS_PAGINAS = ["lp.spycrm.com.br", DOMINIO_LP];
const RESERVADOS = new Set(["www", "app", "api", "teste", "mail", "webmail", "smtp", "imap", "pop", "ns1", "ns2", "admin", "spy", "lp", "ftp", "blog", "docs", "status", "checkout", "login", "treinamento", "waha", "n8n", "cdn", "static", "assets", "painel", "suporte", "pagamento", "pagamentos"]);

export function gerarSlug(texto: string): string {
  return String(texto || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase()
    .replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 40).replace(/-+$/g, "");
}

/** Nome aceito (empresa ou página): 3 a 40 caracteres (minúsculas, números e hífen no meio), fora os nomes reservados. */
export function slugValido(slug: string): boolean {
  return /^[a-z0-9]([a-z0-9-]{1,38})[a-z0-9]$/.test(slug) && !RESERVADOS.has(slug);
}

export const enderecoDaPagina = (empresa: string, pagina: string) => `${empresa}.${DOMINIO_LP}/${pagina}`;

/** Aberto por <empresa>.<domínio>/<página>? Devolve a chave "empresa.pagina" que a API entende (ou "" se não for uma página de empresa). */
export function chaveDoEndereco(host: string, caminho: string): string {
  const h = String(host || "").trim().toLowerCase();
  for (const d of DOMINIOS_PAGINAS) {
    if (!h.endsWith("." + d)) continue;
    const empresa = h.slice(0, -(d.length + 1));
    const pagina = String(caminho || "").replace(/^\/+|\/+$/g, "").toLowerCase();
    if (slugValido(empresa) && slugValido(pagina)) return `${empresa}.${pagina}`;
    return "";
  }
  return "";
}

/** O endereço (host) é de uma empresa? Para mostrar "página não encontrada" em vez do sistema quando o caminho não existe. */
export function hostDeEmpresa(host: string): boolean {
  const h = String(host || "").trim().toLowerCase();
  return DOMINIOS_PAGINAS.some((d) => h.endsWith("." + d) && slugValido(h.slice(0, -(d.length + 1))));
}

/** Link de vídeo (YouTube, Vimeo, Google Drive ou arquivo .mp4/.webm) → endereço para incorporar. Só https. Vazio se não reconhecer. */
export function videoParaIncorporar(url: string): { tipo: "iframe" | "video"; src: string } | null {
  let u: URL; try { u = new URL(String(url || "").trim()); } catch { return null; }
  if (u.protocol !== "https:") return null;
  const h = u.hostname.replace(/^www\./, "");
  let id = "";
  if (h === "youtu.be") id = u.pathname.slice(1);
  else if (h === "youtube.com" || h === "m.youtube.com" || h === "youtube-nocookie.com") id = u.searchParams.get("v") || (/^\/(embed|shorts|live)\/([\w-]{6,})/.exec(u.pathname)?.[2] ?? "");
  if (/^[\w-]{6,20}$/.test(id)) return { tipo: "iframe", src: `https://www.youtube-nocookie.com/embed/${id}` };
  if (h === "vimeo.com" || h === "player.vimeo.com") { const v = /(\d{5,})/.exec(u.pathname)?.[1]; if (v) return { tipo: "iframe", src: `https://player.vimeo.com/video/${v}` }; }
  if (h === "drive.google.com") { const d = /\/file\/d\/([\w-]{10,})/.exec(u.pathname)?.[1] || u.searchParams.get("id") || ""; if (/^[\w-]{10,}$/.test(d)) return { tipo: "iframe", src: `https://drive.google.com/file/d/${d}/preview` }; }
  if (/\.(mp4|webm)$/i.test(u.pathname)) return { tipo: "video", src: u.href };
  return null;
}

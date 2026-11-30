/** Lê o `?aviso=` que o service worker coloca no endereço quando abre o app a partir da notificação. */
export function avisoDoEndereco(href: string): { aviso: { titulo: string; descricao?: string; url?: string }; endereco: string } | null {
  let u: URL;
  try { u = new URL(href); } catch { return null; }
  const cru = u.searchParams.get("aviso");
  if (!cru) return null;
  u.searchParams.delete("aviso");
  const endereco = u.pathname + u.search + u.hash;
  try {
    const d = JSON.parse(cru);
    if (typeof d?.titulo !== "string" || !d.titulo.trim()) return null;
    // o texto vem do endereço, que qualquer um pode montar: só texto curto, e o botão sempre leva para a própria tela
    return { aviso: { titulo: d.titulo.slice(0, 120), descricao: typeof d.descricao === "string" ? d.descricao.slice(0, 200) : undefined, url: u.pathname.startsWith("/app") ? endereco : undefined }, endereco };
  } catch {
    return null;
  }
}

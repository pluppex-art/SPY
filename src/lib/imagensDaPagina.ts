// Conferência das imagens de uma landing page antes de ela ir ao ar: imagem que não abre não pode ser publicada.

/** Endereços de imagem citados no HTML (<img>, <source> de <picture> e `url(...)` de estilo), sem repetir. */
export function enderecosDeImagem(html: string): string[] {
  const achados = new Set<string>();
  for (const m of html.matchAll(/<img\b[^>]*?\ssrc\s*=\s*(?:"([^"]*)"|'([^']*)')/gi)) achados.add(m[1] ?? m[2]);
  for (const m of html.matchAll(/<source\b[^>]*?\ssrcset\s*=\s*(?:"([^",\s]+)|'([^',\s]+))/gi)) achados.add(m[1] ?? m[2]);
  for (const m of html.matchAll(/url\(\s*(?:&quot;|["'])?([^"')\s]+?\.(?:png|jpe?g|webp|gif|svg|avif)(?:\?[^"')\s]*)?)(?:&quot;|["'])?\s*\)/gi)) achados.add(m[1]);
  return [...achados].map((u) => u.trim().replace(/&amp;/g, "&")).filter(Boolean);
}

function abre(url: string, prazoMs: number): Promise<boolean> {
  return new Promise((resolver) => {
    const img = new Image();
    const prazo = setTimeout(() => resolver(false), prazoMs);
    img.onload = () => { clearTimeout(prazo); resolver(true); };
    img.onerror = () => { clearTimeout(prazo); resolver(false); };
    img.src = url;
  });
}

/**
 * Imagens que não vão aparecer para o visitante: caminho solto (ex.: "foto.png", que só funcionava no site de origem)
 * ou endereço que não carrega. Caminho do próprio sistema ("/lp/…") é testado como qualquer link. `testar` é trocável nos testes.
 */
export async function imagensQueNaoAbrem(htmls: string[], testar: (url: string) => Promise<boolean> = (u) => abre(u, 15_000)): Promise<string[]> {
  const todas = [...new Set(htmls.flatMap(enderecosDeImagem))];
  const ok = await Promise.all(todas.map((u) => (/^data:image\//i.test(u) ? true : /^(https:\/\/|\/(?!\/))/i.test(u) ? testar(u) : false)));
  return todas.filter((_, i) => !ok[i]);
}

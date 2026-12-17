/**
 * Verificação de domínio do Meta (Business): a etiqueta precisa estar no <head> da página inicial do subdomínio, e só dele
 * (no app inteiro a empresa poderia verificar o domínio principal do SPY). A página inicial segue sendo o app de sempre:
 * lê o index.html publicado e só acrescenta a etiqueta. Cada subdomínio novo entra em VERIFICACAO_META.
 * Se algo falhar, não interfere: a requisição segue normal (retorna sem resposta).
 */
const VERIFICACAO_META: Record<string, string> = {
  "negocioforadacurva.spycrm.com.br": "7uf2b1gzc3igjy79t8n9ocjz757394",
};

export const config = { matcher: "/" };

export default async function middleware(request: Request): Promise<Response | undefined> {
  try {
    const host = (request.headers.get("x-forwarded-host") || request.headers.get("host") || new URL(request.url).host).toLowerCase().split(":")[0];
    const codigo = VERIFICACAO_META[host];
    if (!codigo) return undefined;
    const r = await fetch(`https://${host}/index.html`, { signal: AbortSignal.timeout(5000) });
    const html = await r.text();
    if (!r.ok || !/<head[^>]*>/i.test(html)) return undefined;
    const etiqueta = `<meta name="facebook-domain-verification" content="${codigo}" />`;
    return new Response(html.replace(/<head[^>]*>/i, (m) => `${m}\n    ${etiqueta}`), { status: 200, headers: { "content-type": "text/html; charset=utf-8", "cache-control": "public, max-age=0, must-revalidate" } });
  } catch {
    return undefined;
  }
}

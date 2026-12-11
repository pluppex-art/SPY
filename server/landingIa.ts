// Criar landing page com IA: a pessoa descreve a página e a IA devolve o HTML pronto (página + página de obrigado).
// Por enquanto é gratuito só para as empresas da lista abaixo; as demais veem "em breve, será um recurso pago".
import { HTML_LP_MAX } from "../src/lib/paginaLP.js";

/** Empresas com a criação por IA liberada de graça (SPY, Pluppex e Negócios Fora da Curva). Dá para somar outras pela variável LP_IA_LIBERADA. */
const LIBERADAS_FIXAS = [
  "27ef95ee-84dd-499e-9f25-cd9baecb5fe4", // SPY
  "85917b01-b7c6-4ca6-95cb-6afe8393f72f", // Negócio Fora da Curva
];

export function lpIaLiberada(tenantId: string, extra = process.env.LP_IA_LIBERADA || ""): boolean {
  const lista = new Set([...LIBERADAS_FIXAS, ...extra.split(",").map((s) => s.trim()).filter(Boolean)]);
  return lista.has(tenantId);
}

/** Tira de um HTML gerado pela IA tudo o que executa código ou puxa recurso de fora do controle da página. */
export function limparHtmlGerado(html: string): string {
  return String(html || "")
    .replace(/<script[\s\S]*?<\/script>/gi, "")
    .replace(/<script[^>]*>/gi, "")
    .replace(/<iframe(?![^>]*src=["']https:\/\/(www\.youtube(-nocookie)?\.com|player\.vimeo\.com)\/)[\s\S]*?<\/iframe>/gi, "")
    .replace(/\son[a-z]+\s*=\s*("[^"]*"|'[^']*'|[^\s>]+)/gi, "")
    .replace(/(href|src|action)\s*=\s*(["'])\s*(javascript|data):[^"']*\2/gi, '$1="#"')
    .slice(0, HTML_LP_MAX);
}

/** Ajuste em página pronta: a IA devolve só os trechos que mudam (bem mais rápido que reescrever tudo). */
export const INSTRUCAO_AJUSTE_LP = `Você ajusta uma landing page em HTML já pronta, em português do Brasil.
Devolva em "trocas" a lista de substituições, cada uma com "antes" (trecho copiado EXATAMENTE da página atual, caractere por caractere, curto mas único) e "depois" (o texto que entra no lugar). Para inserir algo, repita o trecho vizinho em "antes" e devolva ele junto com o novo em "depois". Para apagar, "depois" vazio.
Mexa só no que foi pedido. Não adicione JavaScript. Não remova o formulário nem os atributos name, data-spy-video e data-spy-pdf. Não invente depoimentos, números, prêmios, preços ou prazos.`;

/** Aplica as substituições da IA. Devolve null se alguma não casar exatamente uma vez (aí vale reescrever a página). */
export function aplicarTrocas(html: string, trocas: unknown): string | null {
  if (!Array.isArray(trocas) || !trocas.length) return null;
  let saida = html;
  for (const t of trocas) {
    const antes = String(t?.antes ?? "");
    if (!antes) return null;
    const em = saida.indexOf(antes);
    if (em < 0 || saida.indexOf(antes, em + 1) >= 0) return null;
    // Só o trecho novo passa pela limpeza: o resto é a página como a pessoa a enviou.
    saida = saida.slice(0, em) + limparHtmlGerado(String(t?.depois ?? "")) + saida.slice(em + antes.length);
  }
  return saida.slice(0, HTML_LP_MAX);
}

export const INSTRUCAO_LP = `Você cria landing pages de captação de leads em HTML para pequenas e médias empresas brasileiras.
Regras:
- Devolva UMA página HTML completa e autossuficiente (<!DOCTYPE html>, <head> com meta viewport e <title>, CSS dentro de <style>). Português do Brasil.
- Sem JavaScript e sem bibliotecas externas. Fontes só do Google Fonts se quiser (link no head). Imagens só se o pedido trouxer o endereço https; nunca invente fotos ou logos.
- Layout moderno, responsivo (celular primeiro), contraste bom, botão de chamada claro e rolagem leve. Siga as cores e o tom do pedido.
- Inclua UM formulário <form> com <button type="submit">. Os campos devem ter o atributo name: "nome" (obrigatório), "whatsapp" (obrigatório) e "email" quando fizer sentido; pode somar campos que o pedido pedir (empresa, cidade etc.) com name em minúsculas sem acento. Não coloque action nem JavaScript no formulário.
- Nunca invente fatos: depoimentos, números, prêmios, clientes, preços ou prazos que não estejam no pedido. Na dúvida, escreva de forma genérica ou deixe de fora.
- Se o pedido falar de vídeo, crie um espaço de vídeo 16:9 com o atributo data-spy-video e o texto "Vídeo em breve" dentro (o sistema coloca o vídeo quando a pessoa informar o link). Na página de obrigado, se houver material para baixar (PDF, e-book), use um link <a data-spy-pdf class="botão">Material disponível em breve</a> (o sistema coloca o link do arquivo).
- Também devolva "htmlObrigado": uma página de agradecimento no mesmo estilo (sem formulário), dizendo o que acontece depois do envio.
- "titulo" é o título curto da página (até 80 caracteres).`;

export function montarPedidoLP(prompt: string, htmlAnterior?: string, ajuste?: string): string {
  const base = `Pedido da página:\n${String(prompt).slice(0, 4000)}`;
  if (htmlAnterior && ajuste) return `${base}\n\nPágina atual (HTML):\n${htmlAnterior.slice(0, 120_000)}\n\nAjuste pedido (mexa só no que foi pedido e mantenha o resto):\n${String(ajuste).slice(0, 2000)}`;
  return base;
}

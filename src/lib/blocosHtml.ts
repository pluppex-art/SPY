/**
 * Edição "por partes" de uma landing page em HTML: lista os textos e as imagens na ordem em que aparecem, para a pessoa
 * mudar sem ver código. Só o texto (ou o endereço da imagem) muda; o visual e a estrutura da página ficam como estão.
 * Roda no navegador (usa DOMParser).
 */

export interface ParteTexto { tipo: "texto"; rotulo: string; valor: string; mudar: (v: string) => void }
export interface ParteImagem { tipo: "imagem"; rotulo: string; valor: string; mudar: (v: string) => void }
export type Parte = ParteTexto | ParteImagem;

/** Marcações que só dão destaque dentro de uma frase: o bloco é o elemento de fora. */
const DENTRO_DA_FRASE = new Set(["EM", "STRONG", "B", "I", "U", "MARK", "SPAN", "BR", "SMALL", "SUP", "SUB"]);
const FORA = "script,style,noscript,template,svg,iframe,video,[data-spy-video],#tela";
const BOTAO_PDF = "[data-spy-pdf],#baixar";

const NOMES: Record<string, string> = { H1: "Título principal", H2: "Título de seção", H3: "Subtítulo", H4: "Subtítulo", P: "Texto", LI: "Item da lista", A: "Link ou botão", BUTTON: "Botão", LABEL: "Nome do campo", LEGEND: "Nome do campo", FOOTER: "Rodapé", FIGCAPTION: "Legenda" };

export function lerPartes(html: string, opcoes: { semFormulario?: boolean } = {}): { partes: Parte[]; html: () => string } {
  const doc = new DOMParser().parseFromString(html, "text/html");
  const serializar = () => `<!DOCTYPE html>\n${doc.documentElement.outerHTML}`;
  const partes: Parte[] = [];
  const botoesPdfVistos = new Set<Element>();

  const bloco = (el: Element): Element => {
    let b = el;
    while (DENTRO_DA_FRASE.has(b.tagName) && b.parentElement && b.parentElement !== doc.body) b = b.parentElement;
    return b;
  };

  const andar = (no: Node) => {
    if (no.nodeType === 1) {
      const el = no as Element;
      if (el.matches(FORA) || (opcoes.semFormulario && el.tagName === "FORM")) return;
      if (el.matches(BOTAO_PDF)) {
        // O texto do botão do PDF é colocado pelo sistema quando há um link: ele lê este atributo.
        if (!botoesPdfVistos.has(el)) {
          botoesPdfVistos.add(el);
          partes.push({ tipo: "texto", rotulo: "Botão de baixar o PDF", valor: el.getAttribute("data-spy-texto") || "Baixar PDF", mudar: (v) => el.setAttribute("data-spy-texto", v) });
        }
        return;
      }
      if (el.tagName === "IMG") {
        partes.push({ tipo: "imagem", rotulo: el.getAttribute("alt") ? `Imagem: ${el.getAttribute("alt")}` : "Imagem", valor: el.getAttribute("src") || "", mudar: (v) => el.setAttribute("src", v) });
        return;
      }
      Array.from(el.childNodes).forEach(andar);
      return;
    }
    if (no.nodeType !== 3 || !no.parentElement) return;
    const bruto = no.nodeValue || "";
    const miolo = bruto.replace(/\s+/g, " ").trim();
    if (!miolo || !/[\p{L}\p{N}]/u.test(miolo)) return;
    const pai = no.parentElement;
    const b = bloco(pai);
    const destaque = pai !== b;
    const nome = b.closest("footer") ? "Rodapé" : NOMES[b.tagName] || "Texto";
    const antes = /^\s*/.exec(bruto)![0], depois = /\s*$/.exec(bruto)![0];
    partes.push({ tipo: "texto", rotulo: destaque ? `${nome} (parte em destaque)` : nome, valor: miolo, mudar: (v) => { no.nodeValue = antes + v + depois; } });
  };

  Array.from(doc.body.childNodes).forEach(andar);
  return { partes, html: serializar };
}

/**
 * Impressão do cupom do PDV (documento não fiscal, bobina de 80 mm).
 * Antes o botão chamava window.print() direto e saía a tela inteira do sistema. Agora o cupom é copiado
 * para uma área própria que só aparece no papel; o resto da página fica escondido na impressão.
 */
export const ID_AREA_CUPOM = "cupom-impressao-raiz";
const ID_ESTILO_CUPOM = "cupom-impressao-estilo";

export const CSS_IMPRESSAO_CUPOM = `
@media screen { #${ID_AREA_CUPOM} { display: none !important; } }
@page { size: 80mm 297mm; margin: 3mm; }
@media print {
  html, body { background: #fff !important; height: auto !important; overflow: visible !important; }
  body > *:not(#${ID_AREA_CUPOM}) { display: none !important; }
  #${ID_AREA_CUPOM} { display: block !important; width: 100%; color: #000; }
  #${ID_AREA_CUPOM} #thermal-receipt {
    background: #fff !important; color: #000 !important; border: 0 !important; box-shadow: none !important;
    border-radius: 0 !important; padding: 0 !important; width: 100% !important;
    -webkit-print-color-adjust: exact; print-color-adjust: exact;
  }
}`;

/** Imprime só o cupom. Devolve false se o cupom não estiver na tela. */
export function imprimirCupom(): boolean {
  const origem = document.getElementById("thermal-receipt");
  if (!origem) return false;

  // O estilo (inclusive o @page de 80 mm) só existe durante a impressão, para não afetar outras impressões do sistema.
  document.getElementById(ID_ESTILO_CUPOM)?.remove();
  document.getElementById(ID_AREA_CUPOM)?.remove();
  const estilo = document.createElement("style");
  estilo.id = ID_ESTILO_CUPOM;
  estilo.textContent = CSS_IMPRESSAO_CUPOM;
  document.head.appendChild(estilo);
  const area = document.createElement("div");
  area.id = ID_AREA_CUPOM;
  area.appendChild(origem.cloneNode(true));
  document.body.appendChild(area);

  const limpar = () => { area.remove(); estilo.remove(); window.removeEventListener("afterprint", limpar); };
  window.addEventListener("afterprint", limpar);
  window.print();
  // Se o navegador não disparar "afterprint", a cópia sai da página mesmo assim.
  setTimeout(limpar, 60_000);
  return true;
}

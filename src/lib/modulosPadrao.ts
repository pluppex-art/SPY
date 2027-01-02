/**
 * Com quais módulos toda empresa nova nasce (menus: Vendas, Agenda & Reuniões, Comunicação, Marketing,
 * Operações & Catálogo e Equipe & RH; Painel Geral e Configurações não dependem de módulo).
 * O que o plano ou a compra incluir é somado depois.
 */
export const MODULOS_PADRAO_EMPRESA: Record<string, boolean> = {
  crm: true, produtividade: true, marketing: true, catalogo: true, rh: true,
};

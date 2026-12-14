/**
 * Lista única das travas: cada produto vendido, as telas dele e como ele é travado HOJE.
 * Os módulos que cada produto liga vêm de ITENS_SPY (checkout). O quadro do admin e o menu com cadeado leem daqui.
 * Ao mudar uma trava no app, mude aqui também: tests/lib/travas.test.ts confere o endereço contra o App.tsx.
 */
import { ITENS_SPY, SOBRE_O_MODULO, skuDoModulo } from "./catalogoSpy.js";

/** endereco = não abre nem digitando o endereço · tela = a própria tela mostra o cadeado · servidor = o servidor recusa ·
 *  aberta = some do menu, mas a tela abre pelo endereço · nenhuma = não há trava no sistema. */
export type Trava = "endereco" | "tela" | "servidor" | "aberta" | "nenhuma";
export type TipoDeProduto = "agente" | "modulo" | "segmento";
export interface ProdutoTravado { sku: string; tipo: TipoDeProduto; trava: Trava; telas: string[]; /** aparece com cadeado no menu quando falta */ noMenu?: boolean }

const p = (sku: string, tipo: TipoDeProduto, trava: Trava, telas: string[] = [], noMenu = false): ProdutoTravado => ({ sku, tipo, trava, telas, noMenu });

export const PRODUTOS_E_TRAVAS: ProdutoTravado[] = [
  p("SPY-ADD-USUARIO", "agente", "servidor", [], true),
  p("SPY-ADD-AURORA", "agente", "endereco", ["/app/ia"], true),
  p("SPY-MOD-FINANCEIRO", "modulo", "endereco", ["/app/financeiro"], true),
  p("SPY-MOD-MARKETING", "modulo", "endereco", ["/app/marketing"], true),
  p("SPY-MOD-ENGAJAMENTO", "modulo", "aberta", ["/app/mensageria"], true),
  p("SPY-MOD-AGENDAMENTO", "modulo", "tela", ["/app/agendamento"], true),
  p("SPY-MOD-BI", "modulo", "tela", ["/app/indicadores", "/app/relatorios"], true),
  p("SPY-MOD-RH", "modulo", "aberta", ["/app/equipe"], true),
  p("SPY-MOD-CHATBOT", "modulo", "tela", ["/app/mensageria?aba=chatbot"], true),
  p("SPY-ADD-RADAR", "agente", "tela", ["/app/crm/radar"], true),
  p("SPY-ADD-INTERNO", "agente", "servidor", [], true),
  p("SPY-ADD-JULIA", "agente", "nenhuma"),
  p("SPY-ADD-CLOSER", "agente", "nenhuma"),
  p("SPY-ADD-CS", "agente", "nenhuma"),
  p("SPY-MOD-IMOBILIARIA", "segmento", "endereco", ["/app/imobiliario"]),
  p("SPY-MOD-AUTOMOTIVO", "segmento", "endereco", ["/app/automotivo"]),
  p("SPY-MOD-VAREJO", "segmento", "endereco", ["/app/varejo"]),
  p("SPY-MOD-SOLAR", "segmento", "endereco", ["/app/energia-solar"]),
  p("SPY-MOD-CLINICA", "segmento", "endereco", ["/app/clinicas"]),
  p("SPY-MOD-EDUCACAO", "segmento", "endereco", ["/app/educacao"]),
];

export const nomeDoProduto = (sku: string) => SOBRE_O_MODULO[sku]?.[0] ?? sku;

/** A empresa tem o produto? O usuário adicional liga também a Aurora, então vale só o módulo do assessor. */
export function empresaTem(modulos: Record<string, unknown> | null | undefined, sku: string): boolean {
  const ligados = ITENS_SPY[sku]?.modulos ?? [];
  const confere = sku === "SPY-ADD-USUARIO" ? ligados.slice(0, 1) : ligados;
  return confere.some((m) => modulos?.[m] === true);
}

/** Módulos que aparecem no menu com cadeado quando a empresa não tem. */
export const MODULOS_NO_MENU = PRODUTOS_E_TRAVAS.filter((x) => x.noMenu).map((x) => ITENS_SPY[x.sku].modulos[0]);

/**
 * Liberar ou bloquear um produto de uma empresa. `telas` são as que não têm trava própria: ao bloquear,
 * ficam marcadas como ocultas (`pg:<rota>` = false), e aí o app não as abre nem pelo endereço.
 */
export function aplicarAcesso(modulos: Record<string, boolean>, chaves: string[], telas: string[], liberar: boolean) {
  const novo = { ...modulos };
  for (const c of chaves) novo[c] = liberar;
  for (const t of telas) if (liberar) delete novo[`pg:${t}`]; else novo[`pg:${t}`] = false;
  return novo;
}

/** Bloqueado, mas com alguma tela ainda abrindo pelo endereço. */
export const bloqueioIncompleto = (modulos: Record<string, unknown>, telas: string[]) => telas.some((t) => modulos[`pg:${t}`] !== false);

/** Sem trava no próprio endereço: quem tranca é o Layout, pelo pop-up. */
const SEM_TRAVA_PROPRIA = ["SPY-MOD-AGENDAMENTO", "SPY-MOD-BI"];

/** Telas que o bloqueio marca como ocultas: as dos produtos sem trava própria. */
export function telasParaMarcar(sku: string): string[] {
  const p = PRODUTOS_E_TRAVAS.find((x) => x.sku === sku);
  return p && (p.trava === "aberta" || SEM_TRAVA_PROPRIA.includes(sku)) ? p.telas : [];
}

/**
 * Só trancam com a marca do admin: o chat, porque há empresa com ele desligado que o usa todo dia; e Equipe e RH,
 * porque o cadastro de usuários fica na mesma tela (empresa nova nasce com RH desligado).
 */
const SO_COM_MARCA = ["SPY-MOD-ENGAJAMENTO", "SPY-MOD-RH"];

/** O endereço é de um produto que a empresa não tem? Devolve o módulo, para abrir o pop-up do cadeado. */
export function produtoBloqueadoNaRota(modulos: Record<string, unknown> | null | undefined, caminho: string): string | null {
  if (!modulos || Object.keys(modulos).length === 0) return null;
  const achado = PRODUTOS_E_TRAVAS.find((p) => !empresaTem(modulos, p.sku)
    && telasParaMarcar(p.sku).some((t) => (modulos[`pg:${t}`] === false || !SO_COM_MARCA.includes(p.sku)) && (caminho === t || caminho.startsWith(`${t}/`))));
  return achado ? ITENS_SPY[achado.sku].modulos[0] : null;
}

/**
 * Produto que a empresa não tem fica ESCONDIDO: some do menu, das telas e da lista de módulos.
 * O cadeado com a oferta só aparece onde o administrador ligar (`cadeado:<módulo>` = true em tenants.modules).
 */
export const chaveCadeado = (sku: string) => `cadeado:${ITENS_SPY[sku].modulos[0]}`;

export function mostraCadeado(modulos: Record<string, unknown> | null | undefined, modulo: string): boolean {
  const sku = skuDoModulo(modulo);
  return !!sku && modulos?.[chaveCadeado(sku)] === true;
}

export function marcarCadeado(modulos: Record<string, boolean>, sku: string, ligar: boolean) {
  const novo = { ...modulos };
  if (ligar) novo[chaveCadeado(sku)] = true; else delete novo[chaveCadeado(sku)];
  return novo;
}

/** O endereço é de um produto escondido? O cadastro de usuários (/app/equipe) faz parte de todo plano e nunca some. */
export function rotaEscondida(modulos: Record<string, unknown> | null | undefined, caminho: string): boolean {
  if (caminho === "/app/equipe") return false;
  const modulo = produtoBloqueadoNaRota(modulos, caminho);
  return !!modulo && !mostraCadeado(modulos, modulo);
}

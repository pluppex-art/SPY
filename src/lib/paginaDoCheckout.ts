// O que dá para editar na página pública de checkout (Planos › Checkout). O servidor grava só o que mudou
// em checkout_config.pagina; o que não foi mexido continua acompanhando o padrão daqui.
import { DESCONTO_ANUAL, ITENS_SPY, LUGARES_PADRAO, type LugarDoItem } from "./catalogoSpy.js";

interface Campo { chave: string; rotulo: string; padrao: string }

const campos = <C extends string>(lista: [C, string, string][]) => lista.map(([chave, rotulo, padrao]) => ({ chave, rotulo, padrao }));

export const GRUPOS_DE_TEXTO = [
  { titulo: "Topo da página", campos: campos([
    ["seloPagamento", "Selo no canto", "Pagamento por Pix"],
    ["titulo", "Título", "Coloque o SPY no seu time"],
    ["subtitulo", "Frase abaixo do título", "Escolha o plano, informe seus dados e pague por Pix."],
    ["tituloRenovar", "Título na renovação", "Renovar a assinatura"],
    ["tituloAdicionar", "Título para quem já é cliente", "Libere mais no seu SPY"],
    ["subtituloAdicionar", "Frase para quem já é cliente", "Escolha o que falta e pague por Pix."],
  ]) },
  { titulo: "Nomes das etapas", campos: campos([
    ["etapaPlano", "Etapa 1", "Plano"],
    ["etapaAdicionais", "Etapa 2", "Adicionais"],
    ["etapaDados", "Etapa 3", "Seus dados"],
    ["etapaPagamento", "Etapa 4", "Pagamento"],
  ]) },
  { titulo: "Passo do plano", campos: campos([
    ["tituloPlano", "Pergunta do passo", "Quantas pessoas vão usar?"],
    ["rotuloMensal", "Botão mensal", "Mensal"],
    ["rotuloAnual", "Botão anual", "Anual"],
    ["tituloMaisGente", "Título do usuário a mais", "Precisa de mais gente?"],
    ["textoEnterprise", "Frase para time grande", "Mais de 10 pessoas?"],
    ["linkEnterprise", "Link para time grande", "Peça uma proposta Enterprise"],
  ]) },
  { titulo: "Passo dos adicionais", campos: campos([
    ["tituloAdicionais", "Título", "Quer somar alguma coisa?"],
    ["textoAdicionais", "Explicação", "Opcional. Você também pode incluir depois, de dentro do sistema."],
  ]) },
  { titulo: "Passo dos dados", campos: campos([
    ["tituloDados", "Título", "Seus dados"],
    ["dicaEmail", "Dica abaixo do e-mail", "O seu acesso chega neste e-mail."],
  ]) },
  { titulo: "Resumo do pedido e botões", campos: campos([
    ["seuPedido", "Acima do nome do plano", "Seu pedido"],
    ["verIncluido", "Abrir a lista do plano", "O que está incluído"],
    ["cupomAplicado", "Cupom aceito", "Cupom aplicado"],
    ["campoCupom", "Dentro do campo de cupom", "Tem um cupom?"],
    ["totalHoje", "Nome do total", "Total hoje"],
    ["botaoContinuar", "Botão continuar", "Continuar"],
    ["botaoSemAdicionais", "Botão sem escolher adicional", "Continuar sem adicionais"],
    ["botaoPix", "Botão que gera o Pix", "Gerar Pix"],
    ["botaoVoltar", "Botão voltar", "Voltar"],
    ["notaDados", "Aviso sobre os dados", "Seus dados são usados só para o cadastro e a cobrança (LGPD)."],
  ]) },
  { titulo: "Pagamento", campos: campos([
    ["tituloPix", "Título", "Pague com Pix"],
    ["instrucaoPix", "Como pagar", "Abra o app do seu banco, escolha Pix e leia o QR Code, ou use o Pix copia e cola:"],
    ["tituloComprovante", "Pedido do comprovante", "Depois de pagar, anexe o comprovante"],
    ["botaoPaguei", "Botão depois de anexar", "Já fiz o pagamento"],
    ["notaPix", "Aviso no fim", "O Pix vai direto para a conta da empresa. Validade: 24 horas."],
    ["notaAutomatico", "Pix automático (Asaas): o que acontece", "Assim que o Pix cair, o acesso é liberado sozinho e esta tela atualiza."],
    ["botaoConferir", "Pix automático (Asaas): botão", "Já paguei, conferir agora"],
  ]) },
  { titulo: "Depois do envio", campos: campos([
    ["tituloRecebido", "Título com o comprovante enviado", "Pedido recebido!"],
    ["textoRecebido", "Mensagem de espera ({email} vira o e-mail do cliente)", "Assim que a nossa equipe conferir o pagamento, liberamos o seu acesso e avisamos em {email}. Esta tela atualiza sozinha."],
    ["tituloConfirmado", "Título com o pagamento confirmado", "Pagamento confirmado!"],
    ["boasVindas", "Boas-vindas", "Bem-vindo ao SPY!"],
  ]) },
  { titulo: "Quando o pagamento é na HeroSpark", campos: campos([
    ["seloHeroSpark", "Selo no canto", "Pagamento seguro"],
    ["subtituloHeroSpark", "Frase abaixo do título", "Escolha o plano e finalize o pagamento."],
    ["botaoHeroSpark", "Botão que abre a HeroSpark", "Continuar para o pagamento"],
    ["notaHeroSpark", "Aviso abaixo do botão", "O pagamento é feito na HeroSpark, em ambiente seguro."],
  ]) },
  { titulo: "Títulos do fim da página", campos: campos([
    ["tituloDepois", "Acima das três etapas", "Depois do pagamento."],
    ["tituloPerguntas", "Acima das perguntas", "Antes de decidir."],
  ]) },
];

export type ChaveDeTexto = (typeof GRUPOS_DE_TEXTO)[number]["campos"][number]["chave"];
const CAMPOS: Campo[] = GRUPOS_DE_TEXTO.flatMap((g) => g.campos as Campo[]);

export const DEPOIS_PADRAO: [titulo: string, texto: string][] = [
  ["Pagamento conferido", "Você anexa o comprovante e a nossa equipe confirma o Pix."],
  ["Acesso liberado", "O link para criar a sua senha chega no e-mail informado."],
  ["Implantação", "A equipe chama no WhatsApp para configurar, conectar e treinar o time."],
];

export const PERGUNTAS_PADRAO: [pergunta: string, resposta: string][] = [
  ["O que vem em cada usuário?", "O Agente Secreto de Vendas e a Aurora, com CRM, agenda, tarefas, catálogo, propostas e contratos."],
  ["Como funciona o pagamento?", "Por Pix, no checkout. A primeira cobrança soma a mensalidade e a implantação, que é paga uma vez. O acesso é liberado depois da confirmação do pagamento."],
  ["Existe plano anual?", `Sim. Pago de uma vez, o ano tem ${DESCONTO_ANUAL}% de desconto na mensalidade e nos adicionais. A implantação não muda.`],
  ["O que está na implantação?", "Configuração do ambiente e do funil, integrações, importação de dados, ajuste da Aurora e dos agentes, conexão do WhatsApp de cada usuário, treinamento e acompanhamento por 30 dias."],
  ["O que o Agente Secreto consegue ler?", "As conversas dos números de WhatsApp que a empresa conecta. A empresa deve avisar a equipe e tratar os dados conforme a LGPD."],
];

/** Primeira etapa quando o Pix é conferido sozinho (Asaas) e o texto não foi personalizado. */
export const DEPOIS_AUTOMATICO: [string, string] = ["Pagamento confirmado", "O Pix é conferido automaticamente, em poucos instantes."];

/** Primeira etapa quando o pagamento é na HeroSpark e o texto não foi personalizado. */
export const DEPOIS_HEROSPARK: [string, string] = ["Pagamento confirmado", "A confirmação chega sozinha assim que o pagamento é aprovado."];

/** Botão de comprar abrindo o checkout da HeroSpark: um link por plano (e, se houver, outro para o anual). */
export interface CheckoutHeroSpark { ativo: boolean; mostrarPrecos: boolean; links: Record<string, { mensal: string; anual: string }> }

/** Só endereço https da própria HeroSpark: o botão de comprar nunca pode levar para outro lugar. */
export function linkDaHeroSpark(v: unknown): string {
  const s = typeof v === "string" ? v.trim().slice(0, 400) : "";
  if (!s) return "";
  try {
    const u = new URL(s);
    return u.protocol === "https:" && !u.username && (u.hostname === "herospark.com" || u.hostname.endsWith(".herospark.com")) ? u.toString() : "";
  } catch { return ""; }
}

/** Partes da página que podem ser desligadas. */
export const PARTES = [
  ["anual", "Opção de plano anual"],
  ["cupom", "Campo de cupom"],
  ["enterprise", "Frase e link para time grande"],
  ["depois", "Bloco “Depois do pagamento”"],
  ["perguntas", "Perguntas frequentes"],
  ["avisoDeVendas", "Aviso de venda recente no canto"],
] as const;
export type Parte = (typeof PARTES)[number][0];

export interface PaginaCheckout {
  textos: Record<ChaveDeTexto, string>;
  depois: [string, string][];
  perguntas: [string, string][];
  mostrar: Record<Parte, boolean>;
  /** Onde cada adicional aparece para cliente novo. */
  lugares: Record<string, LugarDoItem>;
  herospark: CheckoutHeroSpark;
}

export const MAX_PERGUNTAS = 20;
const LUGARES: LugarDoItem[] = ["plano", "destaque", "lista", "oculto"];
const frase = (v: unknown, max: number) => (typeof v === "string" ? v.trim().slice(0, max) : "");
const objeto = (v: unknown): Record<string, unknown> => (v && typeof v === "object" && !Array.isArray(v) ? (v as Record<string, unknown>) : {});

/** O que está gravado (ou veio da tela) vira uma página completa e válida: o que falta ou veio vazio volta ao padrão. */
export function lerPagina(v: unknown): PaginaCheckout {
  const o = objeto(v);
  const textos = objeto(o.textos);
  const mostrar = objeto(o.mostrar);
  const lugares = objeto(o.lugares);
  const depois = Array.isArray(o.depois) ? o.depois : [];
  const hs = objeto(o.herospark);
  return {
    textos: Object.fromEntries(CAMPOS.map((c) => [c.chave, frase(textos[c.chave], 300) || c.padrao])) as PaginaCheckout["textos"],
    depois: DEPOIS_PADRAO.map(([titulo, texto], i) => {
      const d = Array.isArray(depois[i]) ? (depois[i] as unknown[]) : [];
      return [frase(d[0], 80) || titulo, frase(d[1], 300) || texto];
    }),
    // Lista vazia é escolha (apagou todas); ausente é o padrão.
    perguntas: Array.isArray(o.perguntas)
      ? o.perguntas.flatMap((p: unknown): [string, string][] => {
        const q = Array.isArray(p) ? frase(p[0], 200) : "";
        const r = Array.isArray(p) ? frase(p[1], 1200) : "";
        return q && r ? [[q, r]] : [];
      }).slice(0, MAX_PERGUNTAS)
      : PERGUNTAS_PADRAO.map((p) => [...p] as [string, string]),
    mostrar: Object.fromEntries(PARTES.map(([k]) => [k, mostrar[k] !== false])) as PaginaCheckout["mostrar"],
    lugares: Object.fromEntries(Object.keys(ITENS_SPY).map((sku) => {
      const l = lugares[sku] as LugarDoItem;
      return [sku, LUGARES.includes(l) ? l : LUGARES_PADRAO[sku] ?? "oculto"];
    })),
    herospark: {
      ativo: hs.ativo === true, mostrarPrecos: hs.mostrarPrecos === true,
      links: Object.fromEntries(Object.entries(objeto(hs.links)).slice(0, 40).flatMap(([plano, l]) => {
        const mensal = linkDaHeroSpark(objeto(l).mensal);
        const anual = linkDaHeroSpark(objeto(l).anual);
        return /^[a-z0-9_-]{1,40}$/.test(plano) && (mensal || anual) ? [[plano, { mensal, anual }]] : [];
      })),
    },
  };
}

export const PAGINA_PADRAO = lerPagina(null);

/** Só o que é diferente do padrão, para gravar. */
export function diferencasDaPagina(p: PaginaCheckout): Record<string, unknown> {
  const igual = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);
  const mudados = <T,>(atual: Record<string, T>, padrao: Record<string, T>) => Object.fromEntries(Object.entries(atual).filter(([k, v]) => !igual(v, padrao[k])));
  const out: Record<string, unknown> = {};
  const textos = mudados(p.textos, PAGINA_PADRAO.textos);
  const mostrar = mudados(p.mostrar, PAGINA_PADRAO.mostrar);
  const lugares = mudados(p.lugares, PAGINA_PADRAO.lugares);
  if (Object.keys(textos).length) out.textos = textos;
  if (!igual(p.depois, PAGINA_PADRAO.depois)) out.depois = p.depois;
  if (!igual(p.perguntas, PAGINA_PADRAO.perguntas)) out.perguntas = p.perguntas;
  if (Object.keys(mostrar).length) out.mostrar = mostrar;
  if (Object.keys(lugares).length) out.lugares = lugares;
  if (!igual(p.herospark, PAGINA_PADRAO.herospark)) out.herospark = p.herospark;
  return out;
}

/**
 * O checkout só vai para a HeroSpark se estiver ligado e TODOS os planos à venda tiverem link mensal
 * (senão uns botões iriam para lá e outros ficariam no Pix). O anual só aparece se todos tiverem o link anual.
 */
export function modoHeroSpark(h: CheckoutHeroSpark, planos: string[]): { ligado: boolean; anual: boolean } {
  const ligado = h.ativo && planos.length > 0 && planos.every((p) => !!h.links[p]?.mensal);
  return { ligado, anual: ligado && planos.every((p) => !!h.links[p]?.anual) };
}

/** Link do plano levando junto a campanha (utm_*) e o cupom que vieram no endereço do SPY. */
export function linkDeCompra(h: CheckoutHeroSpark, plano: string, anual: boolean, params: URLSearchParams): string {
  const base = h.links[plano]?.[anual ? "anual" : "mensal"] || "";
  if (!base) return "";
  const u = new URL(base);
  for (const [k, v] of params) if (/^utm_/.test(k) && v) u.searchParams.set(k, v);
  const cupom = params.get("cupom");
  if (cupom) u.searchParams.set("coupon", cupom);
  return u.toString();
}

/** Salva só um pedaço (a aba de textos não mexe nos adicionais, e vice-versa). */
export function juntarPagina(atual: PaginaCheckout, parte: unknown): PaginaCheckout {
  const n = objeto(parte);
  const junta = (chave: "textos" | "mostrar" | "lugares") => ({ ...atual[chave], ...objeto(n[chave]) });
  return lerPagina({
    textos: junta("textos"), mostrar: junta("mostrar"), lugares: junta("lugares"),
    depois: n.depois ?? atual.depois, perguntas: n.perguntas ?? atual.perguntas, herospark: n.herospark ?? atual.herospark,
  });
}

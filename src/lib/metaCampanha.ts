/**
 * Criar campanha no Meta Ads pelo SPY: regras e montagem dos pedidos à Graph API.
 * Puro (sem rede), usado pela tela (validação ao vivo) e pelo servidor (que confere de novo antes de falar com a Meta).
 * A campanha nasce SEMPRE pausada: só gasta depois que a pessoa liga.
 */

export type ObjetivoSpy = "trafego" | "leads" | "vendas";
export type GeneroSpy = "todos" | "homens" | "mulheres";

export const OBJETIVOS_SPY: { id: ObjetivoSpy; nome: string; texto: string; precisaPixel: boolean }[] = [
  { id: "trafego", nome: "Tráfego", texto: "Levar mais gente para o seu site ou página.", precisaPixel: false },
  { id: "leads", nome: "Cadastros (leads)", texto: "Gerar cadastros no seu site. Usa o Pixel para saber quem se cadastrou.", precisaPixel: true },
  { id: "vendas", nome: "Vendas", texto: "Gerar compras no seu site. Usa o Pixel para saber quem comprou.", precisaPixel: true },
];

export const BOTOES_SPY: Record<string, string> = {
  LEARN_MORE: "Saiba mais", SHOP_NOW: "Comprar agora", SIGN_UP: "Cadastre-se", CONTACT_US: "Fale conosco", GET_QUOTE: "Pedir orçamento", BOOK_TRAVEL: "Reservar", DOWNLOAD: "Baixar",
};

export interface FormCampanha {
  nome: string;
  objetivo: ObjetivoSpy;
  /** Em reais (ou na moeda da conta), por dia. */
  orcamentoDiario: number;
  /** AAAA-MM-DD; vazio = começa quando for ligada. */
  inicio?: string;
  fim?: string;
  idadeMin: number;
  idadeMax: number;
  genero: GeneroSpy;
  paginaId: string;
  texto: string;
  titulo: string;
  descricao?: string;
  link: string;
  botao: string;
}

const SEM_CENTAVOS = new Set(["JPY", "KRW", "CLP", "VND", "ISK", "HUF", "UGX", "PYG"]);
/** Valor na menor unidade da moeda, como a Meta pede (R$ 50,00 → 5000). */
export const paraUnidadeMenor = (valor: number, moeda: string) => (SEM_CENTAVOS.has(moeda.toUpperCase()) ? Math.round(valor) : Math.round(valor * 100));

const ehData = (t?: string) => !!t && /^\d{4}-\d{2}-\d{2}$/.test(t) && !Number.isNaN(Date.parse(`${t}T12:00:00Z`));
const hojeISO = (agora: Date) => new Date(agora.getTime() - 3 * 3600_000).toISOString().slice(0, 10); // dia de Brasília

/** Lista o que está errado, em português; vazia = pode criar. */
export function validarForm(f: Partial<FormCampanha>, opts: { temPixel: boolean; agora?: Date }): string[] {
  const e: string[] = [];
  const agora = opts.agora ?? new Date();
  const nome = String(f.nome ?? "").trim();
  if (nome.length < 3) e.push("Dê um nome à campanha (pelo menos 3 letras).");
  if (nome.length > 200) e.push("O nome da campanha passa de 200 letras.");
  const obj = OBJETIVOS_SPY.find((o) => o.id === f.objetivo);
  if (!obj) e.push("Escolha o objetivo da campanha.");
  else if (obj.precisaPixel && !opts.temPixel) e.push(`O objetivo “${obj.nome}” precisa do ID do Pixel em Integrações. Cadastre o Pixel ou escolha Tráfego.`);
  const orc = Number(f.orcamentoDiario);
  if (!(orc > 0)) e.push("Informe o orçamento por dia.");
  else if (orc > 100_000) e.push("O orçamento por dia passa de 100.000. Confira o valor.");
  if (f.inicio && !ehData(f.inicio)) e.push("A data de início é inválida.");
  if (f.fim && !ehData(f.fim)) e.push("A data de término é inválida.");
  if (ehData(f.inicio) && f.inicio! < hojeISO(agora)) e.push("A data de início já passou.");
  if (ehData(f.fim) && f.fim! < hojeISO(agora)) e.push("A data de término já passou.");
  if (ehData(f.inicio) && ehData(f.fim) && f.fim! < f.inicio!) e.push("O término é antes do início.");
  const min = Number(f.idadeMin), max = Number(f.idadeMax);
  if (!(min >= 18 && min <= 65) || !(max >= 18 && max <= 65)) e.push("A idade fica entre 18 e 65 anos.");
  else if (min > max) e.push("A idade mínima é maior que a máxima.");
  if (!["todos", "homens", "mulheres"].includes(String(f.genero))) e.push("Escolha o gênero do público.");
  if (!/^\d{5,25}$/.test(String(f.paginaId ?? ""))) e.push("Escolha a página do Facebook que aparece no anúncio.");
  if (String(f.texto ?? "").trim().length < 3) e.push("Escreva o texto do anúncio.");
  if (String(f.texto ?? "").length > 2000) e.push("O texto do anúncio passa de 2.000 letras.");
  if (String(f.titulo ?? "").trim().length < 2) e.push("Escreva o título do anúncio.");
  if (String(f.titulo ?? "").length > 100) e.push("O título passa de 100 letras (o ideal é até 40).");
  if (String(f.descricao ?? "").length > 200) e.push("A descrição passa de 200 letras.");
  if (!/^https:\/\/[^\s/]+\.[^\s/]+/i.test(String(f.link ?? "").trim())) e.push("O endereço do anúncio precisa começar com https://");
  if (!BOTOES_SPY[String(f.botao)]) e.push("Escolha o botão do anúncio.");
  return e;
}

export interface Contexto { moeda: string; pixelId?: string; imageHash: string }

export interface Pedidos {
  campanha: Record<string, unknown>;
  /** Falta preencher `campaign_id` (vem da criação da campanha). */
  conjunto: Record<string, unknown>;
  criativo: Record<string, unknown>;
  /** Faltam `adset_id` e `creative` (vêm das etapas anteriores). */
  anuncio: Record<string, unknown>;
}

const META_OBJETIVO: Record<ObjetivoSpy, string> = { trafego: "OUTCOME_TRAFFIC", leads: "OUTCOME_LEADS", vendas: "OUTCOME_SALES" };

/** utm_campaign da campanha: o nome sem acento, em minúsculas e com "_" (a mesma regra com que o SPY procura os leads). */
export const slugUtm = (t: string) => String(t ?? "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9]+/g, "_").replace(/^_+|_+$/g, "");

/** Parâmetros de URL do anúncio. Os que o anúncio já tem ficam; só entram os que faltam. Com `trocar`, o utm_campaign errado é substituído. */
export function urlTagsDaCampanha(nome: string, atual = "", trocar = false): string {
  const partes = String(atual || "").split("&").map((p) => p.trim()).filter(Boolean);
  const tem = (k: string) => partes.some((p) => p.split("=")[0] === k);
  if (trocar) for (let n = 0; n < partes.length; n++) if (partes[n].split("=")[0] === "utm_campaign") partes[n] = `utm_campaign=${slugUtm(nome)}`;
  if (!tem("utm_source")) partes.push("utm_source=facebook");
  if (!tem("utm_medium")) partes.push("utm_medium=cpc");
  if (!tem("utm_campaign")) partes.push(`utm_campaign=${slugUtm(nome)}`);
  return partes.join("&");
}

/**
 * O que usar para criar o criativo novo, já com o parâmetro (`url_tags`, que o Meta aceita em todos os tipos).
 * Se o anúncio já tem um post (post impulsionado, ou o post que o Meta cria por trás de todo anúncio de vídeo/link), reaproveita esse post
 * pelo `object_story_id`: não cria post novo (o Meta recusa isso quando o app está em modo de programação) e a prova social fica.
 * Sem post, copia `object_story_spec`/`asset_feed_spec` (catálogo e dinâmico). `null` = nada que o SPY consiga copiar.
 */
export function criativoParaCopia(criativo: any): Record<string, unknown> | null {
  if (!criativo || typeof criativo !== "object") return null;
  const post = String(criativo.effective_object_story_id || criativo.object_story_id || "");
  if (post) return { object_story_id: post };
  const copia: Record<string, unknown> = {};
  if (criativo.object_story_spec && typeof criativo.object_story_spec === "object") {
    const spec = JSON.parse(JSON.stringify(criativo.object_story_spec));
    // Ao ler um vídeo, o Meta devolve a capa em `image_url` e em `image_hash`; para criar, só um dos dois é aceito (fica o hash).
    const v = spec.video_data;
    if (v && typeof v === "object" && v.image_url && v.image_hash) delete v.image_url;
    copia.object_story_spec = spec;
  }
  if (criativo.asset_feed_spec && typeof criativo.asset_feed_spec === "object") copia.asset_feed_spec = criativo.asset_feed_spec;
  if (criativo.degrees_of_freedom_spec && typeof criativo.degrees_of_freedom_spec === "object" && Object.keys(copia).length) copia.degrees_of_freedom_spec = criativo.degrees_of_freedom_spec;
  return Object.keys(copia).length ? copia : null;
}

/**
 * Anúncio que já existe no Meta: "ja_tem" (utm_campaign certo), "pode" (sem ele), "trocar" (tem um utm_campaign de outra campanha, por exemplo copiado)
 * ou "manual" (criativo do qual o SPY não consegue fazer cópia: só a pessoa altera). "pode" e "trocar" valem para qualquer criativo copiável.
 * Sem `campanha`, qualquer utm_campaign conta como certo.
 */
export type SituacaoAnuncio = "ja_tem" | "pode" | "trocar" | "manual";
export function situacaoDoAnuncio(criativo: any, campanha?: { id: string; nome: string }): SituacaoAnuncio {
  const valor = /(?:^|&)utm_campaign=([^&]*)/.exec(String(criativo?.url_tags ?? ""))?.[1];
  const copiavel = criativoParaCopia(criativo) !== null;
  if (valor !== undefined) {
    let v = valor; try { v = decodeURIComponent(valor); } catch { /* fica como veio */ }
    const certo = !campanha || /\{\{\s*campaign\.(name|id)\s*\}\}/.test(v) || v === campanha.id || (slugUtm(v) !== "" && slugUtm(v) === slugUtm(campanha.nome));
    return certo ? "ja_tem" : copiavel ? "trocar" : "manual";
  }
  return copiavel ? "pode" : "manual";
}

/** Os quatro pedidos à Graph API. Tudo PAUSED; o orçamento fica na campanha. */
export function montarPedidos(f: FormCampanha, ctx: Contexto): Pedidos {
  const nome = f.nome.trim();
  const genders = f.genero === "homens" ? [1] : f.genero === "mulheres" ? [2] : undefined;
  const conjunto: Record<string, unknown> = {
    name: `${nome} · Conjunto`,
    status: "PAUSED",
    billing_event: "IMPRESSIONS",
    optimization_goal: f.objetivo === "trafego" ? "LINK_CLICKS" : "OFFSITE_CONVERSIONS",
    destination_type: "WEBSITE",
    targeting: {
      geo_locations: { countries: ["BR"] },
      age_min: f.idadeMin, age_max: f.idadeMax,
      ...(genders ? { genders } : {}),
      targeting_automation: { advantage_audience: 0 },
    },
  };
  if (f.objetivo !== "trafego") conjunto.promoted_object = { pixel_id: ctx.pixelId, custom_event_type: f.objetivo === "leads" ? "LEAD" : "PURCHASE" };
  if (ehData(f.inicio)) conjunto.start_time = `${f.inicio}T00:00:00-0300`;
  if (ehData(f.fim)) conjunto.end_time = `${f.fim}T23:59:00-0300`;
  const link = f.link.trim();
  // O SPY liga o lead à campanha pelo utm_campaign (nome da campanha sem acento): todo anúncio criado aqui já sai com ele.
  const urlTags = urlTagsDaCampanha(nome);
  return {
    campanha: {
      name: nome, objective: META_OBJETIVO[f.objetivo], status: "PAUSED", special_ad_categories: [],
      daily_budget: paraUnidadeMenor(f.orcamentoDiario, ctx.moeda), bid_strategy: "LOWEST_COST_WITHOUT_CAP",
    },
    conjunto,
    criativo: {
      name: `${nome} · Criativo`,
      url_tags: urlTags,
      object_story_spec: {
        page_id: f.paginaId,
        link_data: {
          link, message: f.texto.trim(), name: f.titulo.trim(), ...(f.descricao?.trim() ? { description: f.descricao.trim() } : {}),
          image_hash: ctx.imageHash, call_to_action: { type: f.botao, value: { link } },
        },
      },
    },
    anuncio: { name: `${nome} · Anúncio`, status: "PAUSED" },
  };
}

/** Traduz o erro da Graph numa orientação que a pessoa consegue seguir (criar, ligar, pausar, mudar orçamento). */
export function explicarErroGestao(j: any): string {
  const e = j?.error ?? {};
  const code = Number(e.code), msg = String(e.message || "");
  if (code === 190 || /expired|session|invalid.*token|OAuth/i.test(msg)) return "O token expirou ou é inválido. Gere um novo token em Integrações.";
  if (code === 200 || code === 10 || code === 294 || /permission/i.test(msg)) return "O token não tem permissão para criar ou alterar anúncios. Gere um token com a permissão ads_management, com acesso a esta conta e à página, e cole em Integrações.";
  if (code === 4 || code === 17 || code === 32 || code === 613) return "O Meta limitou os pedidos por agora. Tente de novo em alguns minutos.";
  const detalhe = String(e.error_user_msg || "").trim();
  if (detalhe) return `O Meta recusou: ${detalhe}`;
  return msg ? `O Meta recusou: ${msg}` : "O Meta recusou o pedido. Confira os dados e tente de novo.";
}

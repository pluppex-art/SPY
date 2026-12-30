// Avisos (webhooks) da HeroSpark. Lá, quem configura escreve o corpo do envio com variáveis {{ ... }}; aqui fica o
// corpo que o SPY espera (um por gatilho) e a leitura do que chega. Variáveis: ajuda.herospark.com, "Variáveis
// disponíveis: gatilhos de pagamento". Valores vêm em centavos.

export const CABECALHO_DA_SENHA = "x-spy-token";

export type EventoHeroSpark = "pagamento_confirmado" | "pix_gerado" | "boleto_gerado" | "carrinho_abandonado" | "cartao_recusado" | "estorno" | "assinatura_cancelada";

export const EVENTOS_HEROSPARK: { id: EventoHeroSpark; gatilho: string; faz: string }[] = [
  { id: "pagamento_confirmado", gatilho: "Pagamento confirmado", faz: "Registra a venda ganha no funil." },
  { id: "pix_gerado", gatilho: "Pix Criado", faz: "Cria ou atualiza o lead para cobrar o Pix." },
  { id: "boleto_gerado", gatilho: "Boleto Gerado", faz: "Cria ou atualiza o lead para cobrar o boleto." },
  { id: "carrinho_abandonado", gatilho: "Abandono de carrinho", faz: "Cria o lead de quem desistiu." },
  { id: "cartao_recusado", gatilho: "Cartão de Crédito Recusado", faz: "Avisa no lead que o cartão não passou." },
  { id: "estorno", gatilho: "Estorno (produtor ou operadora)", faz: "Anota o estorno no lead." },
  { id: "assinatura_cancelada", gatilho: "Assinatura cancelada", faz: "Anota o cancelamento no lead." },
];

const VARIAVEIS: [campo: string, variavel: string][] = [
  ["pagamento_id", "payment_id"], ["valor_centavos", "payment_value"], ["oferta_centavos", "offer_price"], ["tipo_oferta", "offer_kind"], ["forma", "payment_method"],
  ["produto_id", "product_id"], ["produto", "product_name | remove: '\"'"],
  ["nome", "buyer_name | remove: '\"'"], ["email", "buyer_email"], ["telefone", "buyer_phone"], ["documento", "buyer_document_id"],
  ["utm_source", "utm_source"], ["utm_medium", "utm_medium"], ["utm_campaign", "utm_campaign"],
];

/** O texto para colar no campo "Body" da automação desse gatilho. */
export const corpoDoWebhook = (evento: EventoHeroSpark) =>
  `{\n  "evento": "${evento}",\n${VARIAVEIS.map(([c, v]) => `  "${c}": "{{ ${v} }}"`).join(",\n")}\n}`;

export interface AvisoHeroSpark {
  evento: EventoHeroSpark; pagamentoId: string; valorCents: number; ofertaCents: number; assinatura: boolean; forma: string;
  produtoId: string; produto: string; nome: string; email: string; telefone: string; documento: string; utm: Record<string, string>;
}

/** Texto limpo; variável que a HeroSpark não preencheu ("{{ x }}") conta como vazia. */
const texto = (v: unknown, max = 200) => {
  const s = (typeof v === "string" || typeof v === "number" ? String(v) : "").trim();
  return s.includes("{{") ? "" : s.slice(0, max);
};
const centavos = (v: unknown) => { const s = texto(v, 20); return /^\d+(\.0+)?$/.test(s) ? Math.min(100_000_000, Math.round(Number(s))) : 0; };

export function lerAviso(corpo: unknown): AvisoHeroSpark | { erro: string } {
  const c = (corpo && typeof corpo === "object" ? corpo : {}) as Record<string, unknown>;
  const evento = texto(c.evento, 40) as EventoHeroSpark;
  if (!EVENTOS_HEROSPARK.some((e) => e.id === evento)) return { erro: "Campo \"evento\" ausente ou desconhecido." };
  const email = texto(c.email).toLowerCase();
  const telefone = texto(c.telefone, 30);
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) && telefone.replace(/\D/g, "").length < 8) return { erro: "O aviso precisa trazer e-mail ou telefone do comprador." };
  const utm = Object.fromEntries(["utm_source", "utm_medium", "utm_campaign"].flatMap((k) => (texto(c[k], 120) ? [[k, texto(c[k], 120)]] : [])));
  return {
    evento, pagamentoId: texto(c.pagamento_id, 80), valorCents: centavos(c.valor_centavos) || centavos(c.oferta_centavos), ofertaCents: centavos(c.oferta_centavos), assinatura: texto(c.tipo_oferta, 20) === "subscription",
    forma: ({ credit_card: "cartão", pix: "Pix", bank_slip: "boleto" } as Record<string, string>)[texto(c.forma, 20)] ?? "",
    produtoId: texto(c.produto_id, 80), produto: texto(c.produto), nome: texto(c.nome, 120), email, telefone, documento: texto(c.documento, 20).replace(/\D/g, ""), utm,
  };
}

/** Venda do SPY pela HeroSpark: qual produto de lá libera qual plano. */
export interface ProdutoHeroSpark { produto: string; plano: string; ciclo: "monthly" | "yearly"; minimoCents: number }
export interface VendaHeroSpark { ativo: boolean; token: string; produtos: ProdutoHeroSpark[] }

export function lerVendaHeroSpark(v: unknown): VendaHeroSpark {
  const o = (v && typeof v === "object" ? v : {}) as Record<string, unknown>;
  return {
    ativo: o.ativo === true, token: texto(o.token, 100),
    produtos: (Array.isArray(o.produtos) ? o.produtos : []).flatMap((p: any): ProdutoHeroSpark[] => {
      const produto = texto(p?.produto, 80);
      const plano = texto(p?.plano, 40).toLowerCase();
      const minimo = Number(p?.minimoCents);
      return produto && plano ? [{ produto, plano, ciclo: p?.ciclo === "yearly" ? "yearly" : "monthly", minimoCents: Number.isFinite(minimo) && minimo > 0 ? Math.round(minimo) : 0 }] : [];
    }).slice(0, 40),
  };
}

/** Corpo do aviso como texto: JSON (o certo) ou campo=valor&campo=valor (quando a HeroSpark manda o corpo como formulário). Outra coisa = null. */
export function lerCorpoDoAviso(texto: string): Record<string, unknown> | null {
  const t = String(texto ?? "").trim();
  if (!t) return {};
  try { const j = JSON.parse(t); return j && typeof j === "object" && !Array.isArray(j) ? j : null; } catch { /* tenta como formulário */ }
  if (!/^[\w.-]+=/.test(t)) return null;
  return Object.fromEntries(new URLSearchParams(t));
}

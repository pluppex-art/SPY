// Stripe: cobrança do próprio SPY (Pix do checkout com baixa automática e mensalidade no cartão).
// Ocupa o lugar do Asaas: mesmas duas peças (AsaasPix e AsaasApi, os nomes antigos das interfaces), outro fornecedor.
//  - Liga com STRIPE_SECRET_KEY no servidor. Sem ela, nada do Stripe aparece e vale o que já existia.
//  - STRIPE_WEBHOOK_SECRET (opcional, mas recomendado) confere a assinatura do aviso. Mesmo sem ele o aviso é só um
//    "sinal": o servidor sempre relê o evento no Stripe pelo id e nunca usa o que veio no corpo da chamada.
//  - O cartão é digitado só na página do Stripe; o SPY nunca recebe os dados.
// Como configurar: docs/stripe.md.
import Stripe from "stripe";
import type { CobrancaRecorrente, AssinaturaCobranca, CartaoNoSite } from "./recorrencia.js";
import type { CobrancaPix, CartaoDoPedido, NovaCobrancaPix, PagamentoCobranca } from "./pixDaCobranca.js";

export const stripeDoServidor = (env: NodeJS.ProcessEnv = process.env): Stripe | null =>
  env.STRIPE_SECRET_KEY?.trim() ? new Stripe(env.STRIPE_SECRET_KEY.trim(), { timeout: 20_000, maxNetworkRetries: 1 }) : null;

/** Chave de teste do Stripe (sk_test_… ou rk_test_…): nada é cobrado de verdade. */
export const stripeEmTeste = (env: NodeJS.ProcessEnv = process.env) => /^[sr]k_test_/.test(env.STRIPE_SECRET_KEY?.trim() || "");

/** O Pix do Stripe também não aceita abaixo de R$ 0,50. */
export const MINIMO_STRIPE_CENTS = 50;

/** Códigos de plano só com letras, números e hífen (viram parte do id do produto no Stripe). */
const codigoSeguro = (x?: string) => (x && /^[a-z0-9-]{1,40}$/i.test(x) ? x.toLowerCase() : "");

/**
 * Marca a cobrança com o plano e a implantação do catálogo ("spy-plano-<código>" e "spy-implantacao-<código>").
 * Um pagamento avulso do Stripe não tem itens de produto: o vínculo fica nos metadados, que o painel e os relatórios leem.
 */
export function marcaDoCatalogo(c: { planoCodigo?: string; implantacaoCents?: number }): Record<string, string> {
  const cod = codigoSeguro(c.planoCodigo);
  if (!cod) return {};
  return {
    plano: cod,
    produto_mensalidade: `spy-plano-${cod}`,
    ...(c.implantacaoCents && c.implantacaoCents > 0 ? { produto_implantacao: `spy-implantacao-${cod}`, implantacao_cents: String(Math.round(c.implantacaoCents)) } : {}),
  };
}

/** Produto da mensalidade no catálogo do Stripe; sem ele (ainda não cadastrado), a assinatura cria o produto próprio como antes. */
async function produtoDoCatalogo(stripe: Stripe, planoCodigo?: string): Promise<string | null> {
  const cod = codigoSeguro(planoCodigo);
  if (!cod) return null;
  try {
    const p = await stripe.products.retrieve(`spy-plano-${cod}`);
    return p.active ? p.id : null;
  } catch { return null; }
}

/** Pix: cada cobrança é um PaymentIntent. O QR Code e o "copia e cola" vêm do próprio Stripe. */
export function stripePix(stripe: Stripe, chavePublica = ""): CobrancaPix {
  return {
    nome: "stripe",
    ...(chavePublica ? { cartao: stripeCartaoDoPedido(stripe, chavePublica) } : {}),
    async criar(c: NovaCobrancaPix) {
      const pi = await stripe.paymentIntents.create({
        amount: c.valorCents,
        currency: "brl",
        allowed_payment_method_types: ["pix"],
        payment_method_data: { type: "pix", billing_details: { name: c.nome.slice(0, 100), email: c.email || undefined, phone: c.telefone || undefined } },
        payment_method_options: { pix: { expires_after_seconds: 24 * 3600 } },
        confirm: true,
        description: c.descricao.slice(0, 500),
        metadata: { ref: c.referencia, documento: c.documento, ...marcaDoCatalogo(c) },
      });
      const codigo = (pi.next_action as any)?.pix_display_qr_code?.data;
      if (!codigo) {
        await stripe.paymentIntents.cancel(pi.id).catch(() => {});
        throw new Error("O Stripe não devolveu o código Pix.");
      }
      return { id: pi.id, copiaECola: String(codigo) };
    },
    async consultar(id: string): Promise<PagamentoCobranca> {
      const pi = await stripe.paymentIntents.retrieve(id);
      // Devolve no vocabulário que o checkout já entende: RECEIVED = o dinheiro entrou.
      return {
        id: pi.id,
        status: pi.status === "succeeded" ? "RECEIVED" : pi.status.toUpperCase(),
        value: (pi.status === "succeeded" ? pi.amount_received : pi.amount) / 100,
        externalReference: pi.metadata?.ref ?? null,
        deleted: pi.status === "canceled",
        recorrente: pi.metadata?.recorrente === "1",
      };
    },
    async cancelar(id: string) { await stripe.paymentIntents.cancel(id); },
    async testar() { await stripe.balance.retrieve(); },
  };
}

/**
 * Primeiro pagamento no cartão: um PaymentIntent só de cartão. Com a renovação automática, o cartão fica guardado
 * (setup_future_usage) para a assinatura cobrar o mês seguinte sem a pessoa digitar de novo.
 */
export function stripeCartaoDoPedido(stripe: Stripe, chavePublica: string): CartaoDoPedido {
  return {
    chavePublica,
    async criar(c) {
      const cliente = await stripe.customers.create({ name: c.nome.slice(0, 100), email: c.email || undefined, phone: c.telefone || undefined, metadata: { ref: c.referencia } });
      const pi = await stripe.paymentIntents.create({
        amount: c.valorCents, currency: "brl", customer: cliente.id, allowed_payment_method_types: ["card"],
        ...(c.recorrente ? { setup_future_usage: "off_session" as const } : {}),
        // Sem receipt_email de propósito: com ele o Stripe manda o recibo dele mesmo com o envio desligado. O recibo é do SPY.
        description: (c.taxaCents ? `${c.descricao} · inclui taxa do cartão` : c.descricao).slice(0, 500),
        metadata: { ref: c.referencia, documento: c.documento, recorrente: c.recorrente ? "1" : "0", ...(c.taxaCents ? { taxa_cartao_cents: String(c.taxaCents) } : {}), ...marcaDoCatalogo(c) },
      });
      return { id: pi.id };
    },
    async segredo(id) {
      const pi = await stripe.paymentIntents.retrieve(id);
      return pi.status === "requires_payment_method" || pi.status === "requires_confirmation" || pi.status === "requires_action" ? pi.client_secret : null;
    },
  };
}

/** O Stripe só aceita data de fim de teste (primeira cobrança) a partir de 48 horas. */
const MINIMO_ATE_PRIMEIRA_COBRANCA_S = 49 * 3600;

/**
 * Mensalidade no cartão: Checkout do Stripe em modo assinatura. A interface é a do Asaas (o corpo do pedido segue o
 * formato antigo); aqui só se lê dele: o valor, o texto, a data da primeira cobrança, as voltas e a empresa.
 */
export function stripeRecorrencia(stripe: Stripe, chavePublica = ""): CobrancaRecorrente {
  return {
    nome: "stripe",
    ...(chavePublica ? { cartaoNoSite: stripeCartaoNoSite(stripe, chavePublica) } : {}),
    async criarCheckout(corpo: Record<string, any>) {
      const item = corpo.items?.[0] ?? {};
      const centavos = Math.round(Number(item.value) * 100);
      const primeira = new Date(`${corpo.subscription?.nextDueDate}T12:00:00-03:00`).getTime() / 1000;
      const entao = Math.floor(Date.now() / 1000) + MINIMO_ATE_PRIMEIRA_COBRANCA_S;
      const empresa = String(corpo.externalReference || "");
      const s = await stripe.checkout.sessions.create({
        mode: "subscription",
        allowed_payment_method_types: ["card"],
        line_items: [{
          quantity: 1,
          price_data: { currency: "brl", unit_amount: centavos, recurring: { interval: "month" }, product_data: { name: String(item.name || "Assinatura SPY"), description: item.description ? String(item.description) : undefined } },
        }],
        subscription_data: { trial_end: Math.max(Math.floor(Number.isFinite(primeira) ? primeira : 0), entao), metadata: { tenantId: empresa } },
        client_reference_id: empresa,
        metadata: { tenantId: empresa },
        success_url: String(corpo.callback?.successUrl),
        cancel_url: String(corpo.callback?.cancelUrl),
      });
      if (!s.url) throw new Error("O Stripe não devolveu a página do cartão.");
      return { id: s.id, link: s.url };
    },
    async assinatura(id: string): Promise<AssinaturaCobranca> {
      const a = await stripe.subscriptions.retrieve(id);
      return { id: a.id, customer: typeof a.customer === "string" ? a.customer : a.customer?.id ?? null, checkoutSession: null, externalReference: a.metadata?.tenantId ?? null, deleted: a.status === "canceled" };
    },
    async cancelar(id: string) { await stripe.subscriptions.cancel(id); },
    async portal(clienteId: string, voltarUrl: string) {
      const s = await stripe.billingPortal.sessions.create({ customer: clienteId, return_url: voltarUrl });
      return s.url;
    },
    async cartaoAtual(clienteId: string) {
      const c: any = await stripe.customers.retrieve(clienteId, { expand: ["invoice_settings.default_payment_method"] });
      const pm = c?.invoice_settings?.default_payment_method;
      if (!pm || typeof pm === "string" || !pm.card) return null;
      const mm = String(pm.card.exp_month || "").padStart(2, "0");
      return { rotulo: rotuloDoCartao(pm.card), validade: mm && pm.card.exp_year ? `${mm}/${pm.card.exp_year}` : "" };
    },
    async ajusteNaProximaFatura(clienteId: string, centavos: number, descricao: string) {
      await stripe.invoiceItems.create({ customer: clienteId, amount: centavos, currency: "brl", description: descricao.slice(0, 250) });
    },
    async atualizarValor(id: string, valorCents: number) {
      const a = await stripe.subscriptions.retrieve(id);
      const item = a.items.data[0];
      if (!item) throw new Error("A assinatura não tem item.");
      await stripe.subscriptions.update(id, {
        proration_behavior: "none",
        items: [{ id: item.id, price_data: { currency: "brl", unit_amount: valorCents, recurring: { interval: "month" }, product: typeof item.price.product === "string" ? item.price.product : item.price.product.id } }],
      });
    },
  };
}

/** Identifica, nos avisos do Stripe, o cartão cadastrado dentro do SPY. */
export const ORIGEM_CARTAO = "spy-recorrencia";
export const ORIGEM_TROCA = "spy-troca-cartao";

/**
 * Cartão dentro da tela do SPY: o formulário é do Stripe (Payment Element) e o cartão vai direto para ele.
 * O SPY guarda só o resultado: confere o cartão confirmado e cria a assinatura, que cobra no fim do período já pago.
 */
export function stripeCartaoNoSite(stripe: Stripe, chavePublica: string): CartaoNoSite {
  return {
    chavePublica,
    async abrir({ tenantId, nome, email }) {
      const cliente = await stripe.customers.create({ name: nome.slice(0, 100), email: email || undefined, metadata: { tenantId } });
      const si = await stripe.setupIntents.create({ customer: cliente.id, usage: "off_session", allowed_payment_method_types: ["card"], metadata: { tenantId, origem: ORIGEM_CARTAO } });
      if (!si.client_secret) throw new Error("O Stripe não devolveu o formulário do cartão.");
      return { clientSecret: si.client_secret };
    },
    async trocarAbrir({ tenantId, clienteId }) {
      const si = await stripe.setupIntents.create({ customer: clienteId, usage: "off_session", allowed_payment_method_types: ["card"], metadata: { tenantId, origem: ORIGEM_TROCA } });
      if (!si.client_secret) throw new Error("O Stripe não devolveu o formulário do cartão.");
      return { clientSecret: si.client_secret };
    },
    async trocarConcluir(setupIntentId, { tenantId, clienteId, assinaturaId }) {
      const si = await stripe.setupIntents.retrieve(setupIntentId);
      const id = (x: any) => (typeof x === "string" ? x : x?.id) as string | undefined;
      // Nunca confia na tela: o cartão tem de estar confirmado, ter nascido para esta troca e ser do cliente desta empresa.
      if (si.status !== "succeeded" || si.metadata?.origem !== ORIGEM_TROCA || si.metadata?.tenantId !== tenantId || id(si.customer) !== clienteId) throw new Error("Cartão não confirmado para esta empresa.");
      const cartao = id(si.payment_method);
      if (!cartao) throw new Error("O cartão confirmado veio sem forma de pagamento.");
      await stripe.customers.update(clienteId, { invoice_settings: { default_payment_method: cartao } });
      await stripe.subscriptions.update(assinaturaId, { default_payment_method: cartao });
    },
    async ativar(setupIntentId, { tenantId, valorCents, primeiraCobranca, descricao, referencia, planoCodigo }) {
      // Cartão do primeiro pagamento do checkout (pi_): vale se foi pago, é deste pedido e a pessoa pediu a renovação automática.
      const si: any = setupIntentId.startsWith("pi_") ? await stripe.paymentIntents.retrieve(setupIntentId) : await stripe.setupIntents.retrieve(setupIntentId);
      // Nunca confia no que a tela diz: o cartão tem de estar confirmado no Stripe e ter nascido para esta empresa.
      if (setupIntentId.startsWith("pi_")
        ? (si.status !== "succeeded" || !referencia || si.metadata?.ref !== referencia || si.metadata?.recorrente !== "1")
        : (si.status !== "succeeded" || si.metadata?.origem !== ORIGEM_CARTAO || si.metadata?.tenantId !== tenantId)) throw new Error("Cartão não confirmado para esta empresa.");
      const id = (x: any) => (typeof x === "string" ? x : x?.id) as string | undefined;
      const cliente = id(si.customer), cartao = id(si.payment_method);
      if (!cliente || !cartao) throw new Error("O cartão confirmado veio sem cliente.");
      const primeira = new Date(`${primeiraCobranca}T12:00:00-03:00`).getTime() / 1000;
      const doCatalogo = await produtoDoCatalogo(stripe, planoCodigo);
      const produto = doCatalogo ? { id: doCatalogo } : await stripe.products.create({ name: "Assinatura SPY", description: descricao, metadata: { tenantId } }, { idempotencyKey: `spy-prod-${si.id}` });
      const a = await stripe.subscriptions.create({
        customer: cliente, default_payment_method: cartao, metadata: { tenantId, ...marcaDoCatalogo({ planoCodigo }) },
        items: [{ price_data: { currency: "brl", unit_amount: valorCents, recurring: { interval: "month" }, product: produto.id } }],
        trial_end: Math.max(Math.floor(Number.isFinite(primeira) ? primeira : 0), Math.floor(Date.now() / 1000) + 3600),
      }, { idempotencyKey: `spy-sub-${si.id}` });
      return { subscriptionId: a.id, customerId: cliente };
    },
  };
}

export type AvisoDeCobranca = { evt: string; pay: Record<string, any>; subId?: string };

/** Traduz o evento (já relido no Stripe) para o vocabulário que o servidor usa nos avisos de cobrança. null = não interessa. */
export function avisoDoStripe(evento: Stripe.Event): AvisoDeCobranca | null {
  const o: any = evento.data.object;
  const sub = (f: any) => (typeof f === "string" ? f : f?.id) as string | undefined;
  switch (evento.type) {
    case "payment_intent.succeeded":
      // Cobrança de assinatura também gera este evento; só interessa o Pix avulso do checkout.
      if (o.invoice || !String(o.metadata?.ref || "").startsWith("ck:")) return null;
      return { evt: "PAYMENT_RECEIVED", pay: { id: o.id, externalReference: o.metadata.ref, value: (o.amount_received ?? o.amount) / 100 } };
    case "checkout.session.completed":
      return o.mode === "subscription" && o.subscription ? { evt: "SUBSCRIPTION_CREATED", pay: {}, subId: sub(o.subscription) } : null;
    case "invoice.paid":
    case "invoice.payment_failed": {
      const subId = sub(o.subscription) ?? sub(o.parent?.subscription_details?.subscription);
      if (!subId) return null;
      if (evento.type === "invoice.payment_failed") return { evt: "PAYMENT_OVERDUE", pay: { id: o.id, value: (o.amount_due ?? 0) / 100 }, subId };
      return o.amount_paid > 0 ? { evt: "PAYMENT_RECEIVED", pay: { id: o.id, value: o.amount_paid / 100 }, subId } : null; // fatura zerada do período de teste
    }
    case "customer.subscription.deleted":
      return { evt: "SUBSCRIPTION_DELETED", pay: {}, subId: o.id };
    default:
      return null;
  }
}

const BANDEIRA: Record<string, string> = { visa: "Visa", mastercard: "Mastercard", amex: "American Express", elo: "Elo", hipercard: "Hipercard", diners: "Diners", discover: "Discover", jcb: "JCB", unionpay: "UnionPay" };
/** "Visa •••• 4242" a partir dos dados do cartão que o Stripe devolve; vazio se não houver. */
export function rotuloDoCartao(card: any): string {
  if (!card?.last4) return "";
  return `${BANDEIRA[String(card.brand || "").toLowerCase()] || "Cartão"} •••• ${card.last4}`;
}

/** Motivo da recusa em português simples, a partir do código do Stripe/banco. Nunca expõe texto técnico. */
export function motivoDaRecusa(codigo?: string | null, declinio?: string | null): string {
  const c = String(declinio || codigo || "").toLowerCase();
  if (c === "insufficient_funds") return "Saldo ou limite insuficiente";
  if (c === "expired_card") return "Cartão vencido";
  if (c === "incorrect_cvc" || c === "invalid_cvc") return "Código de segurança (CVV) incorreto";
  if (c === "incorrect_number" || c === "invalid_number") return "Número do cartão inválido";
  if (c === "lost_card" || c === "stolen_card") return "Cartão bloqueado pelo banco";
  if (c === "processing_error") return "Erro temporário no processamento";
  if (c === "authentication_required" || c === "authentication_not_handled") return "O banco pediu uma confirmação extra";
  return "O banco não autorizou a cobrança";
}

export interface DetalheDaRecusa { motivo: string; cartao: string; proxima?: string }
/** Por que a cobrança recusou: lê o pagamento da fatura no Stripe. Nunca lança: sem detalhe, o aviso sai só com o essencial. */
export async function detalheDaRecusa(stripe: Stripe, fatura: any): Promise<DetalheDaRecusa | null> {
  try {
    const pid = typeof fatura?.payment_intent === "string" ? fatura.payment_intent : fatura?.payment_intent?.id;
    const proxima = fatura?.next_payment_attempt ? new Date(Number(fatura.next_payment_attempt) * 1000).toISOString() : undefined;
    if (!pid) return proxima ? { motivo: motivoDaRecusa(), cartao: "", proxima } : null;
    const pi: any = await stripe.paymentIntents.retrieve(pid, { expand: ["last_payment_error.payment_method"] } as any);
    const e = pi?.last_payment_error;
    return { motivo: motivoDaRecusa(e?.code, e?.decline_code), cartao: rotuloDoCartao(e?.payment_method?.card), ...(proxima ? { proxima } : {}) };
  } catch { return null; }
}

export interface DetalheDoReembolso { cartao: string; pagoEm?: string }
/** Cartão e data do pagamento original, tirados da cobrança que foi reembolsada. */
export function detalheDoReembolso(charge: any): DetalheDoReembolso {
  return { cartao: rotuloDoCartao(charge?.payment_method_details?.card), ...(charge?.created ? { pagoEm: new Date(Number(charge.created) * 1000).toISOString() } : {}) };
}

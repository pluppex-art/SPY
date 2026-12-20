// Cobrança recorrente no cartão pelo Asaas (mensalidade do SPY).
//  - O cartão é digitado SÓ na página do Asaas (checkout hospedado); o SPY nunca recebe os dados.
//  - A implantação e o primeiro mês continuam no Pix do checkout; a primeira cobrança no cartão é no fim do período pago.
//  - Sem fidelidade: o cliente cancela quando quiser e usa até o fim do que já pagou.
//  - Sem ASAAS_API_KEY e ASAAS_WEBHOOK_TOKEN no servidor, nada disso aparece.
// Como configurar: docs/asaas-recorrencia.md.

import { contextoDoDocumento } from "./reciboDaAssinatura.js";
import { taxaCartaoDoAmbiente, taxaDoCartaoCents } from "../src/lib/taxaCartao.js";
import axios from "axios";
import type { SupabaseClient } from "@supabase/supabase-js";
import { cicloValido, itensGravados, precoDoCiclo, proporcional, reprecificar, somaItens, type ItemVenda } from "../src/lib/catalogoSpy.js";

const sandbox = (env: NodeJS.ProcessEnv) => env.ASAAS_ENV === "sandbox";
export const asaasBase = (env: NodeJS.ProcessEnv = process.env) => (sandbox(env) ? "https://api-sandbox.asaas.com/v3" : "https://api.asaas.com/v3");

export interface AssinaturaCobranca { id: string; customer?: string | null; checkoutSession?: string | null; externalReference?: string | null; deleted?: boolean }
/** Cartão digitado dentro da tela do SPY (Stripe): o cartão vai direto ao Stripe, o SPY só recebe a confirmação. */
export interface CartaoNoSite {
  chavePublica: string;
  abrir(c: { tenantId: string; nome: string; email: string }): Promise<{ clientSecret: string }>;
  /** Confere que o cartão foi confirmado para esta empresa e cria a assinatura (primeira cobrança em `primeiraCobranca`). */
  /** Novo cartão para quem já paga: abre o formulário ligado ao cliente da assinatura. */
  trocarAbrir?(c: { tenantId: string; clienteId: string }): Promise<{ clientSecret: string }>;
  /** Confere que o cartão novo é deste cliente e passa a cobrar nele. */
  trocarConcluir?(setupIntentId: string, c: { tenantId: string; clienteId: string; assinaturaId: string }): Promise<void>;
  ativar(setupIntentId: string, c: { tenantId: string; valorCents: number; primeiraCobranca: string; descricao: string; referencia?: string; planoCodigo?: string }): Promise<{ subscriptionId: string; customerId: string | null }>;
}
export interface CobrancaRecorrente {
  cartaoNoSite?: CartaoNoSite;
  /** Quem cobra (vai em tenant_subscriptions.gateway); sem informar, é o Asaas. */
  nome?: "asaas" | "stripe";
  criarCheckout(corpo: Record<string, unknown>): Promise<{ id: string; link: string }>;
  assinatura(id: string): Promise<AssinaturaCobranca>;
  cancelar(id: string): Promise<void>;
  /** Vale também para a cobrança já gerada e ainda não paga. */
  atualizarValor(id: string, valorCents: number): Promise<void>;
  /** Página do cliente no Stripe (faturas e cartão). Devolve o endereço; `voltarUrl` é para onde ele volta. */
  portal?(clienteId: string, voltarUrl: string): Promise<string>;
  /** Cartão que está valendo para a cobrança (bandeira, final e validade). null = não achou. */
  cartaoAtual?(clienteId: string): Promise<{ rotulo: string; validade: string } | null>;
  /** Soma um valor avulso (ex.: diferença de uma troca de plano) à próxima fatura do cliente. */
  ajusteNaProximaFatura?(clienteId: string, centavos: number, descricao: string): Promise<void>;
}

/** null = recorrência desligada. Exige a chave E o token do webhook: sem o aviso do Asaas o pagamento não seria baixado. */
export function asaasDoAmbiente(env: NodeJS.ProcessEnv = process.env): CobrancaRecorrente | null {
  if (!env.ASAAS_API_KEY || !env.ASAAS_WEBHOOK_TOKEN) return null;
  const http = axios.create({ baseURL: asaasBase(env), timeout: 20_000, headers: { access_token: env.ASAAS_API_KEY, "Content-Type": "application/json", "User-Agent": "spy-crm" } });
  const caminho = (id: string) => `/subscriptions/${encodeURIComponent(id)}`;
  return {
    async criarCheckout(corpo) {
      const { data } = await http.post("/checkouts", corpo);
      const link = data?.link || `https://${sandbox(env) ? "sandbox." : ""}asaas.com/checkoutSession/show?id=${encodeURIComponent(String(data?.id))}`;
      if (!data?.id) throw new Error("Asaas não devolveu o checkout.");
      return { id: String(data.id), link: String(link) };
    },
    async assinatura(id) { return (await http.get(caminho(id))).data as AssinaturaCobranca; },
    async cancelar(id) { await http.delete(caminho(id)); },
    async atualizarValor(id, valorCents) { await http.put(caminho(id), { value: valorCents / 100, updatePendingPayments: true }); },
  };
}

/** Guarda, por empresa, os checkouts abertos para reconhecer a assinatura quando o aviso do Asaas chegar. */
const CHAVE = "recorrencia_checkout";
const LOGO = "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg=="; // o Asaas pede uma imagem no item

export class ErroDeRecorrencia extends Error { constructor(msg: string, public status = 409) { super(msg); } }

const diaEmSaoPaulo = (d: Date) => new Intl.DateTimeFormat("en-CA", { timeZone: "America/Sao_Paulo", year: "numeric", month: "2-digit", day: "2-digit" }).format(d);

export function createRecorrencia(deps: { db: SupabaseClient; recorrente: CobrancaRecorrente | null; publicAppUrl: string; catalogo: () => Promise<ItemVenda[]>; /** Aplica o plano na empresa sem mexer no vencimento nem na cobrança. */ aplicarPlano?: (tenantId: string, planId: string, by?: string) => Promise<unknown> }) {
  const { db, recorrente } = deps;
  const gw = recorrente?.nome ?? "asaas";
  const quem = gw === "stripe" ? "O Stripe" : "O Asaas";
  // A mensalidade no cartão (Stripe) leva a taxa do cartão repassada ao cliente; o valor do plano segue sem ela.
  const taxa = taxaCartaoDoAmbiente();
  const taxaDe = (baseCents: number) => (gw === "stripe" ? taxaDoCartaoCents(baseCents, taxa) : 0);

  async function carregar(tenantId: string) {
    const { data } = await db.from("tenant_subscriptions").select("status,gateway,gateway_subscription_id,gateway_customer_id,ciclo,itens,current_period_end,trial_ends_at,plan:subscription_plans(*)").eq("tenant_id", tenantId).maybeSingle();
    const sub: any = data;
    const plan: any = Array.isArray(sub?.plan) ? sub.plan[0] : sub?.plan;
    return { sub, plan };
  }

  async function mensalidade(sub: any, plan: any) {
    const itens = reprecificar(itensGravados(sub.itens), await deps.catalogo());
    return precoDoCiclo(Math.max(0, Number(plan.price_cents) || 0), "monthly") + somaItens(itens, "monthly").recorrente;
  }

  /** O que a tela mostra: se existe, se está ligada, quanto e quando seria a primeira cobrança. */
  async function estado(tenantId: string) {
    const base = { disponivel: !!recorrente, ativa: false, podeAtivar: false, motivo: null as string | null, valorCents: 0, taxaCents: 0, primeiraCobranca: null as string | null, portal: false };
    if (!recorrente) return base;
    const { sub, plan } = await carregar(tenantId);
    if (!sub || !plan) return { ...base, motivo: "Sua empresa ainda não tem uma assinatura cadastrada. Fale com a gente." };
    const mensal = await mensalidade(sub, plan);
    const taxaCents = taxaDe(mensal);
    const valorCents = mensal + taxaCents;
    const gateway = String(sub.gateway || "manual").toLowerCase();
    if (gateway === gw && sub.gateway_subscription_id) return { ...base, ativa: true, valorCents, taxaCents, portal: !!(recorrente.portal && sub.gateway_customer_id) };
    const nao = (motivo: string) => ({ ...base, valorCents, taxaCents, motivo });
    if (gateway !== "manual") return nao("Sua cobrança é feita por outro meio. Fale com a gente para trocar.");
    if (cicloValido(sub.ciclo) === "yearly") return nao("A cobrança automática vale para o plano mensal. O seu é anual.");
    if (!["active", "trial", "past_due"].includes(sub.status)) return nao("Sua assinatura está suspensa ou cancelada. Renove primeiro.");
    if (mensal < 100) return nao("Seu plano não tem mensalidade a cobrar.");
    const fim = new Date((sub.status === "trial" ? sub.trial_ends_at : sub.current_period_end) || 0).getTime();
    return { ...base, podeAtivar: true, valorCents, taxaCents, primeiraCobranca: diaEmSaoPaulo(new Date(Math.max(Date.now(), fim || 0))) };
  }

  /** Quem paga a empresa (administrador), para o cadastro do cartão. */
  async function pagador(tenantId: string): Promise<{ nome: string; email: string }> {
    const { data } = await db.from("users").select("name,email,active").eq("tenant_id", tenantId).eq("is_tenant_admin", true).limit(5);
    const a: any = (data || []).find((u: any) => u.active !== false) ?? {};
    return { nome: String(a.name || "Cliente SPY"), email: String(a.email || "") };
  }

  type CartaoAberto = { clientSecret: string; chavePublica: string; valorCents: number; primeiraCobranca: string };

  /** Abre a página do cartão (Asaas/Stripe hospedado) ou, no Stripe com chave pública, o formulário dentro do SPY. `voltar` é um caminho do próprio SPY. */
  async function iniciar(tenantId: string, voltar: string): Promise<{ url: string } | CartaoAberto> {
    const e = await estado(tenantId);
    if (!recorrente) throw new ErroDeRecorrencia("A cobrança automática ainda não está disponível.", 503);
    if (e.ativa) throw new ErroDeRecorrencia("A cobrança automática já está ligada.");
    if (!e.podeAtivar) throw new ErroDeRecorrencia(e.motivo || "Não foi possível ligar a cobrança automática.");
    const { plan } = await carregar(tenantId);
    if (recorrente.cartaoNoSite) {
      try {
        const { clientSecret } = await recorrente.cartaoNoSite.abrir({ tenantId, ...(await pagador(tenantId)) });
        return { clientSecret, chavePublica: recorrente.cartaoNoSite.chavePublica, valorCents: e.valorCents, primeiraCobranca: e.primeiraCobranca! };
      } catch (err: any) {
        console.error("[recorrencia] cartão no site:", err?.message);
        throw new ErroDeRecorrencia("Não foi possível abrir o cadastro do cartão. Tente de novo ou fale com a gente.", 502);
      }
    }
    const url = `${deps.publicAppUrl}${voltar}`;
    let criado: { id: string; link: string };
    try {
      criado = await recorrente.criarCheckout({
        billingTypes: ["CREDIT_CARD"], chargeTypes: ["RECURRENT"], minutesToExpire: 60, externalReference: tenantId,
        callback: { successUrl: `${url}${voltar.includes("?") ? "&" : "?"}cartao=ok`, cancelUrl: url, expiredUrl: url },
        items: [{ name: "Assinatura SPY", description: `Mensalidade do plano de ${plan.name}`.slice(0, 150), quantity: 1, value: e.valorCents / 100, imageBase64: LOGO }],
        subscription: { cycle: "MONTHLY", nextDueDate: e.primeiraCobranca },
      });
    } catch (err: any) {
      console.error("[recorrencia] checkout:", err?.response?.data || err?.message);
      throw new ErroDeRecorrencia("Não foi possível abrir a página do cartão. Tente de novo ou fale com a gente.", 502);
    }
    const { data: antes } = await db.from("app_settings").select("value").eq("tenant_id", tenantId).eq("key", CHAVE).maybeSingle();
    const checkouts = [...(((antes as any)?.value?.checkouts as string[]) || []), criado.id].slice(-5);
    const { error } = await db.from("app_settings").upsert({ tenant_id: tenantId, key: CHAVE, value: { checkouts, em: new Date().toISOString() } }, { onConflict: "tenant_id,key" });
    if (error) throw new ErroDeRecorrencia("Não foi possível iniciar a cobrança automática.", 500);
    return { url: criado.link };
  }

  /** O cartão foi confirmado no formulário: cria a assinatura e liga à empresa. Pode vir duas vezes (tela e aviso): a segunda não faz nada. */
  async function concluirCartao(tenantId: string, setupIntentId: string, referencia?: string): Promise<{ ok: true }> {
    const cartao = recorrente?.cartaoNoSite;
    if (!cartao) throw new ErroDeRecorrencia("A cobrança automática ainda não está disponível.", 503);
    const e = await estado(tenantId);
    if (e.ativa) return { ok: true };
    if (!e.podeAtivar) throw new ErroDeRecorrencia(e.motivo || "Não foi possível ligar a cobrança automática.");
    const { plan } = await carregar(tenantId);
    let feito: { subscriptionId: string; customerId: string | null };
    try { feito = await cartao.ativar(setupIntentId, { tenantId, valorCents: e.valorCents, primeiraCobranca: e.primeiraCobranca!, descricao: `Mensalidade do plano de ${plan.name}`.slice(0, 150), referencia, planoCodigo: plan.code ? String(plan.code) : undefined }); }
    catch (err: any) {
      console.error("[recorrencia] ativar cartão:", err?.message);
      throw new ErroDeRecorrencia("Não foi possível confirmar o cartão. Tente de novo ou fale com a gente.", 502);
    }
    const { error } = await db.from("tenant_subscriptions").update({ gateway: gw, gateway_subscription_id: feito.subscriptionId, gateway_customer_id: feito.customerId, updated_at: new Date().toISOString() }).eq("tenant_id", tenantId);
    if (error) throw new ErroDeRecorrencia("O cartão foi aceito, mas não foi possível ligar a cobrança. Fale com a gente.", 500);
    await db.from("billing_events").insert({ tenant_id: tenantId, type: "gateway_webhook", gateway_ref: `cartao:${feito.subscriptionId}`, payload: { action: "recorrencia_ligada_no_site" } });
    return { ok: true };
  }

  async function cancelar(tenantId: string, por: string) {
    if (!recorrente) throw new ErroDeRecorrencia("A cobrança automática não está disponível. Fale com a gente.", 503);
    const { sub } = await carregar(tenantId);
    const id = sub?.gateway === gw ? String(sub.gateway_subscription_id || "") : "";
    if (!id) throw new ErroDeRecorrencia("Não há cobrança automática ligada.");
    // Desliga aqui antes: o aviso de "assinatura removida" do Asaas não encontra mais a empresa e não bloqueia ninguém.
    const trocar = (gateway: string, gid: string | null) => db.from("tenant_subscriptions").update({ gateway, gateway_subscription_id: gid, updated_at: new Date().toISOString() }).eq("tenant_id", tenantId);
    const { error } = await trocar("manual", null);
    if (error) throw new ErroDeRecorrencia("Não foi possível cancelar. Tente de novo.", 500);
    try { await recorrente.cancelar(id); }
    catch (err: any) {
      console.error("[recorrencia] cancelar:", err?.response?.data || err?.message);
      await trocar(gw, id);
      throw new ErroDeRecorrencia(`${quem} não confirmou o cancelamento. Tente de novo ou fale com a gente.`, 502);
    }
    await db.from("billing_events").insert({ tenant_id: tenantId, type: "gateway_webhook", gateway_ref: `cancel:${id}`, payload: { action: "recorrencia_cancelada", by: por } });
  }

  /** Depois de uma compra: leva o novo valor para a cobrança automática. null = não há cobrança automática ligada. */
  async function atualizarValor(tenantId: string): Promise<{ ok: boolean; valorCents: number } | null> {
    const { sub, plan } = await carregar(tenantId);
    if (!sub || !plan || sub.gateway !== gw || !sub.gateway_subscription_id) return null;
    const mensal = await mensalidade(sub, plan);
    const valorCents = mensal + taxaDe(mensal);
    if (!recorrente) return { ok: false, valorCents };
    try { await recorrente.atualizarValor(String(sub.gateway_subscription_id), valorCents); return { ok: true, valorCents }; }
    catch (err: any) { console.error("[recorrencia] valor:", err?.response?.data || err?.message); return { ok: false, valorCents }; }
  }

  /** Abre o portal do cliente no Stripe: só para quem já paga no cartão por ele. `voltar` é um caminho do próprio SPY. */
  async function abrirPortal(tenantId: string, voltar: string): Promise<{ url: string }> {
    if (!recorrente?.portal) throw new ErroDeRecorrencia("O portal de pagamento não está disponível.", 503);
    const { sub } = await carregar(tenantId);
    const cliente = sub?.gateway === gw ? String(sub.gateway_customer_id || "") : "";
    if (!cliente) throw new ErroDeRecorrencia("Ainda não há cartão cadastrado para abrir o portal.", 409);
    try { return { url: await recorrente.portal(cliente, `${deps.publicAppUrl}${voltar}`) }; }
    catch (err: any) {
      console.error("[recorrencia] portal:", err?.message);
      throw new ErroDeRecorrencia("Não foi possível abrir o portal agora. Tente de novo em instantes.", 502);
    }
  }

  /** Abre o formulário do cartão novo (quem já paga no cartão). */
  async function abrirTrocaDeCartao(tenantId: string): Promise<{ clientSecret: string; chavePublica: string }> {
    const cartao = recorrente?.cartaoNoSite;
    if (!cartao?.trocarAbrir) throw new ErroDeRecorrencia("A troca de cartão não está disponível.", 503);
    const { sub } = await carregar(tenantId);
    const cliente = sub?.gateway === gw ? String(sub.gateway_customer_id || "") : "";
    if (!cliente || !sub?.gateway_subscription_id) throw new ErroDeRecorrencia("Ainda não há cobrança automática no cartão.", 409);
    try { return { ...(await cartao.trocarAbrir({ tenantId, clienteId: cliente })), chavePublica: cartao.chavePublica }; }
    catch (err: any) {
      console.error("[recorrencia] trocar cartão (abrir):", err?.message);
      throw new ErroDeRecorrencia("Não foi possível abrir o cadastro do cartão. Tente de novo em instantes.", 502);
    }
  }

  async function concluirTrocaDeCartao(tenantId: string, setupIntentId: string): Promise<{ ok: true }> {
    const cartao = recorrente?.cartaoNoSite;
    if (!cartao?.trocarConcluir) throw new ErroDeRecorrencia("A troca de cartão não está disponível.", 503);
    const { sub } = await carregar(tenantId);
    const cliente = sub?.gateway === gw ? String(sub.gateway_customer_id || "") : "";
    const assinaturaId = String(sub?.gateway_subscription_id || "");
    if (!cliente || !assinaturaId) throw new ErroDeRecorrencia("Ainda não há cobrança automática no cartão.", 409);
    try { await cartao.trocarConcluir(setupIntentId, { tenantId, clienteId: cliente, assinaturaId }); }
    catch (err: any) {
      console.error("[recorrencia] trocar cartão (concluir):", err?.message);
      throw new ErroDeRecorrencia("Não foi possível confirmar o cartão novo. Tente de novo ou fale com a gente.", 502);
    }
    await db.from("billing_events").insert({ tenant_id: tenantId, type: "gateway_webhook", gateway_ref: `troca:${setupIntentId}`, payload: { action: "cartao_trocado" } });
    return { ok: true };
  }

  /** Pagamentos da mensalidade (confirmados ou recusados), do mais novo para o mais antigo. */
  async function pagamentos(tenantId: string) {
    const { data } = await db.from("billing_events").select("id,type,amount_cents,created_at,gateway_ref").eq("tenant_id", tenantId)
      .in("type", ["payment_confirmed", "payment_overdue", "refund"]).order("created_at", { ascending: false }).limit(60);
    return ((data as any[]) || []).map((e) => ({
      id: String(e.id), data: String(e.created_at), valorCents: Number(e.amount_cents) || 0, pago: e.type === "payment_confirmed",
      situacao: e.type === "refund" ? "reembolsado" : e.type === "payment_confirmed" ? "pago" : "recusado",
    }));
  }

  /** Dados do recibo de um pagamento confirmado desta empresa; null se não for dela. */
  async function dadosDoRecibo(tenantId: string, eventoId: string, tipo: "payment_confirmed" | "payment_overdue" | "refund" = "payment_confirmed") {
    const { data: e } = await db.from("billing_events").select("id,type,amount_cents,created_at,gateway_ref,payload").eq("tenant_id", tenantId).eq("id", eventoId).maybeSingle();
    const ev: any = e;
    if (!ev || ev.type !== tipo) return null;
    const [ctx, { sub, plan }] = await Promise.all([contextoDoDocumento(db, tenantId), carregar(tenantId)]);
    return {
      ...ctx, id: String(ev.id), cartao: String(ev.payload?.cartao || ev.payload?.recusa?.cartao || ""), motivo: String(ev.payload?.recusa?.motivo || ""), proximaTentativa: ev.payload?.recusa?.proxima ? String(ev.payload.recusa.proxima) : undefined, pagamentoOriginal: ev.payload?.pagamentoOriginal ? String(ev.payload.pagamentoOriginal) : undefined, plano: String(plan?.name || "SPY"), valorCents: Number(ev.amount_cents) || 0,
      pagoEm: String(ev.created_at), forma: sub?.gateway === "stripe" || sub?.gateway === "asaas" ? "Cartão de crédito" : "Pix", referencia: String(ev.payload?.paymentId || ev.payload?.chargeId || ev.gateway_ref || ev.id),
    };
  }

  /**
   * Portal do cliente: tudo da assinatura numa chamada só (plano, situação, vencimento, forma de pagamento, cartão e Pix em aberto).
   * Não depende do Stripe estar ligado: quem paga por Pix também vê o plano e a cobrança em aberto.
   */
  async function portal(tenantId: string) {
    const { sub, plan } = await carregar(tenantId);
    if (!sub || !plan) return { temAssinatura: false as const };
    const lista = await deps.catalogo();
    const itensBrutos = reprecificar(itensGravados(sub.itens), lista);
    const ciclo = cicloValido(sub.ciclo);
    const base = precoDoCiclo(Math.max(0, Number(plan.price_cents) || 0), ciclo) + somaItens(itensBrutos, ciclo).recorrente;
    const gateway = String(sub.gateway || "manual").toLowerCase();
    const automatica = gateway === gw && !!sub.gateway_subscription_id && !!recorrente;
    const taxaCents = automatica && ciclo === "monthly" ? taxaDe(base) : 0;
    const fimIso: string | null = (sub.status === "trial" ? sub.trial_ends_at : sub.current_period_end) ?? null;
    const dias = fimIso ? Math.ceil((new Date(fimIso).getTime() - Date.now()) / 86_400_000) : null;
    const situacao = ["suspended", "canceled"].includes(sub.status) ? "suspensa"
      : sub.status === "past_due" || (dias !== null && dias < 0) ? "atrasada"
      : dias !== null && dias <= 7 ? "vencendo" : sub.status === "trial" ? "teste" : "em_dia";
    let cartao: { rotulo: string; validade: string } | null = null;
    if (automatica && recorrente?.cartaoAtual && sub.gateway_customer_id) cartao = await recorrente.cartaoAtual(String(sub.gateway_customer_id)).catch(() => null);
    const agora = new Date().toISOString();
    const { data: p } = await db.from("checkout_orders").select("id,token,status,total_cents,pix_payload,expires_at,created_at,txid")
      .eq("tenant_id", tenantId).eq("kind", "renewal").in("status", ["pending", "awaiting_confirmation"])
      .order("created_at", { ascending: false }).limit(10);
    const o: any = ((p as any[]) || []).find((x) => !!x.pix_payload);
    const aberto = o && (o.status === "awaiting_confirmation" || String(o.expires_at) > agora)
      ? { id: String(o.id), token: String(o.token), valorCents: Number(o.total_cents) || 0, copiaECola: String(o.pix_payload), expiraEm: String(o.expires_at), emConferencia: o.status === "awaiting_confirmation", automatico: /^(ASAAS|STRIPE):/.test(String(o.txid || "")) } : null;
    return {
      temAssinatura: true as const,
      plano: String(plan.name || "SPY"), ciclo, situacao, venceEm: fimIso, diasParaVencer: dias,
      valorCents: base + taxaCents, taxaCents,
      itens: itensBrutos.map((i) => ({ nome: String(i.nome || i.sku), qtd: Number(i.qtd) || 1, mensalCents: Number(i.mensalCents) || 0 })),
      forma: automatica ? ("cartao" as const) : ("pix" as const), cartao,
      /** Pix só pode ser gerado por quem não está no cartão automático (o cartão cobra sozinho). */
      podePagarPorPix: !automatica && base >= 100,
      aberto,
    };
  }

  // ── Troca de plano pelo próprio cliente ─────────────────────────────────────────────
  const CHAVE_AJUSTE = "ajuste_de_plano";
  const CHAVE_AGENDADA = "troca_de_plano_agendada";
  const diaBr = (iso: string | null) => (iso ? new Intl.DateTimeFormat("pt-BR", { timeZone: "America/Sao_Paulo" }).format(new Date(iso)) : "");
  const lerAjuste = async (tenantId: string, chave: string) => {
    const { data } = await db.from("app_settings").select("value").eq("tenant_id", tenantId).eq("key", chave).maybeSingle();
    const v: any = (data as any)?.value;
    return v && typeof v === "object" && Object.keys(v).length ? v : null;
  };
  const apagarChave = (tenantId: string, chave: string) => db.from("app_settings").delete().eq("tenant_id", tenantId).eq("key", chave);

  async function usuariosAtivos(tenantId: string): Promise<number> {
    const { data } = await db.from("users").select("id,active").eq("tenant_id", tenantId);
    return ((data as any[]) || []).filter((u) => u.active !== false).length;
  }

  /** Planos que o cliente pode escolher, com o que muda em cada um (valor, quando vale, bloqueios). */
  async function planos(tenantId: string) {
    const { sub, plan } = await carregar(tenantId);
    if (!sub || !plan) return { podeTrocar: false as const, motivo: "Sua empresa ainda não tem uma assinatura cadastrada. Fale com a gente." };
    const ciclo = cicloValido(sub.ciclo);
    const fim: string | null = (sub.status === "trial" ? sub.trial_ends_at : sub.current_period_end) ?? null;
    let bloqueio: string | null = null;
    if (["suspended", "canceled"].includes(sub.status)) bloqueio = "Sua assinatura está suspensa ou cancelada. Renove primeiro.";
    else if (sub.status === "past_due") bloqueio = "Há um pagamento em atraso. Regularize antes de trocar de plano.";
    const { data } = await db.from("subscription_plans").select("id,code,name,price_cents,limits,tagline,sort_order").eq("active", true).eq("show_on_site", true).order("sort_order").order("price_cents");
    const itens = reprecificar(itensGravados(sub.itens), await deps.catalogo());
    const extras = somaItens(itens, ciclo).recorrente;
    const usuarios = await usuariosAtivos(tenantId);
    const automatica = String(sub.gateway || "manual").toLowerCase() === gw && !!sub.gateway_subscription_id && !!recorrente;
    const atualCiclo = precoDoCiclo(Math.max(0, Number(plan.price_cents) || 0), ciclo);
    const emTeste = sub.status === "trial";
    const lista = ((data as any[]) || []).map((p) => {
      const novoCiclo = precoDoCiclo(Math.max(0, Number(p.price_cents) || 0), ciclo);
      const limite = Number(p.limits?.users) > 0 ? Number(p.limits.users) : null;
      const atual = p.id === plan.id;
      const direcao = atual ? "atual" : novoCiclo > atualCiclo ? "subir" : "descer";
      let ajusteCents = 0, aviso = "", impedimento: string | null = null;
      if (direcao === "subir") {
        ajusteCents = emTeste ? 0 : proporcional(novoCiclo - atualCiclo, fim, ciclo);
        if (ajusteCents > 0 && automatica && ciclo === "monthly") ajusteCents += taxaDe(ajusteCents);
        aviso = emTeste ? "Vale agora. Você ainda está no teste, então nada é cobrado a mais."
          : ajusteCents > 0 ? `Vale agora. A diferença deste período (${(ajusteCents / 100).toLocaleString("pt-BR", { style: "currency", currency: "BRL" })}) entra na sua próxima cobrança.` : "Vale agora, sem custo a mais neste período.";
      } else if (direcao === "descer") {
        aviso = `Vale a partir de ${diaBr(fim) || "o fim do período pago"}, quando termina o que você já pagou. Sem reembolso do período atual.`;
        if (limite !== null && usuarios > limite) impedimento = `Você tem ${usuarios} usuários ativos e este plano permite ${limite}. Desative usuários antes de descer.`;
      }
      return { code: String(p.code), nome: String(p.name), usuarios: limite, mensalCents: novoCiclo + extras, planoCents: novoCiclo, direcao, ajusteCents, aviso, impedimento };
    });
    return {
      podeTrocar: !bloqueio as boolean, motivo: bloqueio, atual: String(plan.code), ciclo, venceEm: fim, usuariosAtivos: usuarios, lista,
      agendada: await lerAjuste(tenantId, CHAVE_AGENDADA), ajuste: await lerAjuste(tenantId, CHAVE_AJUSTE),
    };
  }

  async function trocarPlano(tenantId: string, codigo: string, by: string) {
    if (!deps.aplicarPlano) throw new ErroDeRecorrencia("A troca de plano não está disponível.", 503);
    const v: any = await planos(tenantId);
    if (!v.podeTrocar) throw new ErroDeRecorrencia(v.motivo || "Não é possível trocar de plano agora.");
    const alvo = (v.lista as any[]).find((p) => p.code === codigo);
    if (!alvo) throw new ErroDeRecorrencia("Plano não encontrado.", 404);
    if (alvo.direcao === "atual") throw new ErroDeRecorrencia("Este já é o seu plano.");
    if (alvo.impedimento) throw new ErroDeRecorrencia(alvo.impedimento);
    const { data: linha } = await db.from("subscription_plans").select("id,name").eq("code", codigo).maybeSingle();
    const planoId = String((linha as any)?.id || "");
    if (!planoId) throw new ErroDeRecorrencia("Plano não encontrado.", 404);
    const { sub, plan } = await carregar(tenantId);
    const registrar = (action: string, extra: Record<string, unknown>) => db.from("billing_events").insert({ tenant_id: tenantId, type: "gateway_webhook", gateway_ref: `${action}:${Date.now()}`, payload: { action, by, de: plan?.code, para: codigo, ...extra } });

    if (alvo.direcao === "descer") {
      await db.from("app_settings").upsert({ tenant_id: tenantId, key: CHAVE_AGENDADA, value: { codigo, planoId, nome: alvo.nome, fim: v.venceEm, em: new Date().toISOString() } }, { onConflict: "tenant_id,key" });
      await registrar("troca_de_plano_agendada", { fim: v.venceEm });
      return { quando: "depois" as const, nome: alvo.nome, fim: v.venceEm as string | null, ajusteCents: 0 };
    }
    // Subir: vale já. Se havia uma descida marcada, ela deixa de valer.
    await deps.aplicarPlano(tenantId, planoId, by);
    await apagarChave(tenantId, CHAVE_AGENDADA);
    const automatica = String(sub?.gateway || "manual").toLowerCase() === gw && !!sub?.gateway_subscription_id && !!recorrente;
    let ajusteFeito = false;
    if (automatica) {
      await atualizarValor(tenantId); // as próximas cobranças já saem no valor do plano novo
      if (alvo.ajusteCents > 0 && recorrente?.ajusteNaProximaFatura && sub.gateway_customer_id) {
        try { await recorrente.ajusteNaProximaFatura(String(sub.gateway_customer_id), alvo.ajusteCents, `Ajuste de plano: ${plan?.name} para ${alvo.nome}`); ajusteFeito = true; }
        catch (err: any) { console.error("[recorrencia] ajuste de plano:", err?.message); }
      }
    }
    if (alvo.ajusteCents > 0 && !ajusteFeito) {
      const antes = await lerAjuste(tenantId, CHAVE_AJUSTE);
      await db.from("app_settings").upsert({ tenant_id: tenantId, key: CHAVE_AJUSTE, value: { cents: (Number(antes?.cents) || 0) + alvo.ajusteCents, para: alvo.nome, em: new Date().toISOString() } }, { onConflict: "tenant_id,key" });
    }
    await registrar("plano_alterado", { ajusteCents: alvo.ajusteCents });
    return { quando: "agora" as const, nome: alvo.nome, fim: null, ajusteCents: alvo.ajusteCents };
  }

  async function desfazerTrocaAgendada(tenantId: string, by: string) {
    if (!(await lerAjuste(tenantId, CHAVE_AGENDADA))) return;
    await apagarChave(tenantId, CHAVE_AGENDADA);
    await db.from("billing_events").insert({ tenant_id: tenantId, type: "gateway_webhook", gateway_ref: `troca_de_plano_desfeita:${Date.now()}`, payload: { action: "troca_de_plano_desfeita", by } });
  }

  /** Rotina diária: põe em vigor as descidas de plano cujo período pago está acabando (1 dia antes, para a renovação já sair no valor novo). */
  async function aplicarTrocasAgendadas(): Promise<number> {
    if (!deps.aplicarPlano) return 0;
    const { data } = await db.from("app_settings").select("tenant_id,value").eq("key", CHAVE_AGENDADA);
    let feitas = 0;
    for (const l of ((data as any[]) || [])) {
      const v = l.value || {};
      const { sub } = await carregar(String(l.tenant_id));
      const fim = new Date(sub?.current_period_end || v.fim || 0).getTime();
      if (!sub || !v.planoId || !(fim > 0) || fim - Date.now() > 86_400_000) continue;
      try {
        await deps.aplicarPlano(String(l.tenant_id), String(v.planoId), undefined);
        await apagarChave(String(l.tenant_id), CHAVE_AGENDADA);
        await atualizarValor(String(l.tenant_id)); // no cartão automático, a renovação já sai no valor novo
        await db.from("billing_events").insert({ tenant_id: l.tenant_id, type: "gateway_webhook", gateway_ref: `troca_de_plano_aplicada:${Date.now()}`, payload: { action: "troca_de_plano_aplicada", para: v.codigo } });
        feitas++;
      } catch (e: any) { console.error("[recorrencia] troca agendada:", e?.message); }
    }
    return feitas;
  }

  /** Valor avulso a somar à próxima cobrança por Pix (diferença de um plano que subiu). */
  async function ajusteDoPlano(tenantId: string): Promise<number> { return Math.max(0, Number((await lerAjuste(tenantId, CHAVE_AJUSTE))?.cents) || 0); }
  async function ajusteDoPlanoPago(tenantId: string) { await apagarChave(tenantId, CHAVE_AJUSTE); }

  return { planos, trocarPlano, desfazerTrocaAgendada, aplicarTrocasAgendadas, ajusteDoPlano, ajusteDoPlanoPago, portal, estado, iniciar, concluirCartao, cancelar, atualizarValor, abrirPortal, abrirTrocaDeCartao, concluirTrocaDeCartao, pagamentos, dadosDoRecibo };
}

/**
 * Aviso do Asaas sobre uma assinatura que o SPY ainda não conhece: se ela nasceu de um checkout nosso, liga à empresa.
 * Uma segunda assinatura para quem já tem uma é cancelada, para não cobrar em dobro. Erro de rede sobe (o Asaas reenvia).
 */
export async function vincularAssinatura(db: SupabaseClient, recorrente: CobrancaRecorrente, subId: string): Promise<boolean> {
  const a = await recorrente.assinatura(subId);
  if (!a || a.deleted) return false;
  const { data: abertos } = await db.from("app_settings").select("tenant_id,value").eq("key", CHAVE);
  const dono: any = (abertos || []).find((r: any) => !!a.checkoutSession && r.value?.checkouts?.includes(a.checkoutSession))
    ?? (abertos || []).find((r: any) => r.tenant_id === a.externalReference);
  if (!dono) return false;
  const { data } = await db.from("tenant_subscriptions").select("gateway,gateway_subscription_id").eq("tenant_id", dono.tenant_id).maybeSingle();
  const sub: any = data;
  if (!sub) return false;
  const nome = recorrente.nome ?? "asaas";
  if (sub.gateway === nome && sub.gateway_subscription_id && sub.gateway_subscription_id !== subId) {
    console.error(`[recorrencia] segunda assinatura ${subId} para a empresa ${dono.tenant_id}: cancelando`);
    await recorrente.cancelar(subId);
    return false;
  }
  const { error } = await db.from("tenant_subscriptions").update({ gateway: nome, gateway_subscription_id: subId, gateway_customer_id: a.customer ?? null, updated_at: new Date().toISOString() }).eq("tenant_id", dono.tenant_id);
  if (error) throw new Error(error.message);
  return true;
}

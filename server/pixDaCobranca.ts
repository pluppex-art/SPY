// Pix do checkout cobrado pelo Asaas: o pagamento é reconhecido sozinho e o acesso é liberado sem ninguém conferir.
// Liga com ASAAS_API_KEY e ASAAS_WEBHOOK_TOKEN no servidor (as mesmas da cobrança no cartão); sem elas o checkout
// segue com o Pix direto e o comprovante. Como configurar: docs/asaas-recorrencia.md.
import axios from "axios";
import { asaasBase } from "./recorrencia.js";

export interface PagamentoCobranca { id: string; status: string; value: number; externalReference?: string | null; deleted?: boolean; /** Cartão do checkout: a pessoa pediu a renovação automática. */ recorrente?: boolean }
export interface NovaCobrancaPix { nome: string; documento: string; email: string; telefone: string; valorCents: number; referencia: string; descricao: string; /** Código do plano e valor da implantação, para marcar a cobrança no Stripe. */ planoCodigo?: string; implantacaoCents?: number }
/** Primeiro pagamento no cartão, dentro da tela do SPY (só o Stripe faz). */
export interface CartaoDoPedido {
  chavePublica: string;
  criar(c: NovaCobrancaPix & { recorrente: boolean; taxaCents?: number }): Promise<{ id: string }>;
  /** Segredo do formulário de uma cobrança que ainda espera o cartão; null se ela já não aceita pagamento. */
  segredo(id: string): Promise<string | null>;
}
export interface CobrancaPix {
  cartao?: CartaoDoPedido;
  /** Quem cobra; sem informar, é o Asaas. */
  nome?: "asaas" | "stripe";
  criar(c: NovaCobrancaPix): Promise<{ id: string; copiaECola: string }>;
  consultar(id: string): Promise<PagamentoCobranca>;
  cancelar(id: string): Promise<void>;
  /** Falha se a chave não for aceita. */
  testar(): Promise<void>;
}

/** O Asaas não cria cobrança abaixo deste valor. */
export const MINIMO_ASAAS_CENTS = 500;
export const PAGO_NA_COBRANCA = new Set(["RECEIVED", "CONFIRMED", "RECEIVED_IN_CASH"]);

const amanhaEmSaoPaulo = () => new Intl.DateTimeFormat("en-CA", { timeZone: "America/Sao_Paulo", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date(Date.now() + 86_400_000));

export function asaasPixDoAmbiente(env: NodeJS.ProcessEnv = process.env): CobrancaPix | null {
  if (!env.ASAAS_API_KEY || !env.ASAAS_WEBHOOK_TOKEN) return null;
  const http = axios.create({ baseURL: asaasBase(env), timeout: 15_000, headers: { access_token: env.ASAAS_API_KEY, "Content-Type": "application/json", "User-Agent": "spy-crm" } });
  const caminho = (id: string) => `/payments/${encodeURIComponent(id)}`;

  /** O Asaas aceita cadastro repetido; procura pelo documento antes de criar. */
  async function cliente(c: NovaCobrancaPix): Promise<string> {
    const { data } = await http.get("/customers", { params: { cpfCnpj: c.documento, limit: 10 } });
    const achado = (data?.data || []).find((x: any) => !x.deleted && String(x.cpfCnpj || "").replace(/\D/g, "") === c.documento);
    if (achado) return String(achado.id);
    const novo = await http.post("/customers", { name: c.nome.slice(0, 100), cpfCnpj: c.documento, email: c.email, mobilePhone: c.telefone.replace(/\D/g, "") || undefined, notificationDisabled: true });
    return String(novo.data.id);
  }

  return {
    async criar(c) {
      const { data } = await http.post("/payments", { customer: await cliente(c), billingType: "PIX", value: c.valorCents / 100, dueDate: amanhaEmSaoPaulo(), externalReference: c.referencia, description: c.descricao.slice(0, 500) });
      const id = String(data?.id || "");
      if (!id) throw new Error("O Asaas não devolveu a cobrança.");
      const qr = await http.get(`${caminho(id)}/pixQrCode`);
      if (!qr.data?.payload) { await http.delete(caminho(id)).catch(() => {}); throw new Error("O Asaas não devolveu o código Pix."); }
      return { id, copiaECola: String(qr.data.payload) };
    },
    async consultar(id) { return (await http.get(caminho(id))).data as PagamentoCobranca; },
    async cancelar(id) { await http.delete(caminho(id)); },
    async testar() { await http.get("/payments", { params: { limit: 1 } }); },
  };
}

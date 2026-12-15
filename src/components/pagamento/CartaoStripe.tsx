import { useEffect, useRef, useState } from "react";
import { loadStripe, type Stripe, type StripeElements } from "@stripe/stripe-js";
import { Loader2, Lock } from "lucide-react";

/** Resposta do servidor quando o cartão é digitado dentro do SPY (Stripe). */
export type CartaoAberto = { clientSecret: string; chavePublica: string; valorCents: number; primeiraCobranca: string };
export const ehCartaoAberto = (r: any): r is CartaoAberto => !!r?.clientSecret && !!r?.chavePublica;

export const dataBr = (iso: string) => iso.split("-").reverse().join("/");

interface Props {
  aberto: CartaoAberto;
  /** Tema escuro (o checkout é sempre escuro). */
  escuro?: boolean;
  /** Chamado com o id do cartão confirmado; se lançar erro, a mensagem aparece abaixo do formulário. */
  onConfirmado: (setupIntentId: string) => Promise<void>;
  onCancelar?: () => void;
  classeBotao?: string;
  classeBotaoSecundario?: string;
  classeErro?: string;
  /** "pagamento": o cartão paga um valor agora (checkout). Padrão: só guarda o cartão para a mensalidade. */
  modo?: "guardar" | "pagamento";
  rotuloBotao?: string;
}

/**
 * Formulário de cartão do Stripe (Payment Element) dentro da tela do SPY. Os dados do cartão vão direto do navegador
 * para o Stripe: o SPY só recebe a confirmação e cria a assinatura.
 */
export function CartaoStripe({ aberto, escuro = false, onConfirmado, onCancelar, classeBotao = "", classeBotaoSecundario = "", classeErro = "", modo = "guardar", rotuloBotao }: Props) {
  const lugar = useRef<HTMLDivElement>(null);
  const stripe = useRef<Stripe | null>(null);
  const elementos = useRef<StripeElements | null>(null);
  const [pronto, setPronto] = useState(false);
  const [ocupado, setOcupado] = useState(false);
  const [erro, setErro] = useState("");

  useEffect(() => {
    let vivo = true;
    let elemento: { destroy: () => void } | null = null;
    setPronto(false); setErro("");
    loadStripe(aberto.chavePublica, { locale: "pt-BR" }).then((s) => {
      if (!vivo || !s || !lugar.current) { if (vivo && !s) setErro("Não foi possível carregar o formulário do cartão. Atualize a página."); return; }
      stripe.current = s;
      const e = s.elements({
        clientSecret: aberto.clientSecret,
        appearance: { theme: escuro ? "night" : "stripe", variables: { colorPrimary: "#7A2BFF", borderRadius: "12px", fontFamily: "Instrument Sans, system-ui, -apple-system, Segoe UI, sans-serif" } },
      });
      elementos.current = e;
      const p = e.create("payment", { layout: "tabs" });
      p.on("ready", () => vivo && setPronto(true));
      p.mount(lugar.current);
      elemento = p;
    }).catch(() => vivo && setErro("Não foi possível carregar o formulário do cartão. Atualize a página."));
    return () => { vivo = false; elemento?.destroy(); };
  }, [aberto.clientSecret, aberto.chavePublica, escuro]);

  const confirmar = async (ev: React.FormEvent) => {
    ev.preventDefault();
    if (!stripe.current || !elementos.current || ocupado) return;
    setOcupado(true); setErro("");
    try {
      const opcoes = { elements: elementos.current, redirect: "if_required" as const, confirmParams: { return_url: window.location.href } };
      const r = modo === "pagamento" ? await stripe.current.confirmPayment(opcoes) : await stripe.current.confirmSetup(opcoes);
      if (r.error) { setErro(r.error.message || "O cartão não foi aceito. Confira os dados ou use outro cartão."); return; }
      const intent = "paymentIntent" in r ? r.paymentIntent : (r as any).setupIntent;
      if (!intent || (intent.status !== "succeeded" && !(modo === "pagamento" && intent.status === "processing"))) { setErro("O cartão ainda não foi confirmado. Tente de novo."); return; }
      await onConfirmado(intent.id);
    } catch (e: any) {
      setErro(e?.message || "Não foi possível concluir. Tente de novo.");
    } finally {
      setOcupado(false);
    }
  };

  return (
    <form onSubmit={confirmar} aria-label="Cartão de crédito">
      <div ref={lugar} />
      {!pronto && !erro && <p aria-live="polite"><Loader2 className="animate-spin inline" size={16} aria-hidden="true" /> Carregando o formulário seguro do cartão…</p>}
      {erro && <p role="alert" className={classeErro}>{erro}</p>}
      <p style={{ fontSize: 12, opacity: 0.75, margin: "10px 0" }}><Lock size={12} aria-hidden="true" style={{ display: "inline", verticalAlign: "-1px" }} /> Os dados do cartão vão direto para o Stripe. O SPY não os recebe nem guarda.</p>
      <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
        <button type="submit" className={classeBotao} disabled={!pronto || ocupado}>
          {ocupado && <Loader2 className="animate-spin" size={18} aria-hidden="true" />} {rotuloBotao || "Ativar cobrança automática"}
        </button>
        {onCancelar && <button type="button" className={classeBotaoSecundario} disabled={ocupado} onClick={onCancelar}>Agora não</button>}
      </div>
    </form>
  );
}

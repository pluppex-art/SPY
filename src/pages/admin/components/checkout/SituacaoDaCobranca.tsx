import { useCallback, useEffect, useState } from "react";
import { RefreshCw, UploadCloud } from "lucide-react";
import { Card } from "../../../../components/ui/card";
import { Button } from "../../../../components/ui/button";
import { Badge } from "../../../../components/ui/badge";
import { call } from "./comum";

interface Situacao { provedor: "Stripe" | "Asaas"; ligado: boolean; chave: boolean; segredo: boolean; teste: boolean; webhook: string; aceita: boolean | null }

/** Diz se o Pix do checkout está passando pelo Stripe (ou Asaas) e, se não, o que falta fazer. */
export function SituacaoDaCobranca() {
  const [s, setS] = useState<Situacao | null>(null);
  const [erro, setErro] = useState("");
  const carregar = useCallback(async () => {
    setErro("");
    try { setS(await call<Situacao>("GET", "/api/checkout/admin/cobranca")); } catch (e: any) { setErro(e.message); }
  }, []);
  useEffect(() => { void carregar(); }, [carregar]);

  // Deixa o catálogo do Stripe (planos, implantações e adicionais) igual ao que está no SPY.
  const [sincronizando, setSincronizando] = useState(false);
  const [sincronia, setSincronia] = useState<{ ok: boolean; texto: string } | null>(null);
  const sincronizar = async () => {
    setSincronizando(true); setSincronia(null);
    try {
      const r = await call<{ ok: boolean; resumo: { sincronizados: number; com_erro: number; mudancas: number } }>("POST", "/api/checkout/admin/stripe/sincronizar-catalogo", {});
      const { sincronizados, com_erro, mudancas } = r.resumo;
      setSincronia({
        ok: r.ok,
        texto: com_erro
          ? `${sincronizados} conferidos, ${com_erro} com erro. Veja o log do servidor e tente de novo.`
          : mudancas ? `Pronto: ${sincronizados} itens conferidos e ${mudancas} ajustes feitos no Stripe.` : `Pronto: ${sincronizados} itens conferidos, o Stripe já estava igual ao SPY.`,
      });
    } catch (e: any) { setSincronia({ ok: false, texto: e.message || "Não foi possível sincronizar." }); }
    finally { setSincronizando(false); }
  };

  const [rotulo, cor] = !s ? ["Conferindo…", "neutral" as const] : !s.ligado ? ["Não conectado", "neutral" as const]
    : s.aceita === false ? ["Chave recusada", "neutral" as const] : s.teste ? ["Ambiente de testes", "neutral" as const] : ["Conectado", "success" as const];
  const item = (ok: boolean, texto: React.ReactNode) => <li className="flex gap-2"><span aria-label={ok ? "feito" : "falta"} className={ok ? "text-emerald-500 font-black" : "text-amber-500 font-black"}>{ok ? "✓" : "•"}</span><span>{texto}</span></li>;

  return (
    <Card className="p-5 space-y-3">
      <div className="flex items-center justify-between gap-3 flex-wrap">
        <h3 className="font-black text-sm flex items-center gap-2">{s?.provedor ?? "Stripe"} <Badge variant={cor}>{rotulo}</Badge></h3>
        <Button size="sm" variant="outline" onClick={() => void carregar()}><RefreshCw className="w-3.5 h-3.5 mr-1" /> Conferir de novo</Button>
      </div>
      {erro && <p className="text-xs text-rose-500">{erro}</p>}
      {s && (
        <>
          <p className="text-xs text-[var(--color-text-muted)]">
            {s.ligado && s.aceita
              ? `O Pix do checkout é cobrado pelo ${s.provedor} e o acesso é liberado sozinho quando o pagamento cai.`
              : "Enquanto não estiver conectado, o checkout usa o Pix abaixo, com comprovante e conferência manual."}
          </p>
          {s.teste && s.ligado && <p className="text-xs font-semibold text-amber-500">Em ambiente de testes o cliente não consegue pagar de verdade. Troque pela chave de produção antes de vender.</p>}
          {!(s.ligado && s.aceita && !s.teste) && (
            <ul className="text-xs space-y-1.5">
              {s.provedor === "Stripe" ? (
                <>
                  {item(s.chave && s.aceita !== false, <>Na Vercel, a variável <code>STRIPE_SECRET_KEY</code> com a chave secreta do Stripe (começa com <code>sk_live_</code>; nos testes, <code>sk_test_</code>).</>)}
                  {item(s.segredo, <>Na Vercel, a variável <code>STRIPE_WEBHOOK_SECRET</code> com a chave de assinatura do webhook (começa com <code>whsec_</code>).</>)}
                  {item(false, <>No Stripe, um webhook para <code className="break-all">{s.webhook}</code> com os eventos <code>payment_intent.succeeded</code>, <code>checkout.session.completed</code>, <code>invoice.paid</code>, <code>invoice.payment_failed</code> e <code>customer.subscription.deleted</code>.</>)}
                  {item(false, <>No Stripe, o Pix ativado em Configurações › Formas de pagamento. Depois, publique de novo na Vercel.</>)}
                </>
              ) : (
                <>
                  {item(s.chave && s.aceita !== false, <>Na Vercel, a variável <code>ASAAS_API_KEY</code> com a chave de produção do Asaas.</>)}
                  {item(s.segredo, <>Na Vercel, a variável <code>ASAAS_WEBHOOK_TOKEN</code> com uma senha longa criada por você.</>)}
                  {item(false, <>No Asaas, um webhook para <code className="break-all">{s.webhook}</code>, com a mesma senha no token de autenticação e os eventos de cobrança (confirmada e recebida).</>)}
                  {item(false, <>No Asaas, uma chave Pix cadastrada. Depois, publique de novo na Vercel.</>)}
                </>
              )}
            </ul>
          )}
        </>
      )}
      {s?.provedor === "Stripe" && s.ligado && s.aceita && (
        <div className="space-y-1.5 border-t border-[var(--color-border)] pt-3">
          <div className="flex items-center justify-between gap-3 flex-wrap">
            <p className="text-xs text-[var(--color-text-muted)] max-w-md">Quando você muda o preço de um plano ou adicional, o Stripe é atualizado sozinho. Use o botão para conferir tudo de uma vez.</p>
            <Button size="sm" variant="outline" disabled={sincronizando} onClick={() => void sincronizar()}>
              <UploadCloud className="w-3.5 h-3.5 mr-1" /> {sincronizando ? "Sincronizando…" : "Sincronizar com o Stripe"}
            </Button>
          </div>
          {sincronia && <p role="status" className={`text-xs font-semibold ${sincronia.ok ? "text-emerald-500" : "text-rose-500"}`}>{sincronia.texto}</p>}
        </div>
      )}
      <p className="text-[11px] text-[var(--color-text-muted)]">A chave fica só no servidor. A que for salva em Integrações não vale para o checkout.</p>
    </Card>
  );
}

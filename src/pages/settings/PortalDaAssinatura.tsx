import { useCallback, useEffect, useState } from "react";
import { AlertTriangle, CalendarClock, CheckCircle2, Copy, CreditCard, FileDown, Loader2, QrCode, Receipt } from "lucide-react";
import QRCode from "qrcode";
import { confirmDialog } from "../../components/ui/confirm-dialog";
import { apiFetch } from "../../lib/apiClient";
import { formatBRLCentavos } from "../../lib/dinheiro";
import { CartaoStripe, dataBr, ehCartaoAberto, type CartaoAberto } from "../../components/pagamento/CartaoStripe";

type Situacao = "em_dia" | "vencendo" | "atrasada" | "suspensa" | "teste";
type Aberto = { id: string; token: string; valorCents: number; copiaECola: string; expiraEm: string; emConferencia: boolean; automatico: boolean };
type Portal = {
  temAssinatura: boolean; plano?: string; ciclo?: "monthly" | "yearly"; situacao?: Situacao; venceEm?: string | null; diasParaVencer?: number | null;
  valorCents?: number; taxaCents?: number; itens?: { nome: string; qtd: number; mensalCents: number }[];
  forma?: "cartao" | "pix"; cartao?: { rotulo: string; validade: string } | null; podePagarPorPix?: boolean; aberto?: Aberto | null;
};
type Estado = { disponivel: boolean; ativa: boolean; podeAtivar: boolean; motivo: string | null; valorCents: number; taxaCents?: number; primeiraCobranca: string | null };
type Pagamento = { id: string; data: string; valorCents: number; pago: boolean; situacao?: "pago" | "recusado" | "reembolsado" };

async function chamar<T>(method: "GET" | "POST" | "DELETE", caminho: string, corpo?: unknown): Promise<T> {
  const res = await apiFetch(`/api/checkout${caminho}`, { method, ...(corpo ? { headers: { "Content-Type": "application/json" }, body: JSON.stringify(corpo) } : {}) });
  const json = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(json?.error || "Não foi possível concluir. Tente de novo.");
  return json as T;
}

const ROTULO: Record<Situacao, { texto: string; classe: string }> = {
  em_dia: { texto: "Em dia", classe: "bg-success/15 text-success" },
  teste: { texto: "Período de teste", classe: "bg-[var(--color-primary-blue)]/15 text-[var(--color-primary-blue)]" },
  vencendo: { texto: "Vence em breve", classe: "bg-warning/15 text-warning" },
  atrasada: { texto: "Em atraso", classe: "bg-danger/15 text-danger" },
  suspensa: { texto: "Suspensa", classe: "bg-danger/15 text-danger" },
};
const diaCurto = (iso?: string | null) => (iso ? new Date(iso).toLocaleDateString("pt-BR", { timeZone: "America/Sao_Paulo" }) : "—");

/** Portal do cliente: plano, vencimento, forma de pagamento, Pix em aberto e histórico. Só o administrador da empresa vê. */
export function PortalDaAssinatura({ voltou }: { voltou?: boolean }) {
  const [portal, setPortal] = useState<Portal | null>(null);
  const [estado, setEstado] = useState<Estado | null>(null);
  const [pagamentos, setPagamentos] = useState<Pagamento[]>([]);
  const [ocupado, setOcupado] = useState("");
  const [erro, setErro] = useState("");
  const [aviso, setAviso] = useState("");
  const [cartao, setCartao] = useState<CartaoAberto | null>(null);
  const [trocando, setTrocando] = useState(false);
  const [qr, setQr] = useState("");
  const [copiado, setCopiado] = useState(false);
  const escuro = typeof document !== "undefined" && document.documentElement.classList.contains("dark");

  const carregar = useCallback(async () => {
    const [p, e, h] = await Promise.all([
      chamar<Portal>("GET", "/portal").catch(() => null),
      chamar<Estado>("GET", "/recorrencia").catch(() => null),
      chamar<Pagamento[]>("GET", "/recorrencia/pagamentos").catch(() => [] as Pagamento[]),
    ]);
    setPortal(p); setEstado(e); setPagamentos(h);
  }, []);
  useEffect(() => { void carregar(); }, [carregar]);

  const aberto = portal?.aberto ?? null;
  useEffect(() => {
    let vivo = true;
    if (!aberto) { setQr(""); return; }
    QRCode.toDataURL(aberto.copiaECola, { margin: 1, width: 320, errorCorrectionLevel: "M" }).then((u) => { if (vivo) setQr(u); }).catch(() => { if (vivo) setQr(""); });
    return () => { vivo = false; };
  }, [aberto?.copiaECola]);
  // Pix que confirma sozinho: confere de tempos em tempos e atualiza a tela quando o pagamento entra.
  useEffect(() => {
    if (!aberto?.automatico || aberto.emConferencia) return;
    const t = setInterval(() => { void carregar(); }, 8000);
    return () => clearInterval(t);
  }, [aberto?.automatico, aberto?.emConferencia, carregar]);

  if (!portal?.temAssinatura) return null;

  const rodar = async (qual: string, fn: () => Promise<void>) => {
    setOcupado(qual); setErro(""); setAviso("");
    try { await fn(); } catch (e: any) { setErro(e.message); } finally { setOcupado(""); }
  };
  const gerarPix = () => rodar("pix", async () => { await chamar("POST", "/renewal-order", {}); await carregar(); });
  const jaPaguei = () => rodar("paguei", async () => {
    if (!aberto) return;
    try { await chamar("POST", `/order/${aberto.token}/paid`, {}); setAviso("Pagamento confirmado. Obrigado!"); await carregar(); }
    catch (e: any) { setAviso(e.message); }
  });
  const copiar = async () => {
    if (!aberto) return;
    try { await navigator.clipboard.writeText(aberto.copiaECola); setCopiado(true); setTimeout(() => setCopiado(false), 2500); } catch { setErro("Não foi possível copiar. Selecione o código e copie."); }
  };
  const baixar = async (caminho: string, nome: string) => {
    setErro("");
    try {
      const res = await apiFetch(`/api/checkout${caminho}`);
      if (!res.ok) throw new Error("Não foi possível baixar o documento.");
      const url = URL.createObjectURL(await res.blob());
      const a = document.createElement("a"); a.href = url; a.download = nome; a.click();
      setTimeout(() => URL.revokeObjectURL(url), 5000);
    } catch (e: any) { setErro(e.message); }
  };
  const ligar = () => rodar("ligar", async () => {
    const r = await chamar<{ url: string } | CartaoAberto>("POST", "/recorrencia");
    if (ehCartaoAberto(r)) setCartao(r); else window.location.assign(r.url);
  });
  const trocarCartao = () => rodar("trocar", async () => {
    const r = await chamar<{ clientSecret: string; chavePublica: string }>("POST", "/recorrencia/cartao");
    setCartao({ clientSecret: r.clientSecret, chavePublica: r.chavePublica, valorCents: portal.valorCents ?? 0, primeiraCobranca: "" });
    setTrocando(true);
  });
  const confirmarCartao = async (id: string) => {
    await chamar("POST", trocando ? "/recorrencia/cartao/concluir" : "/recorrencia/concluir", { setupIntentId: id });
    setCartao(null); setTrocando(false); await carregar();
  };
  const cancelarAutomatica = async () => {
    if (!(await confirmDialog({ title: "Cancelar a cobrança automática", description: "Você continua usando até o fim do período já pago. Depois disso, a renovação é feita por Pix. Deseja cancelar?", confirmText: "Cancelar cobrança", cancelText: "Voltar", variant: "success" }))) return;
    await rodar("cancelar", async () => { await chamar("DELETE", "/recorrencia"); await carregar(); });
  };

  const sit = ROTULO[portal.situacao ?? "em_dia"];
  const card = "rounded-2xl border border-[var(--color-border-default)] bg-[var(--color-surface-elevated)] p-4";
  const titulo = "flex items-center gap-2 text-sm font-black text-[var(--color-text-primary)]";
  const botao = "inline-flex items-center justify-center gap-2 rounded-xl px-4 py-2 text-xs font-bold disabled:opacity-60";
  const primario = `${botao} bg-[var(--color-primary-blue)] !text-white`;
  const secundario = `${botao} border border-[var(--color-border-default)] text-[var(--color-text-primary)]`;
  const giro = (q: string) => ocupado === q && <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />;
  const noCartao = portal.forma === "cartao";
  const mensal = portal.ciclo === "yearly" ? "por ano" : "por mês";

  return (
    <section aria-labelledby="portal-titulo" className="mb-6 space-y-3">
      <h2 id="portal-titulo" className="sr-only">Minha assinatura</h2>

      {(portal.situacao === "atrasada" || portal.situacao === "suspensa") && (
        <div role="alert" className="flex items-start gap-2 rounded-2xl border border-danger/30 bg-danger/10 p-3 text-xs font-bold text-danger">
          <AlertTriangle className="w-4 h-4 shrink-0" aria-hidden="true" />
          {portal.situacao === "suspensa" ? "Sua assinatura está suspensa. Regularize o pagamento para voltar a usar." : "Sua mensalidade está em atraso. Pague abaixo para evitar o bloqueio do acesso."}
        </div>
      )}

      {/* Resumo */}
      <div className={`${card} grid gap-4 sm:grid-cols-3`}>
        <div>
          <p className="text-[11px] font-bold uppercase tracking-wide text-[var(--color-text-muted)]">Plano</p>
          <p className="mt-1 text-lg font-black text-[var(--color-text-primary)]">{portal.plano}</p>
          <span className={`mt-1 inline-block rounded-full px-2.5 py-0.5 text-[11px] font-bold ${sit.classe}`}>{sit.texto}</span>
        </div>
        <div>
          <p className="text-[11px] font-bold uppercase tracking-wide text-[var(--color-text-muted)]">Valor</p>
          <p className="mt-1 text-lg font-black text-[var(--color-text-primary)]">{formatBRLCentavos(portal.valorCents ?? 0)}</p>
          <p className="text-xs text-[var(--color-text-muted)]">{mensal}{portal.taxaCents ? ` · inclui ${formatBRLCentavos(portal.taxaCents)} de taxa do cartão` : ""}</p>
        </div>
        <div>
          <p className="text-[11px] font-bold uppercase tracking-wide text-[var(--color-text-muted)]">{portal.situacao === "teste" ? "Teste até" : "Próximo vencimento"}</p>
          <p className="mt-1 flex items-center gap-1.5 text-lg font-black text-[var(--color-text-primary)]"><CalendarClock className="w-4 h-4" aria-hidden="true" /> {diaCurto(portal.venceEm)}</p>
          {portal.diasParaVencer != null && portal.diasParaVencer >= 0 && <p className="text-xs text-[var(--color-text-muted)]">{portal.diasParaVencer === 0 ? "vence hoje" : `em ${portal.diasParaVencer} ${portal.diasParaVencer === 1 ? "dia" : "dias"}`}</p>}
        </div>
        {!!portal.itens?.length && (
          <ul className="sm:col-span-3 flex flex-wrap gap-1.5 border-t border-[var(--color-border-default)] pt-3">
            {portal.itens.map((i, k) => <li key={k} className="rounded-full bg-[var(--color-surface-base,transparent)] border border-[var(--color-border-default)] px-2.5 py-0.5 text-[11px] text-[var(--color-text-primary)]">{i.nome}{i.qtd > 1 ? ` × ${i.qtd}` : ""}</li>)}
          </ul>
        )}
      </div>

      {erro && <p role="alert" className="text-xs font-bold text-danger">{erro}</p>}
      {voltou && !noCartao && <p role="status" className="text-xs font-bold text-[var(--color-text-primary)]">Cartão enviado. A confirmação pode levar alguns minutos.</p>}

      {/* Cobrança em aberto (Pix) */}
      {aberto ? (
        <div className={card}>
          <h3 className={titulo}><QrCode className="w-4 h-4" aria-hidden="true" /> Cobrança em aberto · {formatBRLCentavos(aberto.valorCents)}</h3>
          {aberto.emConferencia ? (
            <p className="mt-2 text-xs text-[var(--color-text-muted)]">Recebemos o seu comprovante. Estamos conferindo o pagamento e o acesso é liberado em seguida.</p>
          ) : (
            <div className="mt-3 flex flex-col gap-4 sm:flex-row">
              <div className="mx-auto shrink-0 sm:mx-0">
                {qr ? <img src={qr} alt="QR Code do Pix" width={176} height={176} className="rounded-xl bg-white p-2" /> : <div className="grid h-44 w-44 place-items-center"><Loader2 className="w-5 h-5 animate-spin" aria-hidden="true" /></div>}
              </div>
              <div className="min-w-0 flex-1 space-y-2">
                <p className="text-xs text-[var(--color-text-muted)]">Abra o app do seu banco, escolha Pix e aponte a câmera para o QR Code, ou use o Pix Copia e Cola. Vale até {diaCurto(aberto.expiraEm)}.</p>
                <code className="block max-h-20 overflow-auto break-all rounded-xl border border-[var(--color-border-default)] p-2 text-[11px] text-[var(--color-text-primary)]">{aberto.copiaECola}</code>
                <div className="flex flex-wrap gap-2">
                  <button type="button" onClick={() => void copiar()} className={primario}>{copiado ? <CheckCircle2 className="w-4 h-4" aria-hidden="true" /> : <Copy className="w-4 h-4" aria-hidden="true" />} {copiado ? "Código copiado" : "Copiar código Pix"}</button>
                  <button type="button" onClick={() => void baixar(`/portal/pix/${aberto.id}/fatura.pdf`, "fatura-spy-pix.pdf")} className={secundario}><FileDown className="w-4 h-4" aria-hidden="true" /> Baixar fatura (PDF)</button>
                  {aberto.automatico
                    ? <button type="button" disabled={!!ocupado} onClick={() => void jaPaguei()} className={secundario}>{giro("paguei")} Já paguei</button>
                    : <a href="/checkout?renovar=1" className={secundario}>Já paguei · enviar comprovante</a>}
                </div>
                {aviso && <p role="status" className="text-xs font-bold text-[var(--color-text-primary)]">{aviso}</p>}
                {aberto.automatico && <p className="text-[11px] text-[var(--color-text-muted)]">Esta tela atualiza sozinha assim que o pagamento entrar.</p>}
              </div>
            </div>
          )}
        </div>
      ) : portal.podePagarPorPix && (
        <div className={`${card} flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between`}>
          <div>
            <h3 className={titulo}><QrCode className="w-4 h-4" aria-hidden="true" /> Pagar por Pix</h3>
            <p className="mt-1 text-xs text-[var(--color-text-muted)]">Gere o Pix da mensalidade ({formatBRLCentavos(portal.valorCents ?? 0)}) com QR Code e Copia e Cola. A fatura em PDF também sai com o QR Code.</p>
          </div>
          <button type="button" disabled={!!ocupado} onClick={() => void gerarPix()} className={primario}>{giro("pix")} Gerar Pix agora</button>
        </div>
      )}

      {/* Forma de pagamento */}
      <div className={`${card} flex flex-col gap-3`}>
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h3 className={titulo}><CreditCard className="w-4 h-4" aria-hidden="true" /> Forma de pagamento</h3>
            <p className="mt-1 text-xs text-[var(--color-text-muted)]">
              {noCartao ? `Cartão${portal.cartao ? `: ${portal.cartao.rotulo}${portal.cartao.validade ? ` · vence ${portal.cartao.validade}` : ""}` : ""}. A mensalidade é cobrada sozinha, sem fidelidade.`
                : estado?.podeAtivar ? `Hoje: Pix, um mês por vez. Com a cobrança automática, o cartão paga ${formatBRLCentavos(estado.valorCents)} por mês${estado.taxaCents ? ` (inclui ${formatBRLCentavos(estado.taxaCents)} de taxa do cartão)` : ""}, a primeira em ${dataBr(estado.primeiraCobranca!)}. Cancele quando quiser.`
                : estado?.motivo || "Hoje: Pix, um mês por vez."}
            </p>
          </div>
          {!cartao && (
            <div className="flex flex-wrap gap-2">
              {noCartao ? (<>
                <button type="button" disabled={!!ocupado} onClick={() => void trocarCartao()} className={primario}>{giro("trocar")} Trocar cartão</button>
                <button type="button" disabled={!!ocupado} onClick={() => void cancelarAutomatica()} className={secundario}>{giro("cancelar")} Cancelar cobrança automática</button>
              </>) : estado?.podeAtivar && (
                <button type="button" disabled={!!ocupado} onClick={() => void ligar()} className={primario}>{giro("ligar")} Pagar no cartão todo mês</button>
              )}
            </div>
          )}
        </div>
        {cartao && (
          <CartaoStripe aberto={cartao} escuro={escuro} onConfirmado={confirmarCartao} onCancelar={() => { setCartao(null); setTrocando(false); }}
            {...(trocando ? { rotuloBotao: "Salvar novo cartão" } : {})} classeBotao={primario} classeBotaoSecundario={secundario} classeErro="mt-1 text-xs font-bold text-danger" />
        )}
      </div>

      {/* Histórico */}
      <div className={card}>
        <h3 className={titulo}><Receipt className="w-4 h-4" aria-hidden="true" /> Histórico de pagamentos</h3>
        {pagamentos.length === 0 ? <p className="mt-2 text-xs text-[var(--color-text-muted)]">Seus pagamentos aparecem aqui, com recibo para baixar.</p> : (
          <ul className="mt-2 divide-y divide-[var(--color-border-default)]">
            {pagamentos.map((p) => {
              const tipo = p.situacao === "reembolsado" ? "reembolso" : p.pago ? "recibo" : "fatura";
              return (
                <li key={p.id} className="flex flex-wrap items-center justify-between gap-2 py-2 text-xs text-[var(--color-text-primary)]">
                  <span className="flex items-center gap-3">
                    <span className="tabular-nums">{new Date(p.data).toLocaleDateString("pt-BR")}</span>
                    <strong className="tabular-nums">{formatBRLCentavos(p.valorCents)}</strong>
                    <span className={`rounded-full px-2 py-0.5 text-[11px] font-bold ${p.situacao === "recusado" ? "bg-danger/15 text-danger" : p.situacao === "reembolsado" ? "bg-warning/15 text-warning" : "bg-success/15 text-success"}`}>
                      {p.situacao === "reembolsado" ? "Reembolsado" : p.pago ? "Pago" : "Não aprovado"}
                    </span>
                  </span>
                  <button type="button" onClick={() => void baixar(`/recorrencia/pagamentos/${p.id}/${tipo}.pdf`, `${tipo}-spy.pdf`)} className="inline-flex items-center gap-1 font-bold underline">
                    <FileDown className="w-3.5 h-3.5" aria-hidden="true" /> {tipo === "reembolso" ? "Comprovante" : tipo === "recibo" ? "Recibo" : "Fatura"}
                  </button>
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </section>
  );
}

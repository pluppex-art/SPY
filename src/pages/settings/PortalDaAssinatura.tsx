import { useCallback, useEffect, useState } from "react";
import { AlertTriangle, ArrowDown, ArrowUp, Building2, CalendarClock, CheckCircle2, Copy, CreditCard, FileDown, Loader2, QrCode, Receipt } from "lucide-react";
import { IconeTroca } from "../../components/ui/IconeTroca";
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
  cancelamento?: { em: string; motivo: string; fim: string | null } | null; dados?: Dados | null;
  forma?: "cartao" | "pix"; cartao?: { rotulo: string; validade: string } | null; podePagarPorPix?: boolean; aberto?: Aberto | null;
};
type Dados = { nome: string; documento: string; email: string; telefone: string; cep: string; endereco: string; numero: string; complemento: string; bairro: string; cidade: string; uf: string };
const DADOS_VAZIOS: Dados = { nome: "", documento: "", email: "", telefone: "", cep: "", endereco: "", numero: "", complemento: "", bairro: "", cidade: "", uf: "" };
const MOTIVOS: [string, string][] = [["preco", "O preço não cabe no orçamento"], ["nao_uso", "Não estou usando"], ["faltou_recurso", "Faltou um recurso que eu preciso"], ["troquei_de_ferramenta", "Troquei de ferramenta"], ["empresa_encerrou", "A empresa encerrou"], ["outro", "Outro motivo"]];
type OpcaoDePlano = { code: string; nome: string; usuarios: number | null; mensalCents: number; direcao: "atual" | "subir" | "descer"; ajusteCents: number; aviso: string; impedimento: string | null };
type Planos = { podeTrocar: boolean; motivo?: string | null; atual?: string; lista?: OpcaoDePlano[]; agendada?: { nome: string; fim: string | null } | null; ajuste?: { cents: number; para: string } | null };
type Estado = { disponivel: boolean; ativa: boolean; podeAtivar: boolean; motivo: string | null; valorCents: number; taxaCents?: number; primeiraCobranca: string | null };
type Pagamento = { id: string; data: string; valorCents: number; pago: boolean; situacao?: "pago" | "recusado" | "reembolsado" };

async function chamar<T>(method: "GET" | "POST" | "PUT" | "DELETE", caminho: string, corpo?: unknown): Promise<T> {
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
  const [planos, setPlanos] = useState<Planos | null>(null);
  const [escolhendoPlano, setEscolhendoPlano] = useState(false);
  const [dados, setDados] = useState<Dados>(DADOS_VAZIOS);
  const [editandoDados, setEditandoDados] = useState(false);
  const [cancelando, setCancelando] = useState(false);
  const [motivo, setMotivo] = useState("");
  const [detalhe, setDetalhe] = useState("");
  const escuro = typeof document !== "undefined" && document.documentElement.classList.contains("dark");

  const carregar = useCallback(async () => {
    const [p, e, h] = await Promise.all([
      chamar<Portal>("GET", "/portal").catch(() => null),
      chamar<Estado>("GET", "/recorrencia").catch(() => null),
      chamar<Pagamento[]>("GET", "/recorrencia/pagamentos").catch(() => [] as Pagamento[]),
    ]);
    setPortal(p); setEstado(e); setPagamentos(h);
    if (p?.dados) setDados(p.dados);
    setPlanos(await chamar<Planos>("GET", "/portal/planos").catch(() => null));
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

  const salvarDados = () => rodar("dados", async () => {
    await chamar("PUT", "/portal/dados", dados);
    setEditandoDados(false); setAviso("Dados de cobrança salvos. Os próximos recibos e faturas já saem com eles."); await carregar();
  });
  const pedirCancelamento = () => rodar("cancelar-assinatura", async () => {
    await chamar("POST", "/portal/cancelamento", { motivo, detalhe });
    setCancelando(false); setMotivo(""); setDetalhe(""); await carregar();
  });
  const desfazerCancelamento = () => rodar("desfazer", async () => { await chamar("DELETE", "/portal/cancelamento"); await carregar(); });
  const campo = (rotulo: string, chave: keyof Dados, extra = "") => (
    <label className={`flex flex-col gap-1 text-[11px] font-bold text-[var(--color-text-muted)] ${extra}`}>{rotulo}
      <input value={dados[chave]} onChange={(e) => setDados({ ...dados, [chave]: e.target.value })} className="rounded-xl border border-[var(--color-border-default)] bg-transparent px-3 py-2 text-xs font-normal text-[var(--color-text-primary)]" />
    </label>
  );

  const trocarPlano = async (o: OpcaoDePlano) => {
    const ok = await confirmDialog({ title: o.direcao === "subir" ? `Subir para ${o.nome}` : `Descer para ${o.nome}`, description: `${o.nome}: ${formatBRLCentavos(o.mensalCents)} por mês. ${o.aviso}`, confirmText: o.direcao === "subir" ? "Subir de plano" : "Agendar descida", cancelText: "Voltar", variant: "success" });
    if (!ok) return;
    await rodar("plano", async () => { await chamar("POST", "/portal/plano", { codigo: o.code }); setEscolhendoPlano(false); await carregar(); });
  };
  const desfazerDescida = () => rodar("plano-desfazer", async () => { await chamar("DELETE", "/portal/plano/agendado"); await carregar(); });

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
                  <button type="button" onClick={() => void copiar()} className={primario}><IconeTroca trocado={copiado} antes={<Copy className="w-4 h-4" aria-hidden="true" />} depois={<CheckCircle2 className="w-4 h-4" aria-hidden="true" />} /> {copiado ? "Código copiado" : "Copiar código Pix"}</button>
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

      {/* Plano */}
      {planos?.lista && (
        <div className={card}>
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h3 className={titulo}><ArrowUp className="w-4 h-4" aria-hidden="true" /> Meu plano</h3>
              <p className="mt-1 text-xs text-[var(--color-text-muted)]">
                {planos.agendada ? `Descida para ${planos.agendada.nome} agendada${planos.agendada.fim ? ` para ${diaCurto(planos.agendada.fim)}` : ""}. Até lá você continua no plano atual.`
                  : planos.ajuste?.cents ? `Você subiu para ${planos.ajuste.para}. A diferença de ${formatBRLCentavos(planos.ajuste.cents)} entra na sua próxima cobrança.`
                  : planos.podeTrocar ? "Precisa de mais (ou menos) usuários? Suba na hora ou desça no fim do período." : planos.motivo}
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              {planos.agendada && <button type="button" disabled={!!ocupado} onClick={() => void desfazerDescida()} className={secundario}>{giro("plano-desfazer")} Manter o plano atual</button>}
              {planos.podeTrocar && !escolhendoPlano && <button type="button" onClick={() => setEscolhendoPlano(true)} className={primario}>Mudar de plano</button>}
            </div>
          </div>
          {escolhendoPlano && (
            <ul className="mt-3 grid gap-2 sm:grid-cols-2 xl:grid-cols-4">
              {planos.lista.map((o) => (
                <li key={o.code} className={`flex flex-col gap-1.5 rounded-xl border p-3 ${o.direcao === "atual" ? "border-[var(--color-primary-blue)]" : "border-[var(--color-border-default)]"}`}>
                  <p className="text-sm font-black text-[var(--color-text-primary)]">{o.nome}</p>
                  <p className="text-xs text-[var(--color-text-primary)]"><strong>{formatBRLCentavos(o.mensalCents)}</strong> por mês</p>
                  {o.direcao === "atual" ? <span className="text-[11px] font-bold text-[var(--color-primary-blue)]">Seu plano atual</span> : o.impedimento ? <p className="text-[11px] text-danger">{o.impedimento}</p> : (
                    <button type="button" disabled={!!ocupado} onClick={() => void trocarPlano(o)} className={o.direcao === "subir" ? primario : secundario}>
                      {giro("plano")} {o.direcao === "subir" ? <ArrowUp className="w-3.5 h-3.5" aria-hidden="true" /> : <ArrowDown className="w-3.5 h-3.5" aria-hidden="true" />} {o.direcao === "subir" ? "Subir" : "Descer"}
                    </button>
                  )}
                </li>
              ))}
              <li className="sm:col-span-2 xl:col-span-4"><button type="button" onClick={() => setEscolhendoPlano(false)} className="text-xs underline text-[var(--color-text-muted)]">Fechar</button></li>
            </ul>
          )}
        </div>
      )}

      {/* Dados de cobrança */}
      <div className={card}>
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h3 className={titulo}><Building2 className="w-4 h-4" aria-hidden="true" /> Dados de cobrança</h3>
            <p className="mt-1 text-xs text-[var(--color-text-muted)]">
              {portal.dados ? `${portal.dados.nome} · ${portal.dados.documento.length === 11 ? "CPF" : "CNPJ"} ${portal.dados.documento} · ${portal.dados.email}` : "Informe o CNPJ ou CPF, o e-mail e o endereço que devem aparecer nos seus recibos e faturas."}
            </p>
            {aviso && !editandoDados && <p role="status" className="mt-1 text-xs font-bold text-[var(--color-text-primary)]">{aviso}</p>}
          </div>
          {!editandoDados && <button type="button" onClick={() => { setEditandoDados(true); setAviso(""); }} className={secundario}>{portal.dados ? "Editar dados" : "Cadastrar dados"}</button>}
        </div>
        {editandoDados && (
          <form className="mt-3 grid gap-3 sm:grid-cols-6" onSubmit={(e) => { e.preventDefault(); void salvarDados(); }}>
            {campo("Nome ou razão social", "nome", "sm:col-span-3")}{campo("CPF ou CNPJ", "documento", "sm:col-span-3")}
            {campo("E-mail de cobrança", "email", "sm:col-span-3")}{campo("Telefone", "telefone", "sm:col-span-3")}
            {campo("CEP", "cep", "sm:col-span-2")}{campo("Rua / avenida", "endereco", "sm:col-span-3")}{campo("Número", "numero", "sm:col-span-1")}
            {campo("Complemento", "complemento", "sm:col-span-2")}{campo("Bairro", "bairro", "sm:col-span-2")}{campo("Cidade", "cidade", "sm:col-span-1")}{campo("UF", "uf", "sm:col-span-1")}
            <div className="flex gap-2 sm:col-span-6">
              <button type="submit" disabled={!!ocupado} className={primario}>{giro("dados")} Salvar dados</button>
              <button type="button" onClick={() => { setEditandoDados(false); if (portal.dados) setDados(portal.dados); }} className={secundario}>Cancelar</button>
            </div>
          </form>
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
      {/* Cancelar assinatura */}
      <div className={card}>
        {portal.cancelamento ? (
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h3 className="flex items-center gap-2 text-sm font-black text-warning"><AlertTriangle className="w-4 h-4" aria-hidden="true" /> Cancelamento agendado</h3>
              <p className="mt-1 text-xs text-[var(--color-text-muted)]">Você continua usando o SPY até {diaCurto(portal.cancelamento.fim)}. Depois disso a assinatura não renova e o acesso é encerrado. Seus dados ficam guardados.</p>
            </div>
            <button type="button" disabled={!!ocupado} onClick={() => void desfazerCancelamento()} className={primario}>{giro("desfazer")} Manter minha assinatura</button>
          </div>
        ) : cancelando ? (
          <div className="space-y-3">
            <h3 className={titulo}>Cancelar a assinatura</h3>
            <p className="text-xs text-[var(--color-text-muted)]">Você continua usando até o fim do período já pago{portal.venceEm ? ` (${diaCurto(portal.venceEm)})` : ""}. Sem multa e sem fidelidade. Conta pra gente o motivo?</p>
            <fieldset className="grid gap-1.5 sm:grid-cols-2">
              <legend className="sr-only">Motivo do cancelamento</legend>
              {MOTIVOS.map(([v, t]) => (
                <label key={v} className="flex items-center gap-2 text-xs text-[var(--color-text-primary)]"><input type="radio" name="motivo-cancelamento" checked={motivo === v} onChange={() => setMotivo(v)} /> {t}</label>
              ))}
            </fieldset>
            <textarea value={detalhe} onChange={(e) => setDetalhe(e.target.value)} maxLength={500} rows={2} placeholder="Quer deixar um comentário? (opcional)" className="w-full rounded-xl border border-[var(--color-border-default)] bg-transparent px-3 py-2 text-xs text-[var(--color-text-primary)]" />
            <div className="flex flex-wrap gap-2">
              <button type="button" disabled={!motivo || !!ocupado} onClick={() => void pedirCancelamento()} className={`${botao} bg-danger !text-white`}>{giro("cancelar-assinatura")} Confirmar cancelamento</button>
              <button type="button" onClick={() => setCancelando(false)} className={secundario}>Voltar</button>
            </div>
          </div>
        ) : (
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h3 className={titulo}>Cancelar assinatura</h3>
              <p className="mt-1 text-xs text-[var(--color-text-muted)]">Sem multa e sem fidelidade. Você usa até o fim do período já pago.</p>
            </div>
            <button type="button" onClick={() => setCancelando(true)} className={secundario}>Quero cancelar</button>
          </div>
        )}
      </div>
    </section>
  );
}

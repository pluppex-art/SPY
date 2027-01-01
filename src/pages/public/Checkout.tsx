import { Fragment, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useTemaEscuro } from "../../hooks/useTemaEscuro";
import { formatBRLCentavos } from "../../lib/dinheiro";
import { Link, useSearchParams } from "react-router-dom";
import QRCode from "qrcode";
import { supabase } from "../../lib/supabase";
import { apiFetch } from "../../lib/apiClient";
import { SocialProofPopup } from "../../components/SocialProofPopup";
import { ArrowLeft, ArrowRight, Check, CheckCircle2, ChevronDown, Copy, CreditCard, Loader2, Lock, MessageCircle, QrCode, ShieldCheck, Star, Tag, Upload, UserCheck } from "lucide-react";
import { IconeTroca } from "../../components/ui/IconeTroca";
import { taxaDoCartaoCents, TAXA_CARTAO_PADRAO, type TaxaCartao } from "../../lib/taxaCartao";
import { DESCONTO_ANUAL, itensDosPassos, precoDoCiclo, type Ciclo, type ItemVenda } from "../../lib/catalogoSpy";
import { DEPOIS_AUTOMATICO, PAGINA_PADRAO, lerPagina } from "../../lib/paginaDoCheckout";
import { Adicionais, type Escolhidos } from "./CheckoutAdicionais";
import { CheckoutBarraDoDono } from "./CheckoutBarraDoDono";
import { useAuth } from "../../contexts/AuthContext";
import { CartaoStripe, dataBr, ehCartaoAberto, type CartaoAberto } from "../../components/pagamento/CartaoStripe";
import "../landing/landing.css";
import "../vendas/vendas.css";
import "./checkout.css";

type Quote = {
  plan: { code: string; name: string; tagline: string; interval: "monthly" | "yearly"; features: string[] };
  priceCents: number; setupCents: number; discountCents: number; totalCents: number;
  promo: { label: string; code: string | null; auto: boolean } | null;
  badge?: string | null; highlight?: boolean; listCents: number; listSetupCents?: number | null; listMonthlyCents?: number | null;
  ciclo?: Ciclo; itensCents?: number; itens?: LinhaItem[];
};
type LinhaItem = { sku: string; nome: string; qtd: number; valorCents: number };
/** Cotação de quem já é cliente e está comprando só adicionais (calculada no servidor). */
type CotacaoAdicional = { ciclo: Ciclo; fim: string | null; temAssinatura: boolean; proporcional: boolean; itens: LinhaItem[]; recorrenteCents: number; setupCents: number; totalCents: number; catalogo: ItemVenda[]; ativos: string[]; empresa: string };
type Dados = { nome: string; telefone: string; email: string; documento: string; empresa: string };
type Pedido = { token: string; totalCents: number; pixPayload: string; status: string; automatico?: boolean; cartao?: boolean; taxaCents?: number };
type Info = { kind: "new" | "renewal" | "addon"; emailEnviado: boolean | null; email: string };

const LS_TOKEN = "spy_checkout_token";
/** Como a pessoa quer pagar os próximos meses; "recorrente" leva ao cadastro do cartão depois da confirmação. */
type Modo = "avulso" | "recorrente";
const POLITICA_VERSAO = "2026-12";
const lsGet = () => { try { return localStorage.getItem(LS_TOKEN) || ""; } catch { return ""; } };
const lsSet = (v: string) => { try { if (v) localStorage.setItem(LS_TOKEN, v); else localStorage.removeItem(LS_TOKEN); } catch { /* sem armazenamento: segue sem */ } };

const brl = (c: number) => formatBRLCentavos(c);

const maskDoc = (v: string) => {
  const d = v.replace(/\D/g, "").slice(0, 14);
  if (d.length <= 11) return d.replace(/(\d{3})(\d)/, "$1.$2").replace(/(\d{3})(\d)/, "$1.$2").replace(/(\d{3})(\d{1,2})$/, "$1-$2");
  return d.replace(/^(\d{2})(\d)/, "$1.$2").replace(/^(\d{2})\.(\d{3})(\d)/, "$1.$2.$3").replace(/\.(\d{3})(\d)/, ".$1/$2").replace(/(\d{4})(\d)/, "$1-$2");
};
const maskFone = (v: string) => {
  const d = v.replace(/\D/g, "").slice(0, 11);
  if (d.length <= 10) return d.replace(/(\d{2})(\d)/, "($1) $2").replace(/(\d{4})(\d)/, "$1-$2");
  return d.replace(/(\d{2})(\d)/, "($1) $2").replace(/(\d{5})(\d)/, "$1-$2");
};

async function api<T>(url: string, body?: unknown): Promise<T> {
  const res = await fetch(url, body === undefined ? undefined : { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
  const json = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(json?.error || "Algo deu errado. Tente novamente.");
  return json as T;
}

const porCiclo = (c: Ciclo) => (c === "yearly" ? "/ano" : "/mês");
/** ?add=SKU,SKU ou ?adicionar=SKU (vindo do cadeado) já marca o item. */
const marcadosNaUrl = (p: URLSearchParams): Escolhidos =>
  Object.fromEntries(`${p.get("add") || ""},${p.get("adicionar") || ""}`.split(",").map((s) => s.trim().toUpperCase()).filter((s) => s.startsWith("SPY-")).map((s) => [s, 1]));

const ICONES_DEPOIS = [CheckCircle2, UserCheck, MessageCircle];

/** O que acontece depois do pagamento. Na tela de obrigado, `feitos` marca as etapas concluídas e a próxima fica em destaque. */
function Depois({ etapas, feitos }: { etapas: [string, string][]; feitos?: number }) {
  return (
    <ol className="ck-depois">
      {etapas.map(([titulo, texto], i) => {
        const Icone = ICONES_DEPOIS[i] ?? Check;
        return (
          <li key={i} data-feito={feitos !== undefined && i < feitos} data-atual={i === feitos}>
            <span className="ck-depois__icone"><Icone size={22} strokeWidth={1.75} aria-hidden="true" /></span>
            <h3>{titulo}</h3>
            <p>{texto}</p>
          </li>
        );
      })}
    </ol>
  );
}

/** Checkout público: plano, cadastro e pagamento por Pix com QR Code; termina na tela de obrigado. */
export default function Checkout() {
  useTemaEscuro();
  const dono = !!useAuth().user?.isMaster;
  const [params] = useSearchParams();
  const [passo, setPasso] = useState(0);
  const [cartaoAberto, setCartaoAberto] = useState<CartaoAberto | null>(null);
  const [cartaoLigado, setCartaoLigado] = useState<string | null>(null);
  /** Primeiro pagamento no cartão (dentro da tela): disponível, escolhido, formulário aberto e pagamento enviado. */
  const [cartaoNoPedido, setCartaoNoPedido] = useState(false);
  const [taxaCartao, setTaxaCartao] = useState<TaxaCartao>(TAXA_CARTAO_PADRAO);
  const [metodo, setMetodo] = useState<"pix" | "cartao">("pix");
  const [cartaoPedido, setCartaoPedido] = useState<CartaoAberto | null>(null);
  const [cartaoPago, setCartaoPago] = useState(false);
  const [dados, setDados] = useState<Dados>({ nome: "", telefone: "", email: "", documento: "", empresa: "" });
  const [planos, setPlanos] = useState<Quote[] | null>(null);
  const [single, setSingle] = useState<Quote | null>(null);
  const [arquivo, setArquivo] = useState<File | null>(null);
  const [habilitado, setHabilitado] = useState(true);
  const [planoCode, setPlanoCode] = useState(params.get("plano") || "");
  const [cupom, setCupom] = useState(params.get("cupom") || "");
  const [cotacao, setCotacao] = useState<Quote | null>(null);
  const [erro, setErro] = useState("");
  const [ocupado, setOcupado] = useState(false);
  const [pedido, setPedido] = useState<Pedido | null>(null);
  const [pedidoPlano, setPedidoPlano] = useState("");
  const [status, setStatus] = useState("pending");
  const [qr, setQr] = useState("");
  const [copiado, setCopiado] = useState(false);
  const [aceite, setAceite] = useState(false);
  const [info, setInfo] = useState<Info | null>(null);
  const [semSessao, setSemSessao] = useState(false);
  const renovar = params.get("renovar") === "1";
  /** Empresa que já usa o SPY comprando adicionais (precisa estar logada). */
  const avulso = !renovar && params.has("adicionar");
  const [ciclo, setCiclo] = useState<Ciclo>(params.get("ciclo") === "anual" ? "yearly" : "monthly");
  const [escolhidos, setEscolhidos] = useState<Escolhidos>(() => marcadosNaUrl(params));
  const [catalogo, setCatalogo] = useState<ItemVenda[]>([]);
  const [cotada, setCotada] = useState("");
  const [extra, setExtra] = useState<CotacaoAdicional | null>(null);
  const [erroExtra, setErroExtra] = useState("");
  const [temRecorrencia, setTemRecorrencia] = useState(false);
  const [pixAutomatico, setPixAutomatico] = useState(false);
  const [pagina, setPagina] = useState(PAGINA_PADRAO);
  const t = pagina.textos;
  const [modo, setModo] = useState<Modo>(params.get("pagamento") === "recorrente" ? "recorrente" : "avulso");
  const pedidoItens = useMemo(() => Object.entries(escolhidos).filter(([, q]) => q > 0).map(([sku, qtd]) => ({ sku, qtd })), [escolhidos]);
  const ordem = useRef(0);
  const tentativasAcesso = useRef(0);
  const topo = useRef<HTMLDivElement>(null);

  useEffect(() => { document.title = "Assinar o SPY"; }, []);
  const chave = `${planoCode}|${ciclo}|${JSON.stringify(pedidoItens)}`;

  const carregar = useCallback(() => (
    api<{ enabled: boolean; single: Quote | null; plans: Quote[]; itens?: ItemVenda[]; recorrente?: boolean; pixAutomatico?: boolean; cartaoNoPedido?: boolean; taxaCartao?: TaxaCartao; pagina?: unknown }>("/api/checkout/plans")
      .then((r) => {
        setCatalogo(r.itens || []);
        const lida = lerPagina(r.pagina);
        setPagina(lida);
        if (!lida.mostrar.anual) setCiclo("monthly");
        setTemRecorrencia(!!r.recorrente);
        setPixAutomatico(!!r.pixAutomatico);
        setCartaoNoPedido(!!r.cartaoNoPedido);
        if (r.taxaCartao) setTaxaCartao(r.taxaCartao);
        setHabilitado(r.enabled);
        setPlanos(r.plans);
        if (r.single) { setSingle(r.single); setCotacao(r.single); setPlanoCode(r.single.plan.code); return; }
        setPlanoCode((atual) => (r.plans.some((p) => p.plan.code === atual) ? atual : (r.plans.find((p) => p.highlight) ?? r.plans[0])?.plan.code ?? ""));
      })
      // numa releitura que falha, fica o que já estava na tela
      .catch(() => setPlanos((atuais) => atuais ?? []))
  ), []);
  useEffect(() => { void carregar(); }, [carregar]);
  // Quem edita volta para esta aba depois de salvar no painel: relê a página sozinho.
  useEffect(() => {
    if (!dono || pedido) return;
    const aoVoltar = () => { if (document.visibilityState === "visible") void carregar(); };
    document.addEventListener("visibilitychange", aoVoltar);
    return () => document.removeEventListener("visibilitychange", aoVoltar);
  }, [dono, pedido, carregar]);

  const cotar = useCallback(async function pedirCotacao(code: string, promoCode: string, c: Ciclo, itens: { sku: string; qtd: number }[], aviso = ""): Promise<void> {
    if (!code) return;
    const minha = ++ordem.current; // resposta de uma escolha antiga é descartada
    try {
      const q = await api<Quote>("/api/checkout/quote", { planCode: code, promoCode, ciclo: c, itens });
      if (minha !== ordem.current) return;
      setCotacao(q); setCotada(`${code}|${c}|${JSON.stringify(itens)}`); setErro(aviso);
    } catch (e: any) {
      if (minha !== ordem.current) return;
      setErro(e.message);
      // Cupom recusado sai do pedido e o preço volta ao normal, com o motivo na tela: a compra não fica travada.
      if (promoCode && /cupom/i.test(e.message)) { setCupom(""); await pedirCotacao(code, "", c, itens, e.message); }
    }
  }, []);
  useEffect(() => { if (!single && !renovar && !avulso && planos?.some((p) => p.plan.code === planoCode)) void cotar(planoCode, cupom, ciclo, pedidoItens); }, [planos, planoCode, ciclo, pedidoItens]); // eslint-disable-line react-hooks/exhaustive-deps

  const [marcadosNoLink] = useState(() => Object.keys(marcadosNaUrl(params)));
  const { doPlano, adicionais, destaques } = useMemo(() => itensDosPassos(catalogo, marcadosNoLink, pagina.lugares), [catalogo, marcadosNoLink, pagina]);
  /** Os cartões de adicionais (Radar, Júlia…) ficam desligados na compra nova por enquanto: só plano e usuários. */
  const temAdicionais = adicionais.length > 0 && (renovar || avulso);
  const etapas = renovar ? ["pagamento"] : avulso ? ["adicionais", "pagamento"] : single ? ["dados", "pagamento"] : temAdicionais ? ["plano", "adicionais", "dados", "pagamento"] : ["plano", "dados", "pagamento"];
  const NOMES: Record<string, string> = { plano: t.etapaPlano, adicionais: t.etapaAdicionais, dados: t.etapaDados, pagamento: t.etapaPagamento };
  const payIdx = etapas.length - 1;
  const passoDados = etapas.indexOf("dados");
  /** Compra nova: plano, adicionais e dados ficam numa página só (como nos checkouts de referência), sem etapas escondidas. */
  const unica = !renovar && !avulso;
  const irPara = (n: number) => { setErro(""); setPasso(n); topo.current?.scrollIntoView({ behavior: "smooth", block: "start" }); };
  const cotacaoPronta = !!cotacao && cotada === chave;
  const marcar = (sku: string, qtd: number) => { setErro(""); setEscolhidos((e) => ({ ...e, [sku]: qtd })); };

  const dadosOk = useMemo(() => {
    const d = dados.documento.replace(/\D/g, "");
    return dados.nome.trim().length >= 3 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(dados.email) && dados.telefone.replace(/\D/g, "").length >= 10 &&
      (d.length === 11 || d.length === 14) && dados.empresa.trim().length >= 2 && aceite;
  }, [dados, aceite]);

  const mostrarPedido = useCallback(async (p: Pedido) => {
    setPedido(p); setStatus(p.status);
    if (p.cartao) {
      // Cartão: o formulário seguro do Stripe aparece na própria tela, no lugar do QR Code.
      if (p.status === "pending") setCartaoPedido(await api<CartaoAberto>(`/api/checkout/order/${p.token}/cartao`, {}));
      return;
    }
    setQr(await QRCode.toDataURL(p.pixPayload, { margin: 1, width: 320, errorCorrectionLevel: "M" }));
  }, []);

  // Recarregar a página (ou voltar depois) reaproveita o pedido aberto: nunca gera um segundo Pix para quem já pagou.
  const restaurado = useRef(false);
  useEffect(() => {
    if (planos === null || restaurado.current) return;
    restaurado.current = true;
    const token = lsGet();
    if (renovar || avulso || !token) return;
    api<{ status: string; totalCents: number; planName?: string; pixPayload: string; cartao?: boolean; nome: string; email: string; kind: "new" | "renewal"; emailEnviado: boolean | null; empresa?: string; automatico?: boolean }>(`/api/checkout/order/${token}`)
      .then(async (r) => {
        // So restaura pedido novo e ainda em andamento; renovacao nunca (computador compartilhado).
        if (r.kind !== "new" || r.status === "expired" || r.status === "canceled" || (r.status === "paid" && !params.has("payment_intent"))) { lsSet(""); return; }
        setDados((d) => ({ ...d, nome: r.nome, email: r.email, empresa: r.empresa || d.empresa }));
        setInfo({ kind: r.kind, emailEnviado: r.emailEnviado, email: r.email });
        setPedidoPlano(r.planName || "");
        if (r.cartao) setMetodo("cartao");
        await mostrarPedido({ token, totalCents: r.totalCents, pixPayload: r.pixPayload, status: r.status, automatico: r.automatico, cartao: r.cartao });
        setPasso(etapas.length - 1);
      })
      .catch(() => lsSet(""));
  }, [planos, single, renovar]); // eslint-disable-line react-hooks/exhaustive-deps

  // Adicionais: cliente logado; o preço (proporcional ao período) vem do servidor a cada escolha.
  useEffect(() => {
    if (!avulso || !supabase) return;
    let vivo = true;
    (async () => {
      const { data } = await supabase!.auth.getSession();
      if (!data.session) { if (vivo) setSemSessao(true); return; }
      try {
        const res = await apiFetch("/api/checkout/addon-quote", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ itens: pedidoItens }) });
        const json = await res.json().catch(() => ({}));
        if (!res.ok) throw new Error(json?.error || "Não foi possível calcular os adicionais.");
        if (vivo) { setExtra(json as CotacaoAdicional); setErroExtra(""); setInfo((i) => i ?? { kind: "addon", emailEnviado: null, email: data.session!.user.email || "" }); }
      } catch (e: any) { if (vivo) setErroExtra(e.message); }
    })();
    return () => { vivo = false; };
  }, [avulso, pedidoItens]);

  const gerarPixAdicionais = async () => {
    setOcupado(true); setErro("");
    try {
      const res = await apiFetch("/api/checkout/addon-order", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ itens: pedidoItens }) });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(json?.error || "Não foi possível gerar o Pix.");
      setPedidoPlano("Adicionais");
      await mostrarPedido(json as Pedido);
      irPara(payIdx);
    } catch (e: any) { setErro(e.message); }
    finally { setOcupado(false); }
  };

  // Renovação: cliente logado gera o Pix do plano atual da empresa dele.
  useEffect(() => {
    if (!renovar || !supabase) return;
    let vivo = true;
    (async () => {
      const { data } = await supabase!.auth.getSession();
      if (!data.session) { if (vivo) setSemSessao(true); return; }
      setOcupado(true);
      try {
        const res = await apiFetch("/api/checkout/renewal-order", { method: "POST", headers: { "Content-Type": "application/json" }, body: "{}" });
        const json = await res.json().catch(() => ({}));
        if (!res.ok) throw new Error(json?.error || "Não foi possível gerar o Pix da renovação.");
        if (!vivo) return;
        setInfo({ kind: "renewal", emailEnviado: null, email: data.session.user.email || "" });
        setPedidoPlano(json.planName || "");
        await mostrarPedido(json as Pedido);
        setPasso(0);
      } catch (e: any) { if (vivo) setErro(e.message); }
      finally { if (vivo) setOcupado(false); }
    })();
    return () => { vivo = false; };
  }, [renovar, mostrarPedido]);

  const gerarPix = async () => {
    setOcupado(true); setErro("");
    try {
      const p = await api<Pedido>("/api/checkout/order", { planCode: planoCode, promoCode: cupom, ciclo, itens: pedidoItens, metodo, recorrente: metodo === "cartao" && modo === "recorrente" && ciclo === "monthly", ...dados, documento: dados.documento.replace(/\D/g, ""), consentimento: aceite, politicaVersao: POLITICA_VERSAO });
      lsSet(p.token);
      setInfo({ kind: "new", emailEnviado: null, email: dados.email });
      setPedidoPlano(cotacao?.plan.name || "");
      await mostrarPedido(p);
      irPara(payIdx);
    } catch (e: any) { setErro(e.message); }
    finally { setOcupado(false); }
  };

  // Acompanha o pedido: quando o pagamento for confirmado, a tela muda sozinha.
  useEffect(() => {
    if (!pedido || status === "expired" || status === "canceled") return;
    // Pago: continua consultando enquanto o envio do acesso nao foi concluido (emailEnviado null), por no maximo ~5 min.
    if (status === "paid" && (info?.kind !== "new" || (info?.emailEnviado ?? null) !== null)) return;
    const t = setInterval(() => {
      if (status === "paid" && ++tentativasAcesso.current > 40) { // desiste de esperar: orienta o caminho seguro ("Esqueci a senha")
        setInfo((i) => (i ? { ...i, emailEnviado: false } : i)); return;
      }
      api<{ status: string; kind: Info["kind"]; emailEnviado: boolean | null; email: string }>(`/api/checkout/order/${pedido.token}`)
        .then((r) => { setStatus(r.status); setInfo({ kind: r.kind, emailEnviado: r.emailEnviado, email: r.email }); if (r.status === "expired" || r.status === "canceled") lsSet(""); })
        .catch(() => {});
    }, 8000);
    return () => clearInterval(t);
  }, [pedido, status, info]);

  const copiar = async () => {
    if (!pedido) return;
    try { await navigator.clipboard.writeText(pedido.pixPayload); setCopiado(true); setTimeout(() => setCopiado(false), 2500); } catch { setErro("Não foi possível copiar. Selecione o código e copie manualmente."); }
  };

  const avisarPagamento = async () => {
    if (!pedido || !arquivo) return;
    setOcupado(true); setErro("");
    try {
      const data = await new Promise<string>((ok, no) => {
        const fr = new FileReader();
        fr.onload = () => ok(String(fr.result).split(",")[1] || "");
        fr.onerror = () => no(new Error("Não foi possível ler o arquivo."));
        fr.readAsDataURL(arquivo);
      });
      const r = await api<{ status: string }>(`/api/checkout/order/${pedido.token}/paid`, { comprovante: { type: arquivo.type, data } });
      setStatus(r.status);
      topo.current?.scrollIntoView({ behavior: "smooth", block: "start" });
    }
    catch (e: any) { setErro(e.message); if (/expirou/i.test(e.message)) setStatus("expired"); }
    finally { setOcupado(false); }
  };

  const set = (k: keyof Dados) => (e: React.ChangeEvent<HTMLInputElement>) => {
    const v = k === "documento" ? maskDoc(e.target.value) : k === "telefone" ? maskFone(e.target.value) : e.target.value;
    setDados((d) => ({ ...d, [k]: v }));
    setErro("");
  };

  const conferirPagamento = async () => {
    if (!pedido) return;
    setOcupado(true); setErro("");
    try { setStatus((await api<{ status: string }>(`/api/checkout/order/${pedido.token}/paid`, {})).status); topo.current?.scrollIntoView({ behavior: "smooth", block: "start" }); }
    catch (e: any) { setErro(e.message); }
    finally { setOcupado(false); }
  };

  const cadastrarCartao = async () => {
    if (!pedido) return;
    setOcupado(true); setErro("");
    try {
      const r = await api<{ url: string } | CartaoAberto>(`/api/checkout/order/${pedido.token}/recorrencia`, {});
      if (ehCartaoAberto(r)) { setCartaoAberto(r); setOcupado(false); } // o cartão é digitado aqui mesmo, no formulário do Stripe
      else window.location.assign(r.url);
    } catch (e: any) { setErro(e.message); setOcupado(false); }
  };
  const confirmarCartao = async (setupIntentId: string) => {
    if (!pedido || !cartaoAberto) return;
    await api(`/api/checkout/order/${pedido.token}/recorrencia/concluir`, { setupIntentId });
    setCartaoLigado(cartaoAberto.primeiraCobranca);
    setCartaoAberto(null);
  };

  /** O cartão foi aceito: o servidor confere o pagamento no Stripe e libera o acesso (a tela tenta até confirmar). */
  const confirmarPagamentoCartao = async () => { setCartaoPago(true); setCartaoPedido(null); };
  useEffect(() => {
    if (!cartaoPago || !pedido || status !== "pending") return;
    let vivo = true;
    const conferir = () => api<{ status: string }>(`/api/checkout/order/${pedido.token}/paid`, {}).then((r) => { if (vivo) setStatus(r.status); }).catch(() => {});
    void conferir();
    const t = setInterval(() => void conferir(), 3000);
    return () => { vivo = false; clearInterval(t); };
  }, [cartaoPago, pedido, status]);

  /** Cartão só para a mensalidade: o anual é pago de uma vez e os adicionais entram na assinatura que já existe. */
  const noCartao = temRecorrencia && !avulso && !single && ciclo === "monthly" && modo === "recorrente" && metodo === "pix";
  const renovaNoCartao = !!pedido?.cartao && modo === "recorrente" && ciclo === "monthly";
  const pago = status === "paid";
  const conferindo = status === "awaiting_confirmation";
  const obrigado = !!pedido && (pago || conferindo);
  useEffect(() => { if (pago) lsSet(""); }, [pago]);
  const novoPedido = () => { lsSet(""); setPedido(null); setQr(""); setCartaoPedido(null); setCartaoPago(false); setStatus("pending"); setArquivo(null); setErro(""); if (renovar) window.location.reload(); else irPara(avulso ? 0 : passoDados); };

  const aberto = planos !== null && habilitado;
  const pagando = !!pedido && passo === payIdx && !obrigado;
  // No pagamento vale o que está no pedido; o detalhamento só aparece se a cotação na tela for a mesma do pedido.
  const detalhe = avulso ? null : pedido ? (cotacao && cotacao.totalCents === pedido.totalCents - (pedido.taxaCents ?? 0) && cotacao.plan.name === pedidoPlano ? cotacao : null) : cotacao;
  /** Cartão: a taxa é repassada ao cliente (o Pix não paga). Antes do pedido é calculada aqui, igual ao servidor. */
  const taxaPrevista = !pedido && metodo === "cartao" && detalhe ? taxaDoCartaoCents(detalhe.totalCents, taxaCartao) : 0;
  const taxaMostrada = pedido ? (pedido.taxaCents ?? 0) : taxaPrevista;
  const mensalBase = detalhe ? detalhe.priceCents + (detalhe.itensCents ?? 0) : 0;
  const mensalNoCartao = mensalBase + (metodo === "cartao" || noCartao ? taxaDoCartaoCents(mensalBase, taxaCartao) : 0);
  const cicloDoResumo: Ciclo = detalhe?.ciclo ?? (detalhe?.plan.interval === "yearly" ? "yearly" : "monthly");

  const alerta = erro && <p role="alert" className="ck-erro">{erro}</p>;
  const automatico = pedido ? !!pedido.automatico : pixAutomatico;
  const depois = automatico && pagina.depois[0].join() === PAGINA_PADRAO.depois[0].join() ? [DEPOIS_AUTOMATICO, ...pagina.depois.slice(1)] : pagina.depois;
  // Depois do plano a lista do que vem nele fica recolhida, para o total e o botão ficarem à vista.
  const listaRecolhida = etapas[passo] !== "plano";
  const cupomNoPedido = !pedido ? detalhe?.promo?.code ?? null : null;
  const implantacaoGratis = !!detalhe && detalhe.setupCents > 0 && detalhe.discountCents === detalhe.setupCents;
  const voltar = (n: number) => (<button type="button" className="sp-btn sp-btn--outline" onClick={() => irPara(n)}><ArrowLeft size={18} aria-hidden="true" /> {t.botaoVoltar}</button>);

  // Os botões de avançar ficam logo abaixo do total, para a pessoa ver o valor antes de seguir.
  const iconeDoPix = ocupado ? <Loader2 className="ck-gira" size={18} aria-hidden="true" /> : (metodo === "cartao" ? <CreditCard size={18} aria-hidden="true" /> : <QrCode size={18} aria-hidden="true" />);
  const seta = <ArrowRight size={18} aria-hidden="true" />;
  const rotuloPagar = metodo === "cartao" ? "Continuar para o cartão" : t.botaoPix;
  const acoes = renovar || pedido ? null
    : avulso ? (!semSessao && !erroExtra && extra ? <button type="button" className="sp-btn sp-btn--primary" disabled={ocupado || !extra.itens.length} onClick={() => void gerarPixAdicionais()}>{iconeDoPix} {t.botaoPix}</button> : null)
    : <button type="submit" form="ck-form" className="sp-btn sp-btn--primary" disabled={ocupado || (!single && !cotacaoPronta)}>{iconeDoPix} {rotuloPagar}</button>;

  const escolhas = planos === null ? null : (
    <>
                {unica && !single && !pedido && (
                  <div className="ck-secao">
                    <h2>{t.tituloPlano}</h2>
                    {pagina.mostrar.anual && (
                      <div className="ck-ciclo" role="radiogroup" aria-label="Forma de cobrança">
                        <button type="button" role="radio" aria-checked={ciclo === "monthly"} onClick={() => setCiclo("monthly")}>{t.rotuloMensal}</button>
                        <button type="button" role="radio" aria-checked={ciclo === "yearly"} onClick={() => setCiclo("yearly")}>{t.rotuloAnual} <em>{DESCONTO_ANUAL}% de desconto</em></button>
                      </div>
                    )}
                    {temRecorrencia && ciclo === "monthly" && metodo === "pix" && (
                      <div className="ck-modos" role="radiogroup" aria-label="Como pagar os próximos meses">
                        <button type="button" role="radio" aria-checked={modo === "avulso"} onClick={() => setModo("avulso")}>
                          <strong>Um mês por vez</strong><span>Paga o Pix, usa 30 dias e renova quando quiser.</span>
                        </button>
                        <button type="button" role="radio" aria-checked={modo === "recorrente"} onClick={() => setModo("recorrente")}>
                          <strong>Recorrente no cartão</strong><span>Hoje é por Pix. Depois da confirmação você cadastra o cartão, e as próximas mensalidades são cobradas sozinhas.</span>
                        </button>
                      </div>
                    )}
                    <div className="ck-faixas" role="radiogroup" aria-label="Quantidade de usuários">
                      {planos!.map((p) => (
                        <button key={p.plan.code} type="button" role="radio" aria-checked={planoCode === p.plan.code} onClick={() => setPlanoCode(p.plan.code)}>{p.plan.name}</button>
                      ))}
                      {pagina.mostrar.enterprise && planos!.length > 0 && <Link to="/contato">Enterprise</Link>}
                    </div>
                    <div className="ck-planos">
                      {planos!.filter((p) => p.plan.code === planoCode).map((p) => (
                        <div key={p.plan.code} className="ck-plano" aria-live="polite" aria-checked="true">
                          <span className="ck-plano__nome">SPY · {p.plan.name}{p.badge && <em><Star size={12} aria-hidden="true" /> {p.badge}</em>}</span>
                          <span className="ck-plano__preco">
                            {ciclo === "yearly"
                              ? <><s>{brl(p.priceCents * 12)}</s> <strong>{brl(precoDoCiclo(p.priceCents, "yearly"))}</strong>/ano<small>equivale a {brl(Math.round(precoDoCiclo(p.priceCents, "yearly") / 12))} por mês</small></>
                              : p.discountCents > 0 ? <><s>{brl(p.priceCents + p.setupCents)}</s> <strong>{brl(p.totalCents)}</strong></> : <><strong>{brl(p.priceCents)}</strong>/mês</>}
                            {(ciclo === "yearly" || p.discountCents === 0) && p.setupCents > 0 && <small>+ {brl(p.setupCents)} de implantação</small>}
                          </span>
                          {p.plan.tagline && <span className="ck-plano__texto">{p.plan.tagline}</span>}
                          {p.promo && ciclo === "monthly" && <span className="ck-promo"><Tag size={12} aria-hidden="true" /> {p.promo.label}</span>}
                        </div>
                      ))}
                      {planos!.length === 0 && <p>Nenhum plano disponível no momento.</p>}
                    </div>
                    {doPlano.length > 0 && (
                      <>
                        <h3 className="ck-grupo">{t.tituloMaisGente}</h3>
                        <Adicionais itens={doPlano} escolhidos={escolhidos} ciclo={ciclo} marcar={marcar} semGrupos />
                      </>
                    )}
                    {pagina.mostrar.enterprise && <p className="ck-nota">{t.textoEnterprise} <Link to="/contato" className="sp-link">{t.linkEnterprise}</Link></p>}
                  </div>
                )}

                {unica && !single && temAdicionais && !pedido && (
                  <div className="ck-secao">
                    <h2>{t.tituloAdicionais}</h2>
                    <p className="ck-texto">{t.textoAdicionais}</p>
                    <Adicionais itens={adicionais} escolhidos={escolhidos} ciclo={ciclo} marcar={marcar} semGrupos destaques={destaques} />
                  </div>
                )}

    </>
  );

  const lojinha = unica && !obrigado;

  return (
    <div className={`sp-root sv ck${unica ? " ck-claro" : ""}${lojinha ? " ck-loja" : ""}`}>
      <header className="sp-header ck-topo">
        <div className="sp-wrap ck-topo__barra">
          <Link to="/landing" className="sp-brand" aria-label="SPY — conhecer a plataforma">
            <img className="sp-brand__img" src={unica ? "/logo-spy-inteligencia-comercial.svg" : "/logo-topbar.webp"} alt="SPY, Inteligência Comercial" width={unica ? 175 : 720} height={unica ? 64 : 320} decoding="async" />
          </Link>
          <span className="ck-seguro"><Lock size={16} aria-hidden="true" /> {lojinha && cartaoNoPedido ? "Pagamento seguro" : t.seloPagamento}</span>
        </div>
      </header>
      {dono && <CheckoutBarraDoDono plano={planoCode} />}

      <main ref={topo}>
        {!lojinha && <div className="ck-abertura">
          {/* escondido até a página carregar, para não piscar o texto padrão antes do editado */}
          <div className="sp-wrap" style={planos === null ? { visibility: "hidden" } : undefined}>
            <h1>{obrigado ? (pago ? t.tituloConfirmado : t.tituloRecebido) : renovar ? t.tituloRenovar : avulso ? t.tituloAdicionar : t.titulo}</h1>
            <p>{obrigado ? "Veja abaixo o que acontece agora." : avulso ? t.subtituloAdicionar : t.subtitulo}</p>
            {!unica && <ol className="ck-passos" aria-label="Etapas">
              {etapas.map((etapa, i) => {
                const feito = i < passo || obrigado;
                return (
                  <li key={etapa} data-feito={feito} aria-current={i === passo && !obrigado ? "step" : undefined}>
                    <span>{feito ? <Check size={16} aria-hidden="true" /> : i + 1}</span>
                    <em>{NOMES[etapa]}</em>
                  </li>
                );
              })}
            </ol>}
          </div>
        </div>}

        <div className="sp-wrap ck-corpo">
          {planos === null && <p className="ck-aviso"><Loader2 className="ck-gira" size={20} aria-hidden="true" /> Carregando…</p>}
          {params.get("cartao") === "ok" && <p className="ck-aviso" role="status"><CheckCircle2 size={20} aria-hidden="true" /> Cartão enviado. A confirmação pode levar alguns minutos.</p>}
          {planos !== null && !habilitado && <p className="ck-aviso">O pagamento online ainda não está liberado. <Link to="/contato" className="sp-link">Fale com a gente</Link> e finalizamos juntos.</p>}

          {aberto && obrigado && (
            <section className="ck-obrigado" aria-live="polite">
              <div className="ck-obrigado__selo">{pago ? <Check size={44} aria-hidden="true" /> : <Loader2 className="ck-gira" size={40} aria-hidden="true" />}</div>
              {info?.kind === "addon" ? (
                <>
                  <h2>{pago ? "Adicionais liberados." : "Comprovante recebido."}</h2>
                  <p>{pago ? "Entre no sistema para usar. A nossa equipe fala com você para configurar o que precisar." : "Assim que a nossa equipe conferir o pagamento, os módulos são liberados. Esta tela atualiza sozinha."}</p>
                </>
              ) : info?.kind === "renewal" ? (
                <>
                  <h2>{pago ? "Sua assinatura está em dia." : "Comprovante recebido."}</h2>
                  <p>{pago ? "É só entrar normalmente." : "Assim que a nossa equipe conferir o pagamento, a renovação é confirmada. Esta tela atualiza sozinha."}</p>
                </>
              ) : !pago ? (
                <>
                  <h2>Obrigado{dados.nome ? `, ${dados.nome.trim().split(" ")[0]}` : ""}! O comprovante chegou.</h2>
                  <p>{t.textoRecebido.split("{email}").map((trecho, i) => <Fragment key={i}>{i > 0 && <strong>{info?.email || dados.email}</strong>}{trecho}</Fragment>)}</p>
                </>
              ) : (
                <>
                  <h2>{t.boasVindas}</h2>
                  <p>
                    {(info?.emailEnviado ?? null) === null
                      ? <>Estamos finalizando seu acesso… Esta tela atualiza sozinha e, em instantes, você recebe o link para definir sua senha em <strong>{info?.email || dados.email}</strong>.</>
                      : info?.emailEnviado !== true
                      ? <>Seu acesso foi liberado, mas o e-mail para <strong>{info?.email || dados.email}</strong> não saiu. Abra a tela de login e clique em <strong>“Esqueci a senha”</strong> para criar a sua senha.</>
                      : <>Enviamos para <strong>{info?.email || dados.email}</strong> o link para você definir sua senha e entrar (o link tem validade limitada). Se não encontrar o e-mail ou o link expirar, use <strong>“Esqueci a senha”</strong> na tela de login.</>}
                  </p>
                </>
              )}
              <div className="ck-obrigado__pedido">
                {pedidoPlano && info?.kind !== "addon" && <span>Plano <strong>{pedidoPlano}</strong></span>}
                <span>{pedido!.cartao ? "Valor pago no cartão" : "Valor do Pix"} <strong>{brl(pedido!.totalCents)}</strong></span>
              </div>
              {info?.kind === "new" && <Depois etapas={depois} feitos={pago ? 2 : 0} />}
              {renovaNoCartao && pago && <p className="ck-texto">Renovação automática ligada: a próxima mensalidade é cobrada neste mesmo cartão, sem fidelidade. Cancele quando quiser, no sistema.</p>}
              {noCartao && info?.kind !== "addon" && <p className="ck-texto">{pago ? "Falta um passo para a cobrança automática: cadastre o cartão na página de pagamento. Nada é cobrado antes do fim do período que você acabou de pagar." : "Quando o pagamento for confirmado, aparece aqui o botão para cadastrar o cartão. Você também pode fazer isso dentro do sistema, em Liberar módulos."}</p>}
              <div className="ck-botoes">
                {pago && noCartao && info?.kind !== "addon" && !cartaoAberto && !cartaoLigado && (
                  <button type="button" className="sp-btn sp-btn--primary" disabled={ocupado || (info?.kind === "new" && (info?.emailEnviado ?? null) === null)} onClick={() => void cadastrarCartao()}>
                    {ocupado ? <Loader2 className="ck-gira" size={18} aria-hidden="true" /> : <CreditCard size={18} aria-hidden="true" />} Cadastrar o cartão
                  </button>
                )}
                {pago ? <Link to="/login" className={`sp-btn ${noCartao ? "sp-btn--outline" : "sp-btn--primary"}`}>Ir para o login <ArrowRight size={18} aria-hidden="true" /></Link>
                  : <Link to="/landing" className="sp-btn sp-btn--outline">Conhecer mais a plataforma</Link>}
              </div>
              {cartaoAberto && (
                <div className="ck-cartao-form">
                  <p className="ck-texto">Cartão da mensalidade: {brl(cartaoAberto.valorCents)} por mês, a primeira cobrança em <strong>{dataBr(cartaoAberto.primeiraCobranca)}</strong>. Sem fidelidade: cancele quando quiser.</p>
                  <CartaoStripe aberto={cartaoAberto} escuro={!unica} classeBotao="sp-btn sp-btn--primary" classeBotaoSecundario="sp-btn sp-btn--outline" classeErro="ck-erro" onConfirmado={confirmarCartao} onCancelar={() => setCartaoAberto(null)} />
                </div>
              )}
              {cartaoLigado && <p className="ck-aviso" role="status"><CheckCircle2 size={20} aria-hidden="true" /> Cartão cadastrado. A cobrança automática começa em {dataBr(cartaoLigado)}.</p>}
              {alerta}
            </section>
          )}

          {aberto && !obrigado && (
            <div className={`ck-grade${lojinha ? " ck-grade--loja" : ""}`}>
              <div className="ck-cartao">
                {avulso && !pedido && (
                  semSessao ? (
                    <div className="ck-centro"><p>Entre na sua conta do SPY como administrador para contratar adicionais.</p><Link to="/login" className="sp-btn sp-btn--primary ck-largo">Entrar</Link></div>
                  ) : erroExtra ? <div className="ck-centro"><p className="ck-erro">{erroExtra}</p><Link to="/contato" className="sp-link">Falar com a gente</Link></div>
                  : !extra ? <p className="ck-aviso"><Loader2 className="ck-gira" size={20} aria-hidden="true" /> Carregando os adicionais…</p> : (
                    <>
                      <h2>O que você quer liberar?</h2>
                      <Adicionais itens={extra.catalogo} escolhidos={escolhidos} ciclo={extra.ciclo} marcar={marcar} ativos={extra.ativos} />
                    </>
                  )
                )}

                {unica && !pedido && (
                  <form id="ck-form" className="ck-secao" noValidate onSubmit={(e) => { e.preventDefault(); if (!dadosOk) setErro("Confira os campos: todos são obrigatórios, o CPF/CNPJ precisa estar completo e você precisa aceitar o uso dos dados."); else if (!ocupado && (single || cotacaoPronta)) void gerarPix(); }}>
                    <h2>{lojinha ? "Seus dados" : `${passoDados + 1}. ${t.tituloDados}`}</h2>
                    <div className="ck-campos">
                      <label className="ck-inteiro">Nome completo<input id="ck-nome" autoComplete="name" value={dados.nome} onChange={set("nome")} /></label>
                      <label>Telefone (WhatsApp)<input id="ck-fone" inputMode="tel" autoComplete="tel" placeholder="(11) 99999-9999" value={dados.telefone} onChange={set("telefone")} /></label>
                      <label>E-mail<input id="ck-email" type="email" autoComplete="email" aria-describedby="ck-email-dica" value={dados.email} onChange={set("email")} /><small id="ck-email-dica">{t.dicaEmail}</small></label>
                      <label>CPF ou CNPJ<input id="ck-doc" inputMode="numeric" value={dados.documento} onChange={set("documento")} /></label>
                      <label>Nome da empresa<input id="ck-emp" autoComplete="organization" value={dados.empresa} onChange={set("empresa")} /></label>
                    </div>
                    <div className="ck-pagar">
                      <h3 className="ck-grupo">Forma de pagamento</h3>
                      <div className="ck-metodos" role="radiogroup" aria-label="Forma de pagamento">
                        <button type="button" role="radio" aria-checked={metodo === "pix"} className="ck-metodo" onClick={() => setMetodo("pix")}>
                          <QrCode size={22} aria-hidden="true" /><span><strong>Pix</strong><small>Aprovação na hora, 24 horas por dia</small></span><Check size={18} aria-hidden="true" />
                        </button>
                        {cartaoNoPedido && (
                          <button type="button" role="radio" aria-checked={metodo === "cartao"} className="ck-metodo" onClick={() => { setMetodo("cartao"); if (temRecorrencia && ciclo === "monthly") setModo("recorrente"); }}>
                            <CreditCard size={22} aria-hidden="true" /><span><strong>Cartão de crédito</strong><small>Aprovação na hora, sem sair desta página</small></span><Check size={18} aria-hidden="true" />
                          </button>
                        )}
                      </div>
                      {metodo === "cartao" && temRecorrencia && ciclo === "monthly" && !single && (
                        <label className="ck-renovar">
                          <input type="checkbox" checked={modo === "recorrente"} onChange={(e) => setModo(e.target.checked ? "recorrente" : "avulso")} />
                          <span>Renovar automaticamente todo mês neste cartão. Sem fidelidade: cancele quando quiser.</span>
                        </label>
                      )}
                    </div>
                    <label className="ck-aceite">
                      <input type="checkbox" checked={aceite} onChange={(e) => { setAceite(e.target.checked); setErro(""); }} />
                      <span>Li e concordo com o <a href="/contrato" target="_blank" rel="noopener noreferrer">Contrato de Assinatura</a>, os <a href="/termos" target="_blank" rel="noopener noreferrer">Termos de Uso</a> e a <a href="/privacidade" target="_blank" rel="noopener noreferrer">Política de Privacidade</a>, e autorizo o uso dos meus dados para o cadastro, a cobrança e o contato sobre a minha assinatura (LGPD).</span>
                    </label>
                    <div className="ck-acoes">{acoes}{alerta}</div>
                  </form>
                )}

                {renovar && !pedido && (
                  semSessao ? (
                    <div className="ck-centro"><p>Entre na sua conta do SPY para renovar a assinatura.</p><Link to="/login" className="sp-btn sp-btn--primary ck-largo">Entrar</Link></div>
                  ) : erro ? alerta : <p className="ck-aviso"><Loader2 className="ck-gira" size={20} aria-hidden="true" /> Gerando o Pix da renovação…</p>
                )}

                {pagando && (
                  pedido!.cartao ? (
                  <div className="ck-centro">
                    <h2>Pagamento no cartão</h2>
                    <p className="ck-valor">{brl(pedido!.totalCents)}</p>
                    {status === "expired" || status === "canceled" ? (
                      <>
                        <p className="ck-erro">Este pedido {status === "canceled" ? "foi cancelado" : "expirou"}. Refaça a compra para continuar.</p>
                        <button type="button" className="sp-btn sp-btn--primary ck-largo" onClick={novoPedido}>Voltar e refazer</button>
                      </>
                    ) : cartaoPago ? (
                      <p className="ck-espera" role="status"><Loader2 className="ck-gira" size={18} aria-hidden="true" /> Pagamento aprovado. Estamos liberando o seu acesso…</p>
                    ) : cartaoPedido ? (
                      <div className="ck-cartao-form">
                        {renovaNoCartao && <p className="ck-texto">Depois deste pagamento, a mensalidade seguinte é cobrada automaticamente neste cartão. Sem fidelidade: cancele quando quiser.</p>}
                        <CartaoStripe aberto={cartaoPedido} modo="pagamento" escuro={!unica} classeBotao="sp-btn sp-btn--primary ck-largo" classeBotaoSecundario="sp-btn sp-btn--outline" classeErro="ck-erro" rotuloBotao={`Pagar ${brl(pedido!.totalCents)}`} onConfirmado={confirmarPagamentoCartao} />
                        <button type="button" className="sp-btn sp-btn--outline ck-largo" onClick={novoPedido}>{t.botaoVoltar}</button>
                      </div>
                    ) : <p className="ck-aviso"><Loader2 className="ck-gira" size={20} aria-hidden="true" /> Abrindo o pagamento seguro…</p>}
                    {alerta}
                    <p className="ck-nota"><Lock size={14} aria-hidden="true" /> Os dados do cartão vão direto para o Stripe. O SPY não os recebe nem guarda.</p>
                  </div>
                  ) : (
                  <div className="ck-centro">
                    <h2>{t.tituloPix}</h2>
                    {single && single.listCents > pedido!.totalCents && (
                      <p className="ck-nota">De <s>{brl(single.listCents)}</s> por</p>
                    )}
                    <p className="ck-valor">{brl(pedido!.totalCents)}</p>
                    {status === "expired" || status === "canceled" ? (
                      <>
                        <p className="ck-erro">Este Pix {status === "canceled" ? "foi cancelado" : "expirou"}. Gere um novo para continuar.</p>
                        <button type="button" className="sp-btn sp-btn--primary ck-largo" onClick={novoPedido}>Gerar novo Pix</button>
                      </>
                    ) : (
                      <>
                        {qr && <img src={qr} alt="QR Code do Pix" width={240} height={240} className="ck-qr" />}
                        <p className="ck-nota">{t.instrucaoPix}</p>
                        <div className="ck-copia">
                          <input readOnly aria-label="Pix copia e cola" value={pedido!.pixPayload} onFocus={(e) => e.target.select()} />
                          <button type="button" className="sp-btn sp-btn--outline" onClick={() => void copiar()}><IconeTroca trocado={copiado} antes={<Copy size={18} aria-hidden="true" />} depois={<Check size={18} aria-hidden="true" />} /> {copiado ? "Copiado" : "Copiar"}</button>
                        </div>
                        {pedido!.automatico ? (
                          <>
                            <p className="ck-espera" role="status"><Loader2 className="ck-gira" size={18} aria-hidden="true" /> {t.notaAutomatico}</p>
                            <button type="button" className="sp-btn sp-btn--outline ck-largo" disabled={ocupado} onClick={() => void conferirPagamento()}>
                              {ocupado ? <Loader2 className="ck-gira" size={18} aria-hidden="true" /> : <CheckCircle2 size={18} aria-hidden="true" />} {t.botaoConferir}
                            </button>
                          </>
                        ) : (
                          <>
                            <label className="ck-envio" htmlFor="ck-comp">
                              <Upload size={22} aria-hidden="true" />
                              <strong>{t.tituloComprovante}</strong>
                              <span>{arquivo ? arquivo.name : "Foto ou PDF, até 3 MB"}</span>
                              <input id="ck-comp" type="file" accept="image/jpeg,image/png,image/webp,application/pdf"
                                onChange={(e) => { const f = e.target.files?.[0] ?? null; setErro(f && f.size > 3 * 1024 * 1024 ? "O comprovante precisa ter até 3 MB." : ""); setArquivo(f && f.size <= 3 * 1024 * 1024 ? f : null); }} />
                            </label>
                            <button type="button" className="sp-btn sp-btn--primary ck-largo" disabled={ocupado || !arquivo} onClick={() => void avisarPagamento()}>
                              {ocupado ? <Loader2 className="ck-gira" size={18} aria-hidden="true" /> : <CheckCircle2 size={18} aria-hidden="true" />} {t.botaoPaguei}
                            </button>
                          </>
                        )}
                      </>
                    )}
                    {alerta}
                    <p className="ck-nota"><Lock size={14} aria-hidden="true" /> {t.notaPix}</p>
                  </div>
                  )
                )}
              </div>

              <aside className="ck-cartao ck-resumo" aria-label="Seu pedido">
                <div className="ck-resumo__topo">
                  <span className="ck-selo"><img src="/spy-icon.png" alt="" width={56} height={56} /></span>
                  <div><span>{lojinha ? "Assinar o SPY" : t.seuPedido}</span><h2>{lojinha ? "Inteligência Comercial" : (pedido ? pedidoPlano : avulso ? "Adicionais" : cotacao?.plan.name) || "SPY"}</h2></div>
                </div>
                {lojinha && !single && !pedido && <div className="ck-escolhas">{escolhas}</div>}
                {detalhe?.plan.features.length ? (() => {
                  const lista = <ul className="ck-itens">{detalhe.plan.features.map((f) => (<li key={f}><Check size={16} aria-hidden="true" /> {f}</li>))}</ul>;
                  return listaRecolhida
                    ? <details className="ck-incluido"><summary>{t.verIncluido} ({detalhe.plan.features.length})<ChevronDown size={16} aria-hidden="true" /></summary>{lista}</details>
                    : lista;
                })() : null}
                {!pedido && !single && !renovar && !avulso && (cupomNoPedido ? (
                  <div className="ck-aplicado" role="status">
                    <Tag size={18} aria-hidden="true" />
                    <span><strong>{cupomNoPedido.toUpperCase()}</strong>{t.cupomAplicado}</span>
                    <button type="button" onClick={() => { setCupom(""); void cotar(planoCode, "", ciclo, pedidoItens); }}>Remover</button>
                  </div>
                ) : pagina.mostrar.cupom && (
                  <form className="ck-cupom" onSubmit={(e) => { e.preventDefault(); void cotar(planoCode, cupom, ciclo, pedidoItens); }}>
                    <input id="ck-cupom" aria-label="Cupom" value={cupom} onChange={(e) => { setCupom(e.target.value); setErro(""); }} placeholder={t.campoCupom} />
                    <button type="submit" className="sp-btn sp-btn--outline">Aplicar</button>
                  </form>
                ))}
                <dl className="ck-contas">
                  {detalhe && (
                    <>
                      <div><dt>{cicloDoResumo === "yearly" ? "Plano (1 ano)" : "Mensalidade"}</dt><dd>{brl(detalhe.priceCents)}</dd></div>
                      {(detalhe.itens || []).map((i) => (<div key={i.sku}><dt>{i.qtd > 1 ? `${i.qtd}× ` : ""}{i.nome}</dt><dd>{brl(i.valorCents)}</dd></div>))}
                      {detalhe.setupCents > 0 && <div><dt>Implantação (uma vez)</dt><dd>{implantacaoGratis ? <><s>{brl(detalhe.setupCents)}</s> <b className="ck-gratis">Grátis</b></> : brl(detalhe.setupCents)}</dd></div>}
                      {detalhe.discountCents > 0 && !implantacaoGratis && <div className="ck-desconto"><dt>{detalhe.promo?.label || "Desconto"}</dt><dd>− {brl(detalhe.discountCents)}</dd></div>}
                    </>
                  )}
                  {avulso && extra && !pedido && (
                    <>
                      {extra.itens.length === 0 && <div><dt>Nada escolhido ainda</dt><dd>{brl(0)}</dd></div>}
                      {extra.itens.map((i) => (<div key={i.sku}><dt>{i.qtd > 1 ? `${i.qtd}× ` : ""}{i.nome}</dt><dd>{brl(i.valorCents)}</dd></div>))}
                      {extra.setupCents > 0 && <div><dt>Implantação (uma vez)</dt><dd>{brl(extra.setupCents)}</dd></div>}
                    </>
                  )}
                  {taxaMostrada > 0 && <div><dt>Taxa do cartão</dt><dd>{brl(taxaMostrada)}</dd></div>}
                  {(pedido || detalhe || (avulso && extra)) && <div className="ck-total"><dt>{t.totalHoje}</dt><dd>{brl(pedido ? pedido.totalCents : avulso ? extra!.totalCents : detalhe!.totalCents + taxaPrevista)}</dd></div>}
                </dl>
                {detalhe && detalhe.discountCents > 0 && <p className="ck-economia">Você economiza {brl(detalhe.discountCents)}{detalhe.promo?.label ? ` · ${detalhe.promo.label}` : ""}</p>}
                {acoes && !lojinha && <div className="ck-acoes">{acoes}{alerta}</div>}
                {detalhe && !single && <p className="ck-nota">Nas próximas cobranças: {brl(cicloDoResumo === "monthly" ? mensalNoCartao : mensalBase)}{porCiclo(cicloDoResumo)}{noCartao ? " no cartão. Sem fidelidade: cancele quando quiser." : "."}</p>}
                {avulso && extra && !pedido && extra.itens.length > 0 && (
                  <p className="ck-nota">{extra.proporcional ? "Hoje você paga só os dias que faltam do período atual; na renovação entra o valor cheio." : `Hoje você paga o primeiro ${extra.ciclo === "yearly" ? "ano" : "mês"}.`}</p>
                )}
                <p className="ck-nota"><ShieldCheck size={14} aria-hidden="true" /> {t.notaDados}</p>
              </aside>
            </div>
          )}

        </div>

      </main>

      <footer className="sv-rodape">
        <div className="sp-wrap">
          <nav aria-label="Rodapé">
            <Link to="/landing">Conhecer a plataforma</Link>
            <Link to="/contato">Falar com a gente</Link>
            <Link to="/termos">Termos de uso</Link>
            <Link to="/privacidade">Privacidade</Link>
            <Link to="/login">Já sou cliente</Link>
          </nav>
          <p>© {new Date().getFullYear()} SPY. Todos os direitos reservados.</p>
        </div>
      </footer>
      {pagina.mostrar.avisoDeVendas && <SocialProofPopup />}
    </div>
  );
}

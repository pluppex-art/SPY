import { useEffect, useMemo, useRef, useState } from "react";
import { formaPagamentoPadrao, faltaCobrarNoPagamento, valorGravadoDaProposta } from "../../../../lib/propostaRegras";
import { formatBRL, lerValor } from "../../../../lib/dinheiro";
import {
  X, Check, Building2, Target, ListChecks, Calendar, CreditCard,
  ClipboardCheck, Search, Plus, Trash2, Pencil, BarChart3,
  FileText, Banknote, QrCode, Landmark, Save, Link2, Send, Tag as TagIcon,
  Users as UsersIcon,
} from "lucide-react";
import { createPortal } from "react-dom";
import { Button } from "../../button";
import { useData } from "../../../../contexts/DataContext";
import { useLocalization } from "../../../../contexts/LocalizationContext";
import { cn, normalizeText } from "../../../../lib/utils";
import { toast } from "sonner";
import { avisar } from "../../../../lib/avisos";
import { confirmDialog } from "../../confirm-dialog";
import { friendlyError } from "../../../../lib/friendlyError";
import { useJanelaAcessivel } from "../../../../lib/useJanelaAcessivel";

// ─── Tipos locais ───────────────────────────────────────────────────────────

interface ComposicaoItem {
  key: string;
  productId: string | null;
  nome: string;
  tipo: "Software" | "Serviço" | "Módulo" | "Personalizado";
  isRecurring: boolean;
  // Guardados como texto BRUTO (não um número já clampado a cada tecla) —
  // pedido explícito do usuário: precisa dar pra apagar o campo inteiro e
  // digitar o valor novo, sem o campo "voltar" sozinho pra 0/1 no meio do
  // caminho. Convertidos com Number(...)||0 só na hora de somar/salvar
  // (ver itemLineTotal/buildPayload).
  quantidade: string;
  valorUnitario: string;
  /** Desconto em R$ nesta linha (subtraído do total do item) — além do
   * desconto geral da proposta, pedido explícito do usuário. */
  descontoItem: string;
}

/** Cliente/empresa escolhido na etapa Contexto — pode vir da Base de Clientes
 * (cadastro formal) ou de um lead do Pipeline que ainda não foi formalizado
 * como cliente. Os dois contam como "já cadastrado no sistema". */
interface SelectedEntity {
  source: "cliente" | "lead";
  id: string;
  name: string;
  documento?: string | null;
  email?: string | null;
  phone?: string | null;
}

const STEP_DEFS = [
  { n: 1, title: "Contexto", desc: "Cliente e oportunidade", icon: Building2 },
  { n: 2, title: "Composição", desc: "Itens e valores", icon: ListChecks },
  { n: 3, title: "Condições", desc: "Prazos e validade", icon: Calendar },
  { n: 4, title: "Pagamento", desc: "Cobrança e recorrência", icon: CreditCard },
  { n: 5, title: "Revisão", desc: "Conferir e enviar", icon: ClipboardCheck },
] as const;

const PAYMENT_METHOD_OPTIONS = [
  { id: "Boleto bancário", icon: FileText },
  { id: "PIX", icon: QrCode },
  { id: "Cartão de crédito", icon: CreditCard },
  { id: "Transferência bancária", icon: Landmark },
] as const;

const CONDICOES_ADICIONAIS_OPTIONS = [
  "Cláusula de confidencialidade (NDA)",
  "Exclusividade comercial",
  "Suporte prioritário",
  "Treinamento incluso",
  "Relatórios mensais",
  "Customizações sob demanda",
];

interface NovaPropostaWizardProps {
  isOpen: boolean;
  onClose: () => void;
  leadId?: string;
  leadName?: string;
  companyName?: string;
  seller?: string;
  availableProducts: any[];
  /** Produtos de Interesse já selecionados no lead — pré-carrega a Composição. */
  initialProductIds?: string[];
  /** Modo edição: a proposta já existente que este envio vai atualizar (em
   * vez de criar uma nova) — mesmo modal, pedido explícito do usuário pra
   * unificar "criar" e "editar" numa única experiência mais completa. */
  existingProposal?: {
    id: string; titulo?: string; valor?: number; status?: string;
    probabilidade?: number | null; previsao_fechamento?: string | null;
    objetivo?: string | null; origem?: string | null;
    condicoes?: Record<string, any> | null; pagamento?: Record<string, any> | null;
    equipe_interna?: { id: string; nome: string }[] | null; tags?: string[] | null;
    view_token?: string | null; view_count?: number | null;
    /** Só leitura (card "Contrato e cláusulas"): o wizard NUNCA grava este campo. */
    conteudo_texto?: string | null;
  } | null;
  existingItems?: any[];
  onDone?: (summary: string) => void;
  /** Modo edição: abre o editor de cláusulas/contrato (Modo Word) por cima desta tela. */
  onEditContract?: () => void;
}

/** Item recorrente é gravado com quantidade = ciclos × unidades (R$ 1.500 × 12 meses → quantidade 12).
 *  Ao reabrir a proposta, o campo "Qtd." do assistente é só de unidades — desfaz o multiplicador
 *  (senão R$ 1.500/mês virava "R$ 18.000/mês" e o total em 12 meses, R$ 216.000). */
function unidadesSalvas(it: any): number {
  const q = Number(it.quantidade) || 1;
  if (it.billing_type === "one_time") return q;
  const meses = Number(it.contract_months) || 0;
  if (meses > 1) return Math.max(1, Math.round(q / meses));
  return q >= 12 && q % 12 === 0 ? q / 12 : q; // sem prazo: lote de 12 ciclos (OPEN_ENDED_BATCH_CYCLES)
}

export function NovaPropostaWizard({
  isOpen, onClose, leadId, leadName, companyName, seller, availableProducts,
  initialProductIds, existingProposal, existingItems, onDone, onEditContract,
}: NovaPropostaWizardProps) {
  const { clienteBase, colaboradores, leads, contracts, createProposalWithItems, updateProposal, replaceProposalItems, deleteProposal, updateLead } = useData();
  const { formatCurrency } = useLocalization();

  const [step, setStep] = useState(1);
  // Modo edição = tela única de revisão (sem stepper): o `step` 1-4 vira só o
  // "painel da seção" aberto pelo lápis do card; 5 = revisão.
  const isEdit = !!existingProposal;

  // ── Etapa 1: Contexto ──────────────────────────────────────────────────────
  const [clienteSearch, setClienteSearch] = useState("");
  // Pedido explícito do usuário: a busca de cliente PRECISA puxar quem já
  // está cadastrado no sistema — incluindo quem só existe como lead no
  // Pipeline, nunca formalizado como "cliente" — não só a Base de Clientes.
  // Cadastro formal continua OPCIONAL: sem nenhum resultado, segue com o
  // texto digitado mesmo assim.
  const [selectedEntity, setSelectedEntity] = useState<SelectedEntity | null>(null);
  const [tituloProposta, setTituloProposta] = useState("");
  const [valorEstimado, setValorEstimado] = useState("0");
  const [probabilidade, setProbabilidade] = useState(50);
  const [origem, setOrigem] = useState("Indicação");
  const [previsaoFechamento, setPrevisaoFechamento] = useState(() => new Date(Date.now() + 25 * 86400000).toISOString().slice(0, 10));
  const [objetivo, setObjetivo] = useState("");
  const [tags, setTags] = useState<string[]>([]);
  const [tagInput, setTagInput] = useState("");
  const [equipeInterna, setEquipeInterna] = useState<{ id: string; nome: string }[]>([]);

  // ── Etapa 2: Solução ────────────────────────────────────────────────────────

  // ── Etapa 3: Composição ─────────────────────────────────────────────────────
  const [items, setItems] = useState<ComposicaoItem[]>([]);
  const [descontoTipo, setDescontoTipo] = useState<"valor" | "percentual">("valor");
  const [descontoValor, setDescontoValor] = useState("0");
  const [observacoes, setObservacoes] = useState("");

  // ── Etapa 4: Condições ──────────────────────────────────────────────────────
  const [validadeDias, setValidadeDias] = useState(30);
  const [prazoImplantacao, setPrazoImplantacao] = useState("Até 30 dias após assinatura");
  const [prazoContratoMeses, setPrazoContratoMeses] = useState(12);
  const [renovacaoAutomatica, setRenovacaoAutomatica] = useState(true);
  const [reajusteIndice, setReajusteIndice] = useState("IPCA");
  const [reajustePeriodicidade, setReajustePeriodicidade] = useState("Anual");
  const [condicoesAdicionais, setCondicoesAdicionais] = useState<string[]>(["Treinamento incluso", "Relatórios mensais", "Suporte prioritário"]);

  // ── Etapa 5: Pagamento ──────────────────────────────────────────────────────
  const [formaPagamento, setFormaPagamento] = useState<"unico" | "entrada_recorrencia" | "recorrencia">("entrada_recorrencia");
  // Se o vendedor já escolheu a forma de pagamento, o padrão automático (abaixo) não mexe mais.
  const [formaEscolhida, setFormaEscolhida] = useState(false);
  const [metodosPagamento, setMetodosPagamento] = useState<string[]>(["Boleto bancário", "PIX", "Transferência bancária"]);
  const [entradaAuto, setEntradaAuto] = useState(true);
  const [entradaPercentInput, setEntradaPercentInput] = useState("26.8");
  const [entradaValorInput, setEntradaValorInput] = useState("0");
  const [dataVencimentoEntrada, setDataVencimentoEntrada] = useState(() => new Date().toISOString().slice(0, 10));
  const [diaFixoVencimento, setDiaFixoVencimento] = useState(true);
  const [diaDoMes, setDiaDoMes] = useState(String(new Date().getDate()));
  const [primeiroVencimentoParcela, setPrimeiroVencimentoParcela] = useState(() => {
    const d = new Date(); d.setMonth(d.getMonth() + 1); return d.toISOString().slice(0, 10);
  });
  const [observacoesPagamento, setObservacoesPagamento] = useState("");

  const [saving, setSaving] = useState(false);

  // ── Reset ao abrir ──────────────────────────────────────────────────────────
  useEffect(() => {
    if (!isOpen) return;
    // Pedido explícito do usuário: editando uma proposta já existente, abre
    // direto na Revisão (tudo já preenchido) — só volta pra uma etapa
    // específica se precisar mudar algo, usando o "Editar" de cada seção.
    setStep(existingProposal ? 5 : 1);
    const lead = leadId ? (leads || []).find((l: any) => l.id === leadId) : null;
    // Prioriza o cadastro formal (clienteBase) quando existe um pra esse
    // nome; sem isso, o próprio lead do Pipeline já conta como "cadastrado"
    // — nunca força abrir a etapa sem puxar o que já existe.
    const matchedCliente = (clienteBase as any[]).find((c: any) =>
      companyName && normalizeText(c.name) === normalizeText(companyName));
    if (matchedCliente) {
      setSelectedEntity({ source: "cliente", id: matchedCliente.id, name: matchedCliente.name, documento: matchedCliente.documento, email: matchedCliente.email, phone: matchedCliente.phone });
    } else if (lead) {
      setSelectedEntity({ source: "lead", id: lead.id, name: lead.company || lead.name, documento: lead.cnpj, email: lead.email, phone: lead.phone });
    } else {
      setSelectedEntity(null);
    }
    setClienteSearch("");
    setTituloProposta(companyName ? `Implementação SPY — ${companyName}` : "");
    setValorEstimado(String(lead?.value ? parseCurrencyValue(lead.value) : 0));
    // A lista só tem 10/25/50/70/90: usa a chance de fechar (nota da tela) e fica na opção mais próxima, para o combo e o resumo mostrarem o mesmo número.
    const base = Number((lead as any)?.notaNaTela ?? lead?.scoreIA ?? 50);
    setProbabilidade([10, 25, 50, 70, 90].reduce((m, o) => (Math.abs(o - base) < Math.abs(m - base) ? o : m), 50));
    setOrigem(lead?.source || "Indicação");
    setObjetivo("");
    setTags([]);
    setEquipeInterna(seller ? [{ id: "seller", nome: seller }] : []);

    // Modo edição: os itens vêm da proposta já existente (proposal_items),
    // não dos Produtos de Interesse — cada linha salva já tem productId
    // (inclusive a linha de implantação antiga, que aponta pro mesmo
    // produto da linha principal, ver AddProdutoLeadModal legado).
    const seedItems: ComposicaoItem[] = existingProposal && existingItems
      ? existingItems.map((it: any) => {
          const p = availableProducts.find((pr: any) => pr.id === it.product_id);
          return {
            key: crypto.randomUUID(),
            productId: it.product_id || null,
            nome: it.product_name || p?.name || "",
            tipo: (p?.category === "Software" || p?.is_recurring) ? "Software" : "Serviço",
            isRecurring: it.billing_type !== "one_time",
            quantidade: String(unidadesSalvas(it)),
            valorUnitario: String(Number(it.preco_unitario) || 0),
            descontoItem: "0",
          };
        })
      : (initialProductIds || [])
          .map((pid) => availableProducts.find((p: any) => p.id === pid))
          .filter(Boolean)
          .map((p: any) => ({
            key: crypto.randomUUID(),
            productId: p.id,
            nome: p.name,
            tipo: (p.category === "Software" || p.is_recurring) ? "Software" : "Serviço",
            isRecurring: !!(p.is_recurring || p.recurring_period || p.category === "Software"),
            quantidade: "1",
            valorUnitario: String(Number(p.price) || 0),
            descontoItem: "0",
          }));
    setItems(seedItems);
    setDescontoTipo("valor");
    setDescontoValor("0");
    setObservacoes("");

    setValidadeDias(30);
    setPrazoImplantacao("Até 30 dias após assinatura");
    setPrazoContratoMeses(12);
    setRenovacaoAutomatica(true);
    setReajusteIndice("IPCA");
    setReajustePeriodicidade("Anual");
    setCondicoesAdicionais(["Treinamento incluso", "Relatórios mensais", "Suporte prioritário"]);

    setFormaPagamento("entrada_recorrencia");
    setFormaEscolhida(false);
    setMetodosPagamento(["Boleto bancário", "PIX", "Transferência bancária"]);
    setEntradaAuto(true);
    setEntradaPercentInput("26.8");
    setDataVencimentoEntrada(new Date().toISOString().slice(0, 10));
    setDiaFixoVencimento(true);
    setDiaDoMes(String(new Date().getDate()));
    const d = new Date(); d.setMonth(d.getMonth() + 1);
    setPrimeiroVencimentoParcela(d.toISOString().slice(0, 10));
    setObservacoesPagamento("");

    // Sobrescreve com o que já estava salvo na proposta (modo edição) — por
    // cima dos padrões acima, só os campos que de fato existem no registro.
    if (existingProposal) {
      const mesesItens = Math.max(0, ...((existingItems as any[]) || []).filter((it: any) => it.billing_type !== "one_time").map((it: any) => Number(it.contract_months) || 0));
      if (mesesItens > 0) setPrazoContratoMeses(mesesItens);
      if (existingProposal.titulo) setTituloProposta(existingProposal.titulo);
      if (typeof existingProposal.probabilidade === "number") setProbabilidade([10, 25, 50, 70, 90].reduce((m, o) => (Math.abs(o - existingProposal.probabilidade!) < Math.abs(m - existingProposal.probabilidade!) ? o : m), 50));
      if (existingProposal.previsao_fechamento) setPrevisaoFechamento(existingProposal.previsao_fechamento);
      if (existingProposal.objetivo) setObjetivo(existingProposal.objetivo);
      if (existingProposal.origem) setOrigem(existingProposal.origem);
      if (existingProposal.equipe_interna?.length) setEquipeInterna(existingProposal.equipe_interna);
      if (existingProposal.tags?.length) setTags(existingProposal.tags);
      const c = existingProposal.condicoes;
      if (c) {
        if (c.prazoImplantacao) setPrazoImplantacao(c.prazoImplantacao);
        if (c.prazoContratoMeses) setPrazoContratoMeses(c.prazoContratoMeses);
        if (typeof c.renovacaoAutomatica === "boolean") setRenovacaoAutomatica(c.renovacaoAutomatica);
        if (c.reajusteIndice) setReajusteIndice(c.reajusteIndice);
        if (c.reajustePeriodicidade) setReajustePeriodicidade(c.reajustePeriodicidade);
        if (Array.isArray(c.adicionais)) setCondicoesAdicionais(c.adicionais);
      }
      const pg = existingProposal.pagamento;
      if (pg) {
        if (pg.formaPagamento) { setFormaPagamento(pg.formaPagamento); setFormaEscolhida(true); }
        if (Array.isArray(pg.metodos)) setMetodosPagamento(pg.metodos);
        if (typeof pg.valorEntrada === "number") { setEntradaAuto(false); setEntradaValorInput(String(pg.valorEntrada)); }
        if (pg.dataVencimentoEntrada) setDataVencimentoEntrada(pg.dataVencimentoEntrada);
        if (typeof pg.parcelasRecorrentes === "number") setPrazoContratoMeses(pg.parcelasRecorrentes);
        if (typeof pg.diaFixoVencimento === "boolean") setDiaFixoVencimento(pg.diaFixoVencimento);
        if (pg.diaDoMes) setDiaDoMes(String(pg.diaDoMes));
        if (pg.primeiroVencimentoParcela) setPrimeiroVencimentoParcela(pg.primeiroVencimentoParcela);
        if (pg.descontoTipo) setDescontoTipo(pg.descontoTipo);
        if (typeof pg.descontoValor === "number") setDescontoValor(String(pg.descontoValor));
        if (pg.observacoes) setObservacoesPagamento(pg.observacoes);
      }
    }
    setSaving(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen]);

  // ── Dados derivados ──────────────────────────────────────────────────────────

  // Busca unificada: Base de Clientes (cadastro formal) + leads do Pipeline
  // que ainda não viraram cliente — os dois contam como "já cadastrado no
  // sistema", pedido explícito do usuário. Cliente formal vem primeiro
  // quando o mesmo nome existe nos dois (é o registro mais completo).
  const clienteResults = useMemo(() => {
    const q = normalizeText(clienteSearch);
    if (!q) return [] as SelectedEntity[];
    const fromClientes: SelectedEntity[] = (clienteBase as any[])
      .filter((c: any) => normalizeText(c.name).includes(q))
      .slice(0, 6)
      .map((c: any) => ({ source: "cliente", id: c.id, name: c.name, documento: c.documento, email: c.email, phone: c.phone }));
    const clienteNames = new Set(fromClientes.map((c) => normalizeText(c.name)));
    const fromLeads: SelectedEntity[] = (leads as any[])
      .filter((l: any) => {
        const nome = l.company || l.name;
        return nome && !clienteNames.has(normalizeText(nome)) && (normalizeText(l.company || "").includes(q) || normalizeText(l.name || "").includes(q) || normalizeText(l.cnpj || "").includes(q));
      })
      .slice(0, 6)
      .map((l: any) => ({ source: "lead", id: l.id, name: l.company || l.name, documento: l.cnpj, email: l.email, phone: l.phone }));
    return [...fromClientes, ...fromLeads].slice(0, 8);
  }, [clienteBase, leads, clienteSearch]);

  // Desconto por item (pedido explícito do usuário, além do desconto geral
  // da proposta abaixo) já sai subtraído aqui — nunca deixa a linha negativa.
  const itemQty = (i: ComposicaoItem) => Math.max(0, Number(i.quantidade) || 0);
  const itemLineTotal = (i: ComposicaoItem) => Math.max(0, itemQty(i) * (Number(i.valorUnitario) || 0) - (Number(i.descontoItem) || 0));
  const recurringTotal = items.filter((i) => i.isRecurring).reduce((s, i) => s + itemLineTotal(i), 0);
  const oneTimeTotal = items.filter((i) => !i.isRecurring).reduce((s, i) => s + itemLineTotal(i), 0);
  const subtotal = recurringTotal + oneTimeTotal;
  const descontoCalc = descontoTipo === "percentual"
    ? subtotal * (Math.max(0, Number(descontoValor) || 0) / 100)
    : Math.max(0, Number(descontoValor) || 0);
  const totalProposta = Math.max(0, subtotal - descontoCalc);

  const entradaValor = formaPagamento === "entrada_recorrencia"
    ? (entradaAuto ? totalProposta * (Math.max(0, Number(entradaPercentInput) || 0) / 100) : Math.max(0, Number(entradaValorInput) || 0))
    : 0;
  const entradaPercentReal = totalProposta > 0 ? (entradaValor / totalProposta) * 100 : 0;
  const parcelaValor = recurringTotal;
  const numeroParcelas = prazoContratoMeses;
  const primeiroCiclo = formaPagamento === "unico" ? totalProposta : entradaValor + parcelaValor;
  const totalEmNMeses = formaPagamento === "unico"
    ? totalProposta
    : formaPagamento === "recorrencia"
      ? parcelaValor * numeroParcelas
      : entradaValor + parcelaValor * numeroParcelas;
  // Valor TOTAL do negócio (o que vira proposals.valor / leads.value no resto do
  // sistema): recorrente × meses do contrato + itens pontuais − desconto geral.
  // `totalProposta` acima é só UM ciclo (mensalidade + pontuais) e, gravado como
  // valor, o card do pipeline o tratava como total e dividia pelos meses
  // (R$ 2.000/mês por 6 meses aparecia como R$ 333,33/mês).
  const mesesContrato = Math.max(1, Number(prazoContratoMeses) || 1);
  // Valor da proposta: recorrente guarda a MENSALIDADE (R$ 1.500 = R$ 1.500 todo
  // mês), nunca o total do contrato; sem item recorrente, é o total da venda.
  const valorProposta = valorGravadoDaProposta(recurringTotal, totalProposta, subtotal);

  // Padrão da forma de pagamento: sem item recorrente, "Entrada + recorrência" cobraria só a entrada
  // (a parcela mensal é a soma dos itens recorrentes), então o padrão é "Pagamento único".
  // Só vale enquanto o vendedor não escolheu a forma e a proposta é nova.
  useEffect(() => {
    if (formaEscolhida || existingProposal || items.length === 0) return;
    setFormaPagamento(formaPagamentoPadrao(recurringTotal));
  }, [recurringTotal, items.length, formaEscolhida, existingProposal]);
  const escolherFormaPagamento = (f: "unico" | "entrada_recorrencia" | "recorrencia") => { setFormaEscolhida(true); setFormaPagamento(f); };
  // O que o plano de pagamento escolhido deixa de cobrar do total da proposta (0 quando fecha certo).
  const faltaCobrar = faltaCobrarNoPagamento(formaPagamento, recurringTotal, totalProposta, totalEmNMeses);

  // ── Helpers ──────────────────────────────────────────────────────────────

  const canAdvance = (fromStep: number): boolean => {
    if (fromStep === 1) return !!(selectedEntity || clienteSearch) && tituloProposta.trim().length > 0;
    if (fromStep === 2) return items.length > 0 && items.every((i) => !!i.productId);
    return true;
  };

  const goNext = () => {
    if (!canAdvance(step)) {
      toast.error(step === 2 ? "Selecione um produto do catálogo pra cada item antes de continuar." : "Preencha os campos obrigatórios desta etapa antes de continuar.");
      return;
    }
    setStep((s) => Math.min(5, s + 1));
  };

  const addItem = () => {
    setItems((prev) => [...prev, {
      key: crypto.randomUUID(), productId: null, nome: "", tipo: "Personalizado",
      isRecurring: false, quantidade: "1", valorUnitario: "0", descontoItem: "0",
    }]);
  };
  const updateItem = (key: string, patch: Partial<ComposicaoItem>) => {
    setItems((prev) => prev.map((i) => i.key === key ? { ...i, ...patch } : i));
  };
  const removeItem = (key: string) => setItems((prev) => prev.filter((i) => i.key !== key));
  // Pedido explícito do usuário: o item da Composição sempre vem do
  // catálogo — nunca um nome digitado à mão. Selecionar o produto já
  // preenche tipo/recorrência/valor com o que está cadastrado (ajustável
  // depois, ex.: preço negociado diferente do catálogo).
  const selectItemProduct = (key: string, productId: string) => {
    const p = availableProducts.find((pr: any) => pr.id === productId);
    if (!p) return;
    updateItem(key, {
      productId: p.id,
      nome: p.name,
      tipo: (p.is_recurring || p.category === "Software") ? "Software" : "Serviço",
      isRecurring: !!(p.is_recurring || p.recurring_period || p.category === "Software"),
      valorUnitario: String(Number(p.price) || 0),
    });
  };

  const toggleCondicao = (opt: string) => {
    setCondicoesAdicionais((prev) => prev.includes(opt) ? prev.filter((o) => o !== opt) : [...prev, opt]);
  };
  const toggleMetodo = (id: string) => {
    setMetodosPagamento((prev) => prev.includes(id) ? prev.filter((m) => m !== id) : [...prev, id]);
  };

  const buildPayload = (status: "Rascunho" | "Enviada") => {
    const clientName = selectedEntity?.name || clienteSearch.trim() || companyName || "Cliente";
    return {
      titulo: tituloProposta.trim() || `Proposta Comercial — ${clientName}`,
      cliente: clientName,
      valor: valorProposta,
      validade: new Date(Date.now() + validadeDias * 86400000).toISOString().slice(0, 10),
      status,
      vendedor: seller || "Consultor SPY",
      leadId: leadId || null,
      tipo: "itens" as const,
      conteudoTexto: null,
      // `precoUnitario` já sai com o desconto do item embutido (dividido pela
      // quantidade) — proposal_items não tem coluna própria de desconto, e
      // syncAcceptedProposal (gera o contrato quando a proposta é aceita)
      // recalcula tudo a partir de preco_unitario × quantidade, nunca de
      // `proposals.valor`. Sem embutir aqui, o desconto do item se perderia
      // na hora de aceitar a proposta.
      itens: items.map((i) => {
        const qty = itemQty(i) || 1;
        return {
          productId: i.productId,
          descricao: i.nome,
          // Mesma convenção do AddProdutoLeadModal/saleCalculator: item recorrente
          // grava quantidade = ciclos × unidades (preco_unitario × quantidade =
          // total do contrato). Leitores (card do pipeline, aceite de proposta,
          // financeiro) dividem por contract_months pra achar a mensalidade.
          quantidade: i.isRecurring ? qty * mesesContrato : qty,
          precoUnitario: itemLineTotal(i) / qty,
          billingType: i.isRecurring ? ("recurring" as const) : ("one_time" as const),
          contractMonths: i.isRecurring ? prazoContratoMeses : null,
          frequency: i.isRecurring ? "mensal" : null,
        };
      }),
      probabilidade,
      previsaoFechamento,
      objetivo: objetivo || null,
      origem,
      condicoes: {
        prazoImplantacao, prazoContratoMeses, renovacaoAutomatica,
        reajusteIndice, reajustePeriodicidade, adicionais: condicoesAdicionais,
        // Dados que o cliente informou ao aceitar: editar a proposta não pode apagá-los.
        ...((existingProposal as any)?.condicoes?.aceite ? { aceite: (existingProposal as any).condicoes.aceite } : {}),
      },
      pagamento: {
        formaPagamento, metodos: metodosPagamento, valorEntrada: entradaValor,
        dataVencimentoEntrada, parcelasRecorrentes: numeroParcelas, valorParcela: parcelaValor,
        diaFixoVencimento, diaDoMes, primeiroVencimentoParcela,
        descontoTipo, descontoValor: Number(descontoValor) || 0, observacoes: observacoesPagamento || null,
      },
      equipeInterna,
      tags,
    };
  };

  const handleSave = async (status: "Rascunho" | "Enviada") => {
    if (items.length === 0) {
      toast.error("Adicione ao menos um item na Composição antes de salvar.");
      return;
    }
    setSaving(true);
    try {
      const payload = buildPayload(status);
      if (existingProposal) {
        // Edição: atualiza os campos da proposta já existente e troca TODOS
        // os itens antigos pelos novos de uma vez (delta 0 — updateProposal
        // já grava o valor final direto, replaceProposalItems não precisa
        // recalcular por cima).
        await updateProposal(existingProposal.id, {
          titulo: payload.titulo,
          cliente: payload.cliente,
          valor: payload.valor,
          validade: payload.validade,
          status: existingProposal.status === "Aceita" ? existingProposal.status : status,
          vendedor: payload.vendedor,
          probabilidade: payload.probabilidade,
          previsao_fechamento: payload.previsaoFechamento,
          objetivo: payload.objetivo,
          origem: payload.origem,
          condicoes: payload.condicoes,
          pagamento: payload.pagamento,
          equipe_interna: payload.equipeInterna,
          tags: payload.tags,
        });
        await replaceProposalItems(existingProposal.id, (existingItems || []).map((it: any) => it.id), payload.itens, null);
      } else {
        await createProposalWithItems(payload);
      }
      if (leadId) {
        const currentLead = (leads || []).find((l: any) => l.id === leadId);
        const newProductIds = items.map((i) => i.productId).filter((id): id is string => !!id);
        const merged = [...new Set([...(currentLead?.productIds || []), ...newProductIds])];
        await updateLead(leadId, { productIds: merged });
      }
      const textoProposta = existingProposal ? "Proposta atualizada!" : (status === "Rascunho" ? "Proposta salva como rascunho!" : "Proposta marcada como enviada. Para o cliente receber, use \"Compartilhar link\".");
      if (!existingProposal && status !== "Rascunho") avisar("proposta", textoProposta); else toast.success(textoProposta);
      onDone?.(`📄 ${payload.titulo} — ${formatCurrency(totalProposta)} (${existingProposal ? "editada" : status === "Rascunho" ? "rascunho" : "enviada"}).`);
      onClose();
    } catch (err: any) {
      toast.error("Erro ao salvar proposta: " + friendlyError(err));
    } finally {
      setSaving(false);
    }
  };

  // Pedido explícito do usuário: lixeira pra excluir a proposta direto do
  // wizard de edição, sempre com confirmação — mesmo aviso já usado em
  // PropostasTable.tsx sobre contrato/financeiro vinculado, pra não deixar
  // o usuário excluir às cegas uma proposta que já gerou receita de verdade.
  const handleDeleteProposal = async () => {
    if (!existingProposal) return;
    const contratoVinculado = (contracts as any[])?.find((c: any) => c.proposalId === existingProposal.id);
    const ok = await confirmDialog({
      title: "Excluir proposta",
      description: contratoVinculado
        ? `Essa proposta já gerou o contrato de "${contratoVinculado.client}". Excluir a proposta também vai excluir esse contrato e os lançamentos financeiros ligados a ele. Essa ação não pode ser desfeita.`
        : `Excluir a proposta "${existingProposal.titulo || tituloProposta}"? Essa ação não pode ser desfeita.`,
      confirmText: "Excluir",
    });
    if (!ok) return;
    setSaving(true);
    try {
      const deleted = await deleteProposal(existingProposal.id);
      if (deleted) {
        toast.success("Proposta excluída.");
        onClose();
      }
    } catch (err: any) {
      toast.error("Erro ao excluir proposta: " + friendlyError(err));
    } finally {
      setSaving(false);
    }
  };

  const dialogRef = useRef<HTMLDivElement>(null);
  const idJanela = useJanelaAcessivel(isOpen, onClose, dialogRef);

  if (!isOpen) return null;

  return createPortal(
    <div className="fixed inset-0 z-[100] flex items-center justify-center p-3 sm:p-6">
      <div className="absolute inset-0 bg-black/50 backdrop-blur-sm" onClick={onClose} />
      <div ref={dialogRef} tabIndex={-1} role="dialog" aria-modal="true" aria-labelledby={`${idJanela}-titulo`} className="relative w-full h-full sm:w-[95vw] sm:h-[92dvh] max-w-[1400px] bg-[var(--color-surface)] border border-[var(--color-border-default)] rounded-2xl shadow-2xl overflow-hidden flex flex-col">
        {/* Header */}
        <div className="shrink-0 px-6 pt-5 pb-4 border-b border-[var(--color-border-subtle)]">
          <div className="flex items-start justify-between gap-4">
            <div>
              <p className="text-[11px] font-bold text-[var(--color-text-faint)] mb-1">
                Propostas <span className="mx-1">›</span> {existingProposal ? "Editar proposta" : "Nova proposta"}
              </p>
              <h2 id={`${idJanela}-titulo`} className="text-xl font-black text-[var(--color-text-primary)]">
                {isEdit && step < 5 ? `Editar: ${SECTION_LABEL[step]}` : step === 5 ? (existingProposal ? "Revisar e salvar proposta" : "Revisar e enviar proposta") : "Nova Proposta Comercial"}
              </h2>
              <p className="text-xs text-[var(--color-text-muted)] mt-0.5">
                {isEdit && step < 5
                  ? "Ajuste os campos e volte à revisão — o resumo financeiro atualiza na hora."
                  : step === 5
                  ? (existingProposal ? "Confira as alterações antes de salvar." : "Confira todas as informações antes de enviar para o cliente.")
                  : (existingProposal ? "Ajuste as informações desta proposta." : "Crie uma proposta comercial completa para o seu cliente.")}
              </p>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              {isEdit ? (step < 5 && (
                <Button variant="outline" className="h-9 px-3 text-xs" onClick={() => setStep(5)}>
                  ← Voltar à revisão
                </Button>
              )) : step > 1 && (
                <Button variant="outline" className="h-9 px-3 text-xs" onClick={() => setStep((s) => Math.max(1, s - 1))}>
                  ← Voltar
                </Button>
              )}
              <Button variant="outline" className="h-9 px-3 text-xs gap-1.5" onClick={() => handleSave(existingProposal ? "Enviada" : "Rascunho")} disabled={saving}>
                <Save className="w-3.5 h-3.5" /> {existingProposal ? "Salvar alterações" : "Salvar como rascunho"}
              </Button>
              {existingProposal && (
                <button
                  onClick={handleDeleteProposal}
                  disabled={saving}
                  title="Excluir proposta"
                  className="p-2 rounded-xl bg-[var(--color-surface-sunken)] border border-[var(--color-border-subtle)] hover:bg-danger/10 hover:border-danger/30 text-[var(--color-text-faint)] hover:text-danger transition-colors"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              )}
              <button onClick={onClose} aria-label="Fechar" className="p-2 rounded-xl bg-[var(--color-surface-sunken)] border border-[var(--color-border-subtle)] hover:bg-[var(--color-border-default)] text-[var(--color-text-muted)] hover:text-[var(--color-text-primary)] transition-colors">
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>

          {/* Stepper horizontal (só no fluxo de criação) */}
          {!isEdit && <div className="flex items-center mt-5">
            {STEP_DEFS.map((s, idx) => {
              const isDone = step > s.n;
              const isActive = step === s.n;
              return (
                <div key={s.n} className="flex items-center flex-1 last:flex-none">
                  <button
                    type="button"
                    onClick={() => (isDone || isActive) && setStep(s.n)}
                    disabled={!isDone && !isActive}
                    className="flex flex-col items-center gap-1.5 shrink-0 disabled:cursor-default"
                  >
                    <span className={cn(
                      "w-8 h-8 rounded-full flex items-center justify-center text-xs font-black transition-all",
                      isDone ? "bg-success text-white" : isActive ? "bg-[var(--color-primary-blue)] text-white" : "bg-[var(--color-surface-sunken)] border border-[var(--color-border-default)] text-[var(--color-text-faint)]",
                    )}>
                      {isDone ? <Check className="w-4 h-4" /> : s.n}
                    </span>
                    <span className="text-center">
                      <span className={cn("block text-[10px] font-black uppercase tracking-wide", isActive ? "text-[var(--color-primary-blue)]" : isDone ? "text-[var(--color-text-primary)]" : "text-[var(--color-text-faint)]")}>
                        {s.title}
                      </span>
                      <span className="hidden sm:block text-[9px] text-[var(--color-text-faint)]">{s.desc}</span>
                    </span>
                  </button>
                  {idx < STEP_DEFS.length - 1 && (
                    <div className={cn("h-0.5 flex-1 mx-2 rounded-full", step > s.n ? "bg-success" : "bg-[var(--color-border-subtle)]")} />
                  )}
                </div>
              );
            })}
          </div>}
        </div>

        {/* Body */}
        <div className="flex-1 min-h-0 overflow-y-auto scrollbar-none">
          {step === 1 && (
            <StepContexto
              clienteSearch={clienteSearch} setClienteSearch={setClienteSearch}
              clienteResults={clienteResults} selectedEntity={selectedEntity}
              setSelectedEntity={setSelectedEntity}
              tituloProposta={tituloProposta} setTituloProposta={setTituloProposta}
              valorEstimado={valorEstimado} setValorEstimado={setValorEstimado}
              probabilidade={probabilidade} setProbabilidade={setProbabilidade}
              origem={origem} setOrigem={setOrigem}
              previsaoFechamento={previsaoFechamento} setPrevisaoFechamento={setPrevisaoFechamento}
              objetivo={objetivo} setObjetivo={setObjetivo}
              tags={tags} setTags={setTags} tagInput={tagInput} setTagInput={setTagInput}
              colaboradores={colaboradores as any[]} equipeInterna={equipeInterna} setEquipeInterna={setEquipeInterna}
            />
          )}
          {step === 2 && (
            <StepComposicao
              items={items} addItem={addItem} updateItem={updateItem} removeItem={removeItem}
              selectItemProduct={selectItemProduct} itemLineTotal={itemLineTotal}
              availableProducts={availableProducts}
              descontoTipo={descontoTipo} setDescontoTipo={setDescontoTipo}
              descontoValor={descontoValor} setDescontoValor={setDescontoValor}
              observacoes={observacoes} setObservacoes={setObservacoes}
              recurringTotal={recurringTotal} oneTimeTotal={oneTimeTotal} descontoCalc={descontoCalc} totalProposta={totalProposta}
              mesesContrato={mesesContrato} formatCurrency={formatCurrency}
            />
          )}
          {step === 3 && (
            <StepCondicoes
              validadeDias={validadeDias} setValidadeDias={setValidadeDias}
              prazoImplantacao={prazoImplantacao} setPrazoImplantacao={setPrazoImplantacao}
              prazoContratoMeses={prazoContratoMeses} setPrazoContratoMeses={setPrazoContratoMeses}
              renovacaoAutomatica={renovacaoAutomatica} setRenovacaoAutomatica={setRenovacaoAutomatica}
              reajusteIndice={reajusteIndice} setReajusteIndice={setReajusteIndice}
              reajustePeriodicidade={reajustePeriodicidade} setReajustePeriodicidade={setReajustePeriodicidade}
              condicoesAdicionais={condicoesAdicionais} toggleCondicao={toggleCondicao}
            />
          )}
          {step === 4 && (
            <StepPagamento
              formaPagamento={formaPagamento} setFormaPagamento={escolherFormaPagamento} faltaCobrar={faltaCobrar}
              metodosPagamento={metodosPagamento} toggleMetodo={toggleMetodo}
              entradaAuto={entradaAuto} setEntradaAuto={setEntradaAuto}
              entradaPercentInput={entradaPercentInput} setEntradaPercentInput={setEntradaPercentInput}
              entradaValorInput={entradaValorInput} setEntradaValorInput={setEntradaValorInput}
              entradaValor={entradaValor} entradaPercentReal={entradaPercentReal}
              dataVencimentoEntrada={dataVencimentoEntrada} setDataVencimentoEntrada={setDataVencimentoEntrada}
              numeroParcelas={numeroParcelas} setPrazoContratoMeses={setPrazoContratoMeses}
              parcelaValor={parcelaValor}
              primeiroVencimentoParcela={primeiroVencimentoParcela} setPrimeiroVencimentoParcela={setPrimeiroVencimentoParcela}
              diaFixoVencimento={diaFixoVencimento} setDiaFixoVencimento={setDiaFixoVencimento}
              diaDoMes={diaDoMes} setDiaDoMes={setDiaDoMes}
              descontoTipo={descontoTipo} setDescontoTipo={setDescontoTipo}
              descontoValor={descontoValor} setDescontoValor={setDescontoValor}
              observacoesPagamento={observacoesPagamento} setObservacoesPagamento={setObservacoesPagamento}
              totalProposta={totalProposta} descontoCalc={descontoCalc}
              primeiroCiclo={primeiroCiclo} totalEmNMeses={totalEmNMeses}
              formatCurrency={formatCurrency}
            />
          )}
          {step === 5 && (
            <StepRevisao
              cliente={selectedEntity} clienteSearch={clienteSearch} companyName={companyName}
              tituloProposta={tituloProposta} previsaoFechamento={previsaoFechamento} probabilidade={probabilidade} valorEstimado={valorEstimado}
              items={items} recurringTotal={recurringTotal} oneTimeTotal={oneTimeTotal} descontoCalc={descontoCalc} totalProposta={totalProposta}
              validadeDias={validadeDias} prazoImplantacao={prazoImplantacao} prazoContratoMeses={prazoContratoMeses}
              renovacaoAutomatica={renovacaoAutomatica} reajusteIndice={reajusteIndice} reajustePeriodicidade={reajustePeriodicidade}
              formaPagamento={formaPagamento} metodosPagamento={metodosPagamento} entradaValor={entradaValor}
              numeroParcelas={numeroParcelas} parcelaValor={parcelaValor} primeiroVencimentoParcela={primeiroVencimentoParcela}
              dataVencimentoEntrada={dataVencimentoEntrada} diaDoMes={diaDoMes}
              primeiroCiclo={primeiroCiclo} totalEmNMeses={totalEmNMeses}
              setStep={setStep}
              isEdit={isEdit}
              conteudoTexto={existingProposal?.conteudo_texto}
              onEditContract={onEditContract}
              formatCurrency={formatCurrency}
            />
          )}
        </div>

        {/* Footer */}
        <div className="shrink-0 px-6 py-4 border-t border-[var(--color-border-subtle)] bg-[var(--color-surface-sunken)]/40 flex items-center justify-between">
          <Button variant="outline" className="h-9 px-4 text-xs" onClick={() => isEdit ? (step < 5 ? setStep(5) : onClose()) : (step > 1 ? setStep((s) => s - 1) : onClose())}>
            {isEdit ? (step < 5 ? "← Voltar à revisão" : "Fechar") : "← Voltar"}
          </Button>
          <div className="flex items-center gap-2">
            {step === 5 || isEdit ? (
              <>
                {!existingProposal && (
                  <Button variant="outline" className="h-9 px-4 text-xs gap-1.5" disabled={saving} onClick={() => handleSave("Rascunho")}>
                    <Save className="w-3.5 h-3.5" /> Salvar como rascunho
                  </Button>
                )}
                <Button
                  variant="outline"
                  className="h-9 px-4 text-xs gap-1.5"
                  disabled={!existingProposal?.view_token}
                  title={!existingProposal ? "Salve a proposta primeiro pra gerar o link" : undefined}
                  onClick={() => {
                    if (!existingProposal?.view_token) return;
                    const url = `${window.location.origin}/proposta/${existingProposal.view_token}`;
                    navigator.clipboard.writeText(url);
                    toast.success("Link público copiado! Envie para o cliente acompanhar a proposta.");
                  }}
                >
                  <Link2 className="w-3.5 h-3.5" /> Compartilhar link
                </Button>
                <Button
                  className="h-9 px-5 text-xs font-bold gap-1.5 !bg-[var(--color-warning)] hover:!bg-[var(--color-warning)]/90 !text-white"
                  disabled={saving}
                  onClick={() => handleSave("Enviada")}
                >
                  <Send className="w-3.5 h-3.5" /> {saving ? "Salvando..." : (existingProposal ? "Salvar alterações" : "Marcar como enviada")}
                </Button>
              </>
            ) : (
              <Button className="h-9 px-5 text-xs font-bold gap-1.5" onClick={goNext}>
                Continuar →
              </Button>
            )}
          </div>
        </div>
      </div>
    </div>,
    document.body
  );
}

function parseCurrencyValue(v: any): number {
  return lerValor(v);
}

// ─── Etapa 1: Contexto ──────────────────────────────────────────────────────

function StepContexto(props: any) {
  const {
    clienteSearch, setClienteSearch, clienteResults, selectedEntity, setSelectedEntity,
    tituloProposta, setTituloProposta, valorEstimado, setValorEstimado,
    probabilidade, setProbabilidade, origem, setOrigem,
    previsaoFechamento, setPrevisaoFechamento, objetivo, setObjetivo,
    tags, setTags, tagInput, setTagInput, colaboradores, equipeInterna, setEquipeInterna,
  } = props;

  return (
    <div className="p-6 grid grid-cols-1 lg:grid-cols-3 gap-4">
      <div className="lg:col-span-2 space-y-4">
        <SectionCard icon={Building2} title="Dados do cliente" desc="Escolha um cliente existente ou cadastre um novo.">
          {selectedEntity ? (
            <div className="flex items-center justify-between gap-3 p-3 rounded-xl bg-[var(--color-surface-sunken)] border border-[var(--color-border-subtle)]">
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-9 h-9 rounded-lg bg-[var(--color-primary-blue)]/10 border border-[var(--color-primary-blue)]/20 flex items-center justify-center text-[var(--color-primary-blue)] shrink-0">
                  <Building2 className="w-4 h-4" />
                </div>
                <div className="min-w-0">
                  <p className="text-xs font-bold text-[var(--color-text-primary)] truncate flex items-center gap-1.5">
                    {selectedEntity.name}
                    <span className={cn(
                      "text-[8px] font-black uppercase px-1.5 py-0.5 rounded-full shrink-0",
                      selectedEntity.source === "cliente" ? "bg-success/10 text-success" : "bg-[var(--color-primary-blue)]/10 text-[var(--color-primary-blue)]",
                    )}>
                      {selectedEntity.source === "cliente" ? "Cliente" : "Lead na Central de Vendas"}
                    </span>
                  </p>
                  <p className="text-[10px] text-[var(--color-text-muted)] truncate">{selectedEntity.documento || "Sem documento"}</p>
                </div>
              </div>
              <button onClick={() => setSelectedEntity(null)} className="text-[10px] font-bold text-[var(--color-primary-blue)] shrink-0">Alterar</button>
            </div>
          ) : (
            <div className="relative">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-[var(--color-text-faint)]" />
              <input
                value={clienteSearch}
                onChange={(e) => setClienteSearch(e.target.value)}
                placeholder="Digite o nome, CNPJ, e-mail ou telefone..."
                className="w-full bg-[var(--color-surface-sunken)] border border-[var(--color-border-default)] rounded-xl pl-9 pr-3 py-2.5 text-xs text-[var(--color-text-primary)] focus:outline-none focus:ring-2 focus:ring-[var(--color-primary-blue)]"
              />
              {clienteSearch.trim() && (
                <div className="mt-1.5 border border-[var(--color-border-subtle)] rounded-xl overflow-hidden divide-y divide-[var(--color-border-subtle)]">
                  {clienteResults.length > 0 ? clienteResults.map((c: SelectedEntity) => (
                    <button key={`${c.source}-${c.id}`} onClick={() => setSelectedEntity(c)} className="w-full flex items-center gap-2 px-3 py-2 text-left hover:bg-[var(--color-surface-sunken)] bg-[var(--color-surface-elevated)]">
                      <Building2 className="w-3.5 h-3.5 text-[var(--color-text-faint)] shrink-0" />
                      <span className="text-xs font-semibold text-[var(--color-text-primary)] truncate flex-1">{c.name}</span>
                      <span className={cn(
                        "text-[8px] font-black uppercase px-1.5 py-0.5 rounded-full shrink-0",
                        c.source === "cliente" ? "bg-success/10 text-success" : "bg-[var(--color-primary-blue)]/10 text-[var(--color-primary-blue)]",
                      )}>
                        {c.source === "cliente" ? "Cliente" : "Lead na Central de Vendas"}
                      </span>
                    </button>
                  )) : (
                    <div className="px-3 py-3 bg-[var(--color-surface-elevated)]">
                      <p className="text-[11px] font-semibold text-[var(--color-text-primary)]">Nenhum cadastro encontrado para "{clienteSearch}".</p>
                      <p className="text-[10px] text-[var(--color-text-muted)] mt-0.5">Pode continuar com esse nome mesmo assim — o cadastro na Base de Clientes não é obrigatório pra criar a proposta.</p>
                    </div>
                  )}
                </div>
              )}
            </div>
          )}
        </SectionCard>

        <SectionCard icon={Target} title="Dados da oportunidade" desc="Defina o contexto comercial desta proposta.">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <Field label="Título da proposta">
              <input value={tituloProposta} onChange={(e) => setTituloProposta(e.target.value)} className={inputCls} placeholder="Ex.: Implementação SPY + Aurora" />
            </Field>
            <Field label="Valor estimado">
              <input inputMode="decimal" value={valorEstimado} onChange={(e) => setValorEstimado(e.target.value)} className={inputCls} />
            </Field>
            <Field label="Probabilidade">
              <select value={probabilidade} onChange={(e) => setProbabilidade(Number(e.target.value))} className={inputCls}>
                {[10, 25, 50, 70, 90].map((p) => <option key={p} value={p}>{p}%</option>)}
              </select>
            </Field>
            <Field label="Origem">
              <select value={origem} onChange={(e) => setOrigem(e.target.value)} className={inputCls}>
                {["Indicação", "Site", "Instagram", "WhatsApp", "Evento", "Outbound"].map((o) => <option key={o} value={o}>{o}</option>)}
              </select>
            </Field>
            <Field label="Previsão de fechamento" className="sm:col-span-2">
              <input type="date" value={previsaoFechamento} onChange={(e) => setPrevisaoFechamento(e.target.value)} className={inputCls} />
            </Field>
          </div>
        </SectionCard>

        <SectionCard icon={ListChecks} title="Objetivo da proposta" desc="Descreva brevemente o que o cliente espera.">
          <textarea
            value={objetivo} onChange={(e) => setObjetivo(e.target.value.slice(0, 500))} rows={3} maxLength={500}
            className={cn(inputCls, "resize-none")}
            placeholder="Ex.: Implementar o SPY para organizar o processo comercial e gerar mais oportunidades qualificadas."
          />
          <p className="text-[9px] text-[var(--color-text-faint)] text-right mt-1">{objetivo.length}/500</p>
        </SectionCard>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <SectionCard icon={TagIcon} title="Tags" desc="Organize esta proposta (opcional).">
            <div className="flex flex-wrap gap-1.5 mb-2">
              {tags.map((t: string) => (
                <span key={t} className="inline-flex items-center gap-1 text-[10px] font-bold px-2 py-1 rounded-full bg-[var(--color-primary-blue)]/10 text-[var(--color-primary-blue)] border border-[var(--color-primary-blue)]/20">
                  {t}
                  <button onClick={() => setTags((prev: string[]) => prev.filter((x) => x !== t))}><X className="w-2.5 h-2.5" /></button>
                </span>
              ))}
            </div>
            <div className="flex gap-1.5">
              <input value={tagInput} onChange={(e) => setTagInput(e.target.value)} onKeyDown={(e) => {
                if (e.key === "Enter" && tagInput.trim()) { e.preventDefault(); setTags((prev: string[]) => [...new Set([...prev, tagInput.trim()])]); setTagInput(""); }
              }} placeholder="Adicionar tag..." className={inputCls} />
            </div>
          </SectionCard>

          <SectionCard icon={UsersIcon} title="Equipe interna" desc="Quem está envolvido (opcional).">
            <div className="flex flex-wrap gap-1.5">
              {equipeInterna.map((m: any) => (
                <span key={m.id} className="inline-flex items-center gap-1.5 text-[10px] font-bold pl-1 pr-2 py-1 rounded-full bg-[var(--color-surface-sunken)] border border-[var(--color-border-default)]">
                  <span className="w-5 h-5 rounded-full bg-[var(--color-primary-blue)]/10 text-[var(--color-primary-blue)] flex items-center justify-center text-[9px]">{m.nome.slice(0, 2).toUpperCase()}</span>
                  {m.nome}
                  <button onClick={() => setEquipeInterna((prev: any[]) => prev.filter((x) => x.id !== m.id))}><X className="w-2.5 h-2.5" /></button>
                </span>
              ))}
              <select
                value=""
                onChange={(e) => {
                  const col = (colaboradores || []).find((c: any) => c.id === e.target.value);
                  if (col) setEquipeInterna((prev: any[]) => [...prev, { id: col.id, nome: col.nome }]);
                }}
                className="text-[10px] font-bold px-2 py-1 rounded-full bg-[var(--color-surface-sunken)] border border-dashed border-[var(--color-border-default)]"
              >
                <option value="">+ Adicionar</option>
                {(colaboradores || []).filter((c: any) => !equipeInterna.some((m: any) => m.id === c.id)).map((c: any) => (
                  <option key={c.id} value={c.id}>{c.nome}</option>
                ))}
              </select>
            </div>
          </SectionCard>
        </div>
      </div>

      <div>
        <SectionCard icon={FileText} title="Resumo do contexto" desc="Verifique se as informações estão corretas." sticky>
          <SummaryRow label="Cliente" value={selectedEntity?.name || clienteSearch || "—"} />
          <SummaryRow label="Título" value={tituloProposta || "—"} />
          <SummaryRow label="Valor estimado" value={formatCurrencyBR(Number(valorEstimado) || 0)} />
          <SummaryRow label="Probabilidade" value={`${probabilidade}%`} />
          <SummaryRow label="Origem" value={origem} />
          <SummaryRow label="Fechamento" value={formatDateBR(previsaoFechamento)} />
        </SectionCard>
      </div>
    </div>
  );
}

// ─── Etapa 2: Composição ────────────────────────────────────────────────────

function StepComposicao(props: any) {
  const {
    items, addItem, updateItem, removeItem, selectItemProduct, itemLineTotal, availableProducts,
    descontoTipo, setDescontoTipo, descontoValor, setDescontoValor,
    observacoes, setObservacoes, recurringTotal, oneTimeTotal, descontoCalc, totalProposta, formatCurrency, mesesContrato,
  } = props;

  return (
    <div className="p-6 grid grid-cols-1 lg:grid-cols-3 gap-4">
      <div className="lg:col-span-2 space-y-4">
        <SectionCard icon={ListChecks} title="Itens da proposta" desc="Configure os produtos e serviços, ajuste quantidades e valores.">
          <div className="overflow-x-auto -mx-1">
            <table className="w-full text-xs">
              <thead>
                <tr className="text-left text-[9px] font-black uppercase tracking-wider text-[var(--color-text-faint)]">
                  <th className="px-1 pb-2">Item</th>
                  <th className="px-1 pb-2">Tipo</th>
                  <th className="px-1 pb-2">Cobrança</th>
                  <th className="px-1 pb-2 text-center">Qtd.</th>
                  <th className="px-1 pb-2 text-right">Valor unit.</th>
                  <th className="px-1 pb-2 text-right">Desconto</th>
                  <th className="px-1 pb-2 text-right">Total</th>
                  <th className="px-1 pb-2"></th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--color-border-subtle)]">
                {items.map((item: ComposicaoItem) => (
                  <tr key={item.key}>
                    <td className="px-1 py-2 min-w-[200px]">
                      <select
                        value={item.productId ?? ""}
                        onChange={(e) => selectItemProduct(item.key, e.target.value)}
                        className={cn(
                          "w-full bg-[var(--color-surface-sunken)] border rounded-md px-1.5 py-1.5 text-xs font-bold text-[var(--color-text-primary)]",
                          item.productId ? "border-[var(--color-border-default)]" : "border-danger/40",
                        )}
                      >
                        <option value="" disabled>Selecione um produto...</option>
                        {availableProducts.map((p: any) => (
                          <option key={p.id} value={p.id}>{p.name}</option>
                        ))}
                      </select>
                    </td>
                    <td className="px-1 py-2">
                      <span className="text-[10px] font-bold text-[var(--color-text-muted)]">{item.tipo}</span>
                    </td>
                    <td className="px-1 py-2">
                      <select value={item.isRecurring ? "recorrente" : "unica"} onChange={(e) => updateItem(item.key, { isRecurring: e.target.value === "recorrente" })} className="text-[10px] font-bold bg-[var(--color-surface-sunken)] border border-[var(--color-border-default)] rounded-md px-1.5 py-1">
                        <option value="recorrente">Recorrente mensal</option>
                        <option value="unica">Única</option>
                      </select>
                    </td>
                    <td className="px-1 py-2 w-16">
                      <input inputMode="numeric" value={item.quantidade} onChange={(e) => updateItem(item.key, { quantidade: e.target.value })} className="w-full text-center bg-[var(--color-surface-sunken)] border border-[var(--color-border-default)] rounded-md px-1 py-1 text-xs" />
                    </td>
                    <td className="px-1 py-2 w-28">
                      <input inputMode="decimal" value={item.valorUnitario} onChange={(e) => updateItem(item.key, { valorUnitario: e.target.value })} className="w-full text-right bg-[var(--color-surface-sunken)] border border-[var(--color-border-default)] rounded-md px-1.5 py-1 text-xs font-mono" />
                    </td>
                    <td className="px-1 py-2 w-24">
                      <input
                        inputMode="decimal"
                        value={item.descontoItem}
                        onChange={(e) => updateItem(item.key, { descontoItem: e.target.value })}
                        className="w-full text-right bg-[var(--color-surface-sunken)] border border-[var(--color-border-default)] rounded-md px-1.5 py-1 text-xs font-mono text-success"
                        title="Desconto em R$ só nesta linha"
                      />
                    </td>
                    <td className="px-1 py-2 text-right font-mono font-bold whitespace-nowrap">
                      {formatCurrency(itemLineTotal(item))}{item.isRecurring && <span className="text-[9px] text-[var(--color-text-faint)]">/mês</span>}
                      {item.isRecurring && mesesContrato > 1 && (
                        <span className="block text-[9px] font-bold text-[var(--color-text-faint)]">× {mesesContrato} meses = {formatCurrency(itemLineTotal(item) * mesesContrato)}</span>
                      )}
                    </td>
                    <td className="px-1 py-2">
                      <button onClick={() => removeItem(item.key)} className="p-1 rounded-md hover:bg-danger/10 text-[var(--color-text-faint)] hover:text-danger"><Trash2 className="w-3.5 h-3.5" /></button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <button onClick={addItem} className="w-full mt-2 py-2.5 rounded-xl border border-dashed border-[var(--color-border-default)] text-[11px] font-bold text-[var(--color-text-muted)] hover:border-[var(--color-primary-blue)] hover:text-[var(--color-primary-blue)] flex items-center justify-center gap-1.5">
            <Plus className="w-3.5 h-3.5" /> Adicionar item
          </button>
          {availableProducts.length === 0 && (
            <p className="mt-2 text-[10px] text-danger font-semibold">Nenhum produto cadastrado no catálogo — cadastre em Produtos antes de montar a proposta.</p>
          )}
        </SectionCard>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <SectionCard icon={BarChart3} title="Desconto geral" desc="Sobre o total da proposta (opcional) — além do desconto que cada item já pode ter na tabela acima.">
            <div className="grid grid-cols-2 gap-2">
              <select value={descontoTipo} onChange={(e) => setDescontoTipo(e.target.value as any)} className={inputCls}>
                <option value="valor">Valor (R$)</option>
                <option value="percentual">Percentual (%)</option>
              </select>
              <input inputMode="decimal" value={descontoValor} onChange={(e) => setDescontoValor(e.target.value)} className={inputCls} />
            </div>
          </SectionCard>
          <SectionCard icon={FileText} title="Observações" desc="Condições especiais, escopo, etc. (opcional).">
            <textarea value={observacoes} onChange={(e) => setObservacoes(e.target.value)} rows={2} className={cn(inputCls, "resize-none")} />
          </SectionCard>
        </div>
      </div>

      <div>
        <SectionCard icon={BarChart3} title="Resumo financeiro" desc="Visão geral dos valores desta proposta." sticky>
          <SummaryRow label="Itens recorrentes (valor do ciclo, por mês)" value={formatCurrency(recurringTotal)} />
          {recurringTotal > 0 && mesesContrato > 1 && (
            <SummaryRow label={`Recorrência em ${mesesContrato} ciclos`} value={formatCurrency(recurringTotal * mesesContrato)} />
          )}
          <SummaryRow label="Itens únicos" value={formatCurrency(oneTimeTotal)} />
          <SummaryRow label="Desconto" value={formatCurrency(descontoCalc)} valueClass="text-success" />
          <div className="h-px bg-[var(--color-border-subtle)] my-2" />
          <SummaryRow label="Total da proposta" value={formatCurrency(totalProposta)} bold />
        </SectionCard>
      </div>
    </div>
  );
}

// ─── Etapa 3: Condições ─────────────────────────────────────────────────────

function StepCondicoes(props: any) {
  const {
    validadeDias, setValidadeDias, prazoImplantacao, setPrazoImplantacao,
    prazoContratoMeses, setPrazoContratoMeses, renovacaoAutomatica, setRenovacaoAutomatica,
    reajusteIndice, setReajusteIndice, reajustePeriodicidade, setReajustePeriodicidade,
    condicoesAdicionais, toggleCondicao,
  } = props;

  return (
    <div className="p-6 grid grid-cols-1 lg:grid-cols-3 gap-4">
      <div className="lg:col-span-2 space-y-4">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <SectionCard icon={Calendar} title="Validade da proposta" desc="Por quanto tempo esta proposta será válida.">
            <select value={validadeDias} onChange={(e) => setValidadeDias(Number(e.target.value))} className={inputCls}>
              {[7, 15, 30].map((d) => <option key={d} value={d}>{d} dias</option>)}
            </select>
          </SectionCard>
          <SectionCard icon={Target} title="Prazo de implantação" desc="Tempo estimado para entrega e ativação.">
            <select value={prazoImplantacao} onChange={(e) => setPrazoImplantacao(e.target.value)} className={inputCls}>
              {["Imediato", "Até 15 dias após assinatura", "Até 30 dias após assinatura"].map((p) => <option key={p} value={p}>{p}</option>)}
            </select>
          </SectionCard>
          <SectionCard icon={FileText} title="Prazo de contrato" desc="Período de vigência.">
            <div className="flex items-center gap-3">
              <select value={prazoContratoMeses} onChange={(e) => setPrazoContratoMeses(Number(e.target.value))} className={inputCls}>
                {[1, 3, 6, 12, 24].map((m) => <option key={m} value={m}>{m} meses</option>)}
              </select>
              <label className="flex items-center gap-2 text-[10px] font-bold text-[var(--color-text-muted)] shrink-0 whitespace-nowrap">
                <Toggle checked={renovacaoAutomatica} onChange={setRenovacaoAutomatica} /> Renovação automática
              </label>
            </div>
          </SectionCard>
          <SectionCard icon={BarChart3} title="Reajuste" desc="Índice e periodicidade de reajuste.">
            <div className="grid grid-cols-2 gap-2">
              <select value={reajusteIndice} onChange={(e) => setReajusteIndice(e.target.value)} className={inputCls}>
                {["Nenhum", "IPCA", "IGP-M"].map((i) => <option key={i} value={i}>{i}</option>)}
              </select>
              <select value={reajustePeriodicidade} onChange={(e) => setReajustePeriodicidade(e.target.value)} className={inputCls}>
                {["Anual", "Semestral"].map((p) => <option key={p} value={p}>{p}</option>)}
              </select>
            </div>
          </SectionCard>
        </div>

        <SectionCard icon={ListChecks} title="Condições comerciais adicionais" desc="Opcional.">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            {CONDICOES_ADICIONAIS_OPTIONS.map((opt) => (
              <label key={opt} className="flex items-center gap-2 text-[11px] font-semibold text-[var(--color-text-primary)] cursor-pointer">
                <input type="checkbox" checked={condicoesAdicionais.includes(opt)} onChange={() => toggleCondicao(opt)} className="w-3.5 h-3.5 accent-[var(--color-primary-blue)]" />
                {opt}
              </label>
            ))}
          </div>
        </SectionCard>
      </div>

      <div>
        <SectionCard icon={ClipboardCheck} title="Resumo das condições" sticky>
          <SummaryRow label="Validade" value={`${validadeDias} dias`} />
          <SummaryRow label="Implantação" value={prazoImplantacao} />
          <SummaryRow label="Contrato" value={`${prazoContratoMeses} meses`} />
          <SummaryRow label="Renovação automática" value={renovacaoAutomatica ? "Sim" : "Não"} />
          <SummaryRow label="Reajuste" value={reajusteIndice === "Nenhum" ? "Nenhum" : `${reajusteIndice} (${reajustePeriodicidade.toLowerCase()})`} />
        </SectionCard>
      </div>
    </div>
  );
}

// ─── Etapa 4: Pagamento ─────────────────────────────────────────────────────

function StepPagamento(props: any) {
  const {
    formaPagamento, setFormaPagamento, metodosPagamento, toggleMetodo,
    entradaAuto, setEntradaAuto, entradaPercentInput, setEntradaPercentInput,
    entradaValorInput, setEntradaValorInput, entradaValor, entradaPercentReal,
    dataVencimentoEntrada, setDataVencimentoEntrada,
    numeroParcelas, setPrazoContratoMeses, parcelaValor,
    primeiroVencimentoParcela, setPrimeiroVencimentoParcela,
    diaFixoVencimento, setDiaFixoVencimento, diaDoMes, setDiaDoMes,
    descontoTipo, setDescontoTipo, descontoValor, setDescontoValor,
    observacoesPagamento, setObservacoesPagamento,
    totalProposta, descontoCalc, primeiroCiclo, totalEmNMeses, formatCurrency, faltaCobrar,
  } = props;

  const formaOptions = [
    { id: "unico", title: "Pagamento único", desc: "Valor total à vista", icon: CreditCard },
    { id: "entrada_recorrencia", title: "Entrada + recorrência", desc: "Parte agora, resto mensal", icon: Calendar },
    { id: "recorrencia", title: "Recorrência mensal", desc: "Cobrança mensal conforme itens", icon: Calendar },
  ];

  return (
    <div className="p-6 grid grid-cols-1 lg:grid-cols-3 gap-4">
      <div className="lg:col-span-2 space-y-4">
        <SectionCard icon={CreditCard} title="Forma de pagamento" desc="Escolha a melhor forma de pagamento para o cliente.">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
            {formaOptions.map((f) => (
              <button
                key={f.id}
                onClick={() => setFormaPagamento(f.id)}
                className={cn(
                  "text-left p-3 rounded-xl border-2 transition-all",
                  formaPagamento === f.id ? "border-[var(--color-primary-blue)] bg-[var(--color-primary-blue)]/5" : "border-[var(--color-border-default)]",
                )}
              >
                <f.icon className={cn("w-4 h-4 mb-1.5", formaPagamento === f.id ? "text-[var(--color-primary-blue)]" : "text-[var(--color-text-faint)]")} />
                <p className="text-[11px] font-black text-[var(--color-text-primary)]">{f.title}</p>
                <p className="text-[9px] text-[var(--color-text-muted)] mt-0.5">{f.desc}</p>
              </button>
            ))}
          </div>
        </SectionCard>

        {faltaCobrar > 0.009 && (
          <div role="alert" className="rounded-xl border border-amber-500/40 bg-amber-500/10 p-3 text-[11px] font-semibold text-[var(--color-text-primary)]">
            Esta forma de pagamento não fecha o valor da proposta: {formatCurrency(faltaCobrar)} ficam sem cobrança, porque não há item recorrente para gerar as parcelas.
            Use "Pagamento único" ou marque um item como recorrente.
          </div>
        )}

        <SectionCard icon={FileText} title="Métodos de pagamento" desc="Selecione os métodos aceitos.">
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
            {PAYMENT_METHOD_OPTIONS.map((m) => (
              <label key={m.id} className="flex items-center gap-2 text-[11px] font-semibold text-[var(--color-text-primary)] cursor-pointer">
                <input type="checkbox" checked={metodosPagamento.includes(m.id)} onChange={() => toggleMetodo(m.id)} className="w-3.5 h-3.5 accent-[var(--color-primary-blue)]" />
                <m.icon className="w-3.5 h-3.5 text-[var(--color-text-faint)]" /> {m.id}
              </label>
            ))}
          </div>
        </SectionCard>

        {formaPagamento !== "unico" && (
          <SectionCard icon={Banknote} title="Configuração do pagamento" desc="Defina valores, parcelas e datas de cobrança.">
            <div className="space-y-3">
              {formaPagamento === "entrada_recorrencia" && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <Field label="Entrada (valor inicial)">
                    <div className="flex items-center gap-2">
                      <input
                        inputMode="decimal" disabled={entradaAuto}
                        value={entradaAuto ? entradaValor.toFixed(2) : entradaValorInput}
                        onChange={(e) => setEntradaValorInput(e.target.value)}
                        className={cn(inputCls, "disabled:opacity-60")}
                      />
                      <span className="text-[10px] font-bold text-[var(--color-text-muted)] shrink-0">{entradaPercentReal.toFixed(1)}%</span>
                    </div>
                    <label className="flex items-center gap-1.5 mt-1.5 text-[9px] font-bold text-[var(--color-primary-blue)] cursor-pointer">
                      <input type="checkbox" checked={entradaAuto} onChange={(e) => setEntradaAuto(e.target.checked)} className="w-3 h-3 accent-[var(--color-primary-blue)]" />
                      Calcular automaticamente ({entradaPercentInput}%)
                    </label>
                  </Field>
                  <Field label="Data de vencimento da entrada">
                    <input type="date" value={dataVencimentoEntrada} onChange={(e) => setDataVencimentoEntrada(e.target.value)} className={inputCls} />
                  </Field>
                </div>
              )}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <Field label="Número de parcelas">
                  <select value={numeroParcelas} onChange={(e) => setPrazoContratoMeses(Number(e.target.value))} className={inputCls}>
                    {[1, 3, 6, 12, 24].map((n) => <option key={n} value={n}>{n}x</option>)}
                  </select>
                </Field>
                <Field label="Valor da parcela">
                  <input value={formatCurrency(parcelaValor)} disabled className={cn(inputCls, "opacity-70 font-mono")} />
                </Field>
                <Field label="Primeiro vencimento">
                  <input type="date" value={primeiroVencimentoParcela} onChange={(e) => setPrimeiroVencimentoParcela(e.target.value)} className={inputCls} />
                </Field>
                <Field label="Dia do mês">
                  <div className="flex items-center gap-2">
                    <input inputMode="numeric" value={diaDoMes} disabled={!diaFixoVencimento} onChange={(e) => setDiaDoMes(e.target.value)} className={cn(inputCls, "disabled:opacity-60")} />
                    <label className="flex items-center gap-1.5 text-[9px] font-bold text-[var(--color-text-muted)] shrink-0 whitespace-nowrap">
                      <Toggle checked={diaFixoVencimento} onChange={setDiaFixoVencimento} /> Dia fixo
                    </label>
                  </div>
                </Field>
              </div>
            </div>
          </SectionCard>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <SectionCard icon={BarChart3} title="Desconto" desc="Opcional.">
            <div className="grid grid-cols-2 gap-2">
              <select value={descontoTipo} onChange={(e) => setDescontoTipo(e.target.value as any)} className={inputCls}>
                <option value="valor">Valor fixo (R$)</option>
                <option value="percentual">Percentual (%)</option>
              </select>
              <input inputMode="decimal" value={descontoValor} onChange={(e) => setDescontoValor(e.target.value)} className={inputCls} />
            </div>
          </SectionCard>
          <SectionCard icon={FileText} title="Observações de pagamento" desc="Opcional.">
            <textarea value={observacoesPagamento} onChange={(e) => setObservacoesPagamento(e.target.value)} rows={2} className={cn(inputCls, "resize-none")} placeholder="Instruções de emissão do boleto, etc." />
          </SectionCard>
        </div>
      </div>

      <div>
        <SectionCard icon={FileText} title="Resumo financeiro" sticky>
          <SummaryRow label="Total da proposta" value={formatCurrency(totalProposta)} />
          <SummaryRow label="Desconto" value={formatCurrency(descontoCalc)} valueClass="text-success" />
          <div className="h-px bg-[var(--color-border-subtle)] my-2" />
          <div className="p-3 rounded-xl bg-[var(--color-primary-blue)]/5 border border-[var(--color-primary-blue)]/20 mb-2">
            <p className="text-[9px] font-black uppercase text-[var(--color-text-muted)]">Valor do primeiro ciclo</p>
            <p className="text-lg font-black text-[var(--color-primary-blue)]">{formatCurrency(primeiroCiclo)}</p>
          </div>
          <SummaryRow label={`Valor total em ${numeroParcelas} meses`} value={formatCurrency(totalEmNMeses)} bold />
        </SectionCard>
      </div>
    </div>
  );
}

const SECTION_LABEL: Record<number, string> = { 1: "Cliente e oportunidade", 2: "Itens da proposta", 3: "Condições comerciais", 4: "Pagamento" };

// ─── Etapa 5: Revisão ───────────────────────────────────────────────────────

function StepRevisao(props: any) {
  const {
    cliente, clienteSearch, companyName, tituloProposta, previsaoFechamento, probabilidade, valorEstimado,
    items, recurringTotal, oneTimeTotal, descontoCalc, totalProposta,
    validadeDias, prazoImplantacao, prazoContratoMeses, renovacaoAutomatica, reajusteIndice, reajustePeriodicidade,
    formaPagamento, metodosPagamento, entradaValor, numeroParcelas, parcelaValor, primeiroVencimentoParcela,
    dataVencimentoEntrada, diaDoMes, primeiroCiclo, totalEmNMeses, setStep, formatCurrency,
    isEdit, conteudoTexto, onEditContract,
  } = props;

  const clientName = cliente?.name || clienteSearch || companyName || "—";
  const formaPagamentoLabel = formaPagamento === "unico" ? "Pagamento único" : formaPagamento === "recorrencia" ? "Recorrência mensal" : "Entrada + recorrência";

  return (
    <div className="p-6 grid grid-cols-1 lg:grid-cols-3 gap-4">
      <div className="lg:col-span-2 space-y-4">
        <SectionCard icon={Building2} title="Cliente e oportunidade" onEdit={() => setStep(1)}>
          <p className="text-sm font-black text-[var(--color-text-primary)]">{clientName}</p>
          <p className="text-[10px] text-[var(--color-text-muted)] mt-0.5">{tituloProposta}</p>
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 mt-2 text-[10px]">
            <SummaryRow label="Fechamento" value={formatDateBR(previsaoFechamento)} />
            <SummaryRow label="Probabilidade" value={`${probabilidade}%`} />
            <SummaryRow label="Valor estimado" value={formatCurrencyBR(Number(valorEstimado) || 0)} />
          </div>
        </SectionCard>

        <SectionCard icon={ListChecks} title="Itens da proposta" onEdit={() => setStep(2)}>
          <div className="divide-y divide-[var(--color-border-subtle)]">
            {items.map((item: ComposicaoItem) => (
              <div key={item.key} className="flex items-center justify-between py-1.5 text-xs">
                <span className="font-semibold text-[var(--color-text-primary)]">{item.nome} <span className="text-[var(--color-text-faint)] font-normal">× {item.quantidade}</span></span>
                <span className="font-mono font-bold">{formatCurrency(Math.max(0, (Number(item.quantidade) || 0) * (Number(item.valorUnitario) || 0) - (Number(item.descontoItem) || 0)))}{item.isRecurring && "/mês"}</span>
              </div>
            ))}
          </div>
        </SectionCard>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <SectionCard icon={Calendar} title="Condições comerciais" onEdit={() => setStep(3)}>
            <SummaryRow label="Validade" value={`${validadeDias} dias`} />
            <SummaryRow label="Implantação" value={prazoImplantacao} />
            <SummaryRow label="Contrato" value={`${prazoContratoMeses} meses`} />
            <SummaryRow label="Renovação automática" value={renovacaoAutomatica ? "Sim" : "Não"} />
            <SummaryRow label="Reajuste" value={reajusteIndice === "Nenhum" ? "Nenhum" : `${reajusteIndice} (${reajustePeriodicidade})`} />
          </SectionCard>
          <SectionCard icon={CreditCard} title="Pagamento" onEdit={() => setStep(4)}>
            <SummaryRow label="Forma de pagamento" value={formaPagamentoLabel} />
            {formaPagamento !== "unico" && (
              <>
                {formaPagamento === "entrada_recorrencia" && <SummaryRow label="Valor da entrada" value={`${formatCurrency(entradaValor)} (${formatDateBR(dataVencimentoEntrada)})`} />}
                <SummaryRow label="Parcelas recorrentes" value={`${numeroParcelas}x de ${formatCurrency(parcelaValor)}`} />
                <SummaryRow label="Data do primeiro vencimento" value={formatDateBR(primeiroVencimentoParcela)} />
                <SummaryRow label="Dia fixo de vencimento" value={String(diaDoMes)} />
              </>
            )}
            <SummaryRow label="Métodos de pagamento" value={metodosPagamento.join(", ") || "—"} />
          </SectionCard>
        </div>

        {isEdit && (
          <SectionCard icon={FileText} title="Contrato e cláusulas" onEdit={onEditContract}>
            {conteudoTexto && String(conteudoTexto).trim() ? (
              <>
                <p className="text-xs text-[var(--color-text-secondary)] line-clamp-3 whitespace-pre-line">
                  {String(conteudoTexto).replace(/<[^>]*>/g, " ").replace(/\s+/g, " ").trim().slice(0, 240)}
                </p>
                <p className="text-[10px] text-[var(--color-text-faint)] mt-1.5">{String(conteudoTexto).length.toLocaleString("pt-BR")} caracteres</p>
              </>
            ) : (
              <p className="text-xs text-[var(--color-text-secondary)]">Modelo padrão</p>
            )}
          </SectionCard>
        )}
      </div>

      <div>
        <SectionCard icon={BarChart3} title="Resumo financeiro" sticky>
          <SummaryRow label="Itens recorrentes (mensal)" value={formatCurrency(recurringTotal)} />
          <SummaryRow label="Itens únicos (implantação)" value={formatCurrency(oneTimeTotal)} />
          <SummaryRow label="Desconto" value={formatCurrency(descontoCalc)} valueClass="text-success" />
          <div className="h-px bg-[var(--color-border-subtle)] my-2" />
          <SummaryRow label="Total da proposta" value={formatCurrency(totalProposta)} bold />
          <div className="h-px bg-[var(--color-border-subtle)] my-2" />
          <div className="grid grid-cols-2 gap-2">
            <div>
              <p className="text-[9px] font-black uppercase text-[var(--color-text-muted)]">1º ciclo</p>
              <p className="text-sm font-black text-[var(--color-primary-blue)]">{formatCurrency(primeiroCiclo)}</p>
            </div>
            <div>
              <p className="text-[9px] font-black uppercase text-[var(--color-text-muted)]">Total em {numeroParcelas}m</p>
              <p className="text-sm font-black text-[var(--color-text-primary)]">{formatCurrency(totalEmNMeses)}</p>
            </div>
          </div>
        </SectionCard>
      </div>
    </div>
  );
}

// ─── Primitivos visuais ─────────────────────────────────────────────────────

const inputCls = "w-full bg-[var(--color-surface-sunken)] border border-[var(--color-border-default)] rounded-xl px-3 py-2 text-xs text-[var(--color-text-primary)] focus:outline-none focus:ring-2 focus:ring-[var(--color-primary-blue)] transition-all";

function SectionCard({ icon: Icon, title, desc, children, sticky, onEdit }: any) {
  return (
    <div className={cn("bg-[var(--color-surface-elevated)] border border-[var(--color-border-default)] rounded-2xl p-4", sticky && "lg:sticky lg:top-0")}>
      <div className="flex items-center justify-between mb-3">
        <div className="flex items-center gap-2">
          <div className="w-7 h-7 rounded-lg bg-[var(--color-primary-blue)]/10 text-[var(--color-primary-blue)] flex items-center justify-center shrink-0"><Icon className="w-3.5 h-3.5" /></div>
          <div>
            <p className="text-xs font-black text-[var(--color-text-primary)]">{title}</p>
            {desc && <p className="text-[10px] text-[var(--color-text-muted)]">{desc}</p>}
          </div>
        </div>
        {onEdit && (
          <button onClick={onEdit} className="flex items-center gap-1 text-[10px] font-bold text-[var(--color-primary-blue)] shrink-0">
            <Pencil className="w-3 h-3" /> Editar
          </button>
        )}
      </div>
      {children}
    </div>
  );
}

function Field({ label, children, className }: any) {
  return (
    <div className={className}>
      <span className="text-[10px] font-bold text-[var(--color-text-muted)] block mb-1">{label}</span>
      {children}
    </div>
  );
}

function SummaryRow({ label, value, bold, valueClass }: any) {
  return (
    <div className="flex items-center justify-between py-1">
      <span className="text-[10px] text-[var(--color-text-muted)]">{label}</span>
      <span className={cn("text-[11px] font-bold text-[var(--color-text-primary)] text-right", bold && "text-sm font-black text-[var(--color-primary-blue)]", valueClass)}>{value}</span>
    </div>
  );
}

function Toggle({ checked, onChange }: { checked: boolean; onChange: (v: boolean) => void }) {
  return (
    <button
      type="button"
      onClick={() => onChange(!checked)}
      className={cn("w-8 h-[18px] rounded-full relative transition-colors shrink-0", checked ? "bg-[var(--color-primary-blue)]" : "bg-[var(--color-border-default)]")}
    >
      <span className={cn("absolute top-0.5 w-3.5 h-3.5 rounded-full bg-white transition-transform shadow-sm", checked ? "translate-x-[18px]" : "translate-x-0.5")} />
    </button>
  );
}

function formatCurrencyBR(v: number): string {
  return formatBRL(v);
}
function formatDateBR(iso: string): string {
  if (!iso) return "—";
  const [y, m, d] = iso.split("-");
  return d && m && y ? `${d}/${m}/${y}` : iso;
}

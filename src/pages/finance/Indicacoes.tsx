import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { toast } from "sonner";
import { CheckCircle2, Clock, Copy, DollarSign, Download, UserPlus, Users } from "lucide-react";
import { PageContainer } from "../../components/PageContainer";
import { Card } from "../../components/ui/card";
import { Button } from "../../components/ui/button";
import { confirmDialog } from "../../components/ui/confirm-dialog";
import { FilterBar, FilterSearch, FilterSelect, FilterChips } from "../../components/ui/kpi-filter-card";
import { FinanceKpiFilter } from "./components/FinanceKpiFilter";
import { FinancePeriodFilter } from "./components/FinancePeriodFilter";
import { useFinanceiroFiltro } from "./FinanceiroFilterContext";
import { useData } from "../../contexts/DataContext";
import { useLocalization } from "../../contexts/LocalizationContext";
import { supabase } from "../../lib/supabase";
import { downloadCsv } from "../../lib/csvExport";
import { normalizeText } from "../../lib/utils";
import { useIndicacoes } from "../../lib/useIndicacoes";
import { comissaoDe, situacaoDaVenda, type IndicacaoLinha, type StatusComissao } from "../../lib/indicacoes";
import { Exibicao } from "../../components/ui/exibicao";

const PADRAO = "indicacao_comissao_padrao";
const COR: Record<StatusComissao, string> = { Pendente: "bg-warning/10 text-warning", Aprovada: "bg-[var(--color-primary-blue)]/10 text-[var(--color-primary-blue)]", Paga: "bg-success/10 text-success", Cancelada: "bg-danger/10 text-danger" };
const dataBR = (d?: string | null) => (d ? d.slice(0, 10).split("-").reverse().join("/") : "—");
const hoje = () => new Date().toLocaleDateString("en-CA");

/** Financeiro › Parcerias e Indicações: gestão das comissões (aprovar, pagar, cancelar). O cadastro fica em Vendas. */
export default function IndicacoesFinanceiro() {
  const { parceiros, indicacoes, leadPorId, carregando, erro, recarregar } = useIndicacoes();
  const { appSettings, saveAppSetting } = useData() as any;
  const { formatCurrency } = useLocalization();
  const { dataInicio, dataFim } = useFinanceiroFiltro();
  const [busca, setBusca] = useState("");
  const [status, setStatus] = useState("");
  const [parceiro, setParceiro] = useState("");
  const [valores, setValores] = useState<Record<string, string>>({});
  const [padrao, setPadrao] = useState<string | null>(null);

  const porId = useMemo(() => new Map(parceiros.map((p) => [p.id, p])), [parceiros]);
  const parceiroDe = (i: IndicacaoLinha) => (i.affiliate_id ? porId.get(i.affiliate_id) : undefined);
  const leadDe = (i: IndicacaoLinha) => (i.lead_id ? leadPorId.get(i.lead_id) : undefined);
  const comissao = (i: IndicacaoLinha) => comissaoDe(i, parceiroDe(i), leadDe(i));

  const de = dataInicio.toLocaleDateString("en-CA"), ate = dataFim.toLocaleDateString("en-CA");
  const noPeriodo = indicacoes.filter((i) => !i.date_indicated || (i.date_indicated.slice(0, 10) >= de && i.date_indicated.slice(0, 10) <= ate));
  const q = normalizeText(busca);
  const lista = noPeriodo.filter((i) => (!status || i.status === status) && (!parceiro || i.referrer_name === parceiro) && (!q || normalizeText(`${i.referrer_name} ${i.referred_name} ${i.vendedor_nome || ""}`).includes(q)));
  // O que está a pagar não depende do período: dívida antiga continua sendo dívida.
  const soma = (l: IndicacaoLinha[]) => l.reduce((s, i) => s + comissao(i), 0);
  const aPagar = indicacoes.filter((i) => i.status === "Aprovada");

  const mudar = async (i: IndicacaoLinha, novo: StatusComissao) => {
    const digitado = valores[i.id];
    const valor = digitado !== undefined ? Number(digitado.replace(",", ".")) : comissao(i);
    if (!Number.isFinite(valor) || valor < 0) { toast.error("Informe um valor válido."); return; }
    if ((novo === "Aprovada" || novo === "Paga") && valor === 0) { toast.error("Informe o valor da comissão antes de aprovar."); return; }
    if (novo === "Paga" && !(await confirmDialog({ title: "Marcar como paga", description: `Confirmar o pagamento de ${formatCurrency(valor)} a ${i.referrer_name}?`, confirmText: "Marcar como paga", variant: "success" }))) return;
    const r = await supabase!.from("indicacoes").update({ status: novo, commission_value: valor, date_paid: novo === "Paga" ? hoje() : null }).eq("id", i.id).select("id");
    if (r.error || !r.data?.length) { toast.error("Não foi possível atualizar a comissão."); return; }
    toast.success(`Comissão ${novo === "Pendente" ? "reaberta" : novo.toLowerCase()}.`);
    void recarregar();
  };

  const copiarPix = async (pix: string) => {
    try { await navigator.clipboard.writeText(pix); toast.success("Chave Pix copiada."); } catch { toast.error("Não foi possível copiar."); }
  };

  const salvarPadrao = async () => {
    const v = Number((padrao || "0").replace(",", "."));
    if (!Number.isFinite(v) || v < 0) { toast.error("Informe um valor válido."); return; }
    await saveAppSetting(PADRAO, v);
    setPadrao(null);
    toast.success("Valor padrão atualizado.");
  };

  const exportar = () => downloadCsv(`comissoes_indicacoes_${hoje()}.csv`,
    ["Indicador", "Pix", "Indicado", "Vendedor", "Data", "Venda", "Comissão", "Status", "Pago em"],
    lista.map((i) => [i.referrer_name, parceiroDe(i)?.pix_key || "", i.referred_name, i.vendedor_nome || "", dataBR(i.date_indicated), situacaoDaVenda(leadDe(i)), comissao(i).toFixed(2), i.status, i.date_paid ? dataBR(i.date_paid) : ""]));

  const acao = "h-7 px-2.5 text-[11px] font-bold";

  return (
    <PageContainer
      title="Parcerias e Indicações"
      description="Gestão das comissões: confira a venda, aprove e registre o pagamento."
      breadcrumb={[{ label: "Financeiro", path: "/app/financeiro/dashboard" }, { label: "Parcerias e Indicações" }]}
      actions={
        <div className="flex items-center gap-2 flex-wrap">
          <FinancePeriodFilter />
          <Button variant="outline" onClick={exportar} className="h-9 px-3 text-xs font-bold gap-1.5"><Download className="w-3.5 h-3.5" /> Exportar</Button>
          <Link to="/app/crm/indicacoes"><Button className="h-9 px-3 text-xs font-bold gap-1.5"><UserPlus className="w-3.5 h-3.5" /> Cadastro em Vendas</Button></Link>
        </div>
      }
    >
      <div className="space-y-4">
        <FinanceKpiFilter
          id="finIndicacoes"
          kpis={[
            { label: "A pagar (aprovadas)", value: formatCurrency(soma(aPagar)), icon: DollarSign, tone: "warning" },
            { label: "Aguardando aprovação", value: noPeriodo.filter((i) => i.status === "Pendente").length, icon: Clock, tone: "info" },
            { label: "Pago no período", value: formatCurrency(soma(noPeriodo.filter((i) => i.status === "Paga"))), icon: CheckCircle2, tone: "success" },
            { label: "Indicações no período", value: noPeriodo.length, icon: Users, tone: "primary" },
          ]}
          activeCount={(busca ? 1 : 0) + (status ? 1 : 0) + (parceiro ? 1 : 0)}
          onClear={() => { setBusca(""); setStatus(""); setParceiro(""); }}
        >
          <FilterBar>
            <FilterSearch value={busca} onChange={setBusca} placeholder="Buscar por indicador, indicado ou vendedor..." />
            <FilterSelect icon={UserPlus} value={parceiro} onChange={setParceiro} options={[...new Set(indicacoes.map((i) => i.referrer_name))].sort()} allLabel="Todos os indicadores" />
            <FilterChips value={status} onChange={setStatus} options={["Pendente", "Aprovada", "Paga", "Cancelada"]} />
          </FilterBar>
        </FinanceKpiFilter>

        <Card className="p-3 flex items-center justify-between gap-3 flex-wrap text-xs">
          <span className="text-[var(--color-text-muted)]">Valor padrão de comissão fixa para novos parceiros: <b className="text-[var(--color-text-primary)]">{formatCurrency(Number(appSettings?.[PADRAO]) || 0)}</b></span>
          {padrao === null ? <Button variant="outline" onClick={() => setPadrao(String(appSettings?.[PADRAO] || ""))} className={acao}>Editar</Button> : (
            <span className="flex items-center gap-2">
              <input autoFocus type="number" min="0" step="0.01" aria-label="Valor padrão" value={padrao} onChange={(e) => setPadrao(e.target.value)} className="w-28 h-7 rounded-lg border border-[var(--color-border-default)] bg-[var(--color-surface-sunken)] px-2" />
              <Button onClick={salvarPadrao} className={acao}>Salvar</Button>
              <Button variant="outline" onClick={() => setPadrao(null)} className={acao}>Cancelar</Button>
            </span>
          )}
        </Card>

        {erro && <p role="alert" className="text-xs text-danger">{erro}</p>}
        <Card className="overflow-x-auto p-0">
          {carregando ? <p className="p-10 text-center text-xs text-[var(--color-text-muted)]">Carregando...</p> : lista.length === 0 ? (
            <p className="p-10 text-center text-xs text-[var(--color-text-muted)]">Nenhuma comissão neste filtro. Os parceiros são cadastrados em Vendas › Parcerias e Indicações.</p>
          ) : (
            <Exibicao id="finance-indicacoes" natural="lista"><table className="w-full text-xs text-left">
              <thead className="bg-[var(--color-surface-sunken)] text-[var(--color-text-muted)] uppercase text-[10px] tracking-wider">
                <tr><th className="p-3">Indicador</th><th className="p-3">Indicado</th><th className="p-3">Vendedor</th><th className="p-3">Venda</th><th className="p-3">Comissão</th><th className="p-3">Status</th><th className="p-3 text-right">Ações</th></tr>
              </thead>
              <tbody className="divide-y divide-[var(--color-border-subtle)]">
                {lista.map((i) => {
                  const p = parceiroDe(i);
                  const aberta = i.status === "Pendente" || i.status === "Aprovada";
                  return (
                    <tr key={i.id}>
                      <td className="p-3"><b>{i.referrer_name}</b>{p?.pix_key && <button type="button" onClick={() => copiarPix(p.pix_key!)} className="flex items-center gap-1 text-[11px] text-[var(--color-text-muted)] hover:text-[var(--color-primary-blue)] cursor-pointer bg-transparent border-none p-0"><Copy className="w-3 h-3" /> Pix: {p.pix_key}</button>}</td>
                      <td className="p-3"><b>{i.referred_name}</b><br /><span className="text-[var(--color-text-muted)] font-mono">{dataBR(i.date_indicated)}</span></td>
                      <td className="p-3">{i.vendedor_nome || "—"}</td>
                      <td className="p-3">{situacaoDaVenda(leadDe(i))}</td>
                      <td className="p-3">
                        {aberta ? <input type="number" min="0" step="0.01" aria-label={`Comissão de ${i.referred_name}`} value={valores[i.id] ?? String(comissao(i))} onChange={(e) => setValores({ ...valores, [i.id]: e.target.value })} className="w-28 h-8 rounded-lg border border-[var(--color-border-default)] bg-[var(--color-surface-sunken)] px-2 font-mono" />
                          : <span className="font-mono font-bold">{formatCurrency(comissao(i))}</span>}
                        {p?.commission_type === "percentual" && <span className="block text-[10px] text-[var(--color-text-muted)]">{Number(p.commission_rate)}% da venda</span>}
                      </td>
                      <td className="p-3"><span className={`px-2 py-1 rounded-full text-[10px] font-bold ${COR[i.status]}`}>{i.status}</span>{i.date_paid && <span className="block text-[10px] text-[var(--color-text-muted)] mt-1">{dataBR(i.date_paid)}</span>}</td>
                      <td className="p-3 text-right whitespace-nowrap space-x-1">
                        {i.status === "Pendente" && <Button onClick={() => mudar(i, "Aprovada")} className={acao}>Aprovar</Button>}
                        {i.status === "Aprovada" && <Button onClick={() => mudar(i, "Paga")} className={acao}>Pagar</Button>}
                        {aberta ? <Button variant="outline" onClick={() => mudar(i, "Cancelada")} className={acao}>Cancelar</Button> : <Button variant="outline" onClick={() => mudar(i, "Pendente")} className={acao}>Reabrir</Button>}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table></Exibicao>
          )}
        </Card>
      </div>
    </PageContainer>
  );
}

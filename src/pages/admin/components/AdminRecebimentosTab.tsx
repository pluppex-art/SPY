import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { toast } from "sonner";
import { CalendarClock, CheckCircle2, ChevronLeft, ChevronRight, Link2, Pencil, Play, Plus, Settings2, Sparkles, Trash2, TrendingUp, Undo2, Wallet } from "lucide-react";
import { Card } from "../../../components/ui/card";
import { Button } from "../../../components/ui/button";
import { Badge } from "../../../components/ui/badge";
import { Modal } from "../../../components/ui/modal";
import { StatCard } from "../../../components/ui/stat-card";
import { HelpTip } from "../../../components/ui/help-tip";
import { confirmDialog } from "../../../components/ui/confirm-dialog";
import { PLUPPEX_TENANT_ID, supabase } from "../../../lib/supabase";
import { saasApi, STATUS_LABEL, type Plan } from "../../../lib/saasApi";
import { AdminAssinaturasTab } from "./AdminAssinaturasTab";
import { type Cliente, type Pagamento, CHAVE, alocar, detalheDoMes, brl, curtoMes, dataBR, mesAtual, pagamentosDoCliente, rotuloMes, rotuloOrigem, movimentoDoMes, normalizaNome, somaMeses, useGanhosDoCrm, usePagamentosAutomaticos, valorNoMes } from "./recebimentosCalculo";

export { type Cliente, CHAVE, brl, curtoMes, mesAtual, rotuloMes, somaMeses, valorNoMes };

function situacao(c: Cliente, m: string): { texto: string; tom: "success" | "info" | "warning" | "neutral" } {
  if (c.parceiro) return { texto: "Parceiro", tom: "info" };
  if (c.situacao === "cancelado") return { texto: "Cancelado", tom: "neutral" };
  if (c.situacao === "teste") return { texto: "Em teste", tom: "info" };
  if (c.situacao === "cheio") return { texto: "Valor cheio", tom: "success" };
  if (m === c.primeiroMes && c.primeiroMes < c.inicioCheio) return { texto: "Entra neste mês (teste)", tom: "info" };
  if (m === c.primeiroMes) return { texto: "Entra neste mês", tom: "info" };
  if (m === c.inicioCheio) return { texto: "Passa a pagar o valor cheio", tom: "warning" };
  if (c.fimMes && m === c.fimMes) return { texto: "Último mês", tom: "neutral" };
  return { texto: m < c.inicioCheio ? "Período de teste" : "Valor cheio", tom: "success" };
}

const vazio = (): Cliente => ({ id: crypto.randomUUID(), nome: "", primeiroMes: mesAtual(), valorPrimeiroMes: 0, inicioCheio: mesAtual(), valorMensal: 0, pagos: {} });
const input = "w-full rounded-lg border border-[var(--color-border-default)] bg-[var(--color-surface)] px-3 py-2 text-sm";

export function AdminRecebimentosTab() {
  const [clientes, setClientes] = useState<Cliente[]>([]);
  const [carregado, setCarregado] = useState(false);
  const [mes, setMes] = useState(mesAtual());
  const [edit, setEdit] = useState<Cliente | null>(null);
  const [empresas, setEmpresas] = useState<{ id: string; name: string }[]>([]);
  const [planos, setPlanos] = useState<Plan[]>([]);
  const [subs, setSubs] = useState<Record<string, { plan_id: string | null; status: string }>>({});
  const [usuarios, setUsuarios] = useState<Record<string, number>>({});
  const [gerir, setGerir] = useState<{ id: string; nome: string } | null>(null);
  const [regua, setRegua] = useState(false);
  const auto = usePagamentosAutomaticos();
  const { ganhos, lista: ganhosLista } = useGanhosDoCrm();
  const [leadsSoltos, setLeadsSoltos] = useState<Record<string, { name: string; status: string }>>({});
  useEffect(() => {
    const ids = clientes.map((c) => c.leadId).filter(Boolean) as string[];
    if (!ids.length || !supabase) return;
    void supabase.from("leads").select("id, name, status").in("id", ids).then(({ data }) => setLeadsSoltos(Object.fromEntries(((data as any[]) || []).map((l) => [l.id, { name: String(l.name || "").trim(), status: String(l.status || "") }]))));
  }, [clientes]);
  const [pagDe, setPagDe] = useState<string | null>(null);
  const [novoPag, setNovoPag] = useState({ valor: "", data: new Date().toISOString().slice(0, 10), origem: "Pix", obs: "" });

  const carregar = useCallback(async () => {
    if (!supabase) return;
    const [cfg, t, s, p] = await Promise.all([
      supabase.from("app_settings").select("value").eq("tenant_id", PLUPPEX_TENANT_ID).eq("key", CHAVE).maybeSingle(),
      supabase.from("tenants").select("id, name").is("deleted_at", null).order("name"),
      supabase.from("tenant_subscriptions").select("tenant_id, plan_id, status"),
      saasApi.plans().catch(() => [] as Plan[]),
    ]);
    setClientes(Array.isArray((cfg.data as any)?.value?.clientes) ? (cfg.data as any).value.clientes : []);
    setEmpresas(((t.data as any[]) || []).filter((x) => x.id !== PLUPPEX_TENANT_ID));
    setSubs(Object.fromEntries(((s.data as any[]) || []).map((x) => [x.tenant_id, { plan_id: x.plan_id, status: x.status }])));
    setPlanos(p);
    const u = await supabase.from("users").select("tenant_id, active, deleted_at").limit(5000);
    const cont: Record<string, number> = {};
    for (const x of (u.data as any[]) || []) if (x.tenant_id && x.active !== false && !x.deleted_at) cont[x.tenant_id] = (cont[x.tenant_id] ?? 0) + 1;
    setUsuarios(cont);
    setCarregado(true);
  }, []);
  useEffect(() => { void carregar(); }, [carregar]);

  const gravar = async (lista: Cliente[]) => {
    if (!supabase) return false;
    const { data: ja } = await supabase.from("app_settings").select("id").eq("tenant_id", PLUPPEX_TENANT_ID).eq("key", CHAVE).maybeSingle();
    const value = { clientes: lista };
    const r = ja?.id
      ? await supabase.from("app_settings").update({ value }).eq("id", ja.id)
      : await supabase.from("app_settings").insert({ key: CHAVE, value, tenant_id: PLUPPEX_TENANT_ID });
    if (r.error) { toast.error("Não consegui salvar. Tente de novo."); return false; }
    setClientes(lista);
    return true;
  };

  const aloc = useMemo(() => Object.fromEntries(clientes.map((c) => [c.id, alocar(c, pagamentosDoCliente(c, auto.porEmpresa, ganhos))])), [clientes, auto.porEmpresa, ganhos]);
  const semLigacao = useMemo(() => {
    const ligados = new Set(clientes.map((c) => c.leadGanhoId).filter(Boolean));
    return ganhosLista.filter((g) => !ligados.has(g.id)).map((g) => {
      const nome = normalizaNome(g.empresa || g.nome);
      const cliente = nome ? clientes.find((c) => !c.leadGanhoId && (normalizaNome(c.nome).includes(nome) || nome.includes(normalizaNome(c.nome)))) : undefined;
      const pags = cliente ? pagamentosDoCliente(cliente, auto.porEmpresa, {}) : [];
      const confere = !!cliente && (g.valor <= 0 || pags.length === 0 || pags.some((p) => Math.abs(p.valor - g.valor) < 0.01));
      return { g, cliente, confere };
    });
  }, [ganhosLista, clientes, auto.porEmpresa]);
  // Ligação automática: venda fechada do CRM com o mesmo nome de um cliente da lista e valor que confere (ou cliente sem pagamento) liga sozinha.
  const autoLigou = useRef(false);
  useEffect(() => {
    if (!carregado || autoLigou.current || !auto.pronto) return;
    const prontos = semLigacao.filter((x) => x.cliente && x.confere);
    if (!prontos.length) return;
    autoLigou.current = true;
    const porCliente = new Map(prontos.map((x) => [x.cliente!.id, x.g.id]));
    void gravar(clientes.map((x) => (porCliente.has(x.id) && !x.leadGanhoId ? { ...x, leadGanhoId: porCliente.get(x.id) } : x))).then((ok) => { if (ok) toast.success(`${porCliente.size} cliente(s) ligado(s) automaticamente ao CRM.`); });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [carregado, auto.pronto, semLigacao]);
  const doMes = useMemo(() => clientes
    .filter((c) => valorNoMes(c, mes) > 0 || c.primeiroMes === mes || c.parceiro)
    .map((c) => { const mov = movimentoDoMes(c, aloc[c.id] ?? alocar(c, []), mes); return { c, mov, valor: mov.previsto }; })
    .sort((a, b) => a.c.nome.localeCompare(b.c.nome, "pt-BR")), [clientes, mes, aloc]);
  const foraDaLista = useMemo(() => empresas.filter((e) => !clientes.some((c) => c.tenantId === e.id) && e.id !== "85917b01-b7c6-4ca6-95cb-6afe8393f72f"), [empresas, clientes]);
  // Como cada cliente está quitado: os pagamentos do checkout/Stripe/Pix chegam sozinhos; os registrados à mão somam.
  const previsto = doMes.reduce((t, x) => t + x.valor, 0);
  const recebido = doMes.reduce((t, x) => t + x.mov.recebido, 0);
  const entram = doMes.filter((x) => x.c.primeiroMes === mes);
  const passam = doMes.filter((x) => x.c.inicioCheio === mes && x.c.primeiroMes < mes);
  const proximos = useMemo(() => Array.from({ length: 6 }, (_, i) => {
    const m = somaMeses(mes, i + 1);
    const itens = clientes.map((c) => movimentoDoMes(c, aloc[c.id] ?? alocar(c, []), m)).filter((x) => x.previsto > 0);
    return { m, n: itens.length, total: itens.reduce((t, x) => t + x.previsto, 0) };
  }), [clientes, mes, aloc]);

  const num = (v: string) => Math.max(0, Number(v.replace("R$", "").replace(/\./g, "").replace(",", ".")) || 0);
  const registrarPagamento = async (c: Cliente) => {
    const valor = num(novoPag.valor);
    if (valor <= 0) return toast.error("Informe o valor recebido.");
    if (!novoPag.data) return toast.error("Informe a data.");
    const p: Pagamento = { id: crypto.randomUUID(), data: novoPag.data, valor, origem: novoPag.origem, obs: novoPag.obs.trim() || undefined };
    if (await gravar(clientes.map((x) => (x.id === c.id ? { ...x, pagamentos: [...(x.pagamentos ?? []), p] } : x)))) { toast.success("Pagamento registrado."); setNovoPag({ ...novoPag, valor: "", obs: "" }); }
  };
  const excluirAutomatico = async (c: Cliente, p: Pagamento) => {
    if (!(await confirmDialog({ title: "Excluir este pagamento da conta", description: `Os ${brl(p.valor)} de ${dataBR(p.data)} deixam de contar para ${c.nome}. Nada é apagado do histórico de cobrança ou do CRM; você pode restaurar depois.`, confirmText: "Excluir" }))) return;
    if (await gravar(clientes.map((x) => (x.id === c.id ? { ...x, ignorados: [...(x.ignorados ?? []), p.id] } : x)))) toast.success("Pagamento excluído da conta.");
  };
  const restaurarExcluidos = async (c: Cliente) => {
    if (await gravar(clientes.map((x) => (x.id === c.id ? { ...x, ignorados: undefined } : x)))) toast.success("Pagamentos restaurados.");
  };
  const removerPagamento = async (c: Cliente, id: string) => {
    if (!(await confirmDialog({ title: "Remover pagamento", description: "Remover este pagamento registrado à mão?" }))) return;
    await gravar(clientes.map((x) => (x.id === c.id ? { ...x, pagamentos: (x.pagamentos ?? []).filter((p) => p.id !== id) } : x)));
  };
  const remover = async (c: Cliente) => {
    if (!(await confirmDialog({ title: "Remover da lista", description: `Remover "${c.nome}" da lista de recebimentos? Isso não mexe na empresa nem na assinatura dela.` }))) return;
    if (await gravar(clientes.filter((x) => x.id !== c.id))) toast.success("Removido.");
  };
  const salvar = async () => {
    if (!edit) return;
    if (!edit.nome.trim()) return toast.error("Escolha ou escreva o nome do cliente.");
    if (!edit.parceiro && edit.valorMensal <= 0) return toast.error("Informe o valor mensal cheio.");
    if (edit.inicioCheio < edit.primeiroMes) return toast.error("O valor cheio não pode começar antes do primeiro mês.");
    const existe = clientes.some((x) => x.id === edit.id);
    if (await gravar(existe ? clientes.map((x) => (x.id === edit.id ? edit : x)) : [...clientes, edit])) { toast.success("Salvo."); setEdit(null); }
  };
  const escolherEmpresa = (id: string) => {
    const e = empresas.find((x) => x.id === id);
    const plano = planos.find((p) => p.id === subs[id]?.plan_id);
    setEdit((c) => c && ({ ...c, tenantId: id || undefined, nome: e?.name ?? c.nome, valorMensal: c.valorMensal || (plano ? plano.price_cents / 100 : 0) }));
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-1 rounded-xl bg-[var(--color-surface-sunken)] p-1">
          <Button variant="ghost" size="icon" onClick={() => setMes(somaMeses(mes, -1))} aria-label="Mês anterior"><ChevronLeft className="w-4 h-4" /></Button>
          <span className="px-3 text-sm font-black capitalize min-w-[150px] text-center text-[var(--color-text-primary)]">{rotuloMes(mes)}</span>
          <Button variant="ghost" size="icon" onClick={() => setMes(somaMeses(mes, 1))} aria-label="Próximo mês"><ChevronRight className="w-4 h-4" /></Button>
          {mes !== mesAtual() && <Button variant="ghost" onClick={() => setMes(mesAtual())} className="h-8 px-3 text-xs font-bold">Este mês</Button>}
        </div>
        <div className="flex items-center gap-2">
          <Button variant="outline" disabled={regua} onClick={async () => { setRegua(true); try { const r = await saasApi.tick(); toast.success(`Régua executada: ${r.changed} assinatura(s) mudaram de situação.`); await carregar(); } catch (e: any) { toast.error(e?.message || "Falha ao rodar a régua."); } finally { setRegua(false); } }} className="h-9 px-3 text-xs font-bold gap-1.5" title="Confere vencimentos e atualiza a situação das assinaturas"><Play className="w-3.5 h-3.5" /> Rodar régua de cobrança</Button>
          <Button onClick={() => setEdit(vazio())} className="h-9 px-4 text-xs font-bold gap-1.5"><Plus className="w-3.5 h-3.5" /> Adicionar cliente</Button>
        </div>
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        <StatCard icon={Wallet} color="#3b82f6" label="Previsto no mês" value={brl(previsto)} sub={`${doMes.filter((x) => x.valor > 0).length} cliente(s) pagando`} hint="Soma do que cada cliente deve pagar neste mês: o valor de teste para quem ainda está no primeiro período e o valor cheio para os demais." />
        <StatCard icon={CheckCircle2} color="#10b981" label="Recebido" value={brl(recebido)} sub={previsto > 0 ? `${Math.round((recebido / previsto) * 100)}% do previsto` : "—"} hint="Soma dos clientes marcados como pagos neste mês." />
        <StatCard icon={CalendarClock} color="#f59e0b" label="A receber" value={brl(previsto - recebido)} sub={`${doMes.filter((x) => x.mov.previsto > x.mov.recebido).length} ainda não pagaram`} hint="O que ainda falta cair neste mês." />
        <StatCard icon={Sparkles} color="#6366f1" label="Entram / passam ao cheio" value={`${entram.length} / ${passam.length}`} sub={passam.length ? `+${brl(passam.reduce((t, x) => t + x.valor - x.c.valorPrimeiroMes, 0))} de aumento` : "neste mês"} hint="Clientes que começam a pagar neste mês, e clientes que saem do período de teste e passam a pagar o valor cheio." />
      </div>

      <Card className="overflow-hidden">
        <div className="px-4 py-3 border-b border-[var(--color-border-default)] flex items-center gap-2">
          <h3 className="text-sm font-black text-[var(--color-text-primary)]">Quem paga em {rotuloMes(mes)}</h3>
          <HelpTip label="Como funciona">Cada cliente tem o mês em que começa a pagar, quanto paga no primeiro período (ex.: teste de R$ 300) e o mês em que passa ao valor cheio. A lista de cada mês é calculada a partir disso. Use "Marcar como pago" quando o dinheiro cair.</HelpTip>
        </div>
        {!carregado ? <p className="p-6 text-sm text-[var(--color-text-muted)]">Carregando…</p>
          : doMes.length === 0 ? <p className="p-8 text-sm text-center text-[var(--color-text-muted)]">{clientes.length === 0 ? "Nenhum cliente na lista ainda. Clique em “Adicionar cliente” e informe quando começa a pagar e quanto." : "Ninguém tem cobrança neste mês."}</p>
          : (
            <div className="overflow-x-auto">
              <table className="w-full text-xs min-w-[860px]">
                <thead className="bg-[var(--color-surface-sunken)] text-[10px] uppercase tracking-wider text-[var(--color-text-faint)]">
                  <tr><th className="py-2.5 px-4 text-left">Cliente</th><th className="py-2.5 px-3 text-left">Situação</th><th className="py-2.5 px-3 text-left">Assinatura</th><th className="py-2.5 px-3 text-right">Valor</th><th className="py-2.5 px-3 text-left">Pagamento</th><th className="py-2.5 px-3 text-right">Ações</th></tr>
                </thead>
                <tbody className="divide-y divide-[var(--color-border-subtle,var(--color-border-default))]">
                  {doMes.map(({ c, valor, mov }) => {
                    const s = situacao(c, mes);
                    return (
                      <tr key={c.id}>
                        <td className="py-3 px-4">{(() => { const dono = (c.contato || (c.leadGanhoId ? ganhos[c.leadGanhoId]?.nome : "") || (c.leadId ? leadsSoltos[c.leadId]?.name : "") || "").trim(); return dono ? <><span className="font-bold text-[var(--color-text-primary)] block">{dono}</span><span className="text-[11px] font-semibold text-[var(--color-text-secondary,var(--color-text-muted))] block">{c.nome}</span></> : <span className="font-bold text-[var(--color-text-primary)] block">{c.nome}</span>; })()}{c.tenantId && (() => { const lim = planos.find((p) => p.id === subs[c.tenantId!]?.plan_id)?.limits?.users; const n = usuarios[c.tenantId!] ?? 0; return <span className="text-[10px] text-[var(--color-text-muted)] block" title="Usuários ativos da empresa e o limite do plano dela">{n} usuário(s) em uso{lim ? ` de ${lim} do plano` : ""}</span>; })()}{c.leadGanhoId && ganhos[c.leadGanhoId] ? <span className="text-[10px] text-emerald-500 block">CRM: {c.contrato ? "contrato" : "venda"} de {brl(ganhos[c.leadGanhoId].valor)}{ganhos[c.leadGanhoId].data ? ` fechada em ${dataBR(ganhos[c.leadGanhoId].data)}` : ""}</span> : c.leadId && leadsSoltos[c.leadId] ? <span className="text-[10px] text-[var(--color-primary-blue)] block">CRM: lead “{leadsSoltos[c.leadId].name}” em {leadsSoltos[c.leadId].status} (ainda não é venda fechada)</span> : !c.parceiro && <span className="text-[10px] text-amber-500 block">Sem venda do CRM ligada</span>}{c.obs && <span className="text-[10px] text-[var(--color-text-muted)] block truncate max-w-[260px]">{c.obs}</span>}</td>
                        <td className="py-3 px-3"><Badge variant={s.tom}>{s.texto}</Badge>{m_proximo(c, mes) && <span className="block text-[10px] text-[var(--color-text-muted)] mt-1">{m_proximo(c, mes)}</span>}</td>
                        <td className="py-3 px-3">{c.tenantId ? <AssinaturaDaEmpresa sub={subs[c.tenantId]} plano={planos.find((p) => p.id === subs[c.tenantId!]?.plan_id)?.name} onGerir={() => setGerir({ id: c.tenantId!, nome: c.nome })} /> : <span className="text-[var(--color-text-faint)]">—</span>}</td>
                        <td className="py-3 px-3 text-right tabular-nums font-black text-[var(--color-text-primary)]">{brl(valor)}{mov.adiantado > 0 && <span className="block text-[10px] font-normal text-[var(--color-text-muted)]">inclui {brl(mov.adiantado)} de meses adiantados</span>}{mov.jaPagoEm && <span className="block text-[10px] font-normal text-[var(--color-text-muted)]">já pago em {curtoMes(mov.jaPagoEm)}</span>}{(() => { const d = detalheDoMes(c, mes); return d && !mov.jaPagoEm ? <span className="block text-[10px] font-normal text-[var(--color-text-muted)]">mensalidade {brl(d.mensal)}{d.impl > 0 ? ` + implementação ${brl(d.impl)} (${d.parcela}/${d.parcelas})` : ""}</span> : null; })()}</td>
                        <td className="py-3 px-3">{(() => { const a = aloc[c.id]; const pg = a?.pagos[mes]; return c.parceiro ? (
                          <span className="text-[var(--color-text-muted)] font-bold block">Parceiro · sem cobrança</span>
                        ) : pg ? (
                          <><span className="text-emerald-500 font-bold block">{pg.adiantado ? "Pago adiantado" : "Pago"}{pg.data ? ` em ${dataBR(pg.data)}` : ""}</span><span className="text-[10px] text-[var(--color-text-muted)] block">{rotuloOrigem(pg.origem)}</span></>
                        ) : (
                          <><span className="text-amber-500 font-bold block">A receber</span>{a && a.parcial > 0 && <span className="text-[10px] text-[var(--color-text-muted)] block">já entrou {brl(a.parcial)}</span>}</>
                        ); })()}
                          {(() => { const a = aloc[c.id]; return a?.pagoAte && a.pagoAte > mes ? <span className="text-[10px] text-[var(--color-primary-blue)] block mt-0.5">Pago até {curtoMes(a.pagoAte)}{a.voltaEm ? ` · volta a cobrar em ${curtoMes(a.voltaEm)}` : ""}</span> : null; })()}</td>
                        <td className="py-3 px-3">
                          <div className="flex items-center justify-end gap-1">
                            <Button variant="outline" onClick={() => { setPagDe(c.id); setNovoPag({ valor: String(valor).replace(".", ","), data: new Date().toISOString().slice(0, 10), origem: "Pix", obs: "" }); }} className="h-8 px-2.5 text-[11px] font-bold gap-1"><Wallet className="w-3.5 h-3.5" /> Pagamentos{pagamentosDoCliente(c, auto.porEmpresa, ganhos).length ? ` (${pagamentosDoCliente(c, auto.porEmpresa, ganhos).length})` : ""}</Button>
                            <Button variant="ghost" size="icon" onClick={() => setEdit(c)} aria-label="Editar"><Pencil className="w-3.5 h-3.5" /></Button>
                            <Button variant="ghost" size="icon" onClick={() => void remover(c)} aria-label="Remover" className="hover:text-rose-500"><Trash2 className="w-3.5 h-3.5" /></Button>
                          </div>
                        </td>
                      </tr>);
                  })}
                </tbody>
                <tfoot><tr className="bg-[var(--color-surface-sunken)] font-black text-[var(--color-text-primary)]"><td className="py-3 px-4" colSpan={3}>Total do mês</td><td className="py-3 px-3 text-right tabular-nums">{brl(previsto)}</td><td className="py-3 px-3 text-emerald-500" colSpan={2}>{brl(recebido)} recebido · {brl(previsto - recebido)} a receber</td></tr></tfoot>
              </table>
            </div>)}
      </Card>

      {carregado && semLigacao.length > 0 && (
        <Card className="p-4 sm:p-5">
          <h3 className="text-sm font-black text-[var(--color-text-primary)] mb-1">Vendas fechadas no CRM sem ligação ({semLigacao.length})</h3>
          <p className="text-[11px] text-[var(--color-text-muted)] mb-3">Toda venda fechada (Ganho) no CRM do SPY deve estar ligada a um cliente desta lista: o valor e a data do fechamento vêm de lá. Ligue ou adicione cada uma.</p>
          <ul className="divide-y divide-[var(--color-border-subtle,var(--color-border-default))]">
            {semLigacao.map(({ g, cliente, confere }) => (
              <li key={g.id} className="py-2 flex flex-wrap items-center gap-3">
                <span className="font-bold text-xs text-[var(--color-text-primary)] flex-1 min-w-[180px]">{g.nome && g.empresa ? `${g.nome} · ${g.empresa}` : g.empresa || g.nome}<span className="block text-[10px] font-normal text-[var(--color-text-muted)]">{brl(g.valor)}{g.data ? ` · fechada em ${dataBR(g.data)}` : ""}</span></span>
                {cliente ? (confere
                  ? <Button variant="outline" onClick={async () => { if (await gravar(clientes.map((x) => (x.id === cliente.id ? { ...x, leadGanhoId: g.id } : x)))) toast.success("Ligado ao CRM."); }} className="h-8 px-2.5 text-[11px] font-bold gap-1"><Link2 className="w-3.5 h-3.5" /> Ligar a {cliente.nome}</Button>
                  : <Button variant="outline" onClick={async () => { if (await gravar(clientes.map((x) => (x.id === cliente.id ? { ...x, leadGanhoId: g.id, contrato: true } : x)))) toast.success("Ligado como contrato: o valor do CRM é o total; o pago entra como entrada/parcelas."); }} title={`O valor do CRM (${brl(g.valor)}) é o total do contrato; o cliente pagou só uma parte (entrada)`} className="h-8 px-2.5 text-[11px] font-bold gap-1"><Link2 className="w-3.5 h-3.5" /> Ligar a {cliente.nome} como contrato</Button>)
                : <Button variant="outline" onClick={() => setEdit({ ...vazio(), nome: g.empresa || g.nome, leadGanhoId: g.id, primeiroMes: (g.data || mesAtual()).slice(0, 7), inicioCheio: somaMeses((g.data || mesAtual()).slice(0, 7), 1), valorPrimeiroMes: g.valor, valorMensal: 985 })} className="h-8 px-2.5 text-[11px] font-bold gap-1"><Plus className="w-3.5 h-3.5" /> Adicionar à lista</Button>}
              </li>))}
          </ul>
        </Card>)}

      {carregado && foraDaLista.length > 0 && (
        <Card className="p-4 sm:p-5">
          <h3 className="text-sm font-black text-[var(--color-text-primary)] mb-1">Empresas fora da lista de cobrança ({foraDaLista.length})</h3>
          <p className="text-[11px] text-[var(--color-text-muted)] mb-3">Estão no SPY mas ainda não têm valor combinado aqui. Adicione para entrarem nos meses, ou gerencie só a assinatura.</p>
          <ul className="divide-y divide-[var(--color-border-subtle,var(--color-border-default))]">
            {foraDaLista.map((e) => (
              <li key={e.id} className="py-2 flex flex-wrap items-center gap-3">
                <span className="font-bold text-xs text-[var(--color-text-primary)] flex-1 min-w-[160px]">{e.name}</span>
                <AssinaturaDaEmpresa sub={subs[e.id]} plano={planos.find((p) => p.id === subs[e.id]?.plan_id)?.name} onGerir={() => setGerir({ id: e.id, nome: e.name })} />
                <Button variant="outline" onClick={() => setEdit({ ...vazio(), tenantId: e.id, nome: e.name, valorMensal: (planos.find((p) => p.id === subs[e.id]?.plan_id)?.price_cents ?? 0) / 100 })} className="h-8 px-2.5 text-[11px] font-bold gap-1"><Plus className="w-3.5 h-3.5" /> Adicionar à lista</Button>
              </li>))}
          </ul>
        </Card>)}

      <Modal isOpen={!!pagDe} onClose={() => setPagDe(null)} title={`Pagamentos · ${clientes.find((c) => c.id === pagDe)?.nome ?? ""}`} maxWidth="max-w-2xl">
        {(() => {
          const c = clientes.find((x) => x.id === pagDe);
          if (!c) return null;
          const lista = pagamentosDoCliente(c, auto.porEmpresa, ganhos);
          const a = alocar(c, lista);
          return (
            <div className="space-y-4">
              <div className="grid grid-cols-3 gap-3 text-xs">
                <div className="rounded-xl bg-[var(--color-surface-sunken)] p-3"><span className="text-[10px] uppercase font-black tracking-wider text-[var(--color-text-faint)] block">Total recebido</span><span className="text-base font-black text-emerald-500">{brl(a.recebido)}</span></div>
                <div className="rounded-xl bg-[var(--color-surface-sunken)] p-3"><span className="text-[10px] uppercase font-black tracking-wider text-[var(--color-text-faint)] block">Pago até</span><span className="text-base font-black text-[var(--color-text-primary)]">{a.pagoAte ? curtoMes(a.pagoAte) : "—"}</span></div>
                <div className="rounded-xl bg-[var(--color-surface-sunken)] p-3"><span className="text-[10px] uppercase font-black tracking-wider text-[var(--color-text-faint)] block">Volta a cobrar</span><span className="text-base font-black text-[var(--color-text-primary)]">{a.voltaEm ? curtoMes(a.voltaEm) : a.pagoAte ? "—" : curtoMes(c.primeiroMes)}</span></div>
              </div>
              {c.contrato && !c.proposta && c.leadGanhoId && ganhos[c.leadGanhoId] && (
                <div className="rounded-xl border border-[var(--color-border-default)] p-3 text-xs space-y-1">
                  <h4 className="text-[10px] font-black uppercase tracking-wider text-[var(--color-text-muted)] mb-1">Contrato (CRM)</h4>
                  <p className="m-0 flex justify-between"><span>Valor total do contrato</span><b className="tabular-nums">{brl(ganhos[c.leadGanhoId].valor)}</b></p>
                  <p className="m-0 flex justify-between"><span>Já recebido (entrada e parcelas)</span><b className="tabular-nums text-emerald-500">{brl(a.recebido)}</b></p>
                  <p className="m-0 flex justify-between"><span>Falta receber do contrato</span><b className="tabular-nums text-amber-500">{brl(Math.max(0, ganhos[c.leadGanhoId].valor - a.recebido))}</b></p>
                </div>)}
              {c.proposta && (
                <div className="rounded-xl border border-[var(--color-border-default)] p-3 text-xs space-y-1">
                  <h4 className="text-[10px] font-black uppercase tracking-wider text-[var(--color-text-muted)] mb-1">Proposta</h4>
                  <p className="m-0 flex justify-between"><span>Total da proposta</span><b className="tabular-nums">{brl(c.proposta.total)}</b></p>
                  <p className="m-0 flex justify-between"><span>Mensalidade (valor cheio)</span><b className="tabular-nums">{brl(c.proposta.mensalidade)}</b></p>
                  {c.proposta.implementacao > 0 && <p className="m-0 flex justify-between"><span>Implementação, parcelada em {c.proposta.parcelas}×</span><b className="tabular-nums">{brl(c.proposta.implementacao)} · {brl(c.proposta.implementacao / Math.max(1, c.proposta.parcelas))} por mês</b></p>}
                  <p className="m-0 flex justify-between"><span>Já recebido</span><b className="tabular-nums text-emerald-500">{brl(a.recebido)}</b></p>
                  <p className="m-0 flex justify-between"><span>Falta receber da proposta</span><b className="tabular-nums text-amber-500">{brl(Math.max(0, c.proposta.total - a.recebido))}</b></p>
                </div>)}
              {a.sobra > 0 && <p className="text-[11px] text-[var(--color-text-muted)]">Sobraram {brl(a.sobra)} de adiantamento, que ainda não fecham o mês seguinte.</p>}
              <div>
                <h4 className="text-[10px] font-black uppercase tracking-wider text-[var(--color-text-muted)] mb-2">Pagamentos recebidos</h4>
                {lista.length === 0 ? <p className="text-xs text-[var(--color-text-muted)]">Nenhum pagamento ainda. Os do checkout, Stripe e Pix aparecem aqui sozinhos; os outros você registra abaixo.</p> : (
                  <ul className="divide-y divide-[var(--color-border-subtle,var(--color-border-default))]">
                    {lista.map((p) => (
                      <li key={p.id} className="py-2 flex items-center gap-3 text-xs">
                        <span className="w-20 text-[var(--color-text-muted)] shrink-0">{dataBR(p.data)}</span>
                        <span className="font-black tabular-nums text-[var(--color-text-primary)] w-28 shrink-0">{brl(p.valor)}</span>
                        <span className="flex-1 min-w-0 truncate text-[var(--color-text-muted)]">{p.auto ? <Badge variant="success">automático</Badge> : <Badge variant="neutral">à mão</Badge>} <span className="ml-1">{rotuloOrigem(p.origem)}{p.obs ? ` · ${p.obs}` : ""}</span></span>
                        <Button variant="ghost" size="icon" onClick={() => void (p.auto ? excluirAutomatico(c, p) : removerPagamento(c, p.id))} aria-label="Excluir pagamento" className="hover:text-rose-500"><Trash2 className="w-3.5 h-3.5" /></Button>
                      </li>))}
                  </ul>)}
                {(c.ignorados?.length ?? 0) > 0 && <p className="text-[11px] text-[var(--color-text-muted)] mt-2">{c.ignorados!.length} pagamento(s) excluído(s) desta conta. <button type="button" className="underline cursor-pointer" onClick={() => void restaurarExcluidos(c)}>Restaurar</button></p>}
              </div>
              <div className="rounded-xl border border-[var(--color-border-default)] p-3 space-y-3">
                <h4 className="text-[10px] font-black uppercase tracking-wider text-[var(--color-text-muted)]">Registrar um pagamento recebido por fora</h4>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                  <input className={input} inputMode="decimal" placeholder="Valor (R$)" value={novoPag.valor} onChange={(e) => setNovoPag({ ...novoPag, valor: e.target.value })} />
                  <input className={input} type="date" value={novoPag.data} onChange={(e) => setNovoPag({ ...novoPag, data: e.target.value })} />
                  <select className={input} value={novoPag.origem} onChange={(e) => setNovoPag({ ...novoPag, origem: e.target.value })}>{["Pix", "Transferência", "Contrato", "Boleto", "Cartão", "Outro"].map((o) => <option key={o}>{o}</option>)}</select>
                  <input className={input} placeholder="Observação" value={novoPag.obs} onChange={(e) => setNovoPag({ ...novoPag, obs: e.target.value })} />
                </div>
                <p className="text-[11px] text-[var(--color-text-muted)]">Um valor maior que a mensalidade (ex.: R$ 11.000) quita vários meses de uma vez, e a tela mostra até quando está pago e quando volta a cobrar.</p>
                <div className="flex justify-end"><Button onClick={() => void registrarPagamento(c)} className="h-9 px-4 text-xs font-bold">Registrar pagamento</Button></div>
              </div>
            </div>);
        })()}
      </Modal>

      <Modal isOpen={!!gerir} onClose={() => setGerir(null)} title={`Assinatura · ${gerir?.nome ?? ""}`} maxWidth="max-w-4xl">
        {gerir && <AdminAssinaturasTab soEmpresa={gerir.id} aoMudar={() => void carregar()} />}
      </Modal>

      <Card className="p-4 sm:p-5">
        <h3 className="text-sm font-black text-[var(--color-text-primary)] flex items-center gap-2 mb-3"><TrendingUp className="w-4 h-4 text-[var(--color-primary-blue)]" /> Próximos meses</h3>
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
          {proximos.map((p) => (
            <button key={p.m} type="button" onClick={() => setMes(p.m)} className="text-left rounded-xl border border-[var(--color-border-default)] p-3 hover:border-[var(--color-primary-blue)]/50 cursor-pointer">
              <span className="text-[10px] font-black uppercase tracking-wider text-[var(--color-text-faint)] block">{curtoMes(p.m)}</span>
              <span className="text-base font-black tabular-nums text-[var(--color-text-primary)] block">{brl(p.total)}</span>
              <span className="text-[10px] text-[var(--color-text-muted)]">{p.n} cliente(s)</span>
            </button>))}
        </div>
      </Card>

      <Modal isOpen={!!edit} onClose={() => setEdit(null)} title={edit && clientes.some((x) => x.id === edit.id) ? "Editar cliente" : "Adicionar cliente"} maxWidth="max-w-lg">
        {edit && (
          <div className="space-y-4">
            <div>
              <label className="text-[10px] font-bold uppercase tracking-wider text-[var(--color-text-muted)] block mb-1">Empresa no SPY (opcional)</label>
              <select className={input} value={edit.tenantId ?? ""} onChange={(e) => escolherEmpresa(e.target.value)}>
                <option value="">Outro cliente (digitar o nome)</option>
                {empresas.map((e) => <option key={e.id} value={e.id}>{e.name}</option>)}
              </select>
            </div>
            <div>
              <label className="text-[10px] font-bold uppercase tracking-wider text-[var(--color-text-muted)] block mb-1">Nome do cliente</label>
              <input className={input} value={edit.nome} onChange={(e) => setEdit({ ...edit, nome: e.target.value })} placeholder="Ex.: Luminar loja elétrica" />
            </div>
            <div>
              <label className="text-[10px] font-bold uppercase tracking-wider text-[var(--color-text-muted)] block mb-1">Situação do cliente</label>
              <select className={input} value={edit.parceiro ? "parceiro" : edit.situacao ?? ""} onChange={(e) => { const v = e.target.value; setEdit({ ...edit, parceiro: v === "parceiro" ? true : undefined, situacao: v === "teste" || v === "cheio" || v === "cancelado" ? v : undefined, ...(v === "parceiro" ? { valorPrimeiroMes: 0, valorMensal: 0 } : {}) }); }}>
                <option value="">Automática (pelas datas e valores)</option>
                <option value="teste">Em teste</option>
                <option value="cheio">Valor cheio</option>
                <option value="parceiro">Parceiro (não paga mensalidade)</option>
                <option value="cancelado">Cancelado (para de cobrar)</option>
              </select>
            </div>
            <div>
              <label className="text-[10px] font-bold uppercase tracking-wider text-[var(--color-text-muted)] block mb-1">Responsável / dono (aparece como principal)</label>
              <input className={input} value={edit.contato ?? ""} onChange={(e) => setEdit({ ...edit, contato: e.target.value || undefined })} placeholder="Ex.: Sidnei" />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div><label className="text-[10px] font-bold uppercase tracking-wider text-[var(--color-text-muted)] block mb-1">Começa a pagar em</label><input type="month" className={input} value={edit.primeiroMes} onChange={(e) => setEdit({ ...edit, primeiroMes: e.target.value, inicioCheio: edit.inicioCheio < e.target.value ? e.target.value : edit.inicioCheio })} /></div>
              <div><label className="text-[10px] font-bold uppercase tracking-wider text-[var(--color-text-muted)] block mb-1">Paga no primeiro período (R$)</label><input inputMode="decimal" className={input} value={edit.valorPrimeiroMes || ""} onChange={(e) => setEdit({ ...edit, valorPrimeiroMes: num(e.target.value) })} placeholder="Ex.: 300" /></div>
              <div><label className="text-[10px] font-bold uppercase tracking-wider text-[var(--color-text-muted)] block mb-1">Passa ao valor cheio em</label><input type="month" className={input} value={edit.inicioCheio} min={edit.primeiroMes} onChange={(e) => setEdit({ ...edit, inicioCheio: e.target.value })} /></div>
              <div><label className="text-[10px] font-bold uppercase tracking-wider text-[var(--color-text-muted)] block mb-1">Valor mensal cheio (R$)</label><input inputMode="decimal" className={input} value={edit.valorMensal || ""} onChange={(e) => setEdit({ ...edit, valorMensal: num(e.target.value) })} placeholder="Ex.: 985" /></div>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div><label className="text-[10px] font-bold uppercase tracking-wider text-[var(--color-text-muted)] block mb-1">Último mês cobrado (se sair)</label><input type="month" className={input} value={edit.fimMes ?? ""} onChange={(e) => setEdit({ ...edit, fimMes: e.target.value || undefined })} /></div>
              <div><label className="text-[10px] font-bold uppercase tracking-wider text-[var(--color-text-muted)] block mb-1">Observação</label><input className={input} value={edit.obs ?? ""} onChange={(e) => setEdit({ ...edit, obs: e.target.value })} placeholder="Ex.: teste da Aurora" /></div>
            </div>
            <div>
              <label className="text-[10px] font-bold uppercase tracking-wider text-[var(--color-text-muted)] block mb-1">Venda fechada no CRM (Ganho)</label>
              <select className={input} value={edit.leadGanhoId ?? ""} onChange={(e) => setEdit({ ...edit, leadGanhoId: e.target.value || undefined })}>
                <option value="">Sem venda ligada</option>
                {ganhosLista.map((g) => <option key={g.id} value={g.id}>{(g.empresa || g.nome)} · {brl(g.valor)}{g.data ? ` · ${dataBR(g.data)}` : ""}</option>)}
              </select>
              <p className="text-[11px] text-[var(--color-text-muted)] mt-1">O valor vendido entra como recebido na data do fechamento e quita os meses a partir do primeiro. Use para quem pagou de uma vez (ex.: 12 meses direto).</p>
            </div>
            <div className="rounded-xl border border-[var(--color-border-default)] p-3 space-y-2">
              <p className="text-[10px] font-black uppercase tracking-wider text-[var(--color-text-muted)] m-0">Proposta (opcional): separa mensalidade e implementação</p>
              <div className="grid grid-cols-2 gap-3">
                {([["total", "Total da proposta (R$)"], ["mensalidade", "Mensalidade, valor cheio (R$)"], ["implementacao", "Implementação total (R$)"], ["parcelas", "Parcelas da implementação"]] as const).map(([k, rot]) => (
                  <div key={k}><label className="text-[10px] font-bold uppercase tracking-wider text-[var(--color-text-muted)] block mb-1">{rot}</label>
                    <input inputMode="decimal" className={input} value={edit.proposta?.[k] || ""} onChange={(e) => { const v = num(e.target.value); const base = edit.proposta ?? { total: 0, mensalidade: 0, implementacao: 0, parcelas: 12 }; const nova = { ...base, [k]: v }; setEdit({ ...edit, proposta: nova.total || nova.mensalidade || nova.implementacao ? nova : undefined }); }} /></div>))}
              </div>
            </div>
            <p className="text-[11px] text-[var(--color-text-muted)]">Sem período de teste? Deixe “Passa ao valor cheio” no mesmo mês de “Começa a pagar” e o primeiro valor é ignorado.</p>
            <div className="flex justify-end gap-2 pt-2 border-t border-[var(--color-border-default)]">
              <Button variant="outline" onClick={() => setEdit(null)} className="h-9 text-xs font-bold">Cancelar</Button>
              <Button onClick={() => void salvar()} className="h-9 px-5 text-xs font-bold">Salvar</Button>
            </div>
          </div>)}
      </Modal>
    </div>
  );
}

/** Plano e situação da assinatura da empresa, com atalho para gerenciar. */
function AssinaturaDaEmpresa({ sub, plano, onGerir }: { sub?: { plan_id: string | null; status: string }; plano?: string; onGerir: () => void }) {
  const tom = sub ? ({ active: "success", trial: "info", past_due: "warning", suspended: "destructive", canceled: "destructive" } as const)[sub.status as "active"] ?? "neutral" : "neutral";
  return (
    <button type="button" onClick={onGerir} title="Gerenciar a assinatura (plano, situação, teto de IA, cobrança)" className="flex items-center gap-1.5 text-left cursor-pointer group">
      <Badge variant={tom}>{sub ? STATUS_LABEL[sub.status] ?? sub.status : "Sem assinatura"}</Badge>
      {plano && <span className="text-[10px] text-[var(--color-text-muted)] max-w-[110px] truncate">{plano}</span>}
      <Settings2 className="w-3.5 h-3.5 text-[var(--color-text-faint)] group-hover:text-[var(--color-primary-blue)]" />
    </button>
  );
}

/** Aviso curto sobre o mês seguinte: "No mês que vem passa a pagar R$ 985,00". */
function m_proximo(c: Cliente, m: string): string {
  const prox = somaMeses(m, 1);
  if (c.inicioCheio === prox && m >= c.primeiroMes && m < c.inicioCheio) return `${curtoMes(prox)}: passa a pagar ${brl(c.valorMensal)}`;
  if (c.fimMes === m) return "Não renova no mês seguinte";
  return "";
}

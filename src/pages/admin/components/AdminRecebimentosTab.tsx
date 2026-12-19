import { useCallback, useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import { CalendarClock, CheckCircle2, ChevronLeft, ChevronRight, Pencil, Play, Plus, Settings2, Sparkles, Trash2, TrendingUp, Undo2, Wallet } from "lucide-react";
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

/** Um cliente que paga o SPY. Os valores são em reais; os meses, "AAAA-MM". */
export type Cliente = {
  id: string;
  nome: string;
  tenantId?: string;
  /** primeiro mês em que paga alguma coisa (ex.: o mês de teste, R$ 300) */
  primeiroMes: string;
  valorPrimeiroMes: number;
  /** mês em que passa a pagar o valor cheio */
  inicioCheio: string;
  valorMensal: number;
  /** último mês cobrado, se o cliente sair */
  fimMes?: string;
  /** mês -> dia em que o pagamento caiu ("AAAA-MM-DD") */
  pagos: Record<string, string>;
  obs?: string;
};

export const CHAVE = "integracoes_recebimentos_master"; // "integracoes_*" só admin/master enxerga
const MESES = ["janeiro", "fevereiro", "março", "abril", "maio", "junho", "julho", "agosto", "setembro", "outubro", "novembro", "dezembro"];
export const brl = (v: number) => v.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
export const mesAtual = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`; };
export const somaMeses = (m: string, n: number) => { const [a, b] = m.split("-").map(Number); const d = new Date(a, b - 1 + n, 1); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`; };
export const rotuloMes = (m: string) => { const [a, b] = m.split("-").map(Number); return `${MESES[b - 1]} de ${a}`; };
export const curtoMes = (m: string) => { const [a, b] = m.split("-").map(Number); return `${MESES[b - 1].slice(0, 3)}/${String(a).slice(2)}`; };
const dataBR = (iso: string) => iso.split("-").reverse().join("/");

/** O que o cliente deve pagar no mês (0 = nada: ainda não começou ou já saiu). */
export function valorNoMes(c: Cliente, m: string): number {
  if (m < c.primeiroMes || (c.fimMes && m > c.fimMes)) return 0;
  return m < c.inicioCheio ? c.valorPrimeiroMes : c.valorMensal;
}
function situacao(c: Cliente, m: string): { texto: string; tom: "success" | "info" | "warning" | "neutral" } {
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
  const [gerir, setGerir] = useState<{ id: string; nome: string } | null>(null);
  const [regua, setRegua] = useState(false);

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

  const doMes = useMemo(() => clientes
    .map((c) => ({ c, valor: valorNoMes(c, mes) }))
    .filter((x) => x.valor > 0 || x.c.primeiroMes === mes)
    .sort((a, b) => a.c.nome.localeCompare(b.c.nome, "pt-BR")), [clientes, mes]);
  const foraDaLista = useMemo(() => empresas.filter((e) => !clientes.some((c) => c.tenantId === e.id) && e.id !== "85917b01-b7c6-4ca6-95cb-6afe8393f72f"), [empresas, clientes]);
  const previsto = doMes.reduce((t, x) => t + x.valor, 0);
  const recebido = doMes.filter((x) => x.c.pagos[mes]).reduce((t, x) => t + x.valor, 0);
  const entram = doMes.filter((x) => x.c.primeiroMes === mes);
  const passam = doMes.filter((x) => x.c.inicioCheio === mes && x.c.primeiroMes < mes);
  const proximos = useMemo(() => Array.from({ length: 6 }, (_, i) => {
    const m = somaMeses(mes, i + 1);
    const itens = clientes.filter((c) => valorNoMes(c, m) > 0);
    return { m, n: itens.length, total: itens.reduce((t, c) => t + valorNoMes(c, m), 0) };
  }), [clientes, mes]);

  const marcarPago = async (c: Cliente) => {
    const pagos = { ...c.pagos };
    if (pagos[mes]) delete pagos[mes]; else pagos[mes] = new Date().toISOString().slice(0, 10);
    if (await gravar(clientes.map((x) => (x.id === c.id ? { ...c, pagos } : x)))) toast.success(pagos[mes] ? "Marcado como pago." : "Pagamento desfeito.");
  };
  const remover = async (c: Cliente) => {
    if (!(await confirmDialog({ title: "Remover da lista", description: `Remover "${c.nome}" da lista de recebimentos? Isso não mexe na empresa nem na assinatura dela.` }))) return;
    if (await gravar(clientes.filter((x) => x.id !== c.id))) toast.success("Removido.");
  };
  const salvar = async () => {
    if (!edit) return;
    if (!edit.nome.trim()) return toast.error("Escolha ou escreva o nome do cliente.");
    if (edit.valorMensal <= 0) return toast.error("Informe o valor mensal cheio.");
    if (edit.inicioCheio < edit.primeiroMes) return toast.error("O valor cheio não pode começar antes do primeiro mês.");
    const existe = clientes.some((x) => x.id === edit.id);
    if (await gravar(existe ? clientes.map((x) => (x.id === edit.id ? edit : x)) : [...clientes, edit])) { toast.success("Salvo."); setEdit(null); }
  };
  const escolherEmpresa = (id: string) => {
    const e = empresas.find((x) => x.id === id);
    const plano = planos.find((p) => p.id === subs[id]?.plan_id);
    setEdit((c) => c && ({ ...c, tenantId: id || undefined, nome: e?.name ?? c.nome, valorMensal: c.valorMensal || (plano ? plano.price_cents / 100 : 0) }));
  };
  const num = (v: string) => Math.max(0, Number(v.replace(",", ".")) || 0);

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
        <StatCard icon={CalendarClock} color="#f59e0b" label="A receber" value={brl(previsto - recebido)} sub={`${doMes.filter((x) => x.valor > 0 && !x.c.pagos[mes]).length} ainda não pagaram`} hint="O que ainda falta cair neste mês." />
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
                  {doMes.map(({ c, valor }) => {
                    const s = situacao(c, mes);
                    return (
                      <tr key={c.id}>
                        <td className="py-3 px-4"><span className="font-bold text-[var(--color-text-primary)] block">{c.nome}</span>{c.obs && <span className="text-[10px] text-[var(--color-text-muted)] block truncate max-w-[260px]">{c.obs}</span>}</td>
                        <td className="py-3 px-3"><Badge variant={s.tom}>{s.texto}</Badge>{m_proximo(c, mes) && <span className="block text-[10px] text-[var(--color-text-muted)] mt-1">{m_proximo(c, mes)}</span>}</td>
                        <td className="py-3 px-3">{c.tenantId ? <AssinaturaDaEmpresa sub={subs[c.tenantId]} plano={planos.find((p) => p.id === subs[c.tenantId!]?.plan_id)?.name} onGerir={() => setGerir({ id: c.tenantId!, nome: c.nome })} /> : <span className="text-[var(--color-text-faint)]">—</span>}</td>
                        <td className="py-3 px-3 text-right tabular-nums font-black text-[var(--color-text-primary)]">{brl(valor)}</td>
                        <td className="py-3 px-3">{c.pagos[mes] ? <span className="text-emerald-500 font-bold">Pago em {dataBR(c.pagos[mes])}</span> : <span className="text-amber-500 font-bold">A receber</span>}</td>
                        <td className="py-3 px-3">
                          <div className="flex items-center justify-end gap-1">
                            <Button variant="outline" onClick={() => void marcarPago(c)} className="h-8 px-2.5 text-[11px] font-bold gap-1">{c.pagos[mes] ? <><Undo2 className="w-3.5 h-3.5" /> Desfazer</> : <><CheckCircle2 className="w-3.5 h-3.5" /> Marcar como pago</>}</Button>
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

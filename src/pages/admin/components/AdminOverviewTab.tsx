import React, { useEffect, useMemo, useState } from "react";
import { eixoMoeda } from "../../../lib/eixoMoeda";
import { AlertTriangle, ArrowUpRight, Building2, CalendarClock, CheckCircle2, Plus, Sparkles, Wallet } from "lucide-react";
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip as RechartsTooltip, XAxis, YAxis } from "recharts";
import { Card } from "../../../components/ui/card";
import { Button } from "../../../components/ui/button";
import { Badge } from "../../../components/ui/badge";
import { StatCard } from "../../../components/ui/stat-card";
import { HelpTip } from "../../../components/ui/help-tip";
import { PLUPPEX_TENANT_ID, supabase } from "../../../lib/supabase";
import { fmtDate, STATUS_LABEL } from "../../../lib/saasApi";
import { type Cliente, CHAVE, alocar, brl, curtoMes, mesAtual, movimentoDoMes, pagamentosDoCliente, rotuloMes, somaMeses, useGanhosDoCrm, usePagamentosAutomaticos, valorNoMes } from "./recebimentosCalculo";

interface AdminOverviewTabProps {
  globalMrr: number;
  revenueData: { name: string; mrr: number }[];
  CustomTooltip: React.ComponentType<any>;
  onNavigateTab: (tabId: string, sub?: string) => void;
  onOpenNewTenant: () => void;
}

type Empresa = { id: string; name: string; created_at: string | null };
type Sub = { tenant_id: string; status: string; trial_ends_at: string | null; current_period_end: string | null };

/** Painel de abertura do master: o dinheiro do mês, o que pede atenção e as empresas mais novas. */
export function AdminOverviewTab({ globalMrr, onNavigateTab, onOpenNewTenant }: AdminOverviewTabProps) {
  const [clientes, setClientes] = useState<Cliente[]>([]);
  const [empresas, setEmpresas] = useState<Empresa[]>([]);
  const [subs, setSubs] = useState<Sub[]>([]);
  const [pronto, setPronto] = useState(false);
  const auto = usePagamentosAutomaticos();
  const { ganhos } = useGanhosDoCrm();

  useEffect(() => {
    if (!supabase) return;
    void (async () => {
      const [cfg, t, s] = await Promise.all([
        supabase.from("app_settings").select("value").eq("tenant_id", PLUPPEX_TENANT_ID).eq("key", CHAVE).maybeSingle(),
        supabase.from("tenants").select("id, name, created_at").is("deleted_at", null).order("created_at", { ascending: false }),
        supabase.from("tenant_subscriptions").select("tenant_id, status, trial_ends_at, current_period_end"),
      ]);
      setClientes(Array.isArray((cfg.data as any)?.value?.clientes) ? (cfg.data as any).value.clientes : []);
      setEmpresas(((t.data as Empresa[]) || []).filter((e) => e.id !== PLUPPEX_TENANT_ID));
      setSubs((s.data as Sub[]) || []);
      setPronto(true);
    })();
  }, []);

  const mes = mesAtual();
  const proxMes = somaMeses(mes, 1);
  const aloc = useMemo(() => Object.fromEntries(clientes.map((c) => [c.id, alocar(c, pagamentosDoCliente(c, auto.porEmpresa, ganhos))])), [clientes, auto.porEmpresa, ganhos]);
  const movDe = (c: Cliente, m: string) => movimentoDoMes(c, aloc[c.id] ?? alocar(c, []), m);
  const doMes = useMemo(() => clientes.map((c) => ({ c, valor: movimentoDoMes(c, aloc[c.id] ?? alocar(c, []), mes).previsto })).filter((x) => x.valor > 0), [clientes, mes, aloc]);
  const previsto = doMes.reduce((t, x) => t + x.valor, 0);
  const recebido = clientes.reduce((t, c) => t + movimentoDoMes(c, aloc[c.id] ?? alocar(c, []), mes).recebido, 0);
  const aReceber = doMes.filter((x) => { const mv = movDe(x.c, mes); return mv.previsto > mv.recebido; }).sort((a, b) => b.valor - a.valor);
  const entram = clientes.filter((c) => c.primeiroMes === mes).length;
  const passamAoCheio = clientes.filter((c) => c.inicioCheio === proxMes && c.primeiroMes < proxMes && valorNoMes(c, proxMes) > 0);
  const previstoProx = clientes.reduce((t, c) => t + movDe(c, proxMes).previsto, 0);
  const meses = useMemo(() => Array.from({ length: 6 }, (_, i) => { const m = somaMeses(mes, i); return { name: curtoMes(m), total: clientes.reduce((t, c) => t + movimentoDoMes(c, aloc[c.id] ?? alocar(c, []), m).previsto, 0), atual: i === 0 }; }), [clientes, mes, aloc]);

  const subDe = useMemo(() => Object.fromEntries(subs.map((s) => [s.tenant_id, s])), [subs]);
  const emAtraso = empresas.filter((e) => ["past_due", "suspended"].includes(subDe[e.id]?.status));
  const semAssinatura = empresas.filter((e) => !subDe[e.id]);
  const hoje = new Date();
  const testeVencendo = empresas.filter((e) => {
    const s = subDe[e.id];
    if (s?.status !== "trial" || !s.trial_ends_at) return false;
    const d = (new Date(s.trial_ends_at).getTime() - hoje.getTime()) / 86400000;
    return d <= 7;
  });
  const ativas = empresas.filter((e) => subDe[e.id]?.status === "active").length;
  const alertas = emAtraso.length + testeVencendo.length;
  const maisNovas = empresas.slice(0, 5);

  return (
    <div className="space-y-5">
      {/* Resumo: à esquerda a resposta principal (quanto entra neste mês); à direita os números que explicam. */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-3 sm:gap-4">
        <Card className="p-5 sm:p-6 flex flex-col justify-between">
          <div>
            <p className="text-[10px] font-black uppercase tracking-wider text-[var(--color-text-faint)]">Recebimentos de {rotuloMes(mes)}</p>
            <p className="mt-2 text-4xl font-black text-[var(--color-text-primary)] tabular-nums">{brl(previsto)}</p>
            <p className="mt-1 text-xs text-[var(--color-text-muted)]">{previsto > 0 ? `${Math.round((recebido / previsto) * 100)}% já recebido` : "Cadastre os clientes em Receita para ver o mês."}</p>
            <div className="mt-3 h-2 rounded-full bg-[var(--color-surface-sunken)] overflow-hidden"><div className="h-full rounded-full bg-emerald-500" style={{ width: `${previsto > 0 ? Math.min(100, (recebido / previsto) * 100) : 0}%` }} /></div>
          </div>
          <dl className="mt-5 space-y-2 text-sm">
            <div className="flex items-center justify-between"><dt className="text-[var(--color-text-muted)]">Recebido</dt><dd className="font-bold tabular-nums text-emerald-500">{brl(recebido)}</dd></div>
            <div className="flex items-center justify-between"><dt className="text-[var(--color-text-muted)]">A receber</dt><dd className="font-bold tabular-nums text-amber-500">{brl(previsto - recebido)}</dd></div>
            <div className="flex items-center justify-between border-t border-[var(--color-border-subtle,var(--color-border-default))] pt-2"><dt className="font-bold text-[var(--color-text-primary)]">Mês que vem</dt><dd className="font-black tabular-nums text-[var(--color-text-primary)]">{brl(previstoProx)}</dd></div>
          </dl>
          <Button variant="outline" onClick={() => onNavigateTab("receita")} className="mt-4 h-9 text-xs font-bold gap-1.5">Abrir recebimentos <ArrowUpRight className="w-3.5 h-3.5" /></Button>
        </Card>
        <div className="lg:col-span-2 grid grid-cols-2 sm:grid-cols-3 gap-3 sm:gap-4">
          <StatCard icon={Building2} color="#3b82f6" label="Empresas" value={empresas.length} sub={`${ativas} com assinatura ativa`} hint="Empresas cadastradas no SPY (sem contar a sua própria)." onClick={() => onNavigateTab("tenants")} />
          <StatCard icon={Wallet} color="#10b981" label="Pagando agora" value={doMes.length} sub={`de ${clientes.length} na lista de cobrança`} hint="Clientes com cobrança neste mês, segundo a lista de Recebimentos." onClick={() => onNavigateTab("receita")} />
          <StatCard icon={Sparkles} color="#6366f1" label="Entram neste mês" value={entram} sub={entram ? "começam a pagar em " + curtoMes(mes) : "nenhum novo"} hint="Clientes cujo primeiro mês de cobrança é o mês atual." onClick={() => onNavigateTab("receita")} />
          <StatCard icon={CalendarClock} color="#f59e0b" label="Passam ao valor cheio" value={passamAoCheio.length} sub={passamAoCheio.length ? `em ${curtoMes(proxMes)} · +${brl(passamAoCheio.reduce((t, c) => t + valorNoMes(c, proxMes) - valorNoMes(c, mes), 0))}` : `em ${curtoMes(proxMes)}`} hint="Clientes que saem do período de teste no mês que vem e passam a pagar o valor cheio." onClick={() => onNavigateTab("receita")} />
          <StatCard icon={AlertTriangle} color={alertas ? "#ef4444" : "#10b981"} label="Pedem atenção" value={alertas} sub={alertas ? `${emAtraso.length} em atraso · ${testeVencendo.length} teste acabando` : "tudo em dia"} hint="Assinaturas em atraso ou suspensas, e testes que acabam em até 7 dias." onClick={() => onNavigateTab("receita")} />
          <StatCard icon={CheckCircle2} color="#0ea5e9" label="Sem assinatura" value={semAssinatura.length} sub="acesso liberado, sem cobrança" hint="Empresas sem assinatura cadastrada têm o acesso liberado." onClick={() => onNavigateTab("receita")} />
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-5 gap-4 sm:gap-5">
        <Card className="p-4 sm:p-6 lg:col-span-3 min-w-0">
          <h3 className="text-sm font-bold text-[var(--color-text-primary)] mb-1 flex items-center gap-2">Receita prevista, mês a mês<HelpTip label="Como é calculada">Soma do que cada cliente da lista de Recebimentos deve pagar em cada mês: valor de teste no primeiro período e valor cheio depois. O mês atual está destacado.</HelpTip></h3>
          <p className="text-[11px] text-[var(--color-text-muted)] mb-4">Próximos 6 meses, com os clientes cadastrados hoje.{globalMrr > 0 ? "" : ""}</p>
          {clientes.length === 0 && pronto ? (
            <div className="py-12 text-center text-sm text-[var(--color-text-muted)]">Nenhum cliente na lista de cobrança ainda.<div className="mt-3"><Button variant="outline" onClick={() => onNavigateTab("receita")} className="h-8 text-xs font-bold">Cadastrar em Receita</Button></div></div>
          ) : (
            <div className="h-64">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={meses} margin={{ top: 8, right: 4, left: 0, bottom: 0 }}>
                  <CartesianGrid vertical={false} stroke="var(--color-border-subtle, rgba(128,128,128,.2))" strokeDasharray="3 3" />
                  <XAxis dataKey="name" axisLine={false} tickLine={false} tick={{ fill: "var(--color-text-muted)", fontSize: 11 }} />
                  <YAxis axisLine={false} tickLine={false} width={48} tick={{ fill: "var(--color-text-muted)", fontSize: 11 }} tickFormatter={eixoMoeda} />
                  <RechartsTooltip cursor={{ fill: "rgba(128,128,128,.08)" }} contentStyle={{ backgroundColor: "var(--color-surface-elevated)", border: "1px solid var(--color-border-default)", borderRadius: 8, fontSize: 12 }} formatter={(v: any) => [brl(Number(v)), "Previsto"]} />
                  <Bar dataKey="total" radius={[6, 6, 0, 0]} fill="#3b82f6" />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </Card>

        <Card className="p-4 sm:p-5 lg:col-span-2 min-w-0 flex flex-col">
          <div className="flex items-center justify-between mb-3">
            <h3 className="text-sm font-bold text-[var(--color-text-primary)]">Ainda a receber em {curtoMes(mes)}</h3>
            <Badge variant={aReceber.length ? "warning" : "success"}>{aReceber.length ? `${aReceber.length} pendente(s)` : "tudo recebido"}</Badge>
          </div>
          {aReceber.length === 0 ? (
            <p className="text-xs text-[var(--color-text-muted)] py-6 text-center">{previsto > 0 ? "Todos os pagamentos do mês já foram marcados." : "Sem cobranças cadastradas neste mês."}</p>
          ) : (
            <ul className="divide-y divide-[var(--color-border-subtle,var(--color-border-default))] flex-1">
              {aReceber.slice(0, 7).map(({ c, valor }) => (
                <li key={c.id} className="py-2 flex items-center justify-between gap-3">
                  <span className="text-xs font-bold text-[var(--color-text-primary)] truncate">{c.nome}</span>
                  <span className="text-xs font-black tabular-nums text-amber-500 shrink-0">{brl(valor)}</span>
                </li>))}
              {aReceber.length > 7 && <li className="pt-2 text-[11px] text-[var(--color-text-muted)]">+{aReceber.length - 7} outros</li>}
            </ul>)}
        </Card>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 sm:gap-5">
        <Card className="p-4 sm:p-5">
          <div className="flex items-center justify-between mb-3">
            <h3 className="text-sm font-bold text-[var(--color-text-primary)]">Pedem atenção</h3>
            <button type="button" onClick={() => onNavigateTab("receita")} className="text-xs font-bold text-[var(--color-primary-blue)] hover:underline cursor-pointer">Ver assinaturas</button>
          </div>
          {alertas === 0 ? <p className="text-xs text-[var(--color-text-muted)] py-4 text-center">Nenhuma assinatura em atraso nem teste acabando.</p> : (
            <ul className="divide-y divide-[var(--color-border-subtle,var(--color-border-default))]">
              {[...emAtraso, ...testeVencendo].map((e) => { const s = subDe[e.id]; return (
                <li key={e.id} className="py-2 flex items-center justify-between gap-3">
                  <span className="text-xs font-bold text-[var(--color-text-primary)] truncate">{e.name}</span>
                  <span className="flex items-center gap-2 shrink-0"><Badge variant={s.status === "trial" ? "info" : s.status === "past_due" ? "warning" : "destructive"}>{STATUS_LABEL[s.status] ?? s.status}</Badge><span className="text-[10px] text-[var(--color-text-muted)]">{fmtDate(s.status === "trial" ? s.trial_ends_at : s.current_period_end)}</span></span>
                </li>); })}
            </ul>)}
        </Card>

        <Card className="p-4 sm:p-5">
          <div className="flex items-center justify-between mb-3">
            <h3 className="text-sm font-bold text-[var(--color-text-primary)]">Empresas mais novas</h3>
            <div className="flex items-center gap-2">
              <Button onClick={onOpenNewTenant} className="h-8 px-3 text-xs font-bold gap-1"><Plus className="w-3.5 h-3.5" /> Novo tenant</Button>
              <Button variant="outline" onClick={() => onNavigateTab("tenants")} className="h-8 px-3 text-xs font-bold">Ver todas</Button>
            </div>
          </div>
          {maisNovas.length === 0 ? <p className="text-xs text-[var(--color-text-muted)] py-4 text-center">Nenhuma empresa cadastrada.</p> : (
            <ul className="divide-y divide-[var(--color-border-subtle,var(--color-border-default))]">
              {maisNovas.map((e) => { const s = subDe[e.id]; return (
                <li key={e.id} className="py-2 flex items-center justify-between gap-3">
                  <span className="min-w-0"><span className="text-xs font-bold text-[var(--color-text-primary)] block truncate">{e.name}</span><span className="text-[10px] text-[var(--color-text-muted)]">cliente desde {e.created_at ? fmtDate(e.created_at) : "—"}</span></span>
                  <Badge variant={s ? (s.status === "active" ? "success" : s.status === "trial" ? "info" : "warning") : "neutral"}>{s ? STATUS_LABEL[s.status] ?? s.status : "Sem assinatura"}</Badge>
                </li>); })}
            </ul>)}
        </Card>
      </div>
    </div>
  );
}

import { useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { PieChart, Pie, Cell, Tooltip, ResponsiveContainer } from "recharts";
import { AlertTriangle, FileWarning, Flame, Workflow, UserX, MessageCircle } from "lucide-react";
import { Card } from "../../components/ui/card";
import { StatCard } from "../../components/ui/stat-card";
import { SectionTitle } from "../../components/ui/section-title";
import { Button } from "../../components/ui/button";
import { useData } from "../../contexts/DataContext";
import { useLocalization } from "../../contexts/LocalizationContext";
import { parseCurrencyBR } from "../../lib/utils";
import { diasDesde, computeVazamentos } from "./revenueInsights";
import { separarLeadsVazando } from "../../lib/ultimoContato";
import { prepararValor, valorDoLead } from "../../lib/valorDoLead";

const MOTIVO_PALETTE: Record<string, string> = {
  "Clientes esperando resposta": "#8b5cf6",
  "Propostas sem retomada": "#ef4444",
  "Leads quentes sem contato": "#f59e0b",
  "Oportunidades paradas (+30d)": "var(--color-primary-blue)",
  "Clientes com risco de churn": "#14b8a6",
};

type Aba = "esperando" | "propostas" | "leads" | "paradas" | "churn";

/** Linhas mostradas na tabela (as de maior valor); os totais e as contagens continuam sobre todas. */
const MAX_LINHAS = 100;

const maisCaroPrimeiro = (a: any, b: any) => b.value - a.value || b.diasSemContato - a.diasSemContato;

/** Retrato de AGORA: o que está parado hoje não depende de quando o negócio foi cadastrado, então não há filtro de período. */
export default function VazamentosReceita() {
  const { contracts, proposals, products, leads, leadActivities } = useData();
  const { formatCurrency } = useLocalization();
  const navigate = useNavigate();
  const [abaEscolhida, setAba] = useState<Aba | null>(null);

  const contratosEmRisco = useMemo(() => (contracts as any[]).filter((c) => c.status === "Inadimplente"), [contracts]);
  const propostasSemFollowUp = useMemo(
    () => (proposals as any[] || []).filter((p) => p.status === "Enviada" && diasDesde(p.created_at) > 5),
    [proposals]
  );
  const propostasSemFollowUpValue = propostasSemFollowUp.reduce((s, p) => s + parseCurrencyBR(p.valor), 0);
  const { esperandoResposta, leadsQuentesParados, oportunidadesParadas } = useMemo(() => {
    const ctx = prepararValor(proposals as any[], products as any[]);
    const { esperando, quentes, paradas } = separarLeadsVazando(leads as any[], leadActivities as any[]);
    // Mesma regra de valor do pipeline; o que vem do preço de tabela aparece com "~".
    const comValor = (lista: any[]) => lista.map((l) => { const v = valorDoLead(l, ctx); return { ...l, value: v.valor, estimado: v.estimado }; }).sort(maisCaroPrimeiro);
    return { esperandoResposta: comValor(esperando), leadsQuentesParados: comValor(quentes), oportunidadesParadas: comValor(paradas) };
  }, [leads, leadActivities, proposals, products]);

  const vazamentos = useMemo(() => computeVazamentos({
    contratosEmRisco, oportunidadesParadas, leadsQuentesParados, propostasSemFollowUp, propostasSemFollowUpValue, esperandoResposta,
  }).map((v) => ({ ...v, color: MOTIVO_PALETTE[v.motivo] || "#94a3b8" })), [contratosEmRisco, oportunidadesParadas, leadsQuentesParados, propostasSemFollowUp, propostasSemFollowUpValue, esperandoResposta]);

  const totalVazamento = vazamentos.reduce((s, v) => s + v.valor, 0);

  const tabs: { id: Aba; label: string; count: number }[] = [
    { id: "esperando", label: "Esperando resposta", count: esperandoResposta.length },
    { id: "propostas", label: "Propostas sem retomada", count: propostasSemFollowUp.length },
    { id: "leads", label: "Leads quentes sem contato", count: leadsQuentesParados.length },
    { id: "paradas", label: "Oportunidades paradas", count: oportunidadesParadas.length },
    { id: "churn", label: "Clientes em risco", count: contratosEmRisco.length },
  ];
  // Abre no primeiro grupo que tem alguma coisa.
  const aba: Aba = abaEscolhida ?? tabs.find((t) => t.count > 0)?.id ?? "esperando";
  const totalCasos = tabs.reduce((s, t) => s + t.count, 0);

  return (
    <div className="space-y-6">
      <Card className="p-5 bg-danger/5 border-danger/20">
        <div className="flex items-center gap-2 text-danger"><AlertTriangle className="w-4 h-4" /><span className="text-[10px] font-black uppercase tracking-wider">Receita Potencial Subaproveitada</span></div>
        <p className="text-3xl font-black text-danger font-mono mt-2">{formatCurrency(totalVazamento)}</p>
        <p className="text-[11px] text-[var(--color-text-muted)] font-bold mt-1">
          Identificada em {totalCasos} oportunidade(s)
        </p>
      </Card>

      <div className="grid grid-cols-2 xl:grid-cols-5 gap-2.5 sm:gap-4">
        {[
          { aba: "esperando" as const, icon: MessageCircle, label: "Cliente Esperando Resposta", val: esperandoResposta.reduce((s: number, l: any) => s + l.value, 0), n: esperandoResposta.length, un: "conversa" },
          { aba: "propostas" as const, icon: FileWarning, label: "Propostas sem Retomada", val: propostasSemFollowUpValue, n: propostasSemFollowUp.length, un: "proposta" },
          { aba: "leads" as const, icon: Flame, label: "Leads Quentes sem Contato", val: leadsQuentesParados.reduce((s: number, l: any) => s + l.value, 0), n: leadsQuentesParados.length, un: "lead" },
          { aba: "paradas" as const, icon: Workflow, label: "Oportunidades Paradas", val: oportunidadesParadas.reduce((s: number, l: any) => s + l.value, 0), n: oportunidadesParadas.length, un: "oportunidade" },
          { aba: "churn" as const, icon: UserX, label: "Clientes com Risco de Churn", val: contratosEmRisco.reduce((s, c) => s + parseCurrencyBR(c.mrr), 0), n: contratosEmRisco.length, un: "cliente" },
        ].map((k) => (
          <StatCard key={k.aba} icon={k.icon} label={k.label} value={formatCurrency(k.val)} caption="agora" onClick={() => setAba(k.aba)}
            sub={`${k.n} ${k.un}${k.n === 1 ? "" : "s"} · ${totalVazamento > 0 ? Math.round((k.val / totalVazamento) * 100) : 0}% do total`} />
        ))}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        <Card className="lg:col-span-4 p-5 flex flex-col shadow-sm">
          <SectionTitle className="mb-4">Onde está o vazamento?</SectionTitle>
          {vazamentos.length === 0 ? (
            <p className="text-xs text-[var(--color-text-faint)] italic flex-1 flex items-center justify-center">Nenhum vazamento identificado.</p>
          ) : (
            <div className="flex-1 flex flex-col items-center justify-center gap-4">
              <div className="relative h-[120px] w-[120px]">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie data={vazamentos} cx="50%" cy="50%" innerRadius={38} outerRadius={56} paddingAngle={3} dataKey="valor" stroke="none">
                      {vazamentos.map((v, i) => <Cell key={i} fill={v.color} />)}
                    </Pie>
                    <Tooltip contentStyle={{ backgroundColor: "var(--color-surface-elevated)", border: "1px solid var(--color-border-default)", borderRadius: 12, fontSize: 11 }} formatter={(v: number) => formatCurrency(v)} />
                  </PieChart>
                </ResponsiveContainer>
                <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none">
                  <span className="text-[11px] font-black text-[var(--color-text-primary)] font-mono">{formatCurrency(totalVazamento)}</span>
                </div>
              </div>
              <div className="w-full space-y-1.5">
                {vazamentos.map((v) => (
                  <div key={v.motivo} className="flex items-center gap-2">
                    <span className="w-2 h-2 rounded-full shrink-0" style={{ backgroundColor: v.color }} />
                    <span className="text-[10px] text-[var(--color-text-muted)] font-semibold truncate flex-1">{v.motivo}</span>
                    <span className="text-[10px] font-bold text-[var(--color-text-primary)] tabular-nums">{totalVazamento > 0 ? Math.round((v.valor / totalVazamento) * 1000) / 10 : 0}%</span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </Card>

        <Card className="lg:col-span-3 p-5 shadow-sm">
          <SectionTitle className="mb-4">Impacto no Resultado</SectionTitle>
          <p className="text-[10px] text-[var(--color-text-muted)] mb-3">Se recuperarmos parte dessas oportunidades:</p>
          <div className="space-y-2.5">
            {[["Cenário Conservador", 0.3], ["Cenário Realista", 0.5], ["Cenário Otimista", 0.7]].map(([label, pct]) => (
              <div key={label as string} className="flex items-center justify-between bg-[var(--color-surface-sunken)] rounded-xl px-3.5 py-2.5">
                <div>
                  <p className="text-xs font-bold text-[var(--color-text-primary)]">{label}</p>
                  <p className="text-[10px] text-[var(--color-text-faint)]">{Math.round((pct as number) * 100)}% de recuperação</p>
                </div>
                <span className="text-sm font-black font-mono text-[var(--color-primary-blue)]">{formatCurrency(totalVazamento * (pct as number))}</span>
              </div>
            ))}
          </div>
        </Card>

        <Card className="lg:col-span-5 overflow-hidden shadow-sm">
          <div className="p-3 border-b border-[var(--color-border-subtle)] flex flex-wrap gap-1">
            {tabs.map((t) => (
              <button
                key={t.id}
                onClick={() => setAba(t.id)}
                className={`px-2.5 py-1.5 text-[10px] font-bold rounded-lg transition-all ${aba === t.id ? "bg-[var(--color-primary-blue)] !text-[#fff]" : "text-[var(--color-text-muted)] bg-[var(--color-surface-sunken)] hover:text-[var(--color-text-primary)]"}`}
              >
                {t.label} ({t.count})
              </button>
            ))}
          </div>
          <div className="overflow-x-auto max-h-[340px] overflow-y-auto">
            <table className="w-full text-xs text-left">
              <thead className="text-[9px] uppercase font-bold text-[var(--color-text-faint)] bg-[var(--color-surface-sunken)] sticky top-0">
                <tr><th className="px-3 py-2">Cliente</th><th className="px-3 py-2">Valor</th><th className="px-3 py-2">{aba === "propostas" ? "Dias" : aba === "esperando" ? "Dias esperando" : "Dias sem contato"}</th><th className="px-3 py-2" /></tr>
              </thead>
              <tbody className="divide-y divide-[var(--color-border-subtle)]">
                {aba === "esperando" && esperandoResposta.slice(0, MAX_LINHAS).map((l: any) => (
                  <tr key={l.id}>
                    <td className="px-3 py-2 max-w-[180px]">
                      <div className="font-bold text-[var(--color-text-primary)] truncate">{l.company || l.name}</div>
                      {l.ultimaMensagem && <div className="text-[11px] text-[var(--color-text-faint)] truncate" title={l.ultimaMensagem}>“{l.ultimaMensagem}”</div>}
                    </td>
                    <td className="px-3 py-2 font-mono text-[var(--color-text-primary)]">{l.estimado ? "~" : ""}{formatCurrency(l.value)}</td>
                    <td className="px-3 py-2 text-[var(--color-text-muted)]">{l.diasSemContato}</td>
                    <td className="px-3 py-2"><Button size="sm" variant="outline" onClick={() => navigate(`/app/crm/pipeline?leadId=${l.id}`)} className="h-6 px-2 text-[9px] font-bold">Ver</Button></td>
                  </tr>
                ))}
                {aba === "propostas" && propostasSemFollowUp.slice(0, MAX_LINHAS).map((p: any) => (
                  <tr key={p.id}>
                    <td className="px-3 py-2 font-bold text-[var(--color-text-primary)] truncate max-w-[110px]">{p.cliente || p.titulo || "Proposta"}</td>
                    <td className="px-3 py-2 font-mono text-[var(--color-text-primary)]">{formatCurrency(parseCurrencyBR(p.valor))}</td>
                    <td className="px-3 py-2 text-[var(--color-text-muted)]">{diasDesde(p.created_at)}</td>
                    <td className="px-3 py-2"><Button size="sm" variant="outline" onClick={() => navigate("/app/crm/propostas")} className="h-6 px-2 text-[9px] font-bold">Ver</Button></td>
                  </tr>
                ))}
                {aba === "leads" && leadsQuentesParados.slice(0, MAX_LINHAS).map((l: any) => (
                  <tr key={l.id}>
                    <td className="px-3 py-2 font-bold text-[var(--color-text-primary)] truncate max-w-[110px]">{l.company || l.name}</td>
                    <td className="px-3 py-2 font-mono text-[var(--color-text-primary)]">{l.estimado ? "~" : ""}{formatCurrency(l.value)}</td>
                    <td className="px-3 py-2 text-[var(--color-text-muted)]">{l.diasSemContato}</td>
                    <td className="px-3 py-2"><Button size="sm" variant="outline" onClick={() => navigate(`/app/crm/pipeline?leadId=${l.id}`)} className="h-6 px-2 text-[9px] font-bold">Ver</Button></td>
                  </tr>
                ))}
                {aba === "paradas" && oportunidadesParadas.slice(0, MAX_LINHAS).map((l: any) => (
                  <tr key={l.id}>
                    <td className="px-3 py-2 font-bold text-[var(--color-text-primary)] truncate max-w-[110px]">{l.company || l.name}</td>
                    <td className="px-3 py-2 font-mono text-[var(--color-text-primary)]">{l.estimado ? "~" : ""}{formatCurrency(l.value)}</td>
                    <td className="px-3 py-2 text-[var(--color-text-muted)]">{l.diasSemContato}</td>
                    <td className="px-3 py-2"><Button size="sm" variant="outline" onClick={() => navigate(`/app/crm/pipeline?leadId=${l.id}`)} className="h-6 px-2 text-[9px] font-bold">Ver</Button></td>
                  </tr>
                ))}
                {aba === "churn" && contratosEmRisco.slice(0, MAX_LINHAS).map((c: any) => (
                  <tr key={c.id}>
                    <td className="px-3 py-2 font-bold text-[var(--color-text-primary)] truncate max-w-[110px]">{c.client}</td>
                    <td className="px-3 py-2 font-mono text-[var(--color-text-primary)]">{formatCurrency(parseCurrencyBR(c.mrr))}</td>
                    <td className="px-3 py-2 text-[var(--color-text-muted)]">—</td>
                    <td className="px-3 py-2"><Button size="sm" variant="outline" onClick={() => navigate("/app/financeiro/contratos")} className="h-6 px-2 text-[9px] font-bold">Ver</Button></td>
                  </tr>
                ))}
              </tbody>
            </table>
            {(tabs.find((t) => t.id === aba)?.count ?? 0) === 0 && (
              <p className="px-4 py-8 text-center text-[var(--color-text-faint)] text-xs">Nada nesse grupo — ótimo sinal.</p>
            )}
            {(tabs.find((t) => t.id === aba)?.count ?? 0) > MAX_LINHAS && (
              <p className="px-4 py-3 text-center text-[var(--color-text-faint)] text-[11px]">Mostrando os {MAX_LINHAS} primeiros de {tabs.find((t) => t.id === aba)?.count}.</p>
            )}
          </div>
        </Card>
      </div>
    </div>
  );
}

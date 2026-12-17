import { DateRangeFilter, thisMonthRange } from "../../components/ui/DateRangeFilter";
import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { ArrowLeft, CalendarDays, DollarSign, Inbox, MousePointerClick, Target, TrendingUp, Users } from "lucide-react";
import { LineChart, Line, XAxis, YAxis, Tooltip, ResponsiveContainer, CartesianGrid, BarChart, Bar, LabelList } from "recharts";
import { PageContainer } from "../../components/PageContainer";
import { Card } from "../../components/ui/card";
import { StatCard } from "../../components/ui/stat-card";
import { useLocalization } from "../../contexts/LocalizationContext";
import { parseCurrencyBR } from "../../lib/utils";
import { Badge } from "../../components/ui/badge";
import { Button } from "../../components/ui/button";
import { EmptyState } from "../../components/ui/empty-state";
import { Table, TableHeader, TableBody, TableRow, TableHead, TableCell } from "../../components/ui/table";
import { useData } from "../../contexts/DataContext";
import { canalDoLead, paginaDoLead } from "../../lib/canalAquisicao";
import { Exibicao } from "../../components/ui/exibicao";
import { useGastoMeta } from "../../lib/useGastoMeta";

const WEEKDAYS = ["Dom", "Seg", "Ter", "Qua", "Qui", "Sex", "Sáb"];
const CANAIS = [["todos", "Todos os canais"], ["meta", "Meta Ads"], ["google", "Google Ads"], ["outros", "Outros"]] as const;
const isoDia = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;

/** Dados dos leads por campanha/origem de tráfego: dia da semana, volume e desempenho por origem, com filtro de canal e período. */
export default function MarketingCampanhasDados() {
  const { leads } = useData();
  const { formatCurrency } = useLocalization();
  const [canal, setCanal] = useState<(typeof CANAIS)[number][0]>("todos");
  // Período no seletor padrão do sistema (padrão: últimos 90 dias).
  const [de, setDe] = useState<string | null>(() => thisMonthRange().from);
  const [ate, setAte] = useState<string | null>(() => thisMonthRange().to);

  const filtrados = useMemo(() => {
    const ini = de ? new Date(`${de}T00:00:00`).getTime() : 0;
    const fim = ate ? new Date(`${ate}T23:59:59`).getTime() : Infinity;
    return leads.filter((l) => {
      if ((l as any).customFields?.copia_de) return false; // cópia visual de card em outro funil: não é lead a mais
      const c = canalDoLead(l as any);
      const grupo = c === "Meta" ? "meta" : c === "Google" || c === "YouTube" ? "google" : "outros";
      if (canal !== "todos" && grupo !== canal) return false;
      if (!ini && fim === Infinity) return true;
      const t = new Date(l.date || (l as any).createdAt || "").getTime();
      return !Number.isNaN(t) && t >= ini && t <= fim;
    });
  }, [leads, canal, de, ate]);

  const gastoMeta = useGastoMeta(de, ate);
  const totalLeads = filtrados.length;
  const fechadosLista = useMemo(() => filtrados.filter((l) => l.status === "Fechado"), [filtrados]);
  const vendas = fechadosLista.length;
  const receita = fechadosLista.reduce((s, l) => s + parseCurrencyBR(l.value), 0);
  const conversao = totalLeads > 0 ? (vendas / totalLeads) * 100 : 0;

  const dataDoLead = (l: any) => { const d = new Date(l.date || l.createdAt || ""); return Number.isNaN(d.getTime()) ? null : d; };

  // Leads por dia, no período filtrado (dias sem lead aparecem como zero para a linha não "pular").
  const porDia = useMemo(() => {
    const m = new Map<string, number>();
    for (const l of filtrados) { const d = dataDoLead(l); if (d) { const k = isoDia(d); m.set(k, (m.get(k) ?? 0) + 1); } }
    if (m.size === 0) return [];
    const chaves = [...m.keys()].sort();
    const ini = new Date(`${(de ?? chaves[0])}T00:00:00`);
    const fim = new Date(`${(ate ?? chaves[chaves.length - 1])}T00:00:00`);
    const out: { dia: string; leads: number }[] = [];
    for (let d = ini; d <= fim && out.length < 400; d = new Date(d.getFullYear(), d.getMonth(), d.getDate() + 1)) {
      const k = isoDia(d);
      out.push({ dia: `${String(d.getDate()).padStart(2, "0")}/${String(d.getMonth() + 1).padStart(2, "0")}`, leads: m.get(k) ?? 0 });
    }
    return out;
  }, [filtrados, de, ate]);

  const porDiaSemana = useMemo(() => WEEKDAYS.map((nome, i) => ({ nome, leads: filtrados.filter((l) => dataDoLead(l)?.getDay() === i).length })), [filtrados]);
  const melhorDia = [...porDiaSemana].sort((a, b) => b.leads - a.leads)[0];

  // Por campanha: utm_campaign quando o lead veio de um link rastreado; senão a origem cadastrada.
  const porCampanha = useMemo(() => {
    const m = new Map<string, { campanha: string; canal: string; leads: number; vendas: number; receita: number }>();
    for (const l of filtrados) {
      const canalNome = canalDoLead(l as any);
      const pagina = canalNome === "Landing page" ? paginaDoLead(l as any) : "";
      const campanha = String((l as any).customFields?.utm_campaign || "").trim() || (pagina ? `Página: ${pagina}` : "Sem campanha identificada");
      const k = `${canalNome}||${campanha}`;
      const x = m.get(k) ?? { campanha, canal: canalNome, leads: 0, vendas: 0, receita: 0 };
      x.leads++;
      if (l.status === "Fechado") { x.vendas++; x.receita += parseCurrencyBR(l.value); }
      m.set(k, x);
    }
    return [...m.values()].sort((a, b) => b.leads - a.leads);
  }, [filtrados]);

  const porCanal = useMemo(() => {
    const m = new Map<string, number>();
    for (const l of filtrados) { const c = canalDoLead(l as any); m.set(c, (m.get(c) ?? 0) + 1); }
    return [...m.entries()].map(([nome, leads]) => ({ nome, leads })).sort((a, b) => b.leads - a.leads).slice(0, 8);
  }, [filtrados]);

  const tooltipStyle = { backgroundColor: "var(--color-surface-elevated)", border: "1px solid var(--color-border-default)", borderRadius: 12, fontSize: 12, color: "var(--color-text-primary)", boxShadow: "var(--shadow-panel)" } as const;
  const eixo = { stroke: "var(--color-text-faint)", fontSize: 11, tickLine: false, axisLine: false } as const;
  const pct = (v: number) => `${v.toLocaleString("pt-BR", { maximumFractionDigits: 1 })}%`;
  const vazio = (texto: string) => (
    <div className="h-56 flex flex-col items-center justify-center gap-2 opacity-60">
      <Inbox className="w-8 h-8 text-[var(--color-text-faint)]" />
      <p className="text-xs text-[var(--color-text-muted)] font-medium">{texto}</p>
    </div>
  );

  return (
    <PageContainer
      title="Dados de Campanhas"
      subtitle="De onde vêm os leads (canal e campanha), quanto o Meta Ads investiu e quanto isso virou venda. Para o resultado geral do marketing, veja Análises de Marketing."
      actions={<Link to="/app/marketing/campanhas"><Button variant="outline" className="gap-2 text-xs font-bold"><ArrowLeft className="w-3.5 h-3.5" /> Voltar para Campanhas</Button></Link>}
    >
      <div className="flex flex-wrap items-center gap-3 mb-5">
        <div className="flex gap-1.5 flex-wrap">{CANAIS.map(([id, rotulo]) => (
          <button key={id} type="button" onClick={() => setCanal(id)} className={`px-3 py-1.5 rounded-full text-xs font-bold border ${canal === id ? "bg-[var(--color-primary-blue)] text-white border-transparent" : "bg-transparent text-[var(--color-text-muted)] border-[var(--color-border-default)]"}`}>{rotulo}</button>))}</div>
        <DateRangeFilter dateFrom={de} setDateFrom={setDe} dateTo={ate} setDateTo={setAte} />
      </div>

      {/* Resumo: à esquerda quantos leads chegaram e por onde; à direita o que viraram (e, no Meta, quanto custou). */}
      {(() => {
        const comMeta = (canal === "todos" || canal === "meta") && gastoMeta.configurado;
        const metaLeads = filtrados.filter((l) => canalDoLead(l as any) === "Meta");
        const metaVendas = metaLeads.filter((l) => l.status === "Fechado");
        const metaReceita = metaVendas.reduce((t, l) => t + parseCurrencyBR(l.value), 0);
        const g = gastoMeta.gasto;
        const carregandoMeta = gastoMeta.carregando;
        return (
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-3 sm:gap-4 mb-5">
            <Card className="p-5 sm:p-6">
              <p className="text-[10px] font-black uppercase tracking-wider text-[var(--color-text-faint)]">Leads no período</p>
              <p className="mt-2 text-4xl font-black text-[var(--color-text-primary)] tabular-nums">{totalLeads}</p>
              <p className="mt-1 text-xs text-[var(--color-text-muted)]">{canal === "todos" ? "todos os canais" : CANAIS.find((c) => c[0] === canal)?.[1]}</p>
              {porCanal.length > 0 && (
                <ul className="mt-4 space-y-1.5">
                  {porCanal.slice(0, 4).map((c) => (
                    <li key={c.nome} className="flex items-center gap-2 text-xs">
                      <span className="flex-1 min-w-0 truncate text-[var(--color-text-muted)]">{c.nome}</span>
                      <span className="font-bold tabular-nums text-[var(--color-text-primary)]">{c.leads}</span>
                      <span className="w-9 text-right text-[var(--color-text-faint)]">{totalLeads > 0 ? Math.round((c.leads / totalLeads) * 100) : 0}%</span>
                    </li>))}
                </ul>
              )}
            </Card>
            <div className="lg:col-span-2 grid grid-cols-2 sm:grid-cols-3 gap-3 sm:gap-4 content-start">
              <StatCard icon={Target} color="#10b981" label="Vendas fechadas" value={vendas} sub={vendas > 0 ? "leads com status Fechado" : "sem vendas no filtro"} hint="Leads do filtro que estão com status Fechado." />
              <StatCard icon={TrendingUp} color="#6366f1" label="Conversão" value={pct(conversao)} sub="dos leads viram venda" hint="Vendas fechadas dividido pelo total de leads do filtro." />
              <StatCard icon={DollarSign} color="#f59e0b" label="Receita" value={formatCurrency(receita)} sub={vendas > 0 ? `ticket médio ${formatCurrency(receita / vendas)}` : "—"} hint="Soma do valor dos leads fechados no filtro." />
              {comMeta && (<>
                <StatCard icon={DollarSign} color="#ef4444" label="Investido no Meta" value={carregandoMeta ? "…" : formatCurrency(g)} sub={gastoMeta.erro ? gastoMeta.erro : `${gastoMeta.cliques.toLocaleString("pt-BR")} cliques`} hint="Quanto a conta de anúncios do Meta gastou no período escolhido, direto do Meta." />
                <StatCard icon={Users} color="#3b82f6" label="Custo por lead (Meta)" value={carregandoMeta ? "…" : metaLeads.length > 0 && g > 0 ? formatCurrency(g / metaLeads.length) : "—"} sub={`${metaLeads.length} lead(s) do Meta`} hint="Investimento do Meta dividido pelos leads que vieram do Meta no período." />
                <StatCard icon={TrendingUp} color="#8b5cf6" label="Retorno do Meta" value={carregandoMeta ? "…" : g > 0 ? `${(metaReceita / g).toLocaleString("pt-BR", { maximumFractionDigits: 2 })}x` : "—"} sub={metaVendas.length > 0 ? `${metaVendas.length} venda(s) · ${formatCurrency(metaReceita)}` : "sem vendas do Meta"} hint="Receita das vendas de leads do Meta dividida pelo investimento." />
              </>)}
            </div>
            {(canal === "todos" || canal === "meta") && !gastoMeta.configurado && !gastoMeta.carregando && (
              <p className="lg:col-span-3 text-xs text-[var(--color-text-muted)]">Para ver quanto foi investido, ligue a conta de anúncios do Meta em Configurações › Integrações.</p>
            )}
          </div>
        );
      })()}

      <div className="grid grid-cols-1 lg:grid-cols-5 gap-4 sm:gap-5 mb-5">
        <Card className="p-4 sm:p-5 lg:col-span-3 min-w-0">
          <h3 className="text-sm font-bold text-[var(--color-text-primary)] mb-1 flex items-center gap-2"><CalendarDays className="w-4 h-4 text-[var(--color-primary-blue)]" /> Leads por dia</h3>
          <p className="text-[11px] text-[var(--color-text-muted)] mb-3">{melhorDia && melhorDia.leads > 0 ? `Dia da semana mais forte: ${melhorDia.nome} (${melhorDia.leads} lead(s)).` : "Quantos leads chegaram em cada dia do período."}</p>
          {porDia.length === 0 ? vazio("Nenhum lead neste filtro.") : (
            <div className="h-56">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={porDia} margin={{ top: 4, right: 8, left: -16, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="rgba(148, 163, 184, 0.15)" vertical={false} />
                  <XAxis dataKey="dia" {...eixo} minTickGap={24} />
                  <YAxis {...eixo} allowDecimals={false} />
                  <Tooltip contentStyle={tooltipStyle} />
                  <Line type="monotone" dataKey="leads" stroke="#2563EB" strokeWidth={2.5} dot={porDia.length <= 31 ? { r: 3, fill: "#2563EB" } : false} activeDot={{ r: 5 }} name="Leads" />
                </LineChart>
              </ResponsiveContainer>
            </div>
          )}
        </Card>

        <Card className="p-4 sm:p-5 lg:col-span-2 min-w-0">
          <h3 className="text-sm font-bold text-[var(--color-text-primary)] mb-1 flex items-center gap-2"><MousePointerClick className="w-4 h-4 text-[var(--color-primary-blue)]" /> Leads por canal</h3>
          <p className="text-[11px] text-[var(--color-text-muted)] mb-3">De onde vieram os leads do filtro.</p>
          {porCanal.length === 0 ? vazio("Nenhum lead neste filtro.") : (
            <div style={{ height: Math.max(180, porCanal.length * 34) }}>
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={porCanal} layout="vertical" margin={{ top: 0, right: 12, left: 0, bottom: 0 }}>
                  <XAxis type="number" hide allowDecimals={false} domain={[0, (max: number) => Math.ceil(max * 1.15)]} />
                  <YAxis type="category" dataKey="nome" {...eixo} width={84} />
                  <Tooltip cursor={{ fill: "rgba(37, 99, 235, 0.05)" }} contentStyle={tooltipStyle} />
                  <Bar dataKey="leads" fill="#2563EB" radius={[0, 6, 6, 0]} name="Leads" maxBarSize={20}><LabelList dataKey="leads" position="right" style={{ fontSize: 12, fontWeight: 700, fill: "var(--color-text-primary)" }} /></Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </Card>
      </div>

      <Card className="overflow-hidden">
        <div className="p-4 border-b border-[var(--color-border-subtle)]">
          <h3 className="text-sm font-bold text-[var(--color-text-primary)] flex items-center gap-2"><TrendingUp className="w-4 h-4 text-emerald-500" /> Desempenho por campanha</h3>
          <p className="text-[11px] text-[var(--color-text-muted)] mt-1">A campanha vem do link rastreado (UTM). Leads sem link rastreado aparecem como “Sem campanha identificada”, no canal da origem cadastrada.</p>
        </div>

        {totalLeads === 0 ? (
          <EmptyState
            icon={Inbox}
            title="Nenhum lead neste filtro"
            description="Troque o período ou o canal. Para ver campanhas por nome, use links rastreados em Análises de Marketing › Links rastreados."
            className="border-none rounded-none"
          />
        ) : (
          <Exibicao id="marketing-marketingcampanhasdados" natural="lista"><Table>
            <TableHeader>
              <TableRow>
                <TableHead>Campanha</TableHead>
                <TableHead>Canal</TableHead>
                <TableHead className="text-right">Leads</TableHead>
                <TableHead className="text-right">Vendas</TableHead>
                <TableHead className="text-right">Conversão</TableHead>
                <TableHead className="text-right">Receita</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {porCampanha.map((c) => {
                const taxa = c.leads > 0 ? (c.vendas / c.leads) * 100 : 0;
                return (
                  <TableRow key={`${c.canal}||${c.campanha}`}>
                    <TableCell><span className="font-bold text-[var(--color-text-primary)] text-sm">{c.campanha}</span></TableCell>
                    <TableCell><Badge variant="secondary">{c.canal}</Badge></TableCell>
                    <TableCell className="text-right"><span className="font-mono text-xs font-bold text-[var(--color-primary-blue)]">{c.leads}</span></TableCell>
                    <TableCell className="text-right"><span className="font-mono text-xs font-bold text-emerald-600 dark:text-emerald-400">{c.vendas}</span></TableCell>
                    <TableCell className="text-right"><Badge variant={taxa > 20 ? "success" : taxa > 0 ? "warning" : "secondary"}>{pct(taxa)}</Badge></TableCell>
                    <TableCell className="text-right text-xs font-bold text-[var(--color-text-primary)]">{c.receita > 0 ? formatCurrency(c.receita) : "—"}</TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table></Exibicao>
        )}
      </Card>
    </PageContainer>
  );
}

import { AbasPagina } from "../../components/ui/abas-pagina";
import { useState, type ReactNode } from "react";
import { Link } from "react-router-dom";
import { Bot, Workflow, Zap, ChevronRight, Activity, BookOpen, Lightbulb, AlertTriangle, Gauge, Link2 } from "lucide-react";
import { PageContainer } from "../../components/PageContainer";
import { Card } from "../../components/ui/card";
import { useIAOverview } from "../../hooks/useIAOverview";
import { ConsumoOpenAI } from "../../components/ai/ConsumoOpenAI";

type Aba = "resumo" | "atividade" | "conhecimento";
const ABAS: { id: Aba; label: string }[] = [
  { id: "resumo", label: "Resumo" },
  { id: "atividade", label: "Atividade" },
  { id: "conhecimento", label: "Conhecimento" },
];

const fmtData = (iso?: string | null) => (iso ? new Date(iso).toLocaleString("pt-BR", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" }) : "—");
function Kpi({ icon: Icon, label, value, hint, tone }: { icon: any; label: string; value: string | number; hint?: string; tone?: "warn" | "bad" }) {
  const color = tone === "bad" ? "text-rose-500" : tone === "warn" ? "text-amber-500" : "text-[var(--color-text-primary)]";
  return (
    <Card className="p-4">
      <div className="flex items-center gap-2 text-xs text-[var(--color-text-faint)]"><Icon className="w-3.5 h-3.5" />{label}</div>
      <div className={`text-2xl font-black mt-1 ${color}`}>{value}</div>
      {hint && <div className="text-[11px] text-[var(--color-text-muted)] mt-0.5">{hint}</div>}
    </Card>
  );
}

const SHORTCUTS = [
  { to: "/app/configuracoes/sistema/consumo-ia", icon: Gauge, title: "Consumo de IA", desc: "Quanto foi usado, por quem e quando" },
  { to: "/app/configuracoes/sistema/aurora", icon: Bot, title: "Agentes", desc: "Quem está ligado e o que cada um faz" },
  { to: "/app/configuracoes/crm/gatilhos-ia", icon: Zap, title: "Gatilhos da IA", desc: "O que acontece sozinho pela nota do lead" },
  { to: "/app/configuracoes/integracoes/links-dinamicos", icon: Link2, title: "Links dos assistentes", desc: "Pagamento, agenda e contrato que a IA envia" },
  { to: "/app/configuracoes/crm/funis", icon: Workflow, title: "Funis & etapas", desc: "As etapas por onde o lead passa" },
];

/** Resumo do que a IA fez, com um atalho para cada configuração. */
export default function VisaoGeralIA() {
  const { data: ia, loading } = useIAOverview();
  const [aba, setAba] = useState<Aba>("resumo");

  const baixa = (ia?.erros7d ?? 0) > 0 || (ia?.falhasModelo7d ?? 0) > 0;
  const aviso = (txt: string) => <Card className="p-5 text-sm text-[var(--color-text-muted)]">{txt}</Card>;
  const Titulo = ({ children }: { children: ReactNode }) => <h2 className="text-sm font-black uppercase tracking-wider text-[var(--color-text-faint)]">{children}</h2>;

  return (
    <PageContainer
      title="Inteligência Artificial"
      description="O que a inteligência artificial fez nos últimos dias e onde configurar cada coisa."
    >
     <div className="space-y-5">
      <AbasPagina<Aba> abas={ABAS} value={aba} onChange={setAba} ariaLabel="Visão geral da IA" />

      {aba === "resumo" && (
        <>
          <section className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <Kpi icon={Activity} label="Interações (7 dias)" value={loading ? "…" : ia?.interacoes7d ?? 0} hint={`${ia?.handoffs7d ?? 0} passaram para humano`} />
            <Kpi icon={AlertTriangle} label="Erros (7 dias)" value={loading ? "…" : (ia?.erros7d ?? 0) + (ia?.falhasModelo7d ?? 0)} hint={`${ia?.falhasModelo7d ?? 0} falhas de modelo`} tone={baixa ? "warn" : undefined} />
            <Kpi icon={BookOpen} label="Conhecimento" value={loading ? "…" : ia?.conhecimentoTotal ?? 0} hint={`${ia?.aprendizados ?? 0} aprendizados ativos`} />
          </section>
          <ConsumoOpenAI />
          <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {SHORTCUTS.map((s) => (
              <Link key={s.to} to={s.to} className="group">
                <Card className="p-4 h-full flex items-start gap-3 hover:border-[var(--color-primary-blue)]/40 transition-colors">
                  <s.icon className="w-5 h-5 text-[var(--color-primary-blue)] shrink-0 mt-0.5" />
                  <div className="min-w-0 flex-1">
                    <div className="text-sm font-bold flex items-center justify-between">{s.title}<ChevronRight className="w-4 h-4 text-[var(--color-text-faint)] group-hover:translate-x-0.5 transition-transform" /></div>
                    <div className="text-xs text-[var(--color-text-muted)] mt-0.5">{s.desc}</div>
                  </div>
                </Card>
              </Link>
            ))}
          </section>
          <section className="space-y-3">
            <Titulo>Análises recentes</Titulo>
            {!ia || ia.insights.length === 0 ? aviso("Nenhum insight gerado ainda.") : (
              <Card className="divide-y divide-[var(--color-border-subtle)]">
                {ia.insights.map((i) => (
                  <div key={i.id} className="flex items-start gap-3 px-5 py-3">
                    <Lightbulb className={`w-4 h-4 mt-0.5 shrink-0 ${i.severity === "high" || i.severity === "critical" ? "text-rose-500" : "text-amber-500"}`} />
                    <div className="min-w-0 flex-1">
                      <div className="text-sm font-bold">{i.title}</div>
                      {i.description && <div className="text-xs text-[var(--color-text-muted)] line-clamp-2">{i.description}</div>}
                    </div>
                    <div className="text-[11px] text-[var(--color-text-faint)] shrink-0">{fmtData(i.detected_at)}</div>
                  </div>
                ))}
              </Card>
            )}
          </section>
        </>
      )}

      {aba === "atividade" && (
        <section className="space-y-3">
          <Titulo>Últimas interações da IA com leads</Titulo>
          {!ia || ia.recentes.length === 0 ? aviso("Nenhuma interação registrada ainda.") : (
            <Card className="divide-y divide-[var(--color-border-subtle)]">
              {ia.recentes.map((r) => (
                <div key={r.id} className="px-5 py-3 space-y-1">
                  <div className="flex items-center justify-between gap-3 text-xs">
                    <span className="font-bold">{r.acao || "Interação"}{r.score != null ? ` · score ${r.score}` : ""}</span>
                    <span className="text-[var(--color-text-faint)] shrink-0">{fmtData(r.created_at)}</span>
                  </div>
                  {(r.stage_before || r.stage_after) && r.stage_before !== r.stage_after && <div className="text-[11px] text-[var(--color-text-muted)]">Etapa: {r.stage_before || "—"} → {r.stage_after || "—"}</div>}
                  {r.resposta_enviada && <div className="text-xs text-[var(--color-text-muted)] line-clamp-2">“{r.resposta_enviada}”</div>}
                  {r.handoff_motivo && <div className="text-[11px] font-bold text-amber-500">Passou para humano: {r.handoff_motivo}</div>}
                  {r.erro && <div className="text-[11px] font-bold text-rose-500 line-clamp-2">Erro: {r.erro}</div>}
                </div>
              ))}
            </Card>
          )}
        </section>
      )}

      {aba === "conhecimento" && (
        <section className="space-y-3">
          <Titulo>Base de conhecimento ({ia?.conhecimentoTotal ?? 0})</Titulo>
          {!ia || ia.conhecimento.length === 0 ? aviso("Nenhum documento na base de conhecimento.") : (
            <Card className="divide-y divide-[var(--color-border-subtle)]">
              {ia.conhecimento.map((k) => (
                <div key={k.id} className="flex items-center gap-3 px-5 py-3">
                  <BookOpen className="w-4 h-4 text-[var(--color-text-faint)] shrink-0" />
                  <div className="text-sm font-bold truncate flex-1">{k.title}</div>
                  <div className="text-[11px] text-[var(--color-text-faint)] shrink-0">{fmtData(k.updated_at)}</div>
                </div>
              ))}
            </Card>
          )}
          <p className="text-xs text-[var(--color-text-muted)]">{ia?.aprendizados ?? 0} aprendizado(s) ativo(s) que a Aurora já usa nas respostas.</p>
        </section>
      )}

     </div>
    </PageContainer>
  );
}

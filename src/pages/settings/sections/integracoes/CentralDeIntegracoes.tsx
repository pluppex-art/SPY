import { useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Bot, CalendarDays, ChevronDown, Link2, Mail, Megaphone, Plug, Search, ShoppingCart, Webhook, X, type LucideIcon } from "lucide-react";
import { Card } from "../../../../components/ui/card";
import { Button } from "../../../../components/ui/button";
import { Badge } from "../../../../components/ui/badge";
import { PassoAPasso } from "../../../../components/integracoes/PassoAPasso";
import { COR_DA_SITUACAO } from "../../../../components/integracoes/GuiaDaIntegracao";
import { useData } from "../../../../contexts/DataContext";
import { ACAO_DA_SITUACAO, GRUPOS, INTEGRACOES, OBJETIVOS, ROTULO_DA_SITUACAO, procurar, progresso, situacaoDe } from "../../../../lib/centralDeIntegracoes";

const ICONES: Record<string, LucideIcon> = { conexoes: CalendarDays, smtp: Mail, apps: Megaphone, herospark: ShoppingCart, webhooks: Webhook, conectores: Plug, sdr: Bot, links: Link2 };
type Filtro = "todas" | "ligadas" | "pendentes";

/** Visão geral: tudo que dá para ligar ao SPY, o que cada coisa faz em palavras simples e qual é o próximo passo. */
export function CentralDeIntegracoes() {
  const navigate = useNavigate();
  const { appSettings, globalWebhooks } = useData();
  const dados = { appSettings, globalWebhooks };
  const [busca, setBusca] = useState("");
  const [filtro, setFiltro] = useState<Filtro>("todas");
  const [objetivo, setObjetivo] = useState<string | null>(null);
  const [aberto, setAberto] = useState<string | null>(null);

  const { ligadas, total } = progresso(INTEGRACOES, dados);
  const pct = total ? Math.round((ligadas / total) * 100) : 0;

  const lista = useMemo(() => {
    let l = procurar(INTEGRACOES, busca);
    if (objetivo) l = l.filter((i) => i.objetivos.includes(objetivo));
    if (filtro === "ligadas") l = l.filter((i) => situacaoDe(i.id, dados) === "ligada");
    if (filtro === "pendentes") l = l.filter((i) => ["desligada", "preenchida", "aguardando"].includes(situacaoDe(i.id, dados)));
    return l;
  }, [busca, filtro, objetivo, appSettings, globalWebhooks]);

  const escolher = (id: string) => {
    const novo = objetivo === id ? null : id;
    setObjetivo(novo);
    const primeira = novo ? INTEGRACOES.find((i) => i.objetivos.includes(novo)) : null;
    setAberto(primeira ? primeira.id : null);
  };
  const limpar = () => { setBusca(""); setFiltro("todas"); setObjetivo(null); };

  return (
    <div className="space-y-5">
      <Card className="p-5 space-y-3">
        <div className="flex items-end justify-between gap-4 flex-wrap">
          <div>
            <h2 className="font-black text-lg">Central de Integrações</h2>
            <p className="text-sm text-[var(--color-text-secondary)] max-w-xl">Integrar é fazer o SPY conversar com outras ferramentas que você já usa. Cada cartão abaixo explica, sem termos técnicos, para que serve e como ligar.</p>
          </div>
          <div className="text-right">
            <p className="text-2xl font-black leading-none">{ligadas}<span className="text-sm font-semibold text-[var(--color-text-muted)]"> de {total}</span></p>
            <p className="text-xs text-[var(--color-text-muted)]">ligadas</p>
          </div>
        </div>
        <div className="h-2 rounded-full bg-[var(--color-surface-sunken)] overflow-hidden" role="progressbar" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100} aria-label="Integrações ligadas">
          <div className="h-full rounded-full bg-success transition-[width] duration-500" style={{ width: `${pct}%` }} />
        </div>
      </Card>

      <div className="space-y-2">
        <p className="text-sm font-bold">O que você quer fazer?</p>
        <div className="flex flex-wrap gap-2">
          {OBJETIVOS.map((o) => (
            <button key={o.id} type="button" aria-pressed={objetivo === o.id} onClick={() => escolher(o.id)}
              className={`rounded-full border px-3.5 py-1.5 text-xs font-semibold transition-colors ${objetivo === o.id ? "bg-[var(--color-primary-blue)] text-white border-transparent" : "border-[var(--color-border-default)] hover:bg-[var(--color-surface-sunken)]"}`}>{o.rotulo}</button>
          ))}
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-3">
        <label className="relative flex-1 min-w-[220px]">
          <span className="sr-only">Procurar integração</span>
          <Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-[var(--color-text-muted)]" aria-hidden="true" />
          <input value={busca} onChange={(e) => setBusca(e.target.value)} placeholder="Procure por nome ou assunto: e-mail, anúncio, pix…"
            className="w-full h-10 rounded-xl border border-[var(--color-border-default)] bg-[var(--color-surface-base)] pl-9 pr-3 text-sm" />
        </label>
        <div className="flex gap-1 rounded-xl bg-[var(--color-surface-sunken)] p-1" role="group" aria-label="Filtrar">
          {([["todas", "Todas"], ["ligadas", "Ligadas"], ["pendentes", "Para ligar"]] as [Filtro, string][]).map(([id, r]) => (
            <button key={id} type="button" aria-pressed={filtro === id} onClick={() => setFiltro(id)} className={`rounded-lg px-3 py-1.5 text-xs font-bold ${filtro === id ? "bg-[var(--color-surface-base)] shadow-sm" : "text-[var(--color-text-muted)]"}`}>{r}</button>
          ))}
        </div>
        {(busca || filtro !== "todas" || objetivo) && <Button size="sm" variant="ghost" onClick={limpar}><X size={14} aria-hidden="true" /> Limpar</Button>}
      </div>

      {lista.length === 0 && (
        <Card className="p-8 text-center space-y-2">
          <p className="font-bold">Nada encontrado para esse filtro.</p>
          <p className="text-sm text-[var(--color-text-muted)]">Tente outra palavra ou clique em Limpar para ver todas as integrações.</p>
        </Card>
      )}

      {GRUPOS.map((g) => {
        const itens = lista.filter((i) => i.grupo === g.id);
        if (!itens.length) return null;
        return (
          <section key={g.id} className="space-y-3" aria-label={g.titulo}>
            <div><h3 className="font-black text-sm">{g.titulo}</h3><p className="text-xs text-[var(--color-text-muted)]">{g.descricao}</p></div>
            <div className="grid gap-3 md:grid-cols-2">
              {itens.map((i) => {
                const s = situacaoDe(i.id, dados);
                const Icone = ICONES[i.id] ?? Plug;
                const expandido = aberto === i.id;
                return (
                  <Card key={i.id} className={`p-4 space-y-3 transition-shadow ${expandido ? "md:col-span-2 ring-1 ring-[var(--color-primary-blue)]/40" : "hover:shadow-md"}`}>
                    <div className="flex items-start gap-3">
                      <span className="shrink-0 flex h-10 w-10 items-center justify-center rounded-xl bg-[var(--color-primary-blue)]/10 text-[var(--color-primary-blue)]"><Icone size={20} aria-hidden="true" /></span>
                      <div className="min-w-0 flex-1 space-y-1">
                        <div className="flex items-center gap-2 flex-wrap">
                          <h4 className="font-black text-sm">{i.titulo}</h4>
                          {s !== "desconhecida" && <Badge variant={COR_DA_SITUACAO[s]}>{ROTULO_DA_SITUACAO[s]}</Badge>}
                        </div>
                        <p className="text-sm text-[var(--color-text-secondary)]">{i.paraQue}</p>
                        <p className="text-xs text-[var(--color-text-muted)]"><strong>Exemplo:</strong> {i.exemplo}</p>
                      </div>
                    </div>
                    <div className="flex items-center gap-2 flex-wrap">
                      <Button size="sm" variant={s === "ligada" ? "outline" : "default"} onClick={() => navigate(i.rota)}>{ACAO_DA_SITUACAO[s]}</Button>
                      <button type="button" aria-expanded={expandido} onClick={() => setAberto(expandido ? null : i.id)} className="inline-flex items-center gap-1 text-xs font-bold text-[var(--color-primary-blue)] hover:underline">
                        Como funciona <ChevronDown size={14} className={`transition-transform ${expandido ? "rotate-180" : ""}`} aria-hidden="true" />
                      </button>
                      <span className="ml-auto text-[11px] text-[var(--color-text-muted)]">{i.tempo}{i.precisaDeTI ? " · pode pedir ajuda da TI" : ""}</span>
                    </div>
                    {expandido && <div className="border-t border-[var(--color-border-default)] pt-3"><PassoAPasso item={i} /></div>}
                  </Card>
                );
              })}
            </div>
          </section>
        );
      })}
    </div>
  );
}

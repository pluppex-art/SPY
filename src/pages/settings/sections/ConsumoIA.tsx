import { useEffect, useState } from "react";
import { Sparkles } from "lucide-react";
import { Card } from "../../../components/ui/card";
import { useAuth } from "../../../contexts/AuthContext";
import { saasApi, type BillingStatus, type ConsumoDoMes } from "../../../lib/saasApi";

const QUEM = [
  { chave: "aurora", nome: "Aurora", explica: "Perguntas e pedidos que a sua equipe faz para a assistente." },
  { chave: "agente_secreto", nome: "Assessor Secreto", explica: "Leitura automática das conversas do WhatsApp." },
  { chave: "sistema", nome: "Recursos do sistema", explica: "Textos, páginas, análises e outras ajudas de IA nas telas." },
  { chave: "outros", nome: "Outros agentes", explica: "Agentes especiais (financeiro, CRM e semelhantes)." },
] as const;

const numero = (n: number) => n.toLocaleString("pt-BR");
const vezes = (n: number) => `${numero(n)} ${n === 1 ? "vez" : "vezes"}`;

/** Mês atual e os cinco anteriores, no formato "2026-12". */
export function ultimosMeses() {
  const hoje = new Date();
  return Array.from({ length: 6 }, (_, i) => {
    const d = new Date(hoje.getFullYear(), hoje.getMonth() - i, 1);
    const valor = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
    const nome = d.toLocaleDateString("pt-BR", { month: "long", year: "numeric" });
    return { valor, nome: nome[0].toUpperCase() + nome.slice(1) };
  });
}

type Meses = ReturnType<typeof ultimosMeses>;

export function ConsumoIA({ limite, meses, mes, onMes }: { limite?: BillingStatus["ai"]; meses: Meses; mes: string; onMes: (m: string) => void }) {
  const { activeTenantId, activeTenantName } = useAuth();
  const [dados, setDados] = useState<ConsumoDoMes | null>(null);
  const [erro, setErro] = useState("");

  useEffect(() => {
    if (!activeTenantId) return;
    let cancelado = false;
    setDados(null);
    setErro("");
    saasApi.consumo(mes, activeTenantId)
      .then((v) => { if (!cancelado) setDados(v); })
      .catch((e) => { if (!cancelado) setErro(e.message || "Erro ao carregar o consumo."); });
    return () => { cancelado = true; };
  }, [activeTenantId, mes]);

  const mesAtual = mes === meses[0].valor;
  const pct = mesAtual && limite?.limit ? Math.min(100, Math.round((limite.used / limite.limit) * 100)) : null;
  const corDoLimite = pct === null ? "" : pct >= 100 ? "bg-danger" : pct >= (limite?.warnPct ?? 80) ? "bg-warning" : "bg-success";
  const maiorDia = Math.max(1, ...(dados?.porDia.map((d) => d.tokens) ?? []));

  return (
    <Card className="p-5 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2 text-sm font-bold"><Sparkles className="w-4 h-4" /> {activeTenantName ?? "Sua empresa"}</div>
        <select
          aria-label="Mês"
          value={mes}
          onChange={(e) => onMes(e.target.value)}
          className="rounded-lg border border-[var(--color-border-default)] bg-transparent px-3 py-1.5 text-sm"
        >
          {meses.map((m) => <option key={m.valor} value={m.valor}>{m.nome}</option>)}
        </select>
      </div>

      {erro ? <p className="text-sm text-danger">{erro}</p> : !dados ? <p className="text-sm text-[var(--color-text-muted)]">Carregando…</p> : (
        <>
          <div>
            <p className="text-2xl font-black">{numero(dados.total.tokens)} <span className="text-sm font-medium text-[var(--color-text-muted)]">tokens{pct !== null ? ` de ${numero(limite!.limit!)}` : ""} · IA usada {vezes(dados.total.respostas)}</span></p>
            {pct !== null && (
              <div className="mt-2 space-y-1">
                <div className="h-2 rounded-full bg-[var(--color-surface-sunken)] overflow-hidden"><div className={`h-full ${corDoLimite}`} style={{ width: `${pct}%` }} /></div>
                <p className="text-xs text-[var(--color-text-muted)]">{pct}% do limite do mês{limite?.hardStop ? " · a IA pausa ao atingir o limite" : " · apenas aviso ao atingir o limite"}</p>
              </div>
            )}
          </div>

          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {QUEM.map((q) => {
              const s = dados.porQuem[q.chave];
              return (
                <div key={q.chave} className="rounded-xl border border-[var(--color-border-default)] p-3">
                  <p className="text-sm font-bold">{q.nome}</p>
                  <p className="text-lg font-black">{numero(s.tokens)}</p>
                  <p className="text-xs text-[var(--color-text-muted)]">usado {vezes(s.respostas)}</p>
                  <p className="mt-1 text-xs text-[var(--color-text-muted)]">{q.explica}</p>
                </div>
              );
            })}
          </div>

          {dados.porDia.length === 0 ? <p className="text-sm text-[var(--color-text-muted)]">Nenhum uso de IA registrado neste mês.</p> : (
            <div>
              <p className="mb-2 text-sm font-bold">Dia a dia</p>
              <ul className="max-h-72 overflow-y-auto space-y-1.5 pr-1">
                {dados.porDia.map((d) => (
                  <li key={d.dia} className="grid grid-cols-[3rem_1fr_auto] items-center gap-3 text-sm">
                    <span className="text-[var(--color-text-muted)]">{d.dia.slice(8)}/{d.dia.slice(5, 7)}</span>
                    <div className="h-2 rounded-full bg-[var(--color-surface-sunken)] overflow-hidden"><div className="h-full bg-info" style={{ width: `${Math.max(1, (d.tokens / maiorDia) * 100)}%` }} /></div>
                    <span className="text-right tabular-nums">{numero(d.tokens)}<span className="text-xs text-[var(--color-text-muted)]"> · Aurora {vezes(d.aurora.respostas)}</span></span>
                  </li>
                ))}
              </ul>
            </div>
          )}

          <p className="text-xs text-[var(--color-text-muted)]">Os números são uma estimativa do volume de texto processado pela IA. Não são valores em reais.</p>
        </>
      )}
    </Card>
  );
}

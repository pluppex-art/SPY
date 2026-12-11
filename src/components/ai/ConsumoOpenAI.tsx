import { useEffect, useState } from "react";
import { Card } from "../ui/card";
import { supabase } from "../../lib/supabase";
import { useAuth } from "../../contexts/AuthContext";

/** Empresa que guarda o resumo (SPY): o coletor do n8n grava uma linha só, com todos os projetos. */
const TENANT_SPY = "27ef95ee-84dd-499e-9f25-cd9baecb5fe4";

interface Projeto {
  id: string;
  nome: string;
  usd_30d: number;
  usd_mes: number;
  tokens_entrada: number;
  tokens_saida: number;
  pedidos: number;
  tokens_spy: number;
}

interface Resumo {
  atualizado_em: string;
  projetos: Projeto[];
}

const usd = (v: number) => v.toLocaleString("en-US", { style: "currency", currency: "USD" });
const num = (v: number) => v.toLocaleString("pt-BR");

/** Gasto cobrado pela OpenAI por cliente. Só o master vê: é custo da plataforma, não do cliente. */
export function ConsumoOpenAI() {
  const { user, activeTenantId } = useAuth();
  const [resumo, setResumo] = useState<Resumo | null>(null);
  // Só com o SPY selecionado: dentro da empresa de um cliente, o gasto dos outros não aparece.
  const noSpy = !!user?.isMaster && activeTenantId === user.tenantId;

  useEffect(() => {
    if (!noSpy || !supabase) return;
    supabase
      .from("app_settings")
      .select("value")
      .eq("tenant_id", TENANT_SPY)
      .eq("key", "openai_consumo")
      .maybeSingle()
      .then(({ data }) => setResumo((data?.value as Resumo) ?? null));
  }, [noSpy]);

  if (!noSpy || !resumo) return null;

  const projetos = [...resumo.projetos].sort((a, b) => b.usd_30d - a.usd_30d);
  const total = projetos.reduce((s, p) => s + p.usd_30d, 0);

  return (
    <section className="space-y-3">
      <h2 className="text-sm font-black uppercase tracking-wider text-[var(--color-text-faint)]">Gasto na OpenAI (30 dias)</h2>
      <Card className="overflow-x-auto">
        <table className="w-full text-xs">
          <thead className="text-[var(--color-text-faint)] text-left">
            <tr>
              <th className="px-5 py-2 font-medium">Cliente (projeto)</th>
              <th className="px-3 py-2 font-medium text-right">Neste mês</th>
              <th className="px-3 py-2 font-medium text-right">30 dias</th>
              <th className="px-3 py-2 font-medium text-right">Pedidos</th>
              <th className="px-3 py-2 font-medium text-right">Tokens cobrados</th>
              <th className="px-5 py-2 font-medium text-right">Tokens no SPY</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[var(--color-border-subtle)]">
            {projetos.map((p) => (
              <tr key={p.id}>
                <td className="px-5 py-2 font-bold">{p.nome}</td>
                <td className="px-3 py-2 text-right tabular-nums">{usd(p.usd_mes)}</td>
                <td className="px-3 py-2 text-right tabular-nums">{usd(p.usd_30d)}</td>
                <td className="px-3 py-2 text-right tabular-nums">{num(p.pedidos)}</td>
                <td className="px-3 py-2 text-right tabular-nums">{num(p.tokens_entrada + p.tokens_saida)}</td>
                <td className="px-5 py-2 text-right tabular-nums">{num(p.tokens_spy)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </Card>
      <p className="text-xs text-[var(--color-text-muted)]">
        Total em 30 dias: {usd(total)} · valores em dólar, direto da OpenAI · atualizado em{" "}
        {new Date(resumo.atualizado_em).toLocaleString("pt-BR")}. Ollama e Gemini não entram aqui.
      </p>
    </section>
  );
}

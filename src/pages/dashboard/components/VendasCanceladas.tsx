import { useEffect, useState } from "react";
import { Ban, Percent, TrendingDown } from "lucide-react";
import { Card } from "../../../components/ui/card";
import { StatCard } from "../../../components/ui/stat-card";
import { SectionTitle } from "../../../components/ui/section-title";
import { HelpTip } from "../../../components/ui/help-tip";
import { useAuth } from "../../../contexts/AuthContext";
import { useLocalization } from "../../../contexts/LocalizationContext";
import { supabase } from "../../../lib/supabase";
import { useUnidadeMax } from "../../../lib/unidadeMaxdata";

const MAX_LINHAS = 50;
/** Mesmo corte do resumo no banco: acima disso é erro de cadastro na origem. */
const VALOR_MAXIMO = 1_000_000;

type Venda = { id: string; cliente_nome: string | null; valor_total: number | null; data_venda: string | null; forma_pagamento: string | null };
type Totais = { registros: number; canceladas: number; canceladas_valor: number };

const diaSeguinte = (iso: string) => { const d = new Date(`${iso}T12:00:00Z`); d.setUTCDate(d.getUTCDate() + 1); return d.toISOString().slice(0, 10); };

/** Ruptura > Cancelamentos para loja Max Data (sem contratos): as vendas canceladas do período, somadas no banco. */
export default function VendasCanceladas({ dateFrom, dateTo, periodo }: { dateFrom: string | null; dateTo: string | null; periodo: string }) {
  const { activeTenantId } = useAuth();
  const { formatCurrency } = useLocalization();
  const [unidade] = useUnidadeMax();
  const [dados, setDados] = useState<{ totais: Totais; vendas: Venda[] } | null>(null);
  const [falhou, setFalhou] = useState(false);

  useEffect(() => {
    setDados(null); setFalhou(false);
    if (!activeTenantId || !supabase) return;
    let off = false;
    let lista: any = supabase.from("maxdata_vendas").select("id,cliente_nome,valor_total,data_venda,forma_pagamento")
      .eq("tenant_id", activeTenantId).eq("status", "cancelada").lte("valor_total", VALOR_MAXIMO);
    if (unidade) lista = lista.eq("externo_sistema", unidade);
    if (dateFrom) lista = lista.gte("data_venda", dateFrom);
    if (dateTo) lista = lista.lt("data_venda", diaSeguinte(dateTo));
    Promise.all([
      supabase.rpc("maxdata_panorama", { p_tenant: activeTenantId, p_de: dateFrom || null, p_ate: dateTo || null, p_origem: unidade || null }),
      lista.order("data_venda", { ascending: false }).limit(MAX_LINHAS),
    ]).then(([t, v]: any[]) => {
      if (off) return;
      if (t.error || v.error) { setFalhou(true); return; }
      setDados({ totais: t.data, vendas: v.data ?? [] });
    }).catch(() => { if (!off) setFalhou(true); });
    return () => { off = true; };
  }, [activeTenantId, unidade, dateFrom, dateTo]);

  const aviso = (texto: string) => <p className="px-4 py-10 text-center text-xs italic text-[var(--color-text-faint)]">{texto}</p>;
  if (falhou) return aviso("Não foi possível carregar as vendas canceladas. Troque o período ou tente de novo.");
  if (!dados) return aviso("Carregando vendas canceladas…");

  const qtd = Number(dados.totais?.canceladas) || 0;
  const valor = Number(dados.totais?.canceladas_valor) || 0;
  const registros = Number(dados.totais?.registros) || 0;
  const taxa = registros > 0 ? Math.round((qtd / registros) * 1000) / 10 : 0;

  return (
    <>
      <div className="grid grid-cols-2 xl:grid-cols-3 gap-2.5 sm:gap-4">
        <StatCard icon={Ban} tone="danger" label="Vendas canceladas" value={String(qtd)} caption={periodo} sub={`de ${registros} registros`} />
        <StatCard icon={TrendingDown} tone="danger" label="Valor cancelado" value={formatCurrency(valor)} caption={periodo} sub="vendas que não viraram receita" />
        <StatCard icon={Percent} tone="warning" label="Taxa de cancelamento" value={`${taxa}%`} caption={periodo} sub="canceladas ÷ registros" />
      </div>
      <Card className="shadow-sm overflow-hidden">
        <div className="p-5 pb-3">
          <SectionTitle as="h4">Últimas vendas canceladas <HelpTip label="Sobre Últimas vendas canceladas">As vendas canceladas mais recentes do período, trazidas da Max Data.</HelpTip></SectionTitle>
        </div>
        {dados.vendas.length === 0 ? aviso("Nenhuma venda cancelada no período.") : (
          <div className="overflow-x-auto">
            <table className="w-full text-xs text-left min-w-[520px]">
              <thead className="bg-[var(--color-surface-sunken)] border-y border-[var(--color-border-subtle)] text-[11px] uppercase font-bold text-[var(--color-text-faint)]">
                <tr><th className="px-3 py-2.5">Cliente</th><th className="px-3 py-2.5">Data da venda</th><th className="px-3 py-2.5">Pagamento</th><th className="px-3 py-2.5 text-right">Valor</th></tr>
              </thead>
              <tbody className="divide-y divide-[var(--color-border-subtle)]">
                {dados.vendas.map((v) => (
                  <tr key={v.id}>
                    <td className="px-3 py-2.5 font-bold text-[var(--color-text-primary)] break-words">{v.cliente_nome || "Consumidor final"}</td>
                    <td className="px-3 py-2.5 whitespace-nowrap">{v.data_venda ? new Date(v.data_venda).toLocaleDateString("pt-BR") : "—"}</td>
                    <td className="px-3 py-2.5 text-[var(--color-text-muted)]">{v.forma_pagamento || "—"}</td>
                    <td className="px-3 py-2.5 text-right font-mono font-bold whitespace-nowrap">{formatCurrency(Number(v.valor_total) || 0)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>
    </>
  );
}

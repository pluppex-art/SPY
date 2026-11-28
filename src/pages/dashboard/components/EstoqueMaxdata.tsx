import { useEffect, useRef, useState } from "react";
import { CircleOff, PackageMinus, Wallet, TrendingDown } from "lucide-react";
import { Card } from "../../../components/ui/card";
import { StatCard } from "../../../components/ui/stat-card";
import { SectionTitle } from "../../../components/ui/section-title";
import { HelpTip } from "../../../components/ui/help-tip";
import { useAuth } from "../../../contexts/AuthContext";
import { useLocalization } from "../../../contexts/LocalizationContext";
import { supabase } from "../../../lib/supabase";
import { useUnidadeMax } from "../../../lib/unidadeMaxdata";
import { MAXDATA_ORIGENS } from "../../../lib/useMaxdataPage";

const DIAS = 90;
const MAX_LINHAS = 100;

interface Produto {
  id: string; name: string; sku: string | null; externo_sistema: string | null; stock: number | null; stock_min: number | null;
  quantidade: number; receita: number; ultima_venda: string | null; situacao: "ruptura" | "abaixo";
}
export interface DadosEstoqueMaxdata {
  vendidos: number; ruptura: number; abaixo: number; ok: number; receita_zerados: number; custo_repor: number;
  ate: string | null; dias: number; produtos: Produto[];
}

const data = (iso: string | null) => (iso ? new Date(iso).toLocaleDateString("pt-BR") : "—");

/** Produtos da Max Data que venderam e estão zerados/abaixo do mínimo (somados no banco). `dados` fica null para empresa sem essa base. */
export function useEstoqueMaxdata(ativo: boolean) {
  const { activeTenantId } = useAuth();
  const [unidade] = useUnidadeMax();
  const chave = `${activeTenantId ?? ""}|${unidade ?? ""}`;
  const [estado, setEstado] = useState<{ chave: string; dados: DadosEstoqueMaxdata | null; falhou: boolean } | null>(null);
  const pedida = useRef("");

  useEffect(() => {
    // A conta leva alguns segundos: só quando a aba abre, e uma vez por empresa/filial.
    if (!ativo || !activeTenantId || !supabase || pedida.current === chave) return;
    pedida.current = chave;
    supabase.rpc("maxdata_estoque_ruptura", { p_tenant: activeTenantId, p_origem: unidade || null, p_dias: DIAS, p_limite: MAX_LINHAS })
      .then(({ data: d, error }: any) => {
        if (pedida.current !== chave) return; // trocou de empresa no meio
        if (error) pedida.current = ""; // reabrir a aba tenta de novo
        setEstado({ chave, falhou: !!error, dados: !error && Number(d?.vendidos) > 0 ? d : null });
      });
  }, [ativo, activeTenantId, unidade, chave]);

  const atual = estado?.chave === chave ? estado : null;
  return { carregando: ativo && !atual, dados: atual?.dados ?? null, falhou: !!atual?.falhou };
}

export default function EstoqueMaxdata({ dados }: { dados: DadosEstoqueMaxdata }) {
  const { formatCurrency } = useLocalization();
  const periodo = `${dados.dias} dias até ${data(dados.ate)}`;
  const total = dados.ruptura + dados.abaixo;
  const filial = (origem: string | null) => MAXDATA_ORIGENS.find((o) => o.value && o.value === origem)?.label ?? "";
  const th = "px-3 py-2.5 text-[11px] uppercase font-bold text-[var(--color-text-faint)] whitespace-nowrap";

  return (
    <>
      <div className="grid grid-cols-2 xl:grid-cols-4 gap-2.5 sm:gap-4">
        <StatCard icon={CircleOff} tone="danger" label="Vendem e estão zerados" value={dados.ruptura.toLocaleString("pt-BR")} caption={periodo} sub={`de ${dados.vendidos.toLocaleString("pt-BR")} produtos vendidos`} />
        <StatCard icon={PackageMinus} tone="warning" label="Abaixo do mínimo" value={dados.abaixo.toLocaleString("pt-BR")} caption={periodo} sub="vendem e precisam de reposição" />
        <StatCard icon={TrendingDown} tone="danger" label="Vendas dos zerados" value={formatCurrency(Number(dados.receita_zerados) || 0)} caption={periodo} sub="quanto esses produtos venderam" />
        <StatCard icon={Wallet} tone="warning" label="Custo para repor" value={formatCurrency(Number(dados.custo_repor) || 0)} caption="até o mínimo" sub="pelo custo cadastrado" />
      </div>

      <Card className="shadow-sm overflow-hidden">
        <div className="p-5 pb-3">
          <SectionTitle as="h4">Produtos que mais venderam e estão sem estoque <HelpTip label="Sobre Produtos que mais venderam e estão sem estoque">Produtos da Max Data com venda nos últimos {dados.dias} dias importados e saldo zerado ou abaixo do mínimo, do que mais faturou para o que menos faturou. Saldo negativo indica estoque desatualizado na Max Data: confira antes de comprar.</HelpTip></SectionTitle>
          <p className="text-[11px] text-[var(--color-text-faint)]">Saldos e vendas da última importação da Max Data (última venda em {data(dados.ate)}).</p>
        </div>
        {dados.produtos.length === 0 ? (
          <p className="px-4 py-10 text-center text-xs italic text-[var(--color-text-faint)]">Nenhum produto vendido está zerado ou abaixo do mínimo.</p>
        ) : (
          <div className="overflow-x-auto max-h-[520px] overflow-y-auto">
            <table className="w-full text-xs text-left min-w-[720px]">
              <thead className="bg-[var(--color-surface-sunken)] border-y border-[var(--color-border-subtle)] sticky top-0"><tr>
                <th className={th}>Produto</th><th className={th}>Situação</th><th className={`${th} text-right`}>Saldo</th><th className={`${th} text-right`}>Mínimo</th><th className={`${th} text-right`}>Qtd. vendida</th><th className={`${th} text-right`}>Vendas</th><th className={th}>Última venda</th>
              </tr></thead>
              <tbody className="divide-y divide-[var(--color-border-subtle)]">
                {dados.produtos.map((p) => (
                  <tr key={p.id}>
                    <td className="px-3 py-2.5 align-top">
                      <div className="font-bold text-[var(--color-text-primary)] break-words">{p.name}</div>
                      <div className="text-[11px] text-[var(--color-text-faint)] break-words">{[p.sku, filial(p.externo_sistema)].filter(Boolean).join(" · ")}</div>
                    </td>
                    <td className="px-3 py-2.5 align-top">
                      <span className={`inline-flex px-2 py-0.5 rounded-full text-[11px] font-black whitespace-nowrap ${p.situacao === "ruptura" ? "bg-rose-500/10 text-rose-600" : "bg-amber-500/10 text-amber-600"}`}>{p.situacao === "ruptura" ? "Ruptura" : "Abaixo do mínimo"}</span>
                    </td>
                    <td className="px-3 py-2.5 align-top text-right font-mono font-bold">{p.stock ?? 0}</td>
                    <td className="px-3 py-2.5 align-top text-right font-mono text-[var(--color-text-muted)]">{p.stock_min ?? 0}</td>
                    <td className="px-3 py-2.5 align-top text-right font-mono">{Number(p.quantidade).toLocaleString("pt-BR", { maximumFractionDigits: 2 })}</td>
                    <td className="px-3 py-2.5 align-top text-right font-mono font-bold whitespace-nowrap">{formatCurrency(Number(p.receita) || 0)}</td>
                    <td className="px-3 py-2.5 align-top whitespace-nowrap text-[var(--color-text-muted)]">{data(p.ultima_venda)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        {total > dados.produtos.length && (
          <p className="px-4 py-3 text-center text-[var(--color-text-faint)] text-[11px]">Mostrando os {dados.produtos.length} de maior venda, de {total.toLocaleString("pt-BR")}.</p>
        )}
      </Card>
    </>
  );
}

import { useEffect, useState } from "react";
import { Building2 } from "lucide-react";
import { Card } from "../../../components/ui/card";
import { saasApi, type ConsumoDaEmpresa } from "../../../lib/saasApi";

const numero = (n: number) => n.toLocaleString("pt-BR");

/** Quadro exclusivo do SPY (master): quanto cada empresa usou de IA no mês escolhido. */
export function ConsumoDosClientes({ mes }: { mes: string }) {
  const [empresas, setEmpresas] = useState<ConsumoDaEmpresa[] | null>(null);
  const [erro, setErro] = useState("");

  useEffect(() => {
    let cancelado = false;
    setEmpresas(null);
    setErro("");
    saasApi.consumoDosClientes(mes)
      .then((v) => { if (!cancelado) setEmpresas(v.empresas); })
      .catch((e) => { if (!cancelado) setErro(e.message || "Erro ao carregar o consumo das empresas."); });
    return () => { cancelado = true; };
  }, [mes]);

  return (
    <Card className="p-5 space-y-3">
      <div className="flex items-center gap-2 text-sm font-bold"><Building2 className="w-4 h-4" /> Todos os clientes</div>
      <p className="text-xs text-[var(--color-text-muted)]">Só o SPY vê este quadro. Os valores são tokens estimados.</p>
      {erro ? <p className="text-sm text-danger">{erro}</p> : !empresas ? <p className="text-sm text-[var(--color-text-muted)]">Carregando…</p> : empresas.length === 0 ? (
        <p className="text-sm text-[var(--color-text-muted)]">Nenhum uso de IA neste mês.</p>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-sm tabular-nums">
            <thead>
              <tr className="text-left text-xs text-[var(--color-text-muted)] border-b border-[var(--color-border-default)]">
                <th className="py-2 pr-3 font-semibold">Empresa</th>
                {["Aurora", "Assessor Secreto", "Sistema", "Outros", "Total", "Limite"].map((t) => <th key={t} className="py-2 pl-3 text-right font-semibold">{t}</th>)}
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--color-border-subtle)]">
              {empresas.map((e) => (
                <tr key={e.id ?? "sem-empresa"}>
                  <td className="py-2 pr-3 font-semibold">{e.nome}</td>
                  {[e.porQuem.aurora, e.porQuem.agente_secreto, e.porQuem.sistema, e.porQuem.outros].map((s, i) => <td key={i} className="py-2 pl-3 text-right">{numero(s.tokens)}</td>)}
                  <td className="py-2 pl-3 text-right font-bold">{numero(e.total.tokens)}</td>
                  <td className="py-2 pl-3 text-right text-[var(--color-text-muted)]">{e.limite ? `${Math.round((e.total.tokens / e.limite) * 100)}% de ${numero(e.limite)}` : "sem limite"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </Card>
  );
}

/** O que as empresas clientes pagam ao SPY: vem de Recebimentos (ligado às vendas do CRM), não dos lançamentos que elas fazem no sistema delas. */
import { useEffect, useMemo, useState } from "react";
import { CheckCircle2, CalendarClock, Wallet, FileText } from "lucide-react";
import { Card } from "../../../components/ui/card";
import { Badge } from "../../../components/ui/badge";
import { StatCard } from "../../../components/ui/stat-card";
import { PLUPPEX_TENANT_ID, supabase } from "../../../lib/supabase";
import { type Cliente, CHAVE, alocar, brl, curtoMes, mesAtual, movimentoDoMes, pagamentosDoCliente, rotuloMes, useGanhosDoCrm, usePagamentosAutomaticos } from "./recebimentosCalculo";

export function PagamentosAoSpy() {
  const [clientes, setClientes] = useState<Cliente[]>([]);
  const [pronto, setPronto] = useState(false);
  const auto = usePagamentosAutomaticos();
  const { ganhos } = useGanhosDoCrm();
  useEffect(() => {
    if (!supabase) return;
    void supabase.from("app_settings").select("value").eq("tenant_id", PLUPPEX_TENANT_ID).eq("key", CHAVE).maybeSingle().then(({ data }) => {
      setClientes(Array.isArray((data as any)?.value?.clientes) ? (data as any).value.clientes : []);
      setPronto(true);
    });
  }, []);

  const mes = mesAtual();
  const linhas = useMemo(() => clientes.map((c) => {
    const a = alocar(c, pagamentosDoCliente(c, auto.porEmpresa, ganhos));
    const mov = movimentoDoMes(c, a, mes);
    const g = c.leadGanhoId ? ganhos[c.leadGanhoId] : undefined;
    const total = c.proposta?.total || (c.contrato && g ? g.valor : 0) || 0;
    const dono = (c.contato || g?.nome || "").trim();
    return { c, a, mov, total, falta: total > 0 ? Math.max(0, total - a.recebido) : 0, dono };
  }).sort((x, y) => y.a.recebido - x.a.recebido), [clientes, auto.porEmpresa, ganhos, mes]);

  const pagantes = linhas.filter((l) => !l.c.parceiro);
  const recebidoTotal = pagantes.reduce((t, l) => t + l.a.recebido, 0);
  const recebidoMes = pagantes.reduce((t, l) => t + l.mov.recebido, 0);
  const aReceberMes = pagantes.reduce((t, l) => t + Math.max(0, l.mov.previsto - l.mov.recebido), 0);
  const faltaContratos = pagantes.reduce((t, l) => t + l.falta, 0);

  return (
    <div className="space-y-4">
      <div>
        <h3 className="text-sm font-black text-[var(--color-text-primary)]">O que as empresas pagam ao SPY</h3>
        <p className="text-[11px] text-[var(--color-text-muted)] m-0">Vem de Recebimentos, ligado às vendas fechadas do CRM. Parceiros não entram na soma. Abaixo, o faturamento que as empresas registram no sistema delas.</p>
      </div>
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        <StatCard icon={CheckCircle2} color="#10b981" label={`Recebido em ${rotuloMes(mes)}`} value={brl(recebidoMes)} sub="inclui meses adiantados" hint="Dinheiro que entrou neste mês: pagamentos do mês e meses pagos adiantado. Quem pagou vários meses de uma vez conta uma vez só, no mês em que pagou." />
        <StatCard icon={CalendarClock} color="#f59e0b" label="A receber no mês" value={brl(aReceberMes)} sub="ainda não pagaram" hint="O que falta cair neste mês." />
        <StatCard icon={Wallet} color="#3b82f6" label="Recebido no total" value={brl(recebidoTotal)} sub={`${pagantes.filter((l) => l.a.recebido > 0).length} cliente(s)`} hint="Tudo que já entrou de cada cliente, desde o primeiro pagamento." />
        <StatCard icon={FileText} color="#6366f1" label="Falta dos contratos" value={brl(faltaContratos)} sub="propostas e contratos" hint="Contratos e propostas ainda não pagos por inteiro (ex.: Flex Agro com a implementação parcelada)." />
      </div>
      <Card className="overflow-hidden">
        {!pronto ? <p className="p-6 text-sm text-[var(--color-text-muted)]">Carregando…</p> : linhas.length === 0 ? <p className="p-6 text-sm text-center text-[var(--color-text-muted)]">Nenhum cliente em Recebimentos ainda.</p> : (
          <div className="overflow-x-auto">
            <table className="w-full text-xs min-w-[720px]">
              <thead className="bg-[var(--color-surface-sunken)] text-[10px] uppercase tracking-wider text-[var(--color-text-faint)]">
                <tr><th className="py-2.5 px-4 text-left">Cliente</th><th className="py-2.5 px-3 text-right">Contrato</th><th className="py-2.5 px-3 text-right">Recebido</th><th className="py-2.5 px-3 text-right">Falta</th><th className="py-2.5 px-3 text-left">Situação</th></tr>
              </thead>
              <tbody className="divide-y divide-[var(--color-border-subtle,var(--color-border-default))]">
                {linhas.map(({ c, a, total, falta, dono }) => (
                  <tr key={c.id}>
                    <td className="py-3 px-4">{dono ? <><span className="font-bold text-[var(--color-text-primary)] block">{dono}</span><span className="text-[11px] text-[var(--color-text-muted)] block">{c.nome}</span></> : <span className="font-bold text-[var(--color-text-primary)] block">{c.nome}</span>}</td>
                    <td className="py-3 px-3 text-right tabular-nums">{total > 0 ? brl(total) : "—"}</td>
                    <td className="py-3 px-3 text-right tabular-nums font-black text-emerald-500">{brl(a.recebido)}</td>
                    <td className="py-3 px-3 text-right tabular-nums text-amber-500">{total > 0 ? brl(falta) : "—"}</td>
                    <td className="py-3 px-3">{c.parceiro ? <Badge variant="info">Parceiro</Badge> : c.situacao === "cancelado" ? <Badge variant="neutral">Cancelado</Badge> : a.pagoAte ? <span className="text-[var(--color-text-muted)]">Pago até {curtoMes(a.pagoAte)}{a.voltaEm ? ` · volta em ${curtoMes(a.voltaEm)}` : ""}</span> : <Badge variant="warning">A receber</Badge>}</td>
                  </tr>))}
              </tbody>
            </table>
          </div>)}
      </Card>
    </div>
  );
}

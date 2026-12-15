import { useEffect, useMemo, useState } from "react";
import { Loader2, Repeat } from "lucide-react";
import { toast } from "sonner";
import { Modal } from "../../../components/ui/modal";
import { Button } from "../../../components/ui/button";
import { brl, fmtDate, saasApi, STATUS_LABEL, type Plan, type Subscription } from "../../../lib/saasApi";
import { supabase } from "../../../lib/supabase";
import { invalidateBillingStatus } from "../../../hooks/useBillingStatus";

const usuariosDoPlano = (p?: Plan | null) => (p?.limits?.users ? `${p.limits.users} usuário${Number(p.limits.users) === 1 ? "" : "s"}` : "usuários conforme o plano");

/**
 * Troca o plano de uma empresa que já existe (só master). O status, o teste, o vencimento e a cobrança ficam como estão:
 * muda o plano, liga os módulos dele e ajusta o teto de IA. Nada é desligado.
 */
export function TrocarPlanoModal({ empresa, onClose, onMudou }: { empresa: { id: string; name: string } | null; onClose: () => void; onMudou: () => void }) {
  const [planos, setPlanos] = useState<Plan[]>([]);
  const [assinatura, setAssinatura] = useState<Subscription | null>(null);
  const [escolhido, setEscolhido] = useState("");
  const [carregando, setCarregando] = useState(true);
  const [salvando, setSalvando] = useState(false);

  useEffect(() => {
    if (!empresa) return;
    let vivo = true;
    setCarregando(true); setEscolhido(""); setAssinatura(null);
    (async () => {
      try {
        const [p, s] = await Promise.all([
          saasApi.plans(),
          supabase ? supabase.from("tenant_subscriptions").select("*").eq("tenant_id", empresa.id).maybeSingle() : Promise.resolve({ data: null }),
        ]);
        if (!vivo) return;
        setPlanos(p);
        const sub = (s.data as Subscription | null) ?? null;
        setAssinatura(sub);
        setEscolhido(sub?.plan_id ?? "");
      } catch { if (vivo) toast.error("Não consegui ler os planos."); }
      finally { if (vivo) setCarregando(false); }
    })();
    return () => { vivo = false; };
  }, [empresa]);

  const atual = useMemo(() => planos.find((p) => p.id === assinatura?.plan_id) ?? null, [planos, assinatura]);
  const novo = useMemo(() => planos.find((p) => p.id === escolhido) ?? null, [planos, escolhido]);
  // Planos desativados só aparecem se a empresa ainda está neles.
  const opcoes = useMemo(() => planos.filter((p) => p.active || p.id === assinatura?.plan_id).sort((a, b) => (a.sort_order ?? 0) - (b.sort_order ?? 0)), [planos, assinatura]);
  const mudou = !!escolhido && escolhido !== assinatura?.plan_id;

  async function trocar() {
    if (!empresa || !escolhido) return;
    setSalvando(true);
    try {
      await saasApi.applyPlan(empresa.id, escolhido, true);
      invalidateBillingStatus();
      toast.success(`Plano de ${empresa.name} trocado para ${novo?.name ?? "o novo plano"}.`);
      onMudou();
      onClose();
    } catch (e: any) { toast.error(e?.message || "Não foi possível trocar o plano."); }
    finally { setSalvando(false); }
  }

  return (
    <Modal isOpen={!!empresa} onClose={onClose} title={`Plano · ${empresa?.name ?? ""}`}>
      {carregando ? <div className="py-8 flex justify-center"><Loader2 className="w-5 h-5 animate-spin" /></div> : (
        <div className="space-y-4 text-sm">
          <div className="rounded-xl border border-[var(--color-border-default)] p-3 space-y-1">
            {assinatura ? (
              <>
                <p><b>Plano atual:</b> {atual ? `${atual.name} (${usuariosDoPlano(atual)}, ${brl(atual.price_cents)} por mês)` : "sem plano definido"}</p>
                <p><b>Situação:</b> {STATUS_LABEL[assinatura.status] ?? assinatura.status}
                  {assinatura.status === "trial" ? ` · teste até ${fmtDate(assinatura.trial_ends_at)}` : assinatura.current_period_end ? ` · vence em ${fmtDate(assinatura.current_period_end)}` : ""}</p>
              </>
            ) : <p className="text-[var(--color-text-muted)]">Esta empresa ainda não tem assinatura. Ao escolher um plano, ela entra {`com o período de teste do plano, se houver, ou ativa.`}</p>}
          </div>

          <label className="block">
            <span className="text-xs font-bold">Novo plano</span>
            <select value={escolhido} onChange={(e) => setEscolhido(e.target.value)}
              className="mt-1 w-full h-11 px-3 rounded-xl border border-[var(--color-border-default)] bg-[var(--color-surface-sunken)]">
              <option value="">Escolha o plano…</option>
              {opcoes.map((p) => <option key={p.id} value={p.id}>{p.name} · {usuariosDoPlano(p)} · {brl(p.price_cents)}/mês{p.active ? "" : " (desativado)"}</option>)}
            </select>
          </label>

          {mudou && novo && (
            <ul className="text-xs text-[var(--color-text-muted)] space-y-1 list-disc pl-5">
              <li>O plano passa a ser <b className="text-[var(--color-text-primary)]">{novo.name}</b> ({usuariosDoPlano(novo)}).</li>
              <li>Os módulos do plano são ligados e o teto de IA acompanha o plano. Nenhum módulo é desligado.</li>
              {assinatura && <li>A situação{assinatura.status === "trial" ? " e o fim do teste" : " e o vencimento"} continuam como estão.</li>}
              {assinatura?.gateway_subscription_id && <li className="text-amber-600">Esta empresa tem cobrança recorrente ligada: o valor cobrado do cliente não muda sozinho. Acerte-o no gateway.</li>}
            </ul>
          )}

          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={onClose}>Fechar</Button>
            <Button disabled={salvando || !mudou} onClick={trocar}><Repeat className="w-4 h-4 mr-1" />{salvando ? "Trocando…" : "Trocar plano"}</Button>
          </div>
        </div>
      )}
    </Modal>
  );
}

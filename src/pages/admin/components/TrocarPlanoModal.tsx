import { useEffect, useMemo, useState } from "react";
import { Loader2, Repeat } from "lucide-react";
import { toast } from "sonner";
import { Modal } from "../../../components/ui/modal";
import { Button } from "../../../components/ui/button";
import { brl, fmtDate, saasApi, STATUS_LABEL, type Plan, type Subscription } from "../../../lib/saasApi";
import { supabase } from "../../../lib/supabase";
import { invalidateBillingStatus } from "../../../hooks/useBillingStatus";

const PERSONALIZADO = "__personalizado__";
const TOKENS_POR_USUARIO = 4_000_000; // mesma proporção dos planos de 1, 3, 5 e 10 usuários
const PRECO_POR_USUARIO_CENTS = 19_700;
/** Código do plano personalizado de uma empresa (um por empresa; trocar a quantidade ou o valor edita o mesmo plano). */
const codigoPersonalizado = (empresaId: string) => `ent-${empresaId.replace(/-/g, "").slice(0, 12)}`;
/** "1970", "1970,50" e "1.970,50" viram centavos; texto inválido vira null. */
const emCentavos = (txt: string): number | null => {
  const t = txt.replace(/[^\d.,]/g, "").trim();
  if (!t) return null;
  // "3.152" é três mil cento e cinquenta e dois (ponto de milhar), não 3,152.
  const milhar = !t.includes(",") && /^\d{1,3}(\.\d{3})+$/.test(t);
  const n = Number(t.includes(",") ? t.replace(/\./g, "").replace(",", ".") : milhar ? t.replace(/\./g, "") : t);
  return Number.isFinite(n) && n >= 0 ? Math.round(n * 100) : null;
};
const reais = (cents: number) => (cents / 100).toFixed(2).replace(".", ",");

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
  // Plano personalizado (Enterprise): quantidade de usuários, valores e teto de IA definidos pelo master.
  const [pUsuarios, setPUsuarios] = useState("");
  const [pValor, setPValor] = useState("");
  const [pImplantacao, setPImplantacao] = useState("");
  const [pTokens, setPTokens] = useState("");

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
        const meuPersonalizado = p.find((x) => x.code === codigoPersonalizado(empresa.id));
        const noPersonalizado = !!meuPersonalizado && sub?.plan_id === meuPersonalizado.id;
        setEscolhido(noPersonalizado ? PERSONALIZADO : (sub?.plan_id ?? ""));
        // Começa com o que já está salvo; sem plano personalizado, sugere o preço de lista de 1 usuário (R$ 197) vezes a quantidade.
        const u = Number(meuPersonalizado?.limits?.users) || 0;
        setPUsuarios(u ? String(u) : "");
        setPValor(meuPersonalizado ? reais(meuPersonalizado.price_cents) : "");
        setPImplantacao(meuPersonalizado?.setup_price_cents ? reais(meuPersonalizado.setup_price_cents) : "");
        setPTokens(meuPersonalizado?.ai_monthly_tokens ? String(meuPersonalizado.ai_monthly_tokens) : "");
      } catch { if (vivo) toast.error("Não consegui ler os planos."); }
      finally { if (vivo) setCarregando(false); }
    })();
    return () => { vivo = false; };
  }, [empresa]);

  const meuCodigo = empresa ? codigoPersonalizado(empresa.id) : "";
  const personalizado = escolhido === PERSONALIZADO;
  const usuariosN = Math.floor(Number(pUsuarios));
  // Valor em branco = preço de lista (R$ 197 por usuário).
  const valorCents = pValor.trim() === "" ? (usuariosN >= 1 ? usuariosN * PRECO_POR_USUARIO_CENTS : null) : emCentavos(pValor);
  const atual = useMemo(() => planos.find((p) => p.id === assinatura?.plan_id) ?? null, [planos, assinatura]);
  const novo = useMemo(() => planos.find((p) => p.id === escolhido) ?? null, [planos, escolhido]);
  // Planos desativados só aparecem se a empresa ainda está neles.
  // Plano personalizado de OUTRA empresa nunca aparece na lista; o desta empresa é editado pela opção "Enterprise · personalizado".
  const opcoes = useMemo(() => planos.filter((p) => !p.code.startsWith("ent-") && (p.active || p.id === assinatura?.plan_id)).sort((a, b) => (a.sort_order ?? 0) - (b.sort_order ?? 0)), [planos, assinatura]);
  const personalizadoAtual = useMemo(() => planos.find((p) => p.code === meuCodigo) ?? null, [planos, meuCodigo]);
  const personalizadoValido = personalizado && usuariosN >= 1 && valorCents !== null;
  const mudou = personalizado
    ? personalizadoValido && (assinatura?.plan_id !== personalizadoAtual?.id
        || usuariosN !== Number(personalizadoAtual?.limits?.users)
        || valorCents !== personalizadoAtual?.price_cents
        || (emCentavos(pImplantacao) ?? 0) !== (personalizadoAtual?.setup_price_cents ?? 0)
        || (Number(pTokens) || usuariosN * TOKENS_POR_USUARIO) !== (personalizadoAtual?.ai_monthly_tokens ?? usuariosN * TOKENS_POR_USUARIO))
    : !!escolhido && escolhido !== assinatura?.plan_id;

  async function trocar() {
    if (!empresa || !escolhido) return;
    setSalvando(true);
    try {
      let planoId = escolhido;
      let nomeNovo = novo?.name ?? "o novo plano";
      if (personalizado) {
        if (!personalizadoValido || valorCents === null) { toast.error("Informe a quantidade de usuários e o valor mensal."); return; }
        // Módulos e proporção de IA vêm do maior plano de lista (todos têm os mesmos módulos); o plano nasce oculto na vitrine.
        const base = [...planos].filter((p) => !p.code.startsWith("ent-") && p.active).sort((a, b) => Number(b.limits?.users || 0) - Number(a.limits?.users || 0))[0];
        nomeNovo = `Enterprise · ${empresa.name}`;
        const salvo = await saasApi.savePlan({
          ...(personalizadoAtual ? { id: personalizadoAtual.id } : {}),
          code: meuCodigo, name: nomeNovo.slice(0, 80), priceCents: valorCents, billingInterval: "monthly",
          limits: { ...(base?.limits ?? {}), users: usuariosN },
          modules: base?.modules ?? {}, features: [], active: true, showOnSite: false, highlight: false, sortOrder: 90,
          tagline: `Plano personalizado de ${empresa.name}`,
          setupPriceCents: emCentavos(pImplantacao) ?? 0,
          aiMonthlyTokens: Number(pTokens) > 0 ? Math.round(Number(pTokens)) : usuariosN * TOKENS_POR_USUARIO,
        });
        planoId = salvo.id;
      }
      await saasApi.applyPlan(empresa.id, planoId, true);
      invalidateBillingStatus();
      toast.success(`Plano de ${empresa.name} trocado para ${nomeNovo}.`);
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
              <option value={PERSONALIZADO}>Enterprise · personalizado (definir usuários e valor)</option>
            </select>
          </label>

          {personalizado && (
            <div className="rounded-xl border border-[var(--color-border-default)] p-3 space-y-3">
              <p className="text-xs text-[var(--color-text-muted)]">Plano só desta empresa: não aparece na vitrine nem para outros clientes. Trocar a quantidade ou o valor depois edita este mesmo plano.</p>
              <div className="grid grid-cols-2 gap-3">
                <label className="block">
                  <span className="text-xs font-bold">Usuários</span>
                  <input type="number" min={1} inputMode="numeric" value={pUsuarios}
                    onChange={(e) => { setPUsuarios(e.target.value); const n = Math.floor(Number(e.target.value)); if (!pValor && n >= 1) setPValor(reais(n * PRECO_POR_USUARIO_CENTS)); }}
                    placeholder="Ex.: 16" className="mt-1 w-full h-11 px-3 rounded-xl border border-[var(--color-border-default)] bg-[var(--color-surface-sunken)]" />
                </label>
                <label className="block">
                  <span className="text-xs font-bold">Valor mensal (R$)</span>
                  <input type="text" inputMode="decimal" value={pValor} onChange={(e) => setPValor(e.target.value)}
                    placeholder={usuariosN >= 1 ? reais(usuariosN * PRECO_POR_USUARIO_CENTS) : "Ex.: 3.152,00"} className="mt-1 w-full h-11 px-3 rounded-xl border border-[var(--color-border-default)] bg-[var(--color-surface-sunken)]" />
                </label>
                <label className="block">
                  <span className="text-xs font-bold">Implantação (R$, opcional)</span>
                  <input type="text" inputMode="decimal" value={pImplantacao} onChange={(e) => setPImplantacao(e.target.value)}
                    placeholder="Ex.: 7.500,00" className="mt-1 w-full h-11 px-3 rounded-xl border border-[var(--color-border-default)] bg-[var(--color-surface-sunken)]" />
                </label>
                <label className="block">
                  <span className="text-xs font-bold">Teto de IA (tokens/mês)</span>
                  <input type="number" min={0} inputMode="numeric" value={pTokens} onChange={(e) => setPTokens(e.target.value)}
                    placeholder={usuariosN >= 1 ? String(usuariosN * TOKENS_POR_USUARIO) : "4 milhões por usuário"} className="mt-1 w-full h-11 px-3 rounded-xl border border-[var(--color-border-default)] bg-[var(--color-surface-sunken)]" />
                </label>
              </div>
              {pUsuarios !== "" && usuariosN < 1 && <p className="text-xs text-red-600">Informe pelo menos 1 usuário.</p>}
              {pValor !== "" && valorCents === null && <p className="text-xs text-red-600">Valor inválido.</p>}
              <p className="text-[11px] text-[var(--color-text-muted)]">Se o valor ou o teto de IA ficarem em branco, valem R$ 197,00 por usuário e 4 milhões de tokens por usuário.</p>
            </div>
          )}

          {mudou && personalizado && personalizadoValido && (
            <ul className="text-xs text-[var(--color-text-muted)] space-y-1 list-disc pl-5">
              <li>O plano passa a ser <b className="text-[var(--color-text-primary)]">Enterprise · {empresa?.name}</b>: {usuariosN} usuário{usuariosN === 1 ? "" : "s"} por {brl(valorCents ?? 0)}/mês.</li>
              <li>Os módulos de lista são ligados e o teto de IA acompanha o plano. Nenhum módulo é desligado.</li>
              {assinatura && <li>A situação{assinatura.status === "trial" ? " e o fim do teste" : " e o vencimento"} continuam como estão.</li>}
              {assinatura?.gateway_subscription_id && <li className="text-amber-600">Esta empresa tem cobrança recorrente ligada: o valor cobrado do cliente não muda sozinho. Acerte-o no gateway.</li>}
            </ul>
          )}
          {mudou && novo && !personalizado && (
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

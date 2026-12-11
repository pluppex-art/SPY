import { useState } from "react";
import { Copy, Loader2, Pause, Play, Wallet } from "lucide-react";
import { toast } from "sonner";
import { Modal } from "../../components/ui/modal";
import { Button } from "../../components/ui/button";
import { Input } from "../../components/ui/input";
import { confirmDialog } from "../../components/ui/confirm-dialog";
import { useAuth } from "../../contexts/AuthContext";
import { apiFetch } from "../../lib/apiClient";
import type { Campanha } from "./campanhasComum";

/** Pausar, ligar, mudar o orçamento por dia e duplicar uma campanha do Meta Ads. Cada ação confirma o que vai acontecer. */
export function AcoesDaCampanha({ c, aoMudar }: { c: Campanha; aoMudar: () => void }) {
  const { activeTenantId } = useAuth();
  const [ocupada, setOcupada] = useState(false);
  const [orcamento, setOrcamento] = useState<string | null>(null);
  const ativa = c.status === "ACTIVE";
  const pausada = /PAUSED/.test(c.status);

  const chamar = async (rota: string, corpo: Record<string, unknown>, ok: string) => {
    if (!activeTenantId) return false;
    setOcupada(true);
    try {
      const r = await apiFetch(`/api/marketing/${rota}?tenantId=${encodeURIComponent(activeTenantId)}`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(corpo) });
      const j = await r.json().catch(() => ({}));
      if (!r.ok || !j.ok) { toast.error(j?.error || "Não foi possível concluir. Tente de novo."); return false; }
      toast.success(ok); aoMudar(); return true;
    } catch { toast.error("Não foi possível falar com o servidor."); return false; }
    finally { setOcupada(false); }
  };

  const alternar = async () => {
    const ligar = !ativa;
    const sim = await confirmDialog({
      title: ligar ? "Ligar campanha?" : "Pausar campanha?",
      description: ligar ? `“${c.nome}” volta a gastar o orçamento no Meta. Confirme só se ela estiver pronta para rodar.` : `“${c.nome}” para de gastar no Meta até você ligar de novo.`,
      confirmText: ligar ? "Ligar e começar a gastar" : "Pausar", variant: ligar ? "success" : "danger",
    });
    if (sim) await chamar("meta-status", { id: c.id, status: ligar ? "ACTIVE" : "PAUSED" }, ligar ? "Campanha ligada." : "Campanha pausada.");
  };
  const duplicar = async () => {
    if (await confirmDialog({ title: "Duplicar campanha?", description: `Cria uma cópia de “${c.nome}” com os conjuntos e anúncios. A cópia nasce pausada.`, confirmText: "Duplicar", variant: "success" })) await chamar("meta-duplicar", { id: c.id }, "Cópia criada e pausada.");
  };
  const salvarOrcamento = async () => {
    const v = Number(String(orcamento).replace(",", "."));
    if (!(v > 0)) return toast.error("Informe um valor maior que zero.");
    if (await chamar("meta-orcamento", { id: c.id, valor: v }, "Orçamento atualizado.")) setOrcamento(null);
  };

  const botao = "w-8 h-8 inline-flex items-center justify-center rounded-lg border border-[var(--color-border-default)] bg-transparent text-[var(--color-text-muted)] hover:text-[var(--color-text-primary)] hover:bg-[var(--color-surface-sunken)] cursor-pointer disabled:opacity-40 disabled:cursor-default";
  return (
    <div className="flex items-center justify-end gap-1" onClick={(e) => e.stopPropagation()}>
      {(ativa || pausada) && <button type="button" className={botao} disabled={ocupada} onClick={() => void alternar()} title={ativa ? "Pausar campanha" : "Ligar campanha"} aria-label={`${ativa ? "Pausar" : "Ligar"} ${c.nome}`}>{ocupada ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : ativa ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}</button>}
      <button type="button" className={botao} disabled={ocupada || c.orcamento.tipo !== "diario"} onClick={() => setOrcamento(String(c.orcamento.valor))} title={c.orcamento.tipo === "diario" ? "Mudar o orçamento por dia" : "O orçamento está nos conjuntos de anúncios: mude no Gerenciador"} aria-label={`Orçamento de ${c.nome}`}><Wallet className="w-3.5 h-3.5" /></button>
      <button type="button" className={botao} disabled={ocupada} onClick={() => void duplicar()} title="Duplicar campanha" aria-label={`Duplicar ${c.nome}`}><Copy className="w-3.5 h-3.5" /></button>
      <Modal isOpen={orcamento !== null} onClose={() => setOrcamento(null)} title="Orçamento por dia" description={c.nome} maxWidth="max-w-sm">
        <div className="space-y-4" onClick={(e) => e.stopPropagation()}>
          <Input type="number" min={1} step="1" value={orcamento ?? ""} onChange={(e) => setOrcamento(e.target.value)} aria-label="Novo orçamento por dia" autoFocus />
          <p className="text-[11px] text-[var(--color-text-muted)] m-0">Vale já para os próximos gastos desta campanha. O Meta tem um valor mínimo por dia.</p>
          <div className="flex justify-end gap-2"><Button variant="outline" onClick={() => setOrcamento(null)} className="h-9 text-xs">Cancelar</Button><Button onClick={() => void salvarOrcamento()} disabled={ocupada} className="h-9 text-xs font-bold">Salvar</Button></div>
        </div>
      </Modal>
    </div>
  );
}

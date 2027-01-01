import { useState } from "react";
import { Check, Copy, Link2, Loader2 } from "lucide-react";
import { useCopiado } from "../../hooks/useCopiado";
import { IconeTroca } from "../../components/ui/IconeTroca";
import { toast } from "sonner";
import { Button } from "../../components/ui/button";
import { Card } from "../../components/ui/card";
import { confirmDialog } from "../../components/ui/confirm-dialog";
import { useAuth } from "../../contexts/AuthContext";
import { apiFetch } from "../../lib/apiClient";
import { urlTagsDaCampanha } from "../../lib/metaCampanha";

/** O lead só aparece na campanha quando o link do anúncio leva o utm_campaign. Aqui o parâmetro já vem pronto, para copiar ou para o SPY gravar nos anúncios. */
export function LigarLeadsCampanha({ id, nome }: { id: string; nome: string }) {
  const { activeTenantId } = useAuth();
  const [ocupado, setOcupado] = useState(false);
  const [copiado, marcarCopiado] = useCopiado();
  const tags = urlTagsDaCampanha(nome);

  const chamar = async (aplicar: boolean) => {
    const r = await apiFetch(`/api/marketing/meta-utm?tenantId=${encodeURIComponent(activeTenantId || "")}`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ id, aplicar }) });
    const j = await r.json().catch(() => ({}));
    if (!r.ok || !j.ok) throw new Error(j?.error || "Não foi possível concluir. Tente de novo.");
    return j;
  };

  const aplicar = async () => {
    if (!activeTenantId) return;
    setOcupado(true);
    try {
      const p = await chamar(false);
      if (p.total === 0) { toast.info("Esta campanha não tem anúncios."); return; }
      const mudam = p.pode + (p.trocar || 0);
      if (mudam === 0) { toast.info(p.jaTem === p.total ? "Todos os anúncios já têm o utm_campaign." : `O SPY não conseguiu ler o criativo destes ${p.manual} anúncios para copiá-los. Cole o parâmetro acima em cada um, em “Parâmetros de URL”.`, { duration: 9000 }); return; }
      const sim = await confirmDialog({
        title: "Gravar o parâmetro nos anúncios?",
        description: `${mudam} anúncio(s) desta campanha vão ganhar “${p.tags}”.${p.trocar ? ` ${p.trocar} deles têm hoje outro utm_campaign (${decodeURIComponent(p.exemplo || "")}), que será substituído; se você usa esse nome em outro relatório, ele muda.` : ""} O SPY cria uma cópia do criativo com o parâmetro e troca no anúncio; o status (ligado ou pausado) não muda. O Meta pode mandar esses anúncios de novo para revisão e reiniciar a fase de aprendizado.${p.manual ? ` Outros ${p.manual} têm um criativo que o SPY não consegue copiar; neles, cole o parâmetro em “Parâmetros de URL”.` : ""}${p.jaTem ? ` ${p.jaTem} já têm o parâmetro.` : ""}`,
        confirmText: "Gravar nos anúncios", variant: "success",
      });
      if (!sim) return;
      const r = await chamar(true);
      if (r.falhas?.length) toast.error(`${r.aplicados} anúncio(s) atualizados; ${r.falhas.length} não: ${r.falhas.map((f: any) => `${f.nome} (${f.motivo})`).join(" · ")}`, { duration: 14000 });
      else toast.success(`${r.aplicados} anúncio(s) atualizados. Os leads novos já entram nesta campanha.`);
    } catch (e: any) { toast.error(e?.message || "Não foi possível falar com o servidor."); }
    finally { setOcupado(false); }
  };

  return (
    <Card className="p-3 space-y-2">
      <p className="text-[10px] font-bold uppercase tracking-wider text-[var(--color-text-faint)] flex items-center gap-1.5"><Link2 className="w-3.5 h-3.5" /> Ligar os leads a esta campanha</p>
      <p className="text-xs text-[var(--color-text-muted)] m-0">O lead só aparece aqui se o link do anúncio levar o parâmetro abaixo (no Meta: anúncio › “Parâmetros de URL”). Vale para os leads novos.</p>
      <div className="flex flex-wrap items-center gap-2">
        <code className="text-[11px] break-all text-[var(--color-text-primary)] bg-[var(--color-surface-sunken)] rounded-lg px-2 py-1.5">{tags}</code>
        <button type="button" onClick={() => navigator.clipboard.writeText(tags).then(() => { marcarCopiado(); toast.success("Parâmetro copiado."); })} className="text-[11px] font-bold inline-flex items-center gap-1 text-[var(--color-text-muted)] hover:text-[var(--color-text-primary)]"><IconeTroca trocado={copiado} antes={<Copy className="w-3.5 h-3.5" />} depois={<Check className="w-3.5 h-3.5" />} /> Copiar</button>
        <Button variant="outline" onClick={() => void aplicar()} disabled={ocupado} className="h-8 text-xs ml-auto">{ocupado && <Loader2 className="w-3.5 h-3.5 mr-1.5 animate-spin" />}Gravar nos anúncios pelo Meta</Button>
      </div>
    </Card>
  );
}

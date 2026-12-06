import { useRef, useState } from "react";
import { ExternalLink, Loader2, Paperclip, Receipt } from "lucide-react";
import { toast } from "sonner";
import { Card } from "../card";
import { supabase } from "../../../lib/supabase";
import { formatBRL, lerValorPositivo } from "../../../lib/dinheiro";
import { comComprovante, lerComprovantes } from "../../../lib/comprovantes";
import { useAuth } from "../../../contexts/AuthContext";

/** Comprovantes de pagamento do negócio, com o arquivo para abrir. */
export function ComprovantesCard({ customFields, leadId, updateLead }: { customFields: unknown; leadId?: string; updateLead?: (id: string, dados: any) => unknown }) {
  const [abrindo, setAbrindo] = useState("");
  const [enviando, setEnviando] = useState(false);
  const [valor, setValor] = useState("");
  const entrada = useRef<HTMLInputElement>(null);
  const { activeTenantId } = useAuth();
  const lista = lerComprovantes(customFields);
  const podeEnviar = !!(leadId && updateLead && supabase && activeTenantId);
  if (!lista.length && !podeEnviar) return null;

  const enviar = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const arquivo = e.target.files?.[0];
    e.target.value = "";
    if (!arquivo || !podeEnviar || !supabase) return;
    if (!/^(image\/|application\/pdf)/.test(arquivo.type)) { toast.error("Envie uma imagem ou um PDF."); return; }
    if (arquivo.size > 25 * 1024 * 1024) { toast.error("O arquivo passa de 25 MB."); return; }
    setEnviando(true);
    try {
      const limpo = arquivo.name.normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^\w.\-]+/g, "_").slice(-80);
      const caminho = `${activeTenantId}/comprovantes/${leadId}/${Date.now()}-${limpo}`;
      const { error: erroEnvio } = await supabase.storage.from("finance").upload(caminho, arquivo, { upsert: false });
      if (erroEnvio) throw erroEnvio;
      // Parte do que está no banco agora: o Assessor Secreto grava comprovantes neste mesmo campo.
      const { data, error } = await supabase.from("leads").select("customFields").eq("id", leadId).maybeSingle();
      if (error || !data) throw error ?? new Error("negócio não encontrado");
      const v = lerValorPositivo(valor);
      await updateLead!(leadId!, { customFields: comComprovante((data as any).customFields, { path: caminho, valor: v > 0 ? v : null, nome: arquivo.name }) });
      setValor("");
      toast.success("Comprovante guardado.");
    } catch (err: any) {
      toast.error(`Não foi possível guardar o comprovante: ${err?.message ?? "erro"}`);
    } finally {
      setEnviando(false);
    }
  };

  const abrir = async (caminho: string) => {
    if (!supabase) return;
    // A aba precisa abrir no clique; o endereço entra quando o link temporário chega.
    const aba = window.open("", "_blank");
    if (aba) aba.opener = null;
    setAbrindo(caminho);
    const { data, error } = await supabase.storage.from("finance").createSignedUrl(caminho, 300);
    setAbrindo("");
    if (error || !data?.signedUrl) {
      aba?.close();
      toast.error("Não foi possível abrir o comprovante.");
      return;
    }
    if (aba) aba.location.href = data.signedUrl;
    else window.location.assign(data.signedUrl);
  };

  return (
    <Card className="p-3.5 bg-[var(--color-surface-elevated)] border border-[var(--color-border-default)] shadow-sm space-y-2">
      <h4 className="text-[10px] font-black uppercase tracking-wider text-[var(--color-text-muted)] flex items-center gap-1.5">
        <Receipt className="w-3.5 h-3.5 text-[var(--color-primary-blue)]" /> Comprovantes
      </h4>
      {podeEnviar && (
        <div className="flex items-center gap-2">
          <input value={valor} onChange={(ev) => setValor(ev.target.value)} inputMode="decimal" placeholder="Valor (opcional)" aria-label="Valor do comprovante"
            className="min-w-0 flex-1 h-8 px-2 rounded-md text-xs bg-[var(--color-surface-sunken)] border border-[var(--color-border-default)] text-[var(--color-text-primary)]" />
          <input ref={entrada} type="file" accept="image/*,application/pdf" className="hidden" onChange={enviar} />
          <button type="button" disabled={enviando} onClick={() => entrada.current?.click()}
            className="shrink-0 h-8 px-3 rounded-md text-[11px] font-bold bg-[var(--color-primary-blue)] text-white flex items-center gap-1.5 cursor-pointer disabled:opacity-60">
            {enviando ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Paperclip className="w-3.5 h-3.5" />} Anexar comprovante
          </button>
        </div>
      )}
      {!lista.length && <p className="text-[11px] text-[var(--color-text-muted)]">Recebeu o comprovante pelo WhatsApp? Anexe aqui a foto ou o PDF.</p>}
      <ul className="divide-y divide-[var(--color-border-default)]">
        {lista.map((c, i) => (
          <li key={`${c.caminho}-${i}`} className="flex items-center justify-between gap-3 py-1.5 first:pt-0 last:pb-0">
            <div className="min-w-0">
              <p className={`text-xs font-bold text-[var(--color-text-primary)] ${c.estornado ? "line-through opacity-60" : ""}`}>
                {c.valor === null ? "Valor não lido" : formatBRL(c.valor)}
              </p>
              <p className="text-[11px] text-[var(--color-text-muted)] truncate">
                {[c.estornado && "Estornado", c.quando, c.pagador].filter(Boolean).join(" · ")}
              </p>
            </div>
            {c.caminho ? (
              <button type="button" disabled={abrindo === c.caminho} onClick={() => abrir(c.caminho)} className="shrink-0 text-[11px] font-bold text-[var(--color-primary-blue)] hover:underline cursor-pointer disabled:opacity-60 flex items-center gap-1">
                <ExternalLink className="w-3 h-3" /> Abrir
              </button>
            ) : (
              <span className="shrink-0 text-[11px] text-[var(--color-text-muted)]">Arquivo não guardado</span>
            )}
          </li>
        ))}
      </ul>
    </Card>
  );
}

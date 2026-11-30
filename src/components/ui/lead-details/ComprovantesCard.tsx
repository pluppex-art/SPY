import { useState } from "react";
import { ExternalLink, Receipt } from "lucide-react";
import { toast } from "sonner";
import { Card } from "../card";
import { supabase } from "../../../lib/supabase";
import { formatBRL } from "../../../lib/dinheiro";
import { lerComprovantes } from "../../../lib/comprovantes";

/** Comprovantes de pagamento do negócio, com o arquivo para abrir. */
export function ComprovantesCard({ customFields }: { customFields: unknown }) {
  const [abrindo, setAbrindo] = useState("");
  const lista = lerComprovantes(customFields);
  if (!lista.length) return null;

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

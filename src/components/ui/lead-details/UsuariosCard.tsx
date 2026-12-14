import { useState } from "react";
import { UsersRound } from "lucide-react";
import { toast } from "sonner";
import { Card } from "../card";
import { supabase } from "../../../lib/supabase";
import { comUsuarios, usuariosDoLead } from "../../../lib/usuariosDoLead";

/** Quantas pessoas do cliente vão usar o sistema. Vem da conversa (Assessor Secreto) ou é digitado aqui. */
export function UsuariosCard({ leadId, customFields, updateLead }: { leadId: string; customFields: unknown; updateLead: (id: string, dados: any) => unknown }) {
  const atual = usuariosDoLead(customFields);
  const gravado = atual ? String(atual.qtd) : "";
  const [digitado, setDigitado] = useState<string | null>(null);

  const salvar = async () => {
    const novo = digitado;
    if (novo === null || novo === gravado) return setDigitado(null);
    // Parte do que está no banco agora: o agente grava outros dados neste mesmo campo.
    let base: unknown = customFields;
    if (supabase) {
      const { data, error } = await supabase.from("leads").select("customFields").eq("id", leadId).maybeSingle();
      if (error || !data) return void toast.error("Não foi possível salvar o número de usuários.");
      base = (data as any).customFields;
    }
    await updateLead(leadId, { customFields: comUsuarios(base, novo) });
    setDigitado(null);
  };

  return (
    <Card className="p-3 bg-[var(--color-surface-elevated)] border border-[var(--color-border-default)] shadow-sm flex items-center justify-between gap-3">
      <div className="min-w-0">
        <label htmlFor={`usuarios-${leadId}`} className="text-[10px] font-black uppercase tracking-wider text-[var(--color-text-muted)] flex items-center gap-1.5">
          <UsersRound className="w-3.5 h-3.5 text-[var(--color-primary-blue)]" /> Usuários
        </label>
        <p className="text-[11px] text-[var(--color-text-muted)]">
          {atual?.peloAssessor ? "Anotado pelo Assessor Secreto a partir da conversa." : "Quantas pessoas vão usar o sistema."}
        </p>
      </div>
      <input
        id={`usuarios-${leadId}`}
        type="number"
        min={0}
        inputMode="numeric"
        value={digitado ?? gravado}
        onChange={(e) => setDigitado(e.target.value)}
        onBlur={salvar}
        onKeyDown={(e) => e.key === "Enter" && e.currentTarget.blur()}
        placeholder="—"
        className="w-20 shrink-0 rounded-lg border border-[var(--color-border-default)] bg-transparent px-2 py-1.5 text-sm font-bold text-center text-[var(--color-text-primary)]"
      />
    </Card>
  );
}

import { useState } from "react";
import { UserRound } from "lucide-react";
import { toast } from "sonner";
import { Card } from "../card";
import { supabase } from "../../../lib/supabase";
import { comContatoPessoal, ehContatoPessoal } from "../../../lib/contatoPessoal";

/** Liga e desliga a etiqueta "Pessoal" do contato, que faz o Assessor Secreto ignorar o número. */
export function ContatoPessoalCard({ leadId, customFields, updateLead }: { leadId: string; customFields: unknown; updateLead: (id: string, dados: any) => unknown }) {
  const [salvando, setSalvando] = useState(false);
  const marcado = ehContatoPessoal(customFields);

  const alternar = async () => {
    setSalvando(true);
    // Parte do que está no banco agora: o agente grava outros dados neste mesmo campo.
    let atuais: unknown = customFields;
    if (supabase) {
      const { data, error } = await supabase.from("leads").select("customFields").eq("id", leadId).maybeSingle();
      if (error || !data) {
        setSalvando(false);
        toast.error("Não foi possível salvar a etiqueta.");
        return;
      }
      atuais = (data as any).customFields;
    }
    await updateLead(leadId, { customFields: comContatoPessoal(atuais, !marcado) });
    setSalvando(false);
  };

  return (
    <Card className="p-3 bg-[var(--color-surface-elevated)] border border-[var(--color-border-default)] shadow-sm flex items-center justify-between gap-3">
      <div className="min-w-0">
        <h4 className="text-[10px] font-black uppercase tracking-wider text-[var(--color-text-muted)] flex items-center gap-1.5">
          <UserRound className="w-3.5 h-3.5 text-[var(--color-primary-blue)]" /> {marcado ? "Etiqueta: Pessoal" : "Contato pessoal?"}
        </h4>
        <p className="text-[11px] text-[var(--color-text-muted)]">
          {marcado ? "O Assessor Secreto ignora este número." : "Marque para o Assessor Secreto ignorar este número."}
        </p>
      </div>
      <button type="button" disabled={salvando} onClick={alternar} aria-pressed={marcado} className="shrink-0 text-[11px] font-bold text-[var(--color-primary-blue)] hover:underline cursor-pointer disabled:opacity-60">
        {marcado ? "Tirar etiqueta" : "Marcar como Pessoal"}
      </button>
    </Card>
  );
}

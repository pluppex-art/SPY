import { useEffect, useState } from "react";
import { TrendingUp } from "lucide-react";
import { Card } from "../ui/card";
import { supabase } from "../../lib/supabase";
import { oportunidadesDaImplantacao } from "../../lib/oportunidadeImplantacao";

/** Alerta da ficha de implementação, só para a equipe: o que vale oferecer a este cliente (não vai para o relatório nem para o link dele). */
export function OportunidadeDeVenda({ data, ambienteId }: { data: Record<string, any>; ambienteId?: string | null }) {
  const [modulos, setModulos] = useState<{ de: string; valor: Record<string, unknown> } | null>(null);

  useEffect(() => {
    if (!ambienteId || !supabase) return;
    let fora = false;
    supabase.from("tenants").select("modules").eq("id", ambienteId).maybeSingle()
      .then(({ data: t }: any) => { if (!fora && t?.modules) setModulos({ de: ambienteId, valor: t.modules }); });
    return () => { fora = true; };
  }, [ambienteId]);

  const lista = oportunidadesDaImplantacao({
    pessoas: data?.qtd_colaboradores, usuarios: data?.qtd_usuarios,
    modulos: ambienteId && modulos?.de === ambienteId ? modulos.valor : null,
  });
  if (lista.length === 0) return null;

  return (
    <Card className="p-5 border-amber-500/40 bg-amber-500/5" role="status">
      <div className="flex items-start gap-3">
        <span className="w-10 h-10 rounded-xl bg-amber-500/15 text-amber-600 flex items-center justify-center shrink-0"><TrendingUp className="w-5 h-5" /></span>
        <div className="min-w-0">
          <h3 className="text-sm font-black text-[var(--color-text-primary)]">Vale oferecer</h3>
          <ul className="mt-1.5 space-y-1.5">
            {lista.map((o) => (
              <li key={o.id} className="text-xs text-[var(--color-text-muted)] break-words">
                <b className="text-[var(--color-text-primary)]">{o.titulo}.</b> {o.porque}
              </li>
            ))}
          </ul>
          {!ambienteId && <p className="text-[11px] text-[var(--color-text-faint)] mt-2">Os Agentes Secretos aparecem aqui depois que o ambiente do cliente for criado.</p>}
        </div>
      </div>
    </Card>
  );
}

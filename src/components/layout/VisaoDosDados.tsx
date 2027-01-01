import { useAuth } from "../../contexts/AuthContext";
import { useData } from "../../contexts/DataContext";
import { PREF_VISAO, ehGestor, visaoDe, type Visao } from "../../lib/visaoDosDados";

/** Liga e desliga dos gestores: "Só os meus" ou "Todos". Não aparece para os demais. */
export function VisaoDosDados({ className = "" }: { className?: string }) {
  const { user, activeTenantId, updatePreferences } = useAuth();
  const { cargos } = useData() as any;
  if (!ehGestor(user, cargos, activeTenantId)) return null;
  const atual = visaoDe(user);
  return (
    <div role="group" aria-label="De quem são os dados mostrados" className={`inline-flex shrink-0 rounded-lg border border-[var(--color-border-default)] bg-[var(--color-surface-sunken)] p-0.5 ${className}`}>
      {([["meus", "Só os meus"], ["todos", "Todos"]] as [Visao, string][]).map(([valor, rotulo]) => (
        <button key={valor} type="button" aria-pressed={atual === valor} onClick={() => updatePreferences({ [PREF_VISAO]: valor })}
          className={`px-2.5 h-7 rounded-md text-[11px] font-bold whitespace-nowrap cursor-pointer border-none ${atual === valor ? "bg-[var(--color-primary-blue)] text-[var(--faixa-sobre-destaque,#fff)]" : "bg-transparent text-[var(--color-text-muted)]"}`}>
          {rotulo}
        </button>
      ))}
    </div>
  );
}

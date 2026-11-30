import { CalendarClock, Video } from "lucide-react";
import { Link } from "react-router-dom";
import { useData } from "../../../contexts/DataContext";
import { cn } from "../../../lib/utils";
import { Card } from "../card";

/** As reuniões do lead, as próximas primeiro. A que veio de um aviso aparece destacada. */
export function ReunioesDoLead({ leadId, destaque }: { leadId: string; destaque?: string | null }) {
  const { reunioes } = useData();
  const agora = Date.now();
  const doLead = ((reunioes as any[]) || [])
    .filter((r) => r.leadId === leadId && !/cancel/i.test(r.status || ""))
    .map((r) => ({ ...r, quando: new Date(r.scheduledAt).getTime() }))
    .filter((r) => Number.isFinite(r.quando));
  if (!doLead.length) return null;
  const futuras = doLead.filter((r) => r.quando >= agora - 3600000 && !/conclu/i.test(r.status || "")).sort((a, b) => a.quando - b.quando);
  const passadas = doLead.filter((r) => !futuras.includes(r)).sort((a, b) => b.quando - a.quando).slice(0, 3);
  // a destacada aparece mesmo que seja antiga
  const alvo = destaque ? doLead.find((r) => r.id === destaque && !futuras.includes(r) && !passadas.includes(r)) : undefined;
  return (
    <div className="space-y-2">
      <p className="text-[10px] font-black uppercase tracking-wider text-[var(--color-text-faint)]">Reuniões ({doLead.length})</p>
      {[...(alvo ? [alvo] : []), ...futuras, ...passadas].map((r) => {
        const proxima = futuras.includes(r);
        return (
          <Card key={r.id} ref={r.id === destaque ? (el: HTMLDivElement | null) => el?.scrollIntoView({ block: "nearest" }) : undefined}
            className={cn("flex items-center gap-3 p-3", proxima ? "bg-[var(--color-surface-elevated)]" : "bg-[var(--color-surface-sunken)] opacity-70", r.id === destaque && "item-em-destaque")}>
            <CalendarClock className="w-4 h-4 shrink-0 text-[var(--color-primary-blue)]" />
            <div className="flex-1 min-w-0">
              <p className="text-xs font-bold text-[var(--color-text-primary)] truncate">{r.pauta || r.tipo && r.tipo !== "Outros" && r.tipo || "Reunião"}</p>
              <p className="text-[10px] text-[var(--color-text-muted)] font-medium">
                {new Date(r.quando).toLocaleString("pt-BR", { weekday: "short", day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit" })} · {r.status}
              </p>
            </div>
            {proxima && /^https:\/\//i.test(r.meetLink || "") && (
              <a href={r.meetLink} target="_blank" rel="noreferrer" className="flex items-center gap-1 text-[10px] font-black text-[var(--color-primary-blue)] hover:underline shrink-0"><Video className="w-3.5 h-3.5" /> Entrar</a>
            )}
            <Link to={`/app/reunioes/${r.id}`} className="text-[10px] font-black text-[var(--color-text-muted)] hover:text-[var(--color-primary-blue)] shrink-0">Abrir</Link>
          </Card>
        );
      })}
    </div>
  );
}

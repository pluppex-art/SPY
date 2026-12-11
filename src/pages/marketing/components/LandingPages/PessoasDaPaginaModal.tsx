import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { Loader2 } from "lucide-react";
import { Modal } from "../../../../components/ui/modal";
import { supabase } from "../../../../lib/supabase";
import { chaveDeOrigem, leadsDaOrigem, type LeadDaOrigem } from "../../../../lib/origemLead";

type Aba = "leads" | "visitas";
const quando = (d: string) => new Date(d).toLocaleString("pt-BR", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" });

/** Quem virou lead por esta página e quando ela foi visitada. */
export function PessoasDaPaginaModal({ pagina, abaInicial, tenantId, onClose }: { pagina: { id: string; name: string } | null; abaInicial: Aba; tenantId: string; onClose: () => void }) {
  const [aba, setAba] = useState<Aba>(abaInicial);
  const [leads, setLeads] = useState<LeadDaOrigem[] | null>(null);
  const [visitas, setVisitas] = useState<any[] | null>(null);
  const [semVisitas, setSemVisitas] = useState(false);

  useEffect(() => {
    if (!pagina || !supabase) return;
    setAba(abaInicial); setLeads(null); setVisitas(null); setSemVisitas(false);
    leadsDaOrigem(supabase, tenantId, chaveDeOrigem({ pagina: pagina.id }), `Landing page: ${pagina.name}`).then(setLeads).catch(() => setLeads([]));
    supabase.from("marketing_lp_visitas").select("id,criado_em,aparelho,origem,campanha").eq("tenant_id", tenantId).eq("pagina_id", pagina.id).order("criado_em", { ascending: false }).limit(200)
      .then(({ data, error }) => { setSemVisitas(!!error); setVisitas(data || []); });
  }, [pagina, abaInicial, tenantId]);

  const carregando = <div className="flex justify-center py-10"><Loader2 className="w-5 h-5 animate-spin text-slate-400" /></div>;
  const vazio = (t: string) => <p className="text-sm text-slate-400 text-center py-10">{t}</p>;

  return (
    <Modal isOpen={!!pagina} onClose={onClose} maxWidth="max-w-2xl" title={pagina?.name || "Página"}>
      <div className="space-y-3">
        <div className="flex gap-2">
          {([["leads", `Leads${leads ? ` (${leads.length})` : ""}`], ["visitas", `Visitas${visitas && !semVisitas ? ` (${visitas.length})` : ""}`]] as const).map(([k, t]) => (
            <button key={k} type="button" onClick={() => setAba(k)} aria-pressed={aba === k} className={`px-3 h-9 rounded-lg text-xs font-bold border ${aba === k ? "border-orange-500 bg-orange-500/15 text-[var(--color-text-primary)]" : "border-white/10 text-slate-400"}`}>{t}</button>
          ))}
        </div>
        <div className="max-h-[55vh] overflow-y-auto">
          {aba === "leads" && (leads === null ? carregando : !leads.length ? vazio("Ninguém preencheu o formulário desta página ainda.") : (
            <ul className="divide-y divide-white/10">
              {leads.map((l) => (
                <li key={l.id} className="py-2.5 flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-sm font-bold text-[var(--color-text-primary)] truncate">{l.name}</p>
                    <p className="text-xs text-slate-400 truncate">{[l.phone, l.email].filter(Boolean).join(" · ")}</p>
                  </div>
                  <div className="text-right shrink-0">
                    <p className="text-xs text-slate-400">{quando(l.quando)}</p>
                    <p className="text-xs font-bold text-orange-400">{l.seller || "Sem responsável"}</p>
                  </div>
                </li>
              ))}
            </ul>
          ))}
          {aba === "visitas" && (visitas === null ? carregando : semVisitas ? vazio("O registro de visitas ainda não está ativado.") : !visitas.length ? vazio("Nenhuma visita registrada ainda. Visitas anteriores à ativação não aparecem aqui.") : (
            <>
              <p className="text-[11px] text-slate-500 mb-1">A visita é anônima: o nome só aparece quando a pessoa preenche o formulário (aba Leads).</p>
              <ul className="divide-y divide-white/10">
                {visitas.map((v) => (
                  <li key={v.id} className="py-2 flex items-center justify-between gap-3 text-xs">
                    <span className="text-[var(--color-text-primary)] font-bold">{quando(v.criado_em)}</span>
                    <span className="text-slate-400">{v.aparelho}</span>
                    <span className="text-slate-400 truncate">{[v.origem || "Acesso direto", v.campanha].filter(Boolean).join(" · ")}</span>
                  </li>
                ))}
              </ul>
            </>
          ))}
        </div>
        <Link to="/app/pipeline" className="block text-center text-xs font-bold text-blue-400 hover:underline">Abrir os leads em Vendas</Link>
      </div>
    </Modal>
  );
}

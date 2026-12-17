import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { Download, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { Modal } from "../../../../components/ui/modal";
import { supabase } from "../../../../lib/supabase";
import { leadsDeOrigens, origemDaPagina, type LeadDaOrigem } from "../../../../lib/origemLead";
import { dataParaArquivo, exportarXlsx } from "../../../../lib/exportXlsx";
import { abasDaPagina, nomeDaPlanilha } from "../../../../lib/planilhaDaPagina";

type Aba = "leads" | "visitas";
const quando = (d: string) => new Date(d).toLocaleString("pt-BR", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" });

/** Quem virou lead por esta página e quando ela foi visitada. */
export function PessoasDaPaginaModal({ pagina, abaInicial, tenantId, onClose }: { pagina: { id: string; name: string; destinos?: { id: string; name: string }[] } | null; abaInicial: Aba; tenantId: string; onClose: () => void }) {
  const [aba, setAba] = useState<Aba>(abaInicial);
  const [leads, setLeads] = useState<LeadDaOrigem[] | null>(null);
  const [visitas, setVisitas] = useState<any[] | null>(null);
  const [semVisitas, setSemVisitas] = useState(false);
  const [exportando, setExportando] = useState(false);

  useEffect(() => {
    if (!pagina || !supabase) return;
    setAba(abaInicial); setLeads(null); setVisitas(null); setSemVisitas(false);
    // Página sem formulário: também lista quem preencheu o formulário da página para onde ela leva.
    const origens = [pagina, ...(pagina.destinos ?? [])].map((p) => origemDaPagina(p.id, p.name));
    // Também entram os leads que ENTRARAM por esta página (marca pagina_entrada_id), mesmo tendo preenchido o formulário de outra.
    const entraram = supabase.from("leads").select("id,name,phone,email,seller,status,created_at,customFields").eq("tenant_id", tenantId).is("deleted_at", null).eq("customFields->>pagina_entrada_id", pagina.id).order("created_at", { ascending: false }).limit(2000)
      .then(({ data }: any) => (data || []) as any[], () => [] as any[]);
    Promise.all([leadsDeOrigens(supabase, tenantId, origens), entraram]).then(([m, ent]) => {
      const vistos = new Map<string, LeadDaOrigem>();
      for (const o of origens) for (const l of m.get(o.chave) ?? []) if (!vistos.has(l.id)) vistos.set(l.id, l);
      for (const l of ent) if (!vistos.has(l.id)) vistos.set(l.id, { id: l.id, name: l.name || "", phone: l.phone || "", email: l.email || "", seller: l.seller || "", status: l.status || "", quando: Object.entries(l.customFields || {}).filter(([k, v]) => k.startsWith("origem_lp_") && typeof v === "string").map(([, v]) => v as string).sort().pop() || l.created_at, entrada: l.customFields?.pagina_entrada || "" });
      setLeads([...vistos.values()].sort((a, b) => (a.quando < b.quando ? 1 : -1)));
    }).catch(() => setLeads([]));
    supabase.from("marketing_lp_visitas").select("id,criado_em,aparelho,origem,campanha").eq("tenant_id", tenantId).eq("pagina_id", pagina.id).order("criado_em", { ascending: false }).limit(200)
      .then(({ data, error }) => { setSemVisitas(!!error); setVisitas(data || []); });
  }, [pagina, abaInicial, tenantId]);

  // Na tela aparecem as 200 visitas mais recentes; na planilha vão todas.
  const exportar = async () => {
    if (!pagina || !supabase || !leads) return;
    setExportando(true);
    try {
      const todas: any[] = [];
      for (let de = 0; !semVisitas; de += 1000) {
        const { data, error } = await supabase.from("marketing_lp_visitas").select("criado_em,aparelho,origem,campanha").eq("tenant_id", tenantId).eq("pagina_id", pagina.id).order("criado_em", { ascending: false }).range(de, de + 999);
        if (error) throw error;
        todas.push(...(data || []));
        if ((data?.length ?? 0) < 1000) break;
      }
      await exportarXlsx(nomeDaPlanilha(pagina.name, dataParaArquivo()), abasDaPagina(leads, todas));
    } catch {
      toast.error("Não foi possível gerar a planilha. Tente de novo.");
    } finally {
      setExportando(false);
    }
  };

  const carregando = <div className="flex justify-center py-10"><Loader2 className="w-5 h-5 animate-spin text-slate-400" /></div>;
  const vazio = (t: string) => <p className="text-sm text-slate-400 text-center py-10">{t}</p>;

  return (
    <Modal isOpen={!!pagina} onClose={onClose} maxWidth="max-w-2xl" title={pagina?.name || "Página"}>
      <div className="space-y-3">
        <div className="flex flex-wrap items-center gap-2">
          {([["leads", `Leads${leads ? ` (${leads.length})` : ""}`], ["visitas", `Visitas${visitas && !semVisitas ? ` (${visitas.length})` : ""}`]] as const).map(([k, t]) => (
            <button key={k} type="button" onClick={() => setAba(k)} aria-pressed={aba === k} className={`px-3 h-9 rounded-lg text-xs font-bold border ${aba === k ? "border-orange-500 bg-orange-500/15 text-[var(--color-text-primary)]" : "border-white/10 text-slate-400"}`}>{t}</button>
          ))}
          <button type="button" onClick={exportar} disabled={exportando || leads === null || visitas === null} className="ml-auto px-3 h-9 rounded-lg text-xs font-bold border border-white/10 text-[var(--color-text-primary)] flex items-center gap-1.5 cursor-pointer disabled:opacity-60">
            {exportando ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Download className="w-3.5 h-3.5" />} Exportar Excel
          </button>
        </div>
        <div className="max-h-[55vh] overflow-y-auto">
          {aba === "leads" && (leads === null ? carregando : !leads.length ? vazio("Ninguém preencheu o formulário desta página ainda.") : (
            <ul className="divide-y divide-white/10">
              {leads.map((l) => (
                <li key={l.id} className="py-2.5 flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-sm font-bold text-[var(--color-text-primary)] truncate">{l.name}</p>
                    <p className="text-xs text-slate-400 truncate">{[l.phone, l.email].filter(Boolean).join(" · ")}</p>
                    {l.entrada && l.entrada !== pagina?.name && <p className="text-[11px] text-blue-300 truncate">Entrou por: {l.entrada}</p>}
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

import { useEffect, useMemo, useState } from "react";
import { Check, Copy } from "lucide-react";
import { IconeTroca } from "../../../../components/ui/IconeTroca";
import { toast } from "sonner";
import { useData } from "../../../../contexts/DataContext";
import { funilStageNames } from "../../../../lib/funnelIds";
import { EVENTOS_PAGAMENTO, type ConteudoLP } from "../../../../lib/paginaLP";
import { campoInput } from "../Formularios/CamposLista";
import { AvisosRecebidos } from "../../../../components/herospark/AvisosRecebidos";

const rotulo = "text-[10px] font-bold text-slate-400 uppercase tracking-wider";

/** Webhook da plataforma de pagamento: endereço da página + para qual funil/etapa vai o lead a cada aviso. */
export function EventosDePagamento({ idPagina, token, eventos, onToken, onEventos }: { idPagina: string; token: string; eventos: ConteudoLP["eventos"]; onToken: (t: string) => void; onEventos: (e: ConteudoLP["eventos"]) => void }) {
  const { funis } = useData();
  const [copiado, setCopiado] = useState(false);
  useEffect(() => { if (!token) onToken(crypto.randomUUID().replace(/-/g, "")); }, [token, onToken]);
  const lista = useMemo(() => (funis as any[]).filter((f) => f && f.ativo !== false && !String(f.tipo ?? "").includes("arquivado")), [funis]);
  const url = `${typeof window !== "undefined" ? window.location.origin : ""}/api/public/lp/${idPagina}/webhook?token=${token}`;
  const trocar = (id: string, funilId: string, etapa: number, horas?: number) => {
    const novo = { ...eventos } as any;
    if (!funilId) delete novo[id]; else novo[id] = { funilId, etapa, ...(id === "semPagar" ? { horas: horas ?? novo[id]?.horas ?? 24 } : {}) };
    onEventos(novo);
  };
  return (
    <div className="sm:col-span-2 rounded-xl border border-white/10 p-3 space-y-3">
      <div>
        <p className={rotulo}>Avisos da plataforma de pagamento (webhook)</p>
        <p className="mt-1 text-xs text-white/50">Cole este endereço no webhook da Hotmart, Kiwify, Eduzz ou similar. Salve a página para ativar. Cada aviso leva o lead para o funil e a etapa que você escolher abaixo. Se deixar "Não mexer", aquele aviso é ignorado.</p>
        <div className="mt-1 flex gap-2">
          <input readOnly className={campoInput + " flex-1 font-mono text-[11px]"} value={token ? url : "Gerando…"} onFocus={(e) => e.currentTarget.select()} />
          <button type="button" className="rounded-lg border border-white/10 px-3 text-xs text-white/80 hover:bg-white/5" onClick={() => { navigator.clipboard.writeText(url).then(() => { setCopiado(true); setTimeout(() => setCopiado(false), 1500); }, () => toast.error("Não consegui copiar.")); }}>
            <IconeTroca trocado={copiado} antes={<Copy className="h-4 w-4" />} depois={<Check className="h-4 w-4" />} />
          </button>
        </div>
      </div>
      <AvisosRecebidos paginaId={idPagina} escuro />
      {EVENTOS_PAGAMENTO.map((ev) => {
        const r = eventos[ev.id];
        const f = lista.find((x) => x.id === r?.funilId);
        const etapas = f ? funilStageNames(f) : [];
        return (
          <div key={ev.id}>
            <label className={rotulo}>{ev.nome}</label>
            <div className="mt-1 grid gap-2 sm:grid-cols-2">
              <select className={campoInput} value={r?.funilId ?? ""} onChange={(e) => trocar(ev.id, e.target.value, 0)}>
                <option value="">Não mexer</option>
                {r && !f && <option value={r.funilId}>Funil que não existe mais</option>}
                {lista.map((x) => <option key={x.id} value={x.id}>{x.nome}</option>)}
              </select>
              <select className={campoInput} disabled={!f} value={f ? Math.min(r!.etapa, Math.max(etapas.length - 1, 0)) : 0} onChange={(e) => trocar(ev.id, r!.funilId, Number(e.target.value))}>
                {etapas.length === 0 && <option value={0}>—</option>}
                {etapas.map((n, i) => <option key={i} value={i}>{n}</option>)}
              </select>
            </div>
            {ev.id === "semPagar" && r && (
              <div className="mt-2 flex items-center gap-2 text-xs text-white/60">
                <span>Mover depois de</span>
                <input type="number" min={1} max={720} className={campoInput + " w-20"} value={r.horas ?? 24} onChange={(e) => trocar(ev.id, r.funilId, r.etapa, Math.min(720, Math.max(1, Math.round(Number(e.target.value) || 1))))} />
                <span>horas sem pagar (só quem ainda não pagou e está numa etapa anterior).</span>
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}

import { useMemo } from "react";
import { useData } from "../../../../contexts/DataContext";
import { funilStageNames } from "../../../../lib/funnelIds";
import { campoInput } from "../Formularios/CamposLista";

const rotulo = "text-[10px] font-bold text-slate-400 uppercase tracking-wider";

/** Escolha do funil (e da etapa) em que entram os leads que preenchem a página. Vazio = funil comercial padrão da empresa. */
export function FunilDosLeads({ funilId, etapa, onChange }: { funilId: string; etapa: number; onChange: (funilId: string, etapa: number) => void }) {
  const { funis } = useData();
  const lista = useMemo(
    () => (funis as any[]).filter((f) => f && f.ativo !== false && !String(f.tipo ?? "").includes("arquivado")),
    [funis],
  );
  const atual = lista.find((f) => f.id === funilId);
  const etapas = atual ? funilStageNames(atual) : [];
  const padrao = lista.find((f) => String(f.tipo ?? "").startsWith("comercial"));
  const sumiu = !!funilId && !atual;

  return (
    <div className="sm:col-span-2">
      <label className={rotulo}>Funil dos leads desta página</label>
      <div className="mt-1 grid gap-2 sm:grid-cols-2">
        <select className={campoInput} value={funilId} onChange={(e) => onChange(e.target.value, 0)}>
          <option value="">Funil comercial padrão{padrao ? ` (${padrao.nome})` : ""}</option>
          {sumiu && <option value={funilId}>Funil que não existe mais</option>}
          {lista.map((f) => <option key={f.id} value={f.id}>{f.nome}</option>)}
        </select>
        <select className={campoInput} value={atual ? Math.min(etapa, Math.max(etapas.length - 1, 0)) : 0} disabled={!atual} onChange={(e) => onChange(funilId, Number(e.target.value))}>
          {etapas.length === 0 && <option value={0}>Primeira etapa</option>}
          {etapas.map((n, i) => <option key={i} value={i}>{n}</option>)}
        </select>
      </div>
      <p className="mt-1 text-xs text-white/50">
        {sumiu ? "O funil escolhido foi apagado ou arquivado: enquanto não escolher outro, os leads entram no funil comercial padrão. " : ""}
        Quem preencher esta página entra neste funil, na etapa escolhida. Quem já está no sistema não muda de etapa.
      </p>
    </div>
  );
}

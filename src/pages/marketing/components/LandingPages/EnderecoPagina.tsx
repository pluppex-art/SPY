import { useEffect, useState } from "react";
import { CheckCircle2, Loader2, XCircle } from "lucide-react";
import { DOMINIO_LP, gerarSlug, slugValido } from "../../../../lib/slugLP";
import { campoInput } from "../Formularios/CamposLista";

export type EstadoEndereco = "vazio" | "conferindo" | "livre" | "ocupado" | "invalido";

/** Endereço próprio da página: <nome>.lp.spycrm.com.br. Confere na hora se o nome está livre (vale para todas as empresas). */
export function EnderecoPagina({ slug, setSlug, idPagina, onEstado }: { slug: string; setSlug: (s: string) => void; idPagina: string; onEstado?: (e: EstadoEndereco) => void }) {
  const [estado, setEstado] = useState<EstadoEndereco>("vazio");
  const [motivo, setMotivo] = useState("");

  useEffect(() => {
    if (!slug) { setEstado("vazio"); setMotivo(""); return; }
    if (!slugValido(slug)) { setEstado("invalido"); setMotivo("Use de 3 a 40 letras minúsculas, números ou hífen."); return; }
    setEstado("conferindo");
    const t = setTimeout(async () => {
      try {
        const r = await fetch(`/api/public/lp-slug/${encodeURIComponent(slug)}?daPagina=${encodeURIComponent(idPagina)}`);
        const j = await r.json();
        setEstado(j.livre ? "livre" : "ocupado"); setMotivo(j.motivo || "");
      } catch { setEstado("invalido"); setMotivo("Não foi possível conferir agora."); }
    }, 350);
    return () => clearTimeout(t);
  }, [slug, idPagina]);
  useEffect(() => { onEstado?.(estado); }, [estado, onEstado]);

  return (
    <div>
      <label className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">Endereço da página</label>
      <div className="mt-1 flex items-center gap-2">
        <input className={campoInput} value={slug} maxLength={40} onChange={(e) => setSlug(gerarSlug(e.target.value))} placeholder="ex.: convencao" aria-label="Nome do endereço" />
        <span className="text-xs text-slate-400 whitespace-nowrap">.{DOMINIO_LP}</span>
        {estado === "conferindo" && <Loader2 className="w-4 h-4 animate-spin text-slate-400" />}
        {estado === "livre" && <CheckCircle2 className="w-4 h-4 text-emerald-500" aria-label="Livre" />}
        {(estado === "ocupado" || estado === "invalido") && <XCircle className="w-4 h-4 text-rose-500" aria-label="Indisponível" />}
      </div>
      <p className="text-[11px] text-slate-500 mt-1">{motivo || (slug ? "Fica no ar sozinho, sem você configurar nada." : "Deixe vazio para usar só o link padrão do sistema.")}</p>
    </div>
  );
}

import { useEffect, useState } from "react";
import { CheckCircle2, Loader2, XCircle } from "lucide-react";
import { apiFetch } from "../../../../lib/apiClient";
import { useAuth } from "../../../../contexts/AuthContext";
import { DOMINIO_LP, gerarSlug, slugValido } from "../../../../lib/slugLP";
import { campoInput } from "../Formularios/CamposLista";

export type EstadoEndereco = "vazio" | "conferindo" | "livre" | "ocupado" | "invalido";

/**
 * Endereço próprio da página: <empresa>.spycrm.com.br/<página>. O nome da empresa é automático e igual em todas as
 * páginas dela; a pessoa escolhe só o nome da página, e o sistema confere na hora se está livre.
 */
export function EnderecoPagina({ slug, setSlug, idPagina, empresa, onEmpresa, onEstado }: {
  slug: string; setSlug: (s: string) => void; idPagina: string; empresa: string; onEmpresa: (e: string) => void; onEstado?: (e: EstadoEndereco) => void;
}) {
  const [estado, setEstado] = useState<EstadoEndereco>("vazio");
  const [motivo, setMotivo] = useState("");
  const [ativo, setAtivo] = useState<boolean | null>(null);
  const { activeTenantId } = useAuth();

  useEffect(() => {
    if (slug && !slugValido(slug)) { setEstado("invalido"); setMotivo("Use de 3 a 40 letras minúsculas, números ou hífen."); return; }
    setEstado(slug ? "conferindo" : "vazio");
    const t = setTimeout(async () => {
      try {
        const r = await apiFetch(`/api/lp/endereco?pagina=${encodeURIComponent(slug)}&daPagina=${encodeURIComponent(idPagina)}${activeTenantId ? `&tenantId=${encodeURIComponent(activeTenantId)}` : ""}`);
        const j = await r.json();
        if (!r.ok) throw new Error(j?.error);
        if (j.empresa) onEmpresa(j.empresa);
        setAtivo(typeof j.ativo === "boolean" ? j.ativo : null);
        if (slug) { setEstado(j.livre ? "livre" : "ocupado"); setMotivo(j.motivo || ""); } else setMotivo("");
      } catch { setEstado("invalido"); setMotivo("Não foi possível conferir agora."); }
    }, 350);
    return () => clearTimeout(t);
  }, [slug, idPagina, activeTenantId]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { onEstado?.(estado); }, [estado, onEstado]);

  return (
    <div>
      <label className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">Endereço da página</label>
      <div className="mt-1 flex items-center gap-1.5 flex-wrap">
        <span className="text-xs text-slate-400 whitespace-nowrap">https://{empresa || "sua-empresa"}.{DOMINIO_LP}/</span>
        <input className={campoInput + " !w-auto flex-1 min-w-[8rem]"} value={slug} maxLength={40} onChange={(e) => setSlug(gerarSlug(e.target.value))} placeholder="convencao" aria-label="Nome da página no endereço" />
        {estado === "conferindo" && <Loader2 className="w-4 h-4 animate-spin text-slate-400" />}
        {estado === "livre" && <CheckCircle2 className="w-4 h-4 text-emerald-500" aria-label="Livre" />}
        {(estado === "ocupado" || estado === "invalido") && <XCircle className="w-4 h-4 text-rose-500" aria-label="Indisponível" />}
      </div>
      <p className="text-[11px] text-slate-500 mt-1">{motivo || (slug ? (ativo === false ? "" : "Endereço livre.") : "Deixe vazio para usar só o link padrão do sistema.")}</p>
      {slug && ativo === false && (
        <p className="text-[11px] text-amber-600 mt-1" role="status">
          Este endereço ainda não está ativado para a sua empresa (falta liberar o domínio no provedor). Enquanto isso, divulgue o link padrão do sistema: {window.location.host}/p/{idPagina || "(aparece depois de salvar)"}.
        </p>
      )}
    </div>
  );
}

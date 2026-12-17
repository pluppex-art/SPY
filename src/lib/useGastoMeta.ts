import { useEffect, useState } from "react";
import { apiFetch } from "./apiClient";
import { useAuth } from "../contexts/AuthContext";

export interface GastoMeta { configurado: boolean; gasto: number; impressoes: number; cliques: number; porDia: { data: string; gasto: number }[]; erro: string; carregando: boolean }
const VAZIO: GastoMeta = { configurado: false, gasto: 0, impressoes: 0, cliques: 0, porDia: [], erro: "", carregando: false };

/** Quanto o Meta Ads gastou no período (AAAA-MM-DD a AAAA-MM-DD), direto da conta de anúncios ligada em Integrações. Sem conta ligada: configurado=false. */
export function useGastoMeta(de: string | null, ate: string | null): GastoMeta {
  const { activeTenantId } = useAuth();
  const [d, setD] = useState<GastoMeta>({ ...VAZIO, carregando: true });
  useEffect(() => {
    if (!activeTenantId) return;
    let vivo = true;
    setD((x) => ({ ...x, carregando: true, erro: "" }));
    const hoje = new Date().toISOString().slice(0, 10);
    const q = de && ate ? `&de=${de}&ate=${ate > hoje ? hoje : ate}` : "&dias=90";
    apiFetch(`/api/marketing/meta-gasto?tenantId=${encodeURIComponent(activeTenantId)}${q}`)
      .then((r) => r.json().catch(() => ({ configurado: true, error: "Resposta inválida do servidor." })))
      .then((j: any) => { if (vivo) setD({ configurado: j?.configurado === true, gasto: Number(j?.gasto) || 0, impressoes: Number(j?.impressoes) || 0, cliques: Number(j?.cliques) || 0, porDia: Array.isArray(j?.porDia) ? j.porDia : [], erro: String(j?.error ?? ""), carregando: false }); })
      .catch(() => { if (vivo) setD({ ...VAZIO, configurado: true, erro: "Não foi possível consultar o Meta Ads agora.", carregando: false }); });
    return () => { vivo = false; };
  }, [activeTenantId, de, ate]);
  return d;
}

import { useCallback, useEffect, useMemo, useState } from "react";
import { supabase } from "./supabase";
import { useAuth } from "../contexts/AuthContext";
import { useData } from "../contexts/DataContext";
import { ehDoVendedor, type IndicacaoLinha, type Parceiro } from "./indicacoes";

/** Parceiros e indicações da empresa em uso. Vendedor restrito aos próprios dados recebe só os dele. */
export function useIndicacoes() {
  const { activeTenantId, user } = useAuth();
  const { sellerRestricted, restritoPorCargo, leads } = useData() as any;
  const [todosParceiros, setParceiros] = useState<Parceiro[]>([]);
  const [todasIndicacoes, setIndicacoes] = useState<IndicacaoLinha[]>([]);
  const [carregando, setCarregando] = useState(true);
  const [erro, setErro] = useState<string | null>(null);

  const recarregar = useCallback(async () => {
    if (!supabase || !activeTenantId) { setCarregando(false); return; }
    const [p, i] = await Promise.all([
      supabase.from("afiliados").select("*").eq("tenant_id", activeTenantId).order("created_at", { ascending: false }).limit(1000),
      supabase.from("indicacoes").select("*").eq("tenant_id", activeTenantId).order("created_at", { ascending: false }).limit(2000),
    ]);
    setErro(p.error || i.error ? "Não foi possível carregar as indicações." : null);
    setParceiros((p.data || []) as Parceiro[]);
    setIndicacoes((i.data || []) as IndicacaoLinha[]);
    setCarregando(false);
  }, [activeTenantId]);

  useEffect(() => { setCarregando(true); void recarregar(); }, [recarregar]);

  const parceiros = useMemo(() => (sellerRestricted ? todosParceiros.filter((p) => ehDoVendedor(p, user)) : todosParceiros), [todosParceiros, sellerRestricted, user]);
  const indicacoes = useMemo(() => (sellerRestricted ? todasIndicacoes.filter((i) => ehDoVendedor(i, user)) : todasIndicacoes), [todasIndicacoes, sellerRestricted, user]);
  const leadPorId = useMemo(() => new Map<string, any>(((leads || []) as any[]).map((l) => [l.id, l])), [leads]);

  return { parceiros, indicacoes, leads: (leads || []) as any[], leadPorId, carregando, erro, recarregar, tenantId: activeTenantId, sellerRestricted: !!sellerRestricted, restritoPorCargo: !!restritoPorCargo };
}

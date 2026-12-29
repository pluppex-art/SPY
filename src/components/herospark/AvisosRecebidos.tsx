import { useCallback, useEffect, useState } from "react";
import { RefreshCw } from "lucide-react";
import { supabase } from "../../lib/supabase";
import { useAuth } from "../../contexts/AuthContext";

interface Linha { id: string; origem: string; pagina_id: string | null; evento: string | null; resultado: string; detalhe: string | null; contato: string | null; created_at: string }

const COR: Record<string, string> = {
  "lead movido": "text-emerald-500", "registrado no funil": "text-emerald-500",
  "ignorado": "text-amber-500", "repetido": "text-slate-400", "sem alteração": "text-slate-400", "chave inválida": "text-rose-500",
};

/** Os últimos avisos de pagamento que chegaram ao SPY e o que ele fez com cada um (sem isso, aviso ignorado não deixa rastro). */
export function AvisosRecebidos({ paginaId, escuro = false }: { paginaId?: string; escuro?: boolean }) {
  const { activeTenantId } = useAuth();
  const [linhas, setLinhas] = useState<Linha[] | null>(null);
  const [erro, setErro] = useState("");

  const carregar = useCallback(async () => {
    if (!supabase || !activeTenantId) return;
    setErro("");
    let q = supabase.from("avisos_pagamento").select("id,origem,pagina_id,evento,resultado,detalhe,contato,created_at").eq("tenant_id", activeTenantId).order("created_at", { ascending: false }).limit(30);
    if (paginaId) q = q.eq("pagina_id", paginaId);
    else q = q.eq("origem", "herospark");
    const { data, error } = await q;
    if (error) { setErro("Não foi possível carregar os avisos agora."); setLinhas([]); return; }
    setLinhas((data as Linha[]) ?? []);
  }, [activeTenantId, paginaId]);

  useEffect(() => { setLinhas(null); void carregar(); }, [carregar]);

  const muted = escuro ? "text-white/50" : "text-[var(--color-text-muted)]";
  return (
    <div className={`rounded-xl border p-3 space-y-2 ${escuro ? "border-white/10" : "border-[var(--color-border-default)]"}`}>
      <div className="flex items-center justify-between gap-2">
        <p className="text-xs font-black">Avisos recebidos</p>
        <button type="button" onClick={() => void carregar()} className={`inline-flex items-center gap-1 text-[11px] ${muted} hover:underline`} aria-label="Atualizar avisos"><RefreshCw className="h-3 w-3" /> Atualizar</button>
      </div>
      {linhas === null && <p className={`text-xs ${muted}`}>Carregando…</p>}
      {erro && <p className="text-xs text-rose-500">{erro}</p>}
      {linhas && linhas.length === 0 && !erro && (
        <p className={`text-xs ${muted}`}>Nenhum aviso chegou ainda. Se a plataforma já vendeu, ela não está chamando este endereço: confira a automação lá.</p>
      )}
      {linhas && linhas.length > 0 && (
        <ul className="space-y-1.5 max-h-72 overflow-auto">
          {linhas.map((l) => (
            <li key={l.id} className="text-xs leading-snug">
              <span className={muted}>{new Date(l.created_at).toLocaleString("pt-BR", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" })}</span>{" "}
              <strong className={COR[l.resultado] ?? ""}>{l.resultado}</strong>
              {l.evento ? <span className={muted}> · {l.evento}</span> : null}
              {l.contato ? <span className={muted}> · {l.contato}</span> : null}
              {l.detalhe ? <div className={muted}>{l.detalhe}</div> : null}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

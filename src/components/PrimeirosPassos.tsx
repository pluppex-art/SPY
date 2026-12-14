import { useEffect, useState } from "react";
import { useBloqueios } from "../hooks/useBloqueios";
import { useNavigate } from "react-router-dom";
import { ArrowRight, Check, Rocket, X } from "lucide-react";
import { Card } from "./ui/card";
import { Button } from "./ui/button";
import { useAuth } from "../contexts/AuthContext";
import { useData } from "../contexts/DataContext";
import { supabase } from "../lib/supabase";
import { apiFetch } from "../lib/apiClient";
import { cn } from "../lib/utils";
import { PRIMEIROS_PASSOS_DESDE, primeirosPassos } from "../lib/primeirosPassos";
import { AGENTE_SECRETO_STATUS_EVENT } from "./AgenteSecretoConexao";

const OCULTO = "primeiros_passos_oculto";

/** Quadro da tela inicial para empresa nova: o que fazer depois de entrar, do cadastro da equipe à conexão do Assessor Secreto. */
export function PrimeirosPassos() {
  const { user, activeTenantId, isModuleEnabled } = useAuth();
  const { appSettings, appSettingsLoaded, saveAppSetting, colaboradores, funis, products, leads } = useData() as any;
  const navigate = useNavigate();
  const admin = !!(user?.isTenantAdmin || user?.isMaster);
  const [nova, setNova] = useState(false);
  const [sessoes, setSessoes] = useState<string[]>([]);
  const temVendas = isModuleEnabled("agente_secreto");
  const temInterno = isModuleEnabled("agente_interno");
  const { escondido } = useBloqueios();

  useEffect(() => {
    setNova(false);
    if (!admin || !activeTenantId || !supabase) return;
    let fora = false;
    supabase.from("tenants").select("created_at").eq("id", activeTenantId).maybeSingle()
      .then(({ data }: any) => { if (!fora) setNova(String(data?.created_at || "").slice(0, 10) >= PRIMEIROS_PASSOS_DESDE); });
    return () => { fora = true; };
  }, [admin, activeTenantId]);

  const mostrar = admin && nova && appSettingsLoaded && !appSettings?.[OCULTO];
  const pessoas = ((colaboradores as any[]) || []).filter((c) => c.status !== "Desligado");
  const ids = pessoas.map((c) => String(c.id)).join(",");

  useEffect(() => {
    if (!mostrar || (!temVendas && !temInterno)) return;
    let fora = false;
    const carregar = async () => {
      try {
        const r = await apiFetch("/api/agente-secreto/equipe");
        const j = r.ok ? await r.json() : null;
        const daEmpresa = new Set(ids.split(","));
        if (!fora) setSessoes(Object.entries((j?.items || {}) as Record<string, string>).filter(([id]) => daEmpresa.has(id)).map(([, s]) => s));
      } catch { /* sem a situação das sessões o passo segue como pendente */ }
    };
    void carregar();
    window.addEventListener(AGENTE_SECRETO_STATUS_EVENT, carregar);
    return () => { fora = true; window.removeEventListener(AGENTE_SECRETO_STATUS_EVENT, carregar); };
  }, [mostrar, temVendas, temInterno, ids]);

  if (!mostrar) return null;
  const dados = appSettings?.empresa_dados || {};
  const passos = primeirosPassos({
    temDadosDaEmpresa: !!(dados.cnpj || dados.razaoSocial), pessoas: pessoas.length, funis: funis?.length || 0, produtos: products?.length || 0,
    clientes: leads?.length || 0, temAgenteDeVendas: temVendas, temAgenteInterno: temInterno, sessoes, ofereceAgente: !escondido("agente_secreto"),
  });
  const feitos = passos.filter((p) => p.feito).length;
  if (feitos === passos.length) return null;
  const proximo = passos.find((p) => !p.feito)!.id;

  return (
    <Card className="p-5 shadow-sm">
      <div className="flex items-start gap-3">
        <span className="w-10 h-10 rounded-xl bg-[var(--color-primary-blue)]/10 text-[var(--color-primary-blue)] flex items-center justify-center shrink-0"><Rocket className="w-5 h-5" /></span>
        <div className="min-w-0 flex-1">
          <h3 className="text-sm font-black text-[var(--color-text-primary)]">Primeiros passos</h3>
          <p className="text-xs text-[var(--color-text-muted)]">{feitos} de {passos.length} feitos. Siga na ordem para deixar tudo funcionando.</p>
        </div>
        <button type="button" onClick={() => saveAppSetting(OCULTO, true)} title="Não mostrar mais" aria-label="Ocultar primeiros passos"
          className="w-8 h-8 rounded-full flex items-center justify-center text-[var(--color-text-faint)] hover:text-[var(--color-text-primary)] bg-transparent border-0 cursor-pointer shrink-0"><X className="w-4 h-4" /></button>
      </div>
      <ol className="mt-4 divide-y divide-[var(--color-border-subtle)]">
        {passos.map((p, i) => (
          <li key={p.id} className="py-3 flex flex-wrap sm:flex-nowrap items-center gap-3">
            <span className={cn("w-7 h-7 rounded-full flex items-center justify-center text-[11px] font-black shrink-0",
              p.feito ? "bg-emerald-500 !text-white" : p.id === proximo ? "bg-[var(--color-primary-blue)] !text-white" : "bg-[var(--color-surface-sunken)] text-[var(--color-text-muted)]")}>
              {p.feito ? <Check className="w-3.5 h-3.5" /> : i + 1}
            </span>
            <div className="min-w-0 flex-1">
              <p className={cn("text-xs font-bold", p.feito ? "text-[var(--color-text-muted)] line-through" : "text-[var(--color-text-primary)]")}>{p.titulo}</p>
              {!p.feito && <p className="text-[11px] text-[var(--color-text-muted)] break-words">{p.comoFazer}</p>}
            </div>
            {!p.feito && (
              <Button size="sm" variant={p.id === proximo ? undefined : "outline"} onClick={() => navigate(p.destino)} className="h-8 px-3 text-xs font-bold gap-1.5 shrink-0 ml-10 sm:ml-0">
                {p.botao} <ArrowRight className="w-3.5 h-3.5" />
              </Button>
            )}
          </li>
        ))}
      </ol>
    </Card>
  );
}

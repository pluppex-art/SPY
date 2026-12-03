import { createContext, useContext, useMemo, useState, type ReactNode } from "react";
import { buildPresets } from "../../components/ui/DateRangeFilter";

export type FinanceiroPeriodoPreset =
  | "tudo" | "mes-atual" | "7d" | "30d" | "90d"
  | "trimestre-atual" | "semestre-atual" | "ano-atual" | "personalizado";

export const FINANCEIRO_PERIODO_LABELS: Record<FinanceiroPeriodoPreset, string> = {
  tudo: "Tudo",
  "mes-atual": "Mês Atual",
  "7d": "Últimos 7 dias",
  "30d": "Últimos 30 dias",
  "90d": "Últimos 90 dias",
  "trimestre-atual": "Trimestre Atual",
  "semestre-atual": "Semestre Atual",
  "ano-atual": "Ano Atual",
  personalizado: "Personalizado",
};

interface FinanceiroFilterState {
  preset: FinanceiroPeriodoPreset;
  dataInicio: Date;
  dataFim: Date;
  label: string;
  customStart: string; // YYYY-MM-DD
  customEnd: string; // YYYY-MM-DD
  setPreset: (p: FinanceiroPeriodoPreset) => void;
  setCustomRange: (inicio: string, fim: string) => void;
  /** Limites do seletor "Período" do cabeçalho em ISO (null = sem limite / "Tudo"). */
  periodoFrom: string | null;
  periodoTo: string | null;
  setPeriodoFrom: (v: string | null) => void;
  setPeriodoTo: (v: string | null) => void;
}

const FinanceiroFilterContext = createContext<FinanceiroFilterState | null>(null);

function computeRange(preset: FinanceiroPeriodoPreset, customStart: string, customEnd: string): { dataInicio: Date; dataFim: Date } {
  const now = new Date();
  const hoje = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 23, 59, 59, 999);
  if (preset === "tudo" || (preset === "personalizado" && !customStart && !customEnd)) {
    return { dataInicio: new Date(1970, 0, 1), dataFim: new Date(2999, 11, 31, 23, 59, 59) };
  }
  if (preset === "personalizado") {
    // Limite em branco = aberto daquele lado (início → desde sempre, fim → sem data final).
    return {
      dataInicio: customStart ? new Date(customStart + "T00:00:00") : new Date(1970, 0, 1),
      dataFim: customEnd ? new Date(customEnd + "T23:59:59") : new Date(2999, 11, 31, 23, 59, 59),
    };
  }
  if (preset === "7d" || preset === "30d" || preset === "90d") {
    const dias = preset === "7d" ? 7 : preset === "30d" ? 30 : 90;
    const inicio = new Date(hoje);
    inicio.setDate(inicio.getDate() - dias);
    inicio.setHours(0, 0, 0, 0);
    return { dataInicio: inicio, dataFim: hoje };
  }
  if (preset === "trimestre-atual") {
    const q = Math.floor(now.getMonth() / 3);
    return { dataInicio: new Date(now.getFullYear(), q * 3, 1), dataFim: hoje };
  }
  if (preset === "semestre-atual") {
    const h = Math.floor(now.getMonth() / 6);
    return { dataInicio: new Date(now.getFullYear(), h * 6, 1), dataFim: hoje };
  }
  if (preset === "ano-atual") {
    return { dataInicio: new Date(now.getFullYear(), 0, 1), dataFim: hoje };
  }
  // "mes-atual": o mês inteiro, até o último dia.
  return { dataInicio: new Date(now.getFullYear(), now.getMonth(), 1), dataFim: new Date(now.getFullYear(), now.getMonth() + 1, 0, 23, 59, 59, 999) };
}

const STORAGE_KEY = "spy_financeiro_filtro_periodo";

/**
 * Filtro de período GLOBAL do módulo Financeiro: um seletor só (o dropdown "Este mês", "Mês passado"…),
 * lido por todas as telas com período via useFinanceiroFiltro (Painel Geral, Visão Geral, DRE, Fluxo de
 * Caixa, Central de Resumo, Compras, Relatórios, Contatos, Transferências, Cobranças…). Telas que fecham
 * mês a mês (Comissões, Folha, Orçamentos, Agenda) e as que olham para o futuro (Projeção) usam o mesmo
 * seletor com atalhos próprios. Ver FinanceiroFilterBar.tsx.
 */
export function FinanceiroFilterProvider({ children }: { children: ReactNode }) {
  const [preset, setPresetState] = useState<FinanceiroPeriodoPreset>(() => {
    try {
      const saved = sessionStorage.getItem(STORAGE_KEY);
      if (saved && saved in FINANCEIRO_PERIODO_LABELS) return saved as FinanceiroPeriodoPreset;
    } catch { /* sessionStorage indisponível (modo privado etc.) — usa o default */ }
    return "mes-atual";
  });
  const [customStart, setCustomStart] = useState("");
  const [customEnd, setCustomEnd] = useState("");

  const setPreset = (p: FinanceiroPeriodoPreset) => {
    setPresetState(p);
    try { sessionStorage.setItem(STORAGE_KEY, p); } catch { /* ignora — só perde a persistência entre abas */ }
  };
  const setCustomRange = (inicio: string, fim: string) => {
    setCustomStart(inicio);
    setCustomEnd(fim);
    setPresetState("personalizado");
    try { sessionStorage.setItem(STORAGE_KEY, "personalizado"); } catch { /* ignora */ }
  };

  const { dataInicio, dataFim } = useMemo(() => computeRange(preset, customStart, customEnd), [preset, customStart, customEnd]);

  const toIso = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
  const semLimite = preset === "tudo" || (preset === "personalizado" && !customStart && !customEnd);
  const periodoFrom = semLimite ? null : preset === "personalizado" ? (customStart || null) : toIso(dataInicio);
  const periodoTo = semLimite ? null : preset === "personalizado" ? (customEnd || null) : toIso(dataFim);
  // Os dois setters são chamados em sequência pelo seletor — cada um grava só o seu limite.
  const setPeriodoFrom = (v: string | null) => { setCustomStart(v ?? ""); setPresetState("personalizado"); try { sessionStorage.setItem(STORAGE_KEY, "personalizado"); } catch { /* ignora */ } };
  const setPeriodoTo = (v: string | null) => { setCustomEnd(v ?? ""); setPresetState("personalizado"); try { sessionStorage.setItem(STORAGE_KEY, "personalizado"); } catch { /* ignora */ } };

  // Rótulo que o usuário reconhece: o nome do atalho escolhido no seletor ("Este mês", "Últimos 3 meses"…) ou as datas.
  const fmtBR = (iso: string) => iso.slice(8, 10) + "/" + iso.slice(5, 7);
  const label = preset !== "personalizado"
    ? FINANCEIRO_PERIODO_LABELS[preset]
    : semLimite
      ? "Tudo"
      : buildPresets().find((p) => p.from === periodoFrom && p.to === periodoTo)?.label
        ?? `${periodoFrom ? fmtBR(periodoFrom) : "…"} a ${periodoTo ? fmtBR(periodoTo) : "…"}`;

  const value: FinanceiroFilterState = {
    preset, dataInicio, dataFim, label,
    customStart, customEnd, setPreset, setCustomRange,
    periodoFrom, periodoTo, setPeriodoFrom, setPeriodoTo,
  };

  return <FinanceiroFilterContext.Provider value={value}>{children}</FinanceiroFilterContext.Provider>;
}

export function useFinanceiroFiltro(): FinanceiroFilterState {
  const ctx = useContext(FinanceiroFilterContext);
  if (!ctx) throw new Error("useFinanceiroFiltro precisa ser usado dentro de <FinanceiroFilterProvider> (FinanceiroLayout).");
  return ctx;
}

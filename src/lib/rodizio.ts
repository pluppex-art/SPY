import { isVendedorColab } from "./sellers.js";

/** Quem entra no rodízio dos leads de formulário: os SDRs ativos; se a empresa não tem SDR, os vendedores ativos. */
export function equipeDoRodizio(colaboradores: any[]): { pessoas: any[]; tipo: "SDR" | "Vendedor" } {
  const ativos = (colaboradores || []).filter((c) => c && c.status === "Ativo" && String(c.nome ?? "").trim()).sort((a, b) => String(a.nome).localeCompare(String(b.nome), "pt-BR"));
  const sdrs = ativos.filter((c) => /\bsdr\b/i.test([c.cargo, ...(Array.isArray(c.cargos) ? c.cargos : [])].filter(Boolean).join(" ")));
  return sdrs.length ? { pessoas: sdrs, tipo: "SDR" } : { pessoas: ativos.filter(isVendedorColab), tipo: "Vendedor" };
}

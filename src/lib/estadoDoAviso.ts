// Qual expressão o Agente Secreto usa em cada aviso (sem React, para poder testar).
import type { EstadoAgente } from "../components/ui/Agente";

const semAcento = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();

/** Os títulos vêm do banco (fluxos da Aurora, SLA, automações); o tipo é a segunda pista. */
export function estadoDoAviso(titulo: string, tipo?: string | null): EstadoAgente {
  const t = semAcento(titulo || "");
  if (t.includes("levantou a mao")) return "levantou";
  if (t.includes("pediu para nao ser chamado")) return "parceiro";
  if (t.includes("repescagem") || t.includes("aurora chamou")) return "repescagem";
  if (t.includes("reuniao comecando") || t.includes("vence em breve") || t.includes("tarefa vencida")) return "alerta";
  if (t.includes("reuniao") || t.includes("nova tarefa")) return "piscadinha";
  if (t.includes("esperando resposta") || /\bsla\b/.test(t) || t.includes("lead parado")) return "alerta";
  if (/\bfrio\b/.test(t)) return "frio";
  if (tipo === "warning" || tipo === "error") return "alerta";
  if (tipo === "success") return "venda";
  return "parceiro";
}

export interface Temperatura { nivel: "frio" | "morno" | "quente"; rotulo: string; cor: string }

/** Mesmas faixas e cores da barra lateral do cartão no funil: até 50 vermelho, até 70 amarelo, acima verde. */
export function temperaturaDoLead(nota: unknown): Temperatura | null {
  if (nota === null || nota === undefined || nota === "") return null;
  const n = Number(nota);
  if (!Number.isFinite(n)) return null;
  const pct = Math.round(Math.min(100, Math.max(0, n)));
  if (pct > 70) return { nivel: "quente", rotulo: `Quente · ${pct}%`, cor: "var(--color-success, #10B981)" };
  if (pct > 50) return { nivel: "morno", rotulo: `Morno · ${pct}%`, cor: "var(--color-warning, #F59E0B)" };
  return { nivel: "frio", rotulo: `Frio · ${pct}%`, cor: "var(--color-danger, #F43F5E)" };
}

/** Lead que acabou de chegar: o agente mostra a temperatura; sem nota ou morno, ele está captando. */
export function estadoDoLeadNovo(t: Temperatura | null): EstadoAgente {
  return t?.nivel === "quente" ? "quente" : t?.nivel === "frio" ? "frio" : "capturando";
}

export const ACAO_DO_ESTADO: Record<EstadoAgente, string> = {
  parceiro: "Abrir",
  piscadinha: "Ver agora",
  pensando: "Abrir",
  venda: "Ver detalhes",
  repescagem: "Ver cliente",
  alerta: "Ver agora",
  frio: "Ver lead",
  levantou: "Atender agora",
  quente: "Atender agora",
  capturando: "Ver lead",
  dormindo: "Abrir",
  erro: "Ver agora",
};

export function corDoEstado(estado: EstadoAgente): string {
  if (estado === "frio" || estado === "erro") return "var(--color-danger, #F43F5E)";
  if (estado === "repescagem" || estado === "alerta") return "var(--color-warning, #F59E0B)";
  if (estado === "venda" || estado === "levantou" || estado === "quente") return "var(--color-success, #10B981)";
  return "var(--color-primary-blue, #7C3AED)";
}

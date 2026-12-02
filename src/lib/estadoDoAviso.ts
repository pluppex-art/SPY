// Qual expressão o Assessor Secreto usa em cada aviso (sem React, para poder testar).
import type { EstadoAgente } from "../components/ui/Agente";
import { isLeadWon } from "./leadStatus.js";

const semAcento = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();

/** Os títulos vêm do banco (fluxos da Aurora, SLA, automações); o tipo é a segunda pista. */
export function estadoDoAviso(titulo: string, tipo?: string | null): EstadoAgente {
  const t = semAcento(titulo || "");
  if (t.includes("levantou a mao")) return "levantou";
  if (t.includes("pediu para nao ser chamado")) return "parceiro";
  if (t.includes("repescagem") || t.includes("aurora chamou")) return "repescagem";
  if (t.includes("reuniao comecando") || t.includes("vence em breve") || t.includes("tarefa vencida")) return "alerta";
  if (t.includes("pagamento recebido") || t.includes("pagamento confirmado") || t.includes("pix recebido")) return "pagamento";
  if (t.includes("meta batida") || t.includes("meta atingida") || t.includes("meta proxima")) return "meta";
  if (t.includes("proposta enviada") || t.includes("proposta visualizada") || t.includes("proposta aceita")) return "proposta";
  if (t.includes("acesso bloqueado") || t.includes("empresa desabilitada") || t.includes("acesso suspenso")) return "bloqueado";
  if (/\baudio\b/.test(t)) return "ouvindo";
  if (t.includes("reuniao agendada") || t.includes("reuniao marcada") || t.includes("reuniao confirmada") || t.includes("reuniao criada")) return "agendado";
  if (t.includes("reuniao") || t.includes("nova tarefa")) return "piscadinha";
  if (t.includes("esperando resposta") || /\bsla\b/.test(t) || t.includes("lead parado")) return "alerta";
  if (/\bfrio\b/.test(t)) return "frio";
  if (tipo === "warning" || tipo === "error") return "alerta";
  if (tipo === "success") return "venda";
  return "parceiro";
}

export interface Temperatura { nivel: "frio" | "morno" | "quente" | "ganho"; rotulo: string; cor: string }

/** A cor de cada temperatura, igual em todo o sistema (tokens de index.css). */
export const COR_DA_TEMPERATURA: Record<Temperatura["nivel"], string> = {
  frio: "var(--color-frio, #3B82F6)",
  morno: "var(--color-morno, #F59E0B)",
  quente: "var(--color-quente, #F43F5E)",
  ganho: "var(--color-ganho, #10B981)",
};

/** Venda ganha é "Ganho" (verde); em aberto, até 50 é frio (azul), até 70 morno (amarelo) e acima quente (vermelho). */
export function temperaturaDoLead(nota: unknown, status?: string | null): Temperatura | null {
  if (isLeadWon(status)) return { nivel: "ganho", rotulo: "Ganho · 100%", cor: COR_DA_TEMPERATURA.ganho };
  if (nota === null || nota === undefined || nota === "") return null;
  const n = Number(nota);
  if (!Number.isFinite(n)) return null;
  const pct = Math.round(Math.min(100, Math.max(0, n)));
  const nivel = pct > 70 ? "quente" : pct > 50 ? "morno" : "frio";
  const nome = { frio: "Frio", morno: "Morno", quente: "Quente" }[nivel];
  return { nivel, rotulo: `${nome} · ${pct}%`, cor: COR_DA_TEMPERATURA[nivel] };
}

/** A temperatura gravada e filtrada ("quente" | "morno" | "frio") segue a mesma régua; venda ganha conta como quente. */
export function temperaturaDaNota(nota: unknown, status?: string | null): "quente" | "morno" | "frio" {
  const nivel = temperaturaDoLead(nota, status)?.nivel ?? "frio";
  return nivel === "ganho" ? "quente" : nivel;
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
  proposta: "Ver proposta",
  agendado: "Ver reunião",
  meta: "Ver resultado",
  pagamento: "Ver venda",
  ouvindo: "Abrir",
  bloqueado: "Ver motivo",
};

export function corDoEstado(estado: EstadoAgente): string {
  if (estado === "frio") return COR_DA_TEMPERATURA.frio;
  if (estado === "quente") return COR_DA_TEMPERATURA.quente;
  if (estado === "venda") return COR_DA_TEMPERATURA.ganho;
  if (estado === "erro" || estado === "bloqueado") return "var(--color-danger, #F43F5E)";
  if (estado === "repescagem" || estado === "alerta") return "var(--color-warning, #F59E0B)";
  if (estado === "meta") return "var(--color-warning, #F59E0B)";
  if (estado === "levantou" || estado === "agendado" || estado === "pagamento") return "var(--color-success, #10B981)";
  return "var(--color-primary-blue, #7C3AED)";
}

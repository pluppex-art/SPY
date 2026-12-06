// Para onde cada aviso leva. Sem React: o servidor usa as mesmas funções ao montar os lembretes.

export type AbaDoLead = "informacoes" | "notas" | "tarefas" | "conversas" | "historico" | "produtos" | "comprovantes" | "logs";
export const ABAS_DO_LEAD: AbaDoLead[] = ["informacoes", "notas", "tarefas", "conversas", "historico", "produtos", "comprovantes", "logs"];

const semAcento = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
export const assuntoDoAviso = (titulo: string): "tarefa" | "reuniao" | null => {
  const t = semAcento(titulo || "");
  return t.includes("reuniao") ? "reuniao" : t.includes("tarefa") ? "tarefa" : null;
};

/** A tarefa ou a reunião dentro dos detalhes do lead, já destacada; sem lead, a página geral. */
export function linkDoCompromisso(tipo: "tarefa" | "reuniao", leadId?: string | null, itemId?: string | null): string {
  if (!leadId) return tipo === "tarefa" ? "/app/tarefas" : "/app/agenda";
  const item = itemId ? `&item=${encodeURIComponent(itemId)}` : "";
  return `/app/crm/pipeline?leadId=${encodeURIComponent(leadId)}&aba=tarefas${item}`;
}

/** Destino de um aviso já gravado: os de tarefa e reunião que apontam para o lead abrem direto na aba certa. */
export function destinoDoAviso(titulo: string, link?: string | null): string | null {
  const assunto = assuntoDoAviso(titulo);
  if (!link) return assunto === "tarefa" ? "/app/tarefas" : assunto === "reuniao" ? "/app/agenda" : null;
  if (assunto && /[?&]lead(Id)?=/.test(link) && !/[?&]aba=/.test(link)) return `${link}&aba=tarefas`;
  return link;
}

export function acaoDoAviso(titulo: string): string | undefined {
  const assunto = assuntoDoAviso(titulo);
  return assunto === "tarefa" ? "Ver tarefa" : assunto === "reuniao" ? "Ver reunião" : undefined;
}

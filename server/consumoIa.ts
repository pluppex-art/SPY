// Resumo do consumo de IA de uma empresa em um mês, a partir das linhas de `ai_usage_log`.
// Só soma e separa por quem gastou e por dia (horário de Brasília). A leitura do banco fica em saas.ts.

export type LinhaDeUso = { created_at: string; workflow_name: string | null; source: string | null; total_tokens: number | null };

export type QuemGastou = "aurora" | "agente_secreto" | "sistema" | "outros";

export type Soma = { respostas: number; tokens: number };

export type ResumoDoMes = {
  mes: string;
  total: Soma;
  porQuem: Record<QuemGastou, Soma>;
  porDia: Array<{ dia: string } & Soma & { aurora: Soma }>;
};

export function quemGastou(linha: Pick<LinhaDeUso, "workflow_name" | "source">): QuemGastou {
  const nome = (linha.workflow_name || "").toLowerCase();
  if (nome.includes("aurora")) return "aurora";
  if (nome.includes("agente secreto")) return "agente_secreto";
  if (linha.source === "spy-server") return "sistema";
  return "outros";
}

const diaDeBrasilia = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Sao_Paulo", year: "numeric", month: "2-digit", day: "2-digit" });

/** Mês pedido ("2026-12") ou o mês atual em Brasília quando vier vazio ou errado. */
export function mesValido(pedido: unknown, agora = new Date()): string {
  const texto = typeof pedido === "string" ? pedido : "";
  return /^\d{4}-(0[1-9]|1[0-2])$/.test(texto) ? texto : diaDeBrasilia.format(agora).slice(0, 7);
}

/** Início e fim (exclusivo) do mês em Brasília (UTC-3, sem horário de verão). */
export function limitesDoMes(mes: string): { de: string; ate: string } {
  const [ano, m] = mes.split("-").map(Number);
  return { de: new Date(Date.UTC(ano, m - 1, 1, 3)).toISOString(), ate: new Date(Date.UTC(ano, m, 1, 3)).toISOString() };
}

export function resumirConsumo(mes: string, linhas: LinhaDeUso[]): ResumoDoMes {
  const zero = (): Soma => ({ respostas: 0, tokens: 0 });
  const somar = (s: Soma, tokens: number) => { s.respostas += 1; s.tokens += tokens; };
  const total = zero();
  const porQuem: ResumoDoMes["porQuem"] = { aurora: zero(), agente_secreto: zero(), sistema: zero(), outros: zero() };
  const dias = new Map<string, ResumoDoMes["porDia"][number]>();

  for (const linha of linhas) {
    const tokens = Number(linha.total_tokens) || 0;
    const quem = quemGastou(linha);
    const dia = diaDeBrasilia.format(new Date(linha.created_at));
    let d = dias.get(dia);
    if (!d) dias.set(dia, (d = { dia, ...zero(), aurora: zero() }));
    somar(total, tokens);
    somar(porQuem[quem], tokens);
    somar(d, tokens);
    if (quem === "aurora") somar(d.aurora, tokens);
  }

  return { mes, total, porQuem, porDia: [...dias.values()].sort((a, b) => b.dia.localeCompare(a.dia)) };
}

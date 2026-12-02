/**
 * Resumo que o Agente Secreto (n8n) grava em leads.iaSummary. Cada análise começa com
 * "[Assessor Secreto]" (ou "[Agente Secreto]", nome antigo) e pode trazer, em linhas próprias, "Motivo: ..." (repescagem),
 * "Sugestao da IA (confirme): ..." e "Próximo passo: ...". Textos de outras origens são ignorados.
 */
const MARCAS_DO_RESUMO = ["[Assessor Secreto]", "[Agente Secreto]"]; // o nome antigo ainda existe em resumos já gravados

export interface ResumoAtendimento {
  resumo: string;
  proximoPasso: string;
  /** ex.: "preço", "sem estoque", "adiou" */
  motivo: string;
  retorno: string;
  esperava: string;
  /** frase que justificou o motivo, ex.: 'Cliente disse: "achei caro"' */
  fala: string;
  sugestao: string;
}

export function lerResumoAtendimento(texto: string | null | undefined): ResumoAtendimento | null {
  const bruto = String(texto ?? "");
  const achada = MARCAS_DO_RESUMO.map((m) => ({ m, i: bruto.lastIndexOf(m) })).sort((a, b) => b.i - a.i)[0];
  const inicio = achada.i;
  const MARCA = achada.m;
  if (inicio < 0) return null;
  const r: ResumoAtendimento = { resumo: "", proximoPasso: "", motivo: "", retorno: "", esperava: "", fala: "", sugestao: "" };
  const corpo: string[] = [];

  for (const linha of bruto.slice(inicio + MARCA.length).split("\n")) {
    const l = linha.trim();
    if (!l) continue;
    if (/^Motivo:/i.test(l)) {
      for (const parte of l.replace(/^Motivo:\s*/i, "").split(" · ")) {
        if (/^Retorno:/i.test(parte)) r.retorno = parte.replace(/^Retorno:\s*/i, "");
        else if (/^Esperava:/i.test(parte)) r.esperava = parte.replace(/^Esperava:\s*/i, "");
        else if (/^(Cliente|Loja) disse:/i.test(parte)) r.fala = parte;
        else if (!r.motivo) r.motivo = parte;
        // um " · " dentro da própria fala não pode cortar a frase
        else if (r.fala) r.fala += ` · ${parte}`;
      }
    } else if (/^Sugest[aã]o da IA/i.test(l)) {
      r.sugestao = l.replace(/^Sugest[aã]o da IA[^:]*:\s*/i, "");
    } else {
      const passo = l.match(/(?:^|\|\s*)Pr[oó]ximo passo:\s*(.*)$/i);
      if (passo) {
        r.proximoPasso = passo[1];
        const antes = l.slice(0, passo.index).trim();
        if (antes) corpo.push(antes);
      } else corpo.push(l);
    }
  }

  r.resumo = corpo.join("\n");
  return r.resumo || r.proximoPasso || r.motivo || r.sugestao ? r : null;
}

/** O motivo só vale enquanto o lead está numa etapa de repescagem. */
export const etapaDeRepescagem = (nome: string | null | undefined) => /repescag|follow/i.test(String(nome ?? ""));

export const notaDoAgente = (autor: string | null | undefined) => /^\s*(agente|assessor) secreto/i.test(String(autor ?? ""));

export interface DiaDeNotas<N> {
  chave: string;
  /** "Hoje", "Ontem" ou a data */
  rotulo: string;
  /** primeira linha da nota mais recente do dia, sem marcação */
  previa: string;
  notas: N[];
}

const dia = (d: Date) => d.toLocaleDateString("pt-BR");

/** Agrupa as notas por dia (horário do navegador), do dia mais recente para o mais antigo. */
export function agruparNotasPorDia<N extends { createdAt: string; text: string }>(notas: N[], agora = new Date()): DiaDeNotas<N>[] {
  const hora = (n: N) => new Date(n.createdAt).getTime() || 0;
  const ontem = new Date(agora.getFullYear(), agora.getMonth(), agora.getDate() - 1);
  const dias = new Map<string, DiaDeNotas<N>>();
  for (const n of [...notas].sort((a, b) => hora(b) - hora(a))) {
    const t = hora(n);
    const chave = t ? dia(new Date(t)) : "Sem data";
    let grupo = dias.get(chave);
    if (!grupo) {
      const rotulo = chave === dia(agora) ? `Hoje · ${chave}` : chave === dia(ontem) ? `Ontem · ${chave}` : chave;
      const previa = String(n.text ?? "").split("\n").map((l) => l.replace(/\*\*/g, "").trim()).find(Boolean) ?? "";
      dias.set(chave, (grupo = { chave, rotulo, previa, notas: [] }));
    }
    grupo.notas.push(n);
  }
  return [...dias.values()];
}

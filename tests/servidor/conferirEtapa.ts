// Conferência de um cenário contra o classificador (usada pelos testes e pelo gerador dos documentos).
import { decidirEtapa, sugerirAtividades } from "../../server/classificadorEtapa.js";
import { FUNIS, type Bloco, type Cenario, type ChaveFunil } from "./gramaticasEtapa.js";

export const POR_ETAPA = Number(process.env.POR_ETAPA ?? 12000);
export const NEUTROS_POR_FUNIL = Number(process.env.NEUTROS ?? 12000);
export const SEMENTE: Record<ChaveFunil, number> = { consultivo: 1, rapido: 2 };

export function indiceAnterior(etapas: readonly string[], bloco: Bloco): number {
  const idx = etapas.indexOf(bloco.etapa);
  if (bloco.esperado === "avancar") return idx - 1;
  if (bloco.esperado === "manter") return 0;
  return etapas.indexOf(etapas.find((e) => /contrato|or[cç]amento|repescagem/i.test(e)) ?? etapas[0]);
}

export function conferir(chave: ChaveFunil, bloco: Bloco, c: Cenario): { ok: boolean; detalhe: string } {
  const etapas = FUNIS[chave].etapas as readonly string[];
  const msgs = [...(c.contexto ?? []), { autor: c.autor, texto: c.texto }];
  if (bloco.atividade) {
    const lista = sugerirAtividades(msgs);
    const ok = lista.some((a) => a.tipo === bloco.atividade!.tipo && a.responsavel === bloco.atividade!.responsavel
      && (!c.prazo || (a.prazo?.tipo === c.prazo.tipo && (!c.prazo.hora || a.prazo?.hora === c.prazo.hora))));
    return { ok, detalhe: JSON.stringify(lista.map((a) => [a.tipo, a.responsavel, a.prazo])) };
  }
  const idx = etapas.indexOf(bloco.etapa);
  const d = decidirEtapa({ etapas: [...etapas], idxAtual: indiceAnterior(etapas, bloco), msgs });
  const ok = bloco.esperado === "avancar" ? d.decisao === "avancar" && d.idxNovo === idx : d.decisao === bloco.esperado;
  return { ok, detalhe: `${d.decisao}${d.idxNovo !== undefined ? " " + d.idxNovo : ""} ${d.evento ?? ""}` };
}


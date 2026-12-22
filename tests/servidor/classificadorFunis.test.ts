// Milhares de cenários por etapa, para os dois funis do SPY (Vendas Consultivas e Vendas Rápidas).
// Cada etapa tem um bloco de modelos de frase (tests/servidor/gramaticasEtapa.ts); aqui o classificador é cobrado de verdade:
// a conversa tem que levar o lead para a etapa certa, só sugerir Ganho/Perdido/Desqualificado, e não mexer em papo neutro.
import test from "node:test";
import assert from "node:assert/strict";
import { decidirEtapa } from "../../server/classificadorEtapa.js";
import { FUNIS, NEUTROS, gerarBloco, type Bloco, type Cenario, type ChaveFunil } from "./gramaticasEtapa.js";

export const POR_ETAPA = Number(process.env.POR_ETAPA ?? 3200);
export const NEUTROS_POR_FUNIL = Number(process.env.NEUTROS ?? 3200);

export function indiceAnterior(etapas: readonly string[], bloco: Bloco): number {
  const idx = etapas.indexOf(bloco.etapa);
  if (bloco.esperado === "avancar") return idx - 1;
  if (bloco.esperado === "manter") return 0;
  return etapas.indexOf(etapas.find((e) => /contrato|or[cç]amento|repescagem/i.test(e)) ?? etapas[0]);
}

export function conferir(chave: ChaveFunil, bloco: Bloco, c: Cenario) {
  const funil = FUNIS[chave];
  const etapas = funil.etapas as readonly string[];
  const idx = etapas.indexOf(bloco.etapa);
  const msgs = [...(c.contexto ?? []), { autor: c.autor, texto: c.texto }];
  const d = decidirEtapa({ etapas: [...etapas], idxAtual: indiceAnterior(etapas, bloco), msgs });
  const ok = bloco.esperado === "avancar" ? d.decisao === "avancar" && d.idxNovo === idx : d.decisao === bloco.esperado;
  return { ok, d };
}

for (const chave of Object.keys(FUNIS) as ChaveFunil[]) {
  const funil = FUNIS[chave];
  test(`funil ${funil.titulo}: milhares de cenarios por etapa`, () => {
    let totalGeral = 0, acertosGeral = 0;
    const mostrar: string[] = [];
    const problemas: string[] = [];
    for (const bloco of funil.blocos as readonly Bloco[]) {
      const cenarios = gerarBloco(bloco, POR_ETAPA);
      let ok = 0;
      const falhas: string[] = [];
      for (const c of cenarios) {
        const r = conferir(chave, bloco, c);
        if (r.ok) ok++; else if (falhas.length < 400) falhas.push(`[${bloco.etapa}] (${c.modelo}) "${c.texto}" -> ${r.d.decisao}${r.d.idxNovo !== undefined ? " " + r.d.idxNovo : ""} ${r.d.evento ?? ""}`);
      }
      totalGeral += cenarios.length; acertosGeral += ok;
      mostrar.push(`  ${bloco.etapa}: ${ok}/${cenarios.length}`);
      if (process.env.VER_FALHAS && falhas.length) console.log(falhas.join("\n"));
      if (cenarios.length < Math.min(POR_ETAPA, 2000)) problemas.push(`${funil.titulo} / ${bloco.etapa}: so ${cenarios.length} cenarios`);
      if (ok / cenarios.length < 0.97) problemas.push(`${funil.titulo} / ${bloco.etapa}: acerto ${ok}/${cenarios.length}`);
    }
    // papo neutro
    const neutros = gerarBloco({ etapa: "(neutro)", esperado: "manter", resumo: "", modelos: NEUTROS }, NEUTROS_POR_FUNIL, 5);
    let okN = 0; const falhasN: string[] = [];
    for (const c of neutros) {
      const d = decidirEtapa({ etapas: [...funil.etapas], idxAtual: 1, msgs: [...(c.contexto ?? []), { autor: c.autor, texto: c.texto }] });
      if (d.decisao === "manter") okN++; else if (falhasN.length < 200) falhasN.push(`[neutro] "${c.texto}" -> ${d.decisao} ${d.evento ?? ""}`);
    }
    mostrar.push(`  (papo neutro, nao pode mexer): ${okN}/${neutros.length}`);
    totalGeral += neutros.length; acertosGeral += okN;
    if (process.env.VER_FALHAS && falhasN.length) console.log(falhasN.join("\n"));
    console.log(`${funil.titulo}: ${acertosGeral}/${totalGeral} (${((acertosGeral / totalGeral) * 100).toFixed(2)}%)\n${mostrar.join("\n")}`);
    if (okN / neutros.length < 0.98) problemas.push(`papo neutro: ${okN}/${neutros.length}`);
    assert.deepEqual(problemas, []);
  });
}

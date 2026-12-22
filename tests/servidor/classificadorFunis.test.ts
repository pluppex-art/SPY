// Centenas de milhares de cenários, para os dois funis do SPY (Vendas Consultivas e Vendas Rápidas).
// Cada etapa tem um bloco de modelos de frase (tests/servidor/gramaticasEtapa.ts); aqui o classificador é cobrado de verdade:
// a conversa tem que levar o lead para a etapa certa, só sugerir Ganho/Perdido/Desqualificado, não mexer em papo neutro
// e sugerir a atividade certa (Ligação, E-mail, Reunião, Outro) com o prazo certo.
import test from "node:test";
import assert from "node:assert/strict";
import { decidirEtapa } from "../../server/classificadorEtapa.js";
import { FUNIS, NEUTROS, gerarBloco, type Bloco, type ChaveFunil } from "./gramaticasEtapa.js";
import { NEUTROS_POR_FUNIL, POR_ETAPA, SEMENTE, conferir } from "./conferirEtapa.js";

for (const chave of Object.keys(FUNIS) as ChaveFunil[]) {
  const funil = FUNIS[chave];
  test(`funil ${funil.titulo}: centenas de milhares de cenarios`, () => {
    let totalGeral = 0, acertosGeral = 0;
    const mostrar: string[] = [];
    const problemas: string[] = [];
    const blocos = [...(funil.blocos as readonly Bloco[]), ...(funil.atividades as readonly Bloco[])];
    for (const bloco of blocos) {
      const cenarios = gerarBloco(bloco, POR_ETAPA, SEMENTE[chave]);
      let ok = 0;
      const falhas: string[] = [];
      for (const c of cenarios) {
        const r = conferir(chave, bloco, c);
        if (r.ok) ok++; else if (falhas.length < 400) falhas.push(`[${bloco.etapa}] (${c.modelo}) "${c.texto}" -> ${r.detalhe}`);
      }
      totalGeral += cenarios.length; acertosGeral += ok;
      mostrar.push(`  ${bloco.etapa}: ${ok}/${cenarios.length}`);
      if (process.env.VER_FALHAS && falhas.length) console.log(falhas.join("\n"));
      if (cenarios.length < Math.min(POR_ETAPA, 3000)) problemas.push(`${funil.titulo} / ${bloco.etapa}: so ${cenarios.length} cenarios`);
      if (ok / cenarios.length < 0.97) problemas.push(`${funil.titulo} / ${bloco.etapa}: acerto ${ok}/${cenarios.length}`);
    }
    const neutros = gerarBloco({ etapa: "(neutro)", esperado: "manter", resumo: "", modelos: NEUTROS }, NEUTROS_POR_FUNIL, 5 + SEMENTE[chave]);
    let okN = 0; const falhasN: string[] = [];
    for (const c of neutros) {
      const msgs = [...(c.contexto ?? []), { autor: c.autor, texto: c.texto }];
      const d = decidirEtapa({ etapas: [...funil.etapas], idxAtual: 1, msgs });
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

// Milhares de cenários para o leitor de produto e valor. VER_FALHAS=1 mostra as falhas; POR_TIPO muda a quantidade.
import test from "node:test";
import assert from "node:assert/strict";
import { decidirGravacao, lerProdutoValor, prepararCatalogo } from "../../server/leitorProdutoValor.js";
import { CATALOGOS, GERADORES, gerar } from "./gramaticasProdutoValor.js";

const POR_TIPO = Number(process.env.POR_TIPO || 6000);
const prontos = CATALOGOS.map((c) => prepararCatalogo(c.produtos));

test(`leitor de produto e valor: ${Object.keys(GERADORES).length} tipos x ${POR_TIPO} cenarios`, () => {
  let total = 0, ok = 0; const problemas: string[] = [];
  for (const nome of Object.keys(GERADORES)) {
    const cenarios = gerar(nome, POR_TIPO, 11);
    let certos = 0; const falhas: string[] = [];
    cenarios.forEach((c, i) => {
      const cat = prontos[i % prontos.length];
      const l = lerProdutoValor(c.msgs, cat);
      const g = decidirGravacao(l, { value: c.lead?.value ?? 0, status: c.lead?.status ?? "Aberto" });
      const erro = c.confere(l, g);
      if (!erro) certos++; else if (falhas.length < 6) falhas.push(`${erro} :: ${JSON.stringify(c.msgs.map((m) => m.texto))}`);
    });
    total += cenarios.length; ok += certos;
    console.log(`${nome}: ${certos}/${cenarios.length} (${((certos / cenarios.length) * 100).toFixed(2)}%)`);
    if (process.env.VER_FALHAS) for (const f of falhas) console.log("   ✗ " + f);
    if (certos / cenarios.length < 0.98) problemas.push(`${nome}: ${certos}/${cenarios.length}`);
  }
  console.log(`TOTAL: ${ok}/${total} (${((ok / total) * 100).toFixed(2)}%)`);
  assert.deepEqual(problemas, []);
});

import { LIVRES_PV, LIVRES_PV2, CLINICA, MOVEIS } from "./frasesLivresProduto.js";
test("frases escritas do zero (fora dos geradores)", () => {
  const cats = { clinica: prepararCatalogo(CLINICA), moveis: prepararCatalogo(MOVEIS) };
  const erros: string[] = [];
  for (const f of [...LIVRES_PV, ...LIVRES_PV2]) {
    const l = lerProdutoValor(f.msgs, cats[f.catalogo]);
    const ids = l.produtosInteresse.map((x) => x.id).sort().join(",");
    const prob: string[] = [];
    if (f.interesse && ids !== [...f.interesse].sort().join(",")) prob.push(`interesse ${ids}`);
    if (f.valor !== undefined && (l.valorNegocio?.valor ?? null) !== f.valor) prob.push(`valor ${l.valorNegocio?.valor ?? null} (esperava ${f.valor})`);
    if (f.orcamento !== undefined && (l.orcamentoCliente?.valor ?? null) !== f.orcamento) prob.push(`orcamento ${l.orcamentoCliente?.valor ?? null}`);
    if (f.novos === true && l.sugestoesNovas.length === 0) prob.push("faltou sugestao de produto novo");
    if (f.novos === false && l.sugestoesNovas.length > 0) prob.push(`sugeriu ${l.sugestoesNovas.map((s) => s.nome)}`);
    if (f.nada && (l.valores.length || l.produtosInteresse.length)) prob.push("achou algo onde nao havia nada");
    if (prob.length) erros.push(`${prob.join("; ")} :: ${JSON.stringify(f.msgs.map((m) => m.texto))}`);
  }
  console.log(`frases livres: ${LIVRES_PV.length + LIVRES_PV2.length - erros.length}/${LIVRES_PV.length + LIVRES_PV2.length}`);
  for (const e of erros) console.log("   ✗ " + e);
  assert.deepEqual(erros, []);
});

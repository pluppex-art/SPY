// Frases "do zero" (fora das gramáticas) no funil consultivo. Começou como medida de generalização (93% antes dos ajustes);
// depois que as falhas foram corrigidas viram regressão: se alguma voltar a falhar, o teste acusa.
import test from "node:test";
import assert from "node:assert/strict";
import { decidirEtapa, sugerirAtividades } from "../../server/classificadorEtapa.js";
import { FUNIS } from "./gramaticasEtapa.js";
import { LIVRES, LIVRES_ATIVIDADES, LIVRES_DESQ, LIVRES_NAO_DESQ } from "./frasesLivres.js";

test("frases livres levam ao lugar certo no funil consultivo", () => {
  const etapas: string[] = [...FUNIS.consultivo.etapas];
  const erros: string[] = [];
  for (const [autor, texto, esperado] of LIVRES) {
    const idx = etapas.indexOf(esperado);
    const d = decidirEtapa({ etapas, idxAtual: idx > 0 ? idx - 1 : 1, msgs: [{ autor, texto }] });
    const ok = esperado === "manter" ? d.decisao === "manter"
      : esperado === "ganho?" ? d.decisao === "sugerir_ganho"
      : esperado === "perdido?" ? d.decisao === "sugerir_perda"
      : esperado === "desq?" ? d.decisao === "sugerir_desqualificar"
      : d.decisao === "avancar" && d.idxNovo === idx;
    if (!ok) erros.push(`[${esperado}] "${texto}" -> ${d.decisao} ${d.idxNovo ?? ""} ${d.evento ?? ""}`);
  }
  assert.deepEqual(erros, []);
});

test("conversa pessoal ou de colegas vira sugestao de Desqualificado; venda no meio nao", () => {
  const etapas: string[] = [...FUNIS.consultivo.etapas];
  const erros: string[] = [];
  for (const [autor, texto] of LIVRES_DESQ) if (decidirEtapa({ etapas, idxAtual: 1, msgs: [{ autor, texto }] }).decisao !== "sugerir_desqualificar") erros.push(`deveria desqualificar: "${texto}"`);
  for (const [autor, texto] of LIVRES_NAO_DESQ) if (decidirEtapa({ etapas, idxAtual: 1, msgs: [{ autor, texto }] }).decisao === "sugerir_desqualificar") erros.push(`NAO deveria desqualificar: "${texto}"`);
  assert.deepEqual(erros, []);
});

test("atividades escritas do zero", () => {
  const erros: string[] = [];
  for (const [autor, texto, tipo, resp, prazo] of LIVRES_ATIVIDADES) {
    const lista = sugerirAtividades([{ autor, texto }]);
    if (!lista.some((a) => a.tipo === tipo && a.responsavel === resp && (!prazo || a.prazo?.tipo === prazo))) erros.push(`${tipo}/${prazo}: "${texto}" -> ${JSON.stringify(lista.map((a) => [a.tipo, a.responsavel, a.prazo?.tipo]))}`);
  }
  assert.deepEqual(erros, []);
});

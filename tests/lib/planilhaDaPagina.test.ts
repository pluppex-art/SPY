import test from "node:test";
import assert from "node:assert/strict";
import { abasDaPagina, nomeDaPlanilha } from "../../src/lib/planilhaDaPagina";

test("leva os leads e as visitas em abas separadas", () => {
  const abas = abasDaPagina(
    [{ name: "Ana", phone: "63999990000", quando: "2026-12-12T21:53:00Z", seller: "" }],
    [{ criado_em: "2026-12-11T15:00:00Z", aparelho: "Celular", origem: null }],
  );
  assert.deepEqual(abas.map((a) => a.nome), ["Leads", "Visitas"]);
  assert.deepEqual(abas[0].linhas[0], ["Ana", "63999990000", undefined, "12/12/2026 18:53", "Sem responsável"]);
  assert.equal(abas[1].linhas[0][2], "Acesso direto");
  assert.equal(abasDaPagina([], []).length, 1);
});

test("nome do arquivo sem acento", () => {
  assert.equal(nomeDaPlanilha("Convenção Empresarial — captação do PDF", "2026-12-14"), "leads-convencao-empresarial-captacao-do-pdf-2026-12-14");
});

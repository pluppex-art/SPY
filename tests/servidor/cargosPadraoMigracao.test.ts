import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { CARGOS_PADRAO } from "../../src/lib/cargosPadrao.js";

const sql = readFileSync(new URL("../../supabase/migrations/20270120_cargos_padrao_empresa_nova.sql", import.meta.url), "utf8");

test("a migração cria exatamente os cargos do catálogo padrão", () => {
  for (const c of CARGOS_PADRAO) {
    const nome = c.nome.replace(/'/g, "''");
    const linha = sql.split("\n").find((l) => l.trim().startsWith(`('${nome}',`));
    assert.ok(linha, `cargo ausente na migração: ${c.nome}`);
    assert.ok(linha!.includes(`'${c.nivel}'`), `nível diferente: ${c.nome}`);
    for (const m of c.modulos) assert.ok(linha!.includes(`'${m}'`), `módulo ${m} ausente em ${c.nome}`);
    assert.ok(linha!.trim().replace(/,$/, "").endsWith(`${c.restringir_aos_proprios_dados})`), `restrição diferente: ${c.nome}`);
  }
  const quantas = sql.split("\n").filter((l) => /^\s+\('.*', '.*', '(Estratégico|Tático|Operacional)', array\[/.test(l)).length;
  assert.equal(quantas, CARGOS_PADRAO.length);
});

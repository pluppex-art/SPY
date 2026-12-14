import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { MODULOS_PADRAO_EMPRESA } from "../../src/lib/modulosPadrao";

test("empresa nova nasce só com o padrão, em todos os caminhos de criação", () => {
  assert.deepEqual(Object.keys(MODULOS_PADRAO_EMPRESA).sort(), ["catalogo", "crm", "marketing", "produtividade", "rh"]);
  for (const arquivo of ["server.ts", "server/checkout.ts", "server/implementationProvision.ts", "src/pages/admin/components/NovoTenantModal.tsx"]) {
    assert.match(readFileSync(arquivo, "utf8"), /MODULOS_PADRAO_EMPRESA(\[| \})/, arquivo);
  }
});

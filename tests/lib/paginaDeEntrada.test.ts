import { test } from "node:test";
import assert from "node:assert/strict";
import { sanitizarUtm } from "../../src/lib/canalAquisicao.js";

test("guarda a página por onde a pessoa entrou no site (VSL, principal…)", () => {
  const r = sanitizarUtm({ utm: { utm_campaign: "x", pagina_entrada: "A Nova Profissão — versão de teste 5 de 5 (com VSL)", pagina_entrada_id: "6e434a1a-9bb4-4d88-aa1f-ee8447062a3d" } });
  assert.equal(r.pagina_entrada_id, "6e434a1a-9bb4-4d88-aa1f-ee8447062a3d");
  assert.match(r.pagina_entrada, /VSL/);
});
test("entrada sem id válido é ignorada", () => {
  assert.deepEqual(sanitizarUtm({ pagina_entrada: "X", pagina_entrada_id: "!!!" }), {});
});

import { canalDoLead, paginaDoLead } from "../../src/lib/canalAquisicao.js";
test("leads de landing page ficam num canal só, com o nome da página à parte", () => {
  const l = { source: "Landing page: Convenção Empresarial — captação do PDF", customFields: {} };
  assert.equal(canalDoLead(l), "Landing page");
  assert.equal(paginaDoLead(l), "Convenção Empresarial — captação do PDF");
  assert.equal(canalDoLead({ source: "Landing page: X", customFields: { utm_source: "facebook" } }), "Meta", "com UTM vale o canal do anúncio");
});

import test from "node:test";
import assert from "node:assert/strict";
import { decidirOrganizacao } from "../../server/organizarValorProduto.js";

const cat = [
  { id: "a", nome: "Licença", preco: 197 },
  { id: "b", nome: "Implantação", preco: 10092 },
  { id: "c", nome: "Outro 197", preco: 197 },
  { id: "d", nome: "Evento", preco: 0 },
];

test("valor igual ao preço de um só produto: indica o produto", () => {
  const r = decidirOrganizacao({ valorDetectado: 10092, lead: { value: 0, productIds: [] }, catalogo: cat });
  assert.deepEqual(r, { acao: "indicar_produto", productIds: ["b"], value: 10092, motivo: r.motivo });
});
test("valor que serve para dois produtos: pendência, não escolhe", () => {
  assert.equal(decidirOrganizacao({ valorDetectado: 197, lead: { value: 0, productIds: [] }, catalogo: cat }).acao, "pendencia");
});
test("valor sem produto igual: pendência escrita", () => {
  const r = decidirOrganizacao({ valorDetectado: 555, lead: { value: 0, productIds: [] }, catalogo: cat });
  assert.equal(r.acao, "pendencia");
});
test("lead já com valor: indica o produto sem trocar o valor", () => {
  const r: any = decidirOrganizacao({ lead: { value: 10092, productIds: [] }, catalogo: cat });
  assert.equal(r.acao, "indicar_produto"); assert.equal(r.value, null);
});
test("produto com preço e lead sem valor: preenche pelo catálogo", () => {
  const r: any = decidirOrganizacao({ lead: { value: 0, productIds: ["a", "b"] }, catalogo: cat });
  assert.equal(r.acao, "preencher_valor"); assert.equal(r.value, 10289);
});
test("produto sem preço e lead sem valor: pendência, nunca grava 0", () => {
  assert.equal(decidirOrganizacao({ lead: { value: 0, productIds: ["d"] }, catalogo: cat }).acao, "pendencia");
});
test("produto sem preço e lead com valor: só sugere o preço", () => {
  const r: any = decidirOrganizacao({ lead: { value: 300, productIds: ["d"] }, catalogo: cat });
  assert.equal(r.acao, "sugerir_preco"); assert.equal(r.valor, 300);
});
test("lead ganho não é mexido", () => {
  assert.equal(decidirOrganizacao({ valorDetectado: 197, lead: { value: 0, productIds: [], status: "Fechado" }, catalogo: cat }).acao, "nada");
});
test("sem valor e sem produto: nada", () => {
  assert.equal(decidirOrganizacao({ lead: { value: 0, productIds: [] }, catalogo: cat }).acao, "nada");
});

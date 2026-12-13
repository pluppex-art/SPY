import { test } from "node:test";
import assert from "node:assert/strict";
import { lerAceite } from "../../src/lib/aceiteProposta";
import { contratoDaProposta } from "../../src/pages/crm/utils/contratoDaProposta";

const bom = { clientName: "Ana Souza", clientDoc: "11.222.333/0001-81", razaoSocial: "Loja Exemplo Ltda", email: "Ana@Exemplo.com", telefone: "(63) 99999-0000", cep: "77000-000", endereco: "Rua A, 10, Centro", cidade: "Palmas", uf: "to" };

test("aceite: exige CPF/CNPJ válido, contato e endereço; normaliza o que recebe", () => {
  const r = lerAceite(bom);
  assert.equal(r.ok, true, r.erro);
  assert.deepEqual([r.dados.email, r.dados.telefone, r.dados.cep, r.dados.uf], ["ana@exemplo.com", "5563999990000", "77000000", "TO"]);
  assert.equal(lerAceite({ ...bom, clientDoc: "111.111.111-11" }).ok, false);
  assert.equal(lerAceite({ ...bom, razaoSocial: "" }).ok, false, "CNPJ pede o nome da empresa");
  assert.equal(lerAceite({ ...bom, clientDoc: "529.982.247-25", razaoSocial: "x" }).dados.razaoSocial, "", "pessoa física não tem razão social");
  for (const campo of ["clientName", "email", "telefone", "cep", "endereco", "cidade", "uf"]) assert.equal(lerAceite({ ...bom, [campo]: "" }).ok, false, campo);
});

test("contrato da proposta: dados do aceite e valores dos itens", () => {
  const itens = [
    { preco_unitario: 100, quantidade: 36, billing_type: "monthly", contract_months: 12 },
    { preco_unitario: 500, quantidade: 1, billing_type: "one_time" },
  ];
  const { dados } = lerAceite(bom);
  const { clientName, clientDoc, ...resto } = dados;
  const d = contratoDaProposta({ cliente: "Loja Exemplo", valor: 300, aceite_nome: clientName, aceite_documento: clientDoc, condicoes: { aceite: resto }, pagamento: { diaDoMes: "5" } }, itens);
  assert.deepEqual([d.cliente.name, d.responsavel, d.mensalidade, d.meses, d.unico], ["Loja Exemplo Ltda", "Ana Souza", 300, 12, 500]);
  assert.deepEqual(d.valores, { usuarios: 3, vencimento: 5 });
  assert.equal(d.cliente.phone, "5563999990000");
});

test("contrato da proposta: aceita antiga, sem dados do aceite, usa o cadastro; sem item recorrente não tem mensalidade", () => {
  const d = contratoDaProposta({ cliente: "Fulano", valor: 500 }, [{ preco_unitario: 500, quantidade: 1, billing_type: "one_time" }], { documento: "52998224725", email: "f@x.com", city: "Palmas", state: "TO" });
  assert.deepEqual([d.cliente.name, d.responsavel, d.mensalidade, d.cliente.email], ["Fulano", "", undefined, "f@x.com"]);
});

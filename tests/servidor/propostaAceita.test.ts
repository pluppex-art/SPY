import { test } from "node:test";
import assert from "node:assert/strict";
import { calcularProposta, fimDoContrato, montarLancamentos, somaDasPropostas, hojeBrasilia } from "../../server/propostaAceita";

const ctx = { contatoId: "c1", categoriaContrato: "cat-contrato", categoriaImplantacao: "cat-impl" };
const prop = (extra: any = {}) => ({ id: "p1", titulo: "Licença", cliente: "Loja X", valor: 0, pagamento: {}, ...extra });

test("contrato da proposta: mensalidade, avulso e prazo vêm dos itens", () => {
  const itens = [
    { product_id: "a", product_name: "Plano", preco_unitario: 100, quantidade: 3, billing_type: "monthly", contract_months: 12 },
    { product_id: "b", product_name: "Implantação", preco_unitario: 500, quantidade: 1, billing_type: "one_time" },
  ];
  const c = calcularProposta(prop({ valor: 800 }), itens);
  assert.equal(c.planLabel, "Plano + Implantação");
  assert.equal(c.contractMonths, 12);
  assert.equal(c.recurringTotalFinal, 300);
  assert.equal(c.oneTimeTotalFinal, 500);
  assert.equal(c.monthlyMrr, 25, "300 em 12 meses");
});

test("prazo cadastrado no produto vale quando o item não traz", () => {
  const c = calcularProposta(prop({ valor: 600 }), [{ product_id: "a", product_name: "Plano", preco_unitario: 600, quantidade: 1, billing_type: "monthly" }], { a: 6 });
  assert.equal(c.contractMonths, 6);
  assert.equal(c.monthlyMrr, 100);
});

test("proposta sem itens vira uma cobrança só", () => {
  const c = calcularProposta(prop({ valor: 1500 }), []);
  assert.equal(c.semItens, true);
  const l = montarLancamentos(prop({ valor: 1500 }), c, "2026-12-24", ctx);
  assert.equal(l.length, 1);
  assert.deepEqual([l[0].value, l[0].type, l[0].status, l[0].proposal_id, l[0].contato_id], [1500, "Receber", "A Vencer", "p1", "c1"]);
  assert.equal(l[0].is_recurring, undefined);
});

test("sem prazo: gera 12 mensalidades e avisa na observação", () => {
  const itens = [{ product_id: "a", product_name: "Plano", preco_unitario: 120, quantidade: 1, billing_type: "monthly" }];
  const p = prop({ valor: 120 });
  const l = montarLancamentos(p, calcularProposta(p, itens), "2026-12-24", ctx);
  assert.equal(l.length, 12);
  assert.equal(l[0].value, 10);
  assert.match(String(l[0].notes), /sem prazo/);
  assert.equal(new Set(l.map((x) => x.recurring_group_id)).size, 1);
  assert.equal(l[1].date, "2027-01-24");
});

test("setup parcelado: última parcela fecha os centavos; entrada sai primeiro", () => {
  const itens = [
    { product_id: "a", product_name: "Plano", preco_unitario: 100, quantidade: 1, billing_type: "monthly", contract_months: 2 },
    { product_id: "b", product_name: "Setup", preco_unitario: 100, quantidade: 1, billing_type: "one_time" },
  ];
  const p = prop({ valor: 300, pagamento: { formaPagamento: "parcelado", parcelas: 3, primeiroVencimentoParcela: "2027-01-10" } });
  const l = montarLancamentos(p, calcularProposta(p, itens), "2026-12-24", ctx);
  const setup = l.filter((x) => x.category === "Implantação / Setup");
  assert.deepEqual(setup.map((x) => x.value), [33.33, 33.33, 33.34]);
  assert.deepEqual(setup.map((x) => x.date), ["2027-01-10", "2027-02-10", "2027-03-10"]);
  assert.equal(setup[2].installment_total, 3);

  const pe = prop({ valor: 300, pagamento: { formaPagamento: "entrada_recorrencia", valorEntrada: 50, dataVencimentoEntrada: "2026-12-30" } });
  const le = montarLancamentos(pe, calcularProposta(pe, itens), "2026-12-24", ctx);
  assert.deepEqual([le[0].description.startsWith("Entrada"), le[0].value, le[0].date], [true, 50, "2026-12-30"]);
});

test("dia fixo de vencimento e fim de mês", () => {
  const itens = [{ product_id: "a", product_name: "Plano", preco_unitario: 100, quantidade: 1, billing_type: "monthly", contract_months: 3 }];
  const p = prop({ valor: 100, pagamento: { primeiroVencimentoParcela: "2027-01-31", diaFixoVencimento: true, diaDoMes: "31" } });
  const l = montarLancamentos(p, calcularProposta(p, itens), "2026-12-24", ctx);
  assert.deepEqual(l.map((x) => x.date), ["2027-01-31", "2027-02-28", "2027-03-31"]);
});

test("fim do contrato, soma do negócio e data de Brasília", () => {
  assert.equal(fimDoContrato("2026-12-24", 12), "2027-12-24");
  assert.equal(fimDoContrato("2026-12-24", undefined), null);
  assert.equal(somaDasPropostas([{ valor: 100, status: "Aceita" }, { valor: 50, status: "Recusada" }, { valor: 30, status: "Rascunho" }, { valor: 20, status: "Enviada" }]), 120);
  assert.equal(hojeBrasilia(Date.parse("2026-12-25T01:00:00Z")), "2026-12-24", "01:00 UTC ainda é dia 24 em Brasília");
});

import { test } from "node:test";
import assert from "node:assert/strict";
import { montarPainelReceita, TELAS, type DadosBrutos } from "../../server/receita";

const agora = new Date("2026-11-20T15:00:00Z");
const base: DadosBrutos = {
  funis: [{ id: "f1", tipo: "comercial", ativo: true, etapas: ["Novo Lead", "Proposta", "Ganho", "Perdido"] }],
  leads: [
    { id: "a", name: "Ana", status: "Fechado", stageId: "f1-2", value: 1000, seller: "Luiz", source: "Site", created_at: "2026-11-02T12:00:00Z", updated_at: "2026-11-10T12:00:00Z", closed_at: "2026-11-10T12:00:00Z" },
    { id: "b", name: "Bia", status: "Novo", stageId: "f1-0", value: 500, seller: "Luiz", source: "Site", created_at: "2026-11-05T12:00:00Z", updated_at: "2026-11-05T12:00:00Z" },
    { id: "c", name: "Caio", status: "Novo", stageId: "f1-2", value: 300, seller: "Luiz", source: "WhatsApp", created_at: "2026-11-06T12:00:00Z", updated_at: "2026-11-18T12:00:00Z" },
    { id: "d", name: "Davi", status: "Perdido", stageId: "f1-3", value: 200, source: "WhatsApp", lost_reason: "preço", created_at: "2026-10-01T12:00:00Z", updated_at: "2026-10-02T12:00:00Z" },
  ],
  contracts: [], proposals: [], proposalItems: [], products: [], clientes: [], atividades: [], colaboradores: [], cargos: [],
};

test("mês atual por padrão; card na etapa Ganho conta como venda; todas as telas respondem", () => {
  const r: any = montarPainelReceita(base, { telas: [...TELAS], agora });
  assert.equal(r.periodo, "01/11/2026 a 20/11/2026");
  assert.deepEqual(r.base.leads_no_periodo, 3);
  assert.equal(Object.keys(r.telas).length, TELAS.length);
  assert.match(r.telas.mapa_da_receita.fluxo_da_receita.Vendas, /^2 /);
  assert.match(r.telas.mapa_da_receita.fluxo_da_receita.Receita, /1\.300,00/);
  assert.equal(r.telas.ruptura.cancelamentos, "a empresa não tem contratos cadastrados");
});

test("todo o período inclui os negócios antigos e o simulador usa as premissas pedidas", () => {
  const r: any = montarPainelReceita(base, { telas: ["ruptura", "previsao"], tudo: true, simConversao: 20, agora });
  assert.equal(r.periodo, "todo o período");
  assert.equal(r.telas.ruptura.funil.perdidos, 1);
  assert.match(r.telas.previsao_e_decisao.simulador.premissas, /\+20%/);
});

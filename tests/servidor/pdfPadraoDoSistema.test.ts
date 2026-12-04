import test from "node:test";
import assert from "node:assert/strict";
import { pdfNoPadraoDoSistema } from "../../server/financialReportPdf";

const relatorio = { empresa: "Empresa Exemplo", filial: "", periodo: { inicio: "2026-12-01", fim: "2026-12-04" }, gerado_em: "", avisos: [], areas: [] };
const banco = (resposta: any, chamadas: any[] = []) => ({
  rpc: async (nome: string, args: any) => (chamadas.push({ nome, args }), resposta),
  from: () => ({ select: () => ({ eq: () => ({ maybeSingle: async () => ({ data: { primary_color: "#e8792b" } }) }) }) }),
});

test("pedido sem filtro usa o relatório do sistema, na área certa", async () => {
  const chamadas: any[] = [];
  const pdf = await pdfNoPadraoDoSistema(banco({ data: relatorio }, chamadas), { t: "e1", e: "leads", di: "2026-12-01", df: "2026-12-04" });
  assert.equal(pdf?.subarray(0, 4).toString(), "%PDF");
  assert.deepEqual([chamadas[0].nome, chamadas[0].args.p_area, chamadas[0].args.p_tenant], ["spy_relatorio", "vendas", "e1"]);
});

test("com filtro ou com erro no banco, fica a lista de sempre", async () => {
  assert.equal(await pdfNoPadraoDoSistema(banco({ data: relatorio }), { t: "e1", e: "leads", st: "Perdido" }), null);
  assert.equal(await pdfNoPadraoDoSistema(banco({ error: { message: "falhou" } }), { t: "e1", e: "financeiro" }), null);
});

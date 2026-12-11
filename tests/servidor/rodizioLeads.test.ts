import test from "node:test";
import assert from "node:assert/strict";
import { equipeDoRodizio } from "../../src/lib/rodizio.js";
import { chaveDeOrigem } from "../../src/lib/origemLead.js";
import { distribuirLead } from "../../server/rodizioLeads.js";

const vend = (id: string, nome: string, cargo = "Vendedor", status = "Ativo") => ({ id, nome, cargo, cargos: [cargo], status });

/** Banco de mentira: só o que o rodízio usa. */
function banco(colabs: any[], cfg: any, sellerAtual = "") {
  const estado = { seller: sellerAtual, cfg };
  const db = {
    from(tabela: string) {
      const q: any = {
        select: () => q, eq: () => q,
        maybeSingle: async () => ({ data: tabela === "leads" ? { seller: estado.seller } : estado.cfg ? { value: estado.cfg } : null }),
        then: (ok: any) => ok({ data: colabs }),
        update: (v: any) => { estado.seller = v.seller; return q; },
        upsert: async (v: any) => { estado.cfg = v.value; return {}; },
      };
      return q;
    },
  };
  return { db, estado };
}

test("rodízio: SDR quando há; sem SDR, vendedores; desligado e inativo ficam fora", () => {
  assert.equal(equipeDoRodizio([vend("1", "Ana"), vend("2", "Bia", "SDR")]).tipo, "SDR");
  const r = equipeDoRodizio([vend("1", "Caio"), vend("2", "Ana"), vend("3", "Zé", "Vendedor", "Inativo"), vend("4", "Dora", "Administrador")]);
  assert.deepEqual([r.tipo, r.pessoas.map((p) => p.nome)], ["Vendedor", ["Ana", "Caio"]]);
});

test("rodízio: alterna, respeita quem está desligado e não troca o dono de quem já tem", async () => {
  const colabs = [vend("1", "Ana"), vend("2", "Bia"), vend("3", "Caio")];
  const a = banco(colabs, { current_index: 1, active_sdr_ids: ["1", "3"] });
  assert.equal(await distribuirLead(a.db, "t", "lp_x", "l"), "Caio");
  assert.deepEqual(a.estado.cfg, { current_index: 2, active_sdr_ids: ["1", "3"] });
  assert.equal(await distribuirLead(banco(colabs, null, "Bia").db, "t", "lp_x", "l"), null);
  assert.equal(await distribuirLead(banco(colabs, { current_index: 0, active_sdr_ids: [] }).db, "t", "lp_x", "l"), null);
});

test("chave que liga o lead à página: formulário de página usa a mesma chave da página", () => {
  assert.equal(chaveDeOrigem({ form: "lp_ab-12" }), chaveDeOrigem({ pagina: "ab-12" }));
  assert.equal(chaveDeOrigem({ form: "f-1" }), "origem_form_f1");
});

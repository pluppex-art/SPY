import { test } from "node:test";
import assert from "node:assert/strict";
import { PASSOS, ajustarPasso, montarCronograma, somarDiasUteis, tarefasPendentes } from "../../src/lib/implementationSchedule.js";
import { criarFunilDoCliente, criarTarefasDaImplementacao, etapasDoTexto } from "../../server/implementationCronograma.js";

const ids = (c: ReturnType<typeof montarCronograma>) => c.passos.map((p) => p.id);

test("dias úteis pulam sábado e domingo, inclusive no início", () => {
  assert.equal(somarDiasUteis("2026-11-27", 0), "2026-11-27"); // sexta
  assert.equal(somarDiasUteis("2026-11-27", 1), "2026-11-30");
  assert.equal(somarDiasUteis("2026-11-28", 0), "2026-11-30"); // sábado
  assert.equal(somarDiasUteis("2026-11-30", 5), "2026-12-07");
});

test("o plano segue as respostas: marketing, base e WhatsApp só quando fazem sentido", () => {
  const sem = montarCronograma({ mkt_usa: false, whats_usa: false }, { iniciadaEm: "2026-11-30T12:00:00Z", hoje: "2026-11-30" });
  assert.ok(!ids(sem).some((i) => i.startsWith("marketing") || i === "base" || i === "whatsapp"));
  const com = montarCronograma({ mkt_usa: true, meta_usa: true, importar_base: true }, { iniciadaEm: "2026-11-30T12:00:00Z", hoje: "2026-11-30" });
  for (const i of ["base", "whatsapp", "marketing_marca", "marketing_anuncios", "marketing_calendario"]) assert.ok(ids(com).includes(i), i);
  assert.equal(com.inicio, "2026-11-30");
  assert.equal(com.passos.find((p) => p.id === "marketing_marca")!.data, "2026-12-07");
  assert.equal(new Set(PASSOS.map((p) => p.id)).size, PASSOS.length);
});

test("ajustes da equipe valem sobre o plano; pronto pelo formulário não atrasa", () => {
  let dados: Record<string, any> = { chk_funil: true };
  dados._cronograma = ajustarPasso(dados, "financeiro", { data: "2026-11-02", responsavel: "u9" });
  dados._cronograma = ajustarPasso(dados, "treinamento", { concluido: true });
  const c = montarCronograma(dados, { iniciadaEm: "2026-11-02T12:00:00Z", responsaveis: { Financeiro: "u1", Comercial: "u2" }, hoje: "2026-11-28" });
  const p = (id: string) => c.passos.find((x) => x.id === id)!;
  assert.deepEqual([p("financeiro").data, p("financeiro").responsavel, p("financeiro").atrasado], ["2026-11-02", "u9", true]);
  assert.deepEqual([p("funil").automatico, p("funil").atrasado, p("funil").responsavel], [true, false, "u2"]);
  assert.equal(p("treinamento").concluido, true);
  assert.equal(c.passos[0].data <= c.passos[1].data, true);
});

test("tarefas: só passos em aberto que ainda não têm tarefa", () => {
  const dados = { chk_funil: true, _cronograma: { passos: { ambiente: { tarefaId: "t1" } } } };
  const c = montarCronograma(dados, { iniciadaEm: "2026-11-30T12:00:00Z", hoje: "2026-11-30" });
  const t = tarefasPendentes(c.passos, "Loja Sol", "impl1");
  assert.ok(!t.some((x) => x.passoId === "ambiente" || x.passoId === "funil"));
  assert.equal(t[0].title.startsWith("Implantação Loja Sol: "), true);
  assert.match(t[0].description, /\/app\/crm\/implementacoes\/impl1/);
  assert.equal(t[0].assigned_to, null);
});

test("etapas digitadas viram funil com Ganho, Perdido e Desqualificado no fim", () => {
  assert.deepEqual(etapasDoTexto("Novo lead → Qualificado → Proposta → Fechado"), ["Novo lead", "Qualificado", "Proposta", "Ganho", "Perdido", "Desqualificado"]);
  assert.deepEqual(etapasDoTexto("1. contato\n2. orçamento\n3. perdido"), ["Contato", "Orçamento", "Ganho", "perdido".replace("p", "P"), "Desqualificado"]);
  assert.deepEqual(etapasDoTexto("Contato, Visita, Contrato"), ["Contato", "Visita", "Contrato", "Ganho", "Perdido", "Desqualificado"]);
  assert.deepEqual(etapasDoTexto("a gente atende no balcão e depois passa o orçamento por mensagem para o cliente"), []);
  assert.deepEqual(etapasDoTexto("depois eu mando"), []);
  assert.deepEqual(etapasDoTexto(undefined), []);
});

/** Banco em memória mínimo: select/eq/limit/maybeSingle, insert e update. */
function banco(tabelas: Record<string, any[]>) {
  const from = (nome: string) => {
    const t = (tabelas[nome] ??= []);
    const filtros: [string, any][] = [];
    let patch: any = null;
    const linhas = () => t.filter((r) => filtros.every(([k, v]) => r[k] === v));
    const q: any = {
      select: () => q, eq: (k: string, v: any) => { filtros.push([k, v]); return q; },
      limit: async () => ({ data: linhas(), error: null }),
      maybeSingle: async () => ({ data: linhas()[0] ? structuredClone(linhas()[0]) : null, error: null }),
      insert: async (r: any) => { t.push(r); return { error: null }; },
      update: (p: any) => { patch = p; return q; },
      then: (ok: any) => { if (patch) linhas().forEach((r) => Object.assign(r, patch)); return Promise.resolve({ error: null }).then(ok); },
    };
    return q;
  };
  return { from, tabelas };
}

test("funil do cliente: cria uma vez só", async () => {
  const db = banco({});
  assert.equal(await criarFunilDoCliente(db, "novo", "Contato → Proposta"), "criado");
  assert.equal(await criarFunilDoCliente(db, "novo", "Contato → Proposta"), "ja_existe");
  assert.equal(await criarFunilDoCliente(db, "outro", ""), "sem_etapas");
  assert.equal(db.tabelas.crm_funis.length, 1);
});

test("tarefas da implementação: com responsável da área, grava o vínculo e não duplica", async () => {
  const db = banco({
    implementations: [{ id: "i1", tenant_id: "dono", cliente_id: "c1", started_at: "2026-11-30T12:00:00Z", linked_tenant_id: "novo", go_live_date: null, data: { mkt_usa: true, nome_fantasia: "Loja Sol" } }],
    clientes: [{ id: "c1", name: "Loja Sol" }],
    app_settings: [{ tenant_id: "dono", key: "implantacao_responsaveis", value: { Marketing: "u-mkt" } }],
  });
  const r = await criarTarefasDaImplementacao(db, "i1", "dono");
  assert.equal(r.falhas, 0);
  assert.equal(db.tabelas.tasks.length, r.criadas);
  assert.ok(db.tabelas.tasks.every((t) => t.tenant_id === "dono" && !("passoId" in t)));
  assert.ok(db.tabelas.tasks.filter((t) => t.departamento === "Marketing").every((t) => t.assigned_to === "u-mkt"));
  const impl = db.tabelas.implementations[0];
  assert.equal(Object.keys(impl.data._cronograma.passos).length, r.criadas);
  assert.equal(impl.data.nome_fantasia, "Loja Sol");
  assert.ok(impl.go_live_date);
  assert.deepEqual(await criarTarefasDaImplementacao(db, "i1", "dono"), { criadas: 0, falhas: 0 });
  assert.deepEqual(await criarTarefasDaImplementacao(db, "i1", "outra-empresa"), { criadas: 0, falhas: 0 });
});

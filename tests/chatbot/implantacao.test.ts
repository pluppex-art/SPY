import { test } from "node:test";
import assert from "node:assert/strict";
import { CHATBOT_TEMPLATES } from "../../src/lib/chatbot/templates.js";
import { runChatbot } from "../../src/lib/chatbot/engine.js";
import { validateFlow } from "../../src/lib/chatbot/validate.js";
import { validateField } from "../../src/lib/chatbot/validateValue.js";
import { allFields } from "../../src/lib/implementationForm.js";
import { tenantReadiness } from "../../src/lib/implementationTenant.js";
import type { SessionState } from "../../src/lib/chatbot/types.js";

const flow = CHATBOT_TEMPLATES.find((t) => t.id === "implantacao")!.flow;
const campos = new Map(allFields().map((f) => [f.id, f]));

test("fluxo sem erro nem aviso; destinos e opções iguais aos do formulário", () => {
  assert.deepEqual(validateFlow(flow), []);
  for (const n of Object.values(flow.nodes)) {
    if (n.type === "save_data") for (const m of n.map) assert.ok(campos.has(m.field), m.field);
    if (n.type === "menu" && n.variable) {
      for (const o of n.options) assert.equal(validateField(campos.get(n.variable)!, o.label).ok, true, `${n.variable}: ${o.label}`);
    }
  }
});

/** Conversa inteira: responde cada pergunta (ou menu, pelo texto da opção) até o bot parar de perguntar. */
function conversar(respostas: Record<string, string | string[]>, seed?: Record<string, string>) {
  let sessao: SessionState | null = null, texto = "oi";
  const falas: string[] = [], acoes: any[] = [], usadas: Record<string, number> = {}, perguntados: string[] = [];
  for (let i = 0; i < 40; i++) {
    const r = runChatbot({ flow, session: sessao, text: texto, phone: "5563999998888", now: 1_000_000 + i * 1000, seed: { bot_nome: "Ana", ...seed } });
    sessao = r.session; acoes.push(...r.actions);
    for (const a of r.actions) if (a.kind === "send_text") falas.push(a.text);
    if (sessao.status !== "active") return { sessao, falas, acoes, perguntados };
    const no = sessao.current_node!;
    perguntados.push(no);
    const dada = respostas[no];
    assert.ok(dada !== undefined, `sem resposta para ${no}`);
    texto = Array.isArray(dada) ? dada[usadas[no] ?? 0] : dada;
    usadas[no] = (usadas[no] ?? 0) + 1;
  }
  throw new Error("a conversa não terminou");
}

const base = {
  cnpj: "11.222.333/0001-81", nome_fantasia: "Loja Sol", resp_nome: "Ana Souza", resp_email: "ana@sol.com",
  operacao_descricao: "Vende roupa e os clientes chegam pelo Instagram", qtd_usuarios: "5", mkt_usa: "Sim", conferir: "Pode criar",
};

test("cadastro curto: no máximo 8 respostas, sem partes nem calendário", () => {
  const { sessao, perguntados, falas } = conversar(base);
  assert.equal(sessao.status, "finished");
  assert.ok(perguntados.length <= 8, `${perguntados.length} respostas: ${perguntados.join(", ")}`);
  const tudo = falas.join("\n");
  assert.match(tudo, /Aqui é Ana/);
  assert.match(tudo, /3 minutos/);
  assert.doesNotMatch(tudo, /Parte \d|Dias? \d/);
  assert.match(tudo, /Prazer, Ana Souza/);
  assert.match(tudo, /CNPJ 11\.222\.333\/0001-81/);
  assert.match(tudo, /15 dias antes/);
});

test("com o CNPJ resolvido pelo SPY, os dados da conversa bastam para criar o ambiente", () => {
  const { acoes } = conversar(base);
  const salvar = acoes.find((a) => a.kind === "save_data");
  assert.equal(salvar.provision, true);
  const dados: Record<string, any> = {};
  for (const m of salvar.map) {
    const bruto = salvar.vars[m.variable];
    if (!bruto) continue;
    const r = validateField(campos.get(m.field)!, bruto);
    assert.ok(r.ok, `${m.field}: ${bruto}`);
    if (r.ok) dados[m.field] = r.value;
  }
  // razão social e endereço são o que o servidor busca pelo CNPJ ao gravar
  assert.deepEqual(tenantReadiness(dados), { ready: false, missing: ["Razão social", "Endereço"] });
  assert.deepEqual(tenantReadiness({ ...dados, razao_social: "Sol Ltda", endereco: "Rua 1" }), { ready: true, missing: [] });
  assert.equal(dados.mkt_usa, true);
});

test("o que é opcional aceita 'não sei' e segue", () => {
  const { sessao, acoes } = conversar({ ...base, operacao_descricao: "depois", qtd_usuarios: "não sei", mkt_usa: "Não" });
  assert.equal(sessao.status, "finished");
  const v = acoes.find((a) => a.kind === "save_data").vars;
  assert.deepEqual([v.operacao_descricao, v.qtd_usuarios, v.mkt_usa], [undefined, undefined, "Não"]);
});

test("corrigir um dado volta à conferência com o valor novo; chamar uma pessoa grava sem criar o ambiente", () => {
  const c = conversar({ ...base, conferir: ["Corrigir e-mail", "Pode criar"], corrigir_email: "nova@sol.com" });
  assert.equal(c.acoes.find((a) => a.kind === "save_data").vars.resp_email, "nova@sol.com");
  assert.match(c.falas.join("\n"), /📧 nova@sol\.com/);
  const h = conversar({ ...base, conferir: "Falar com uma pessoa" });
  assert.deepEqual([h.sessao.status, h.acoes.find((a) => a.kind === "save_data").provision, h.acoes.some((a) => a.kind === "handoff")], ["handoff", undefined, true]);
});

test("o que o SPY já sabe não é perguntado de novo", () => {
  const { perguntados } = conversar(base, { nome_fantasia: "Loja Sol", cnpj: "11.222.333/0001-81" });
  assert.ok(!perguntados.includes("cnpj") && !perguntados.includes("nome_fantasia"));
});

import { test } from "node:test";
import assert from "node:assert/strict";
import { CHATBOT_TEMPLATES } from "../../src/lib/chatbot/templates.js";
import { matchConversa, runChatbot } from "../../src/lib/chatbot/engine.js";
import { validateFlow } from "../../src/lib/chatbot/validate.js";
import { validateField } from "../../src/lib/chatbot/validateValue.js";
import { allFields } from "../../src/lib/implementationForm.js";
import { tenantReadiness } from "../../src/lib/implementationTenant.js";
import { faixaDeColaboradores } from "../../server/chatbotSave.js";
import type { MenuNode, SessionState } from "../../src/lib/chatbot/types.js";

const flow = CHATBOT_TEMPLATES.find((t) => t.id === "implantacao")!.flow;
const campos = new Map(allFields().map((f) => [f.id, f]));
const menus = Object.values(flow.nodes).filter((n): n is MenuNode => n.type === "menu");

test("fluxo sem erro nem aviso; destinos e opções iguais aos do formulário", () => {
  assert.deepEqual(validateFlow(flow), []);
  for (const n of Object.values(flow.nodes)) {
    if (n.type === "save_data") for (const m of n.map) assert.ok(campos.has(m.field), m.field);
    if (n.type === "menu" && n.variable) {
      for (const o of n.options) assert.equal(validateField(campos.get(n.variable)!, o.label).ok, true, `${n.variable}: ${o.label}`);
    }
  }
});

test("pergunta todos os dados que o formulário pede ao cliente", () => {
  const gravados = new Set(Object.values(flow.nodes).flatMap((n) => (n.type === "save_data" ? n.map.map((m) => m.field) : [])));
  // CEP vai junto do endereço; as etapas do funil saem do estilo de venda; o WhatsApp é o próprio número da conversa.
  const faltam = allFields("client").map((f) => f.id).filter((id) => !gravados.has(id) && !["cep", "etapas_funil"].includes(id));
  assert.deepEqual(faltam, []);
  const gravacao = Object.values(flow.nodes).find((n) => n.type === "save_data") as any;
  assert.deepEqual(gravacao.map.find((m: any) => m.field === "faixa_colaboradores"), { field: "faixa_colaboradores", variable: "qtd_colaboradores" });
  const perguntadas = new Set(Object.values(flow.nodes).flatMap((n) => ((n.type === "question" || n.type === "menu") && n.variable ? [n.variable] : [])));
  // a faixa é calculada do número de pessoas
  assert.deepEqual([...gravados].filter((id) => !perguntadas.has(id) && !["resp_whatsapp", "faixa_colaboradores"].includes(id)), []);
});

test("toda escolha é em conversa: nenhuma lista numerada", () => {
  assert.ok(menus.length >= 12);
  assert.ok(menus.every((m) => m.conversa));
});

/** Conversa inteira com respostas escritas, por bloco, até o bot parar de perguntar. */
function conversar(respostas: Record<string, string | string[]>, seed?: Record<string, string>) {
  let sessao: SessionState | null = null, texto = "oi";
  const falas: string[] = [], acoes: any[] = [], usadas: Record<string, number> = {}, perguntados: string[] = [];
  for (let i = 0; i < 120; i++) {
    const r = runChatbot({ flow, session: sessao, text: texto, phone: "5563999998888", now: 1_000_000 + i * 1000, seed: { bot_nome: "Gustavo", ...seed } });
    sessao = r.session; acoes.push(...r.actions);
    for (const a of r.actions) if (a.kind === "send_text") falas.push(a.text);
    if (sessao.status !== "active") return { sessao, falas, acoes, perguntados };
    const no = sessao.current_node!;
    perguntados.push(no);
    const dada = respostas[no] ?? "não sei";
    const n = (usadas[no] = (usadas[no] ?? 0) + 1);
    assert.ok(n < 4, `preso em ${no} com "${texto}"`);
    texto = Array.isArray(dada) ? dada[n - 1] ?? "não sei" : dada;
  }
  throw new Error("a conversa não terminou");
}

const base = {
  boas_vindas: "tudo bem sim, pode ser", nome_fantasia: "Loja Sol", razao_social: "Sol Comércio Ltda", cnpj: "11.222.333/0001-81",
  endereco: "Rua 1, 10, Centro, Palmas, 77000-000", segmento: "Varejo", site: "@lojasol", operacao_descricao: "Atende no WhatsApp e cobra por Pix",
  qtd_colaboradores: "umas 12", resp_nome: "Ana Souza", resp_cargo: "Sócia", resp_email: "ana@sol.com", conferir: "tá tudo certo",
  estrutura: "é uma empresa só", decisor_nome: "eu mesma", tem_tecnico: "não temos", tem_dominio: "ainda não", qtd_usuarios: "5", usuarios_lista: "depois",
  estilo_venda: "é venda rápida, o cliente pede o orçamento", origens_leads: "Instagram", meta_mensal: "50 mil", importar_base: "não",
  whats_usa: "usamos sim", whats_tipo: "o do celular mesmo", whats_numero: "63 99999-8888", meta_usa: "não anunciamos", google_usa: "não",
  pag_gateway: "uso o asaas", pag_conta_criada: "já tenho", email_usa: "não", agenda_usa: "sim", maxdata_usa: "não",
  fin_cobranca_auto: "queremos", fin_formas: "pix e cartão", fin_importar: "não precisa", ia_usar: "sim", ia_tom: "bem descontraído",
  ia_horario: "8h às 18h",
};

function dadosGravados(salvar: any) {
  const dados: Record<string, any> = {};
  for (const m of salvar.map) {
    const bruto = salvar.vars[m.variable];
    if (!bruto) continue;
    const r = validateField(campos.get(m.field)!, m.field === "faixa_colaboradores" ? faixaDeColaboradores(bruto) : bruto);
    assert.ok(r.ok, `${m.field}: ${bruto}`);
    if (r.ok) dados[m.field] = r.value;
  }
  return dados;
}
const gravacoes = (acoes: any[]) => acoes.filter((a) => a.kind === "save_data");

test("conversa completa com respostas escritas: grava por blocos e cria o ambiente só no fim", () => {
  const { sessao, falas, acoes } = conversar(base);
  assert.equal(sessao.status, "finished");
  assert.deepEqual(gravacoes(acoes).map((g) => !!g.provision), [false, false, false, true]);
  const dados = dadosGravados(gravacoes(acoes).at(-1));
  assert.deepEqual(tenantReadiness(dados), { ready: true, missing: [] });
  assert.deepEqual(
    [dados.estrutura, dados.estilo_venda, dados.whats_usa, dados.whats_tipo, dados.meta_usa, dados.pag_gateway, dados.fin_formas, dados.ia_tom, dados.faixa_colaboradores],
    ["Uma empresa só", "Vendas rápidas", true, "WhatsApp Business (app)", false, "Asaas", "Várias", "Descontraído", "6–20"]);
  assert.equal(dados.usuarios_lista, undefined);
  const tudo = falas.join("\n");
  assert.match(tudo, /Oi, tudo bem\? 😊 Aqui é Gustavo, da implementação/);
  assert.match(tudo, /Novo Lead → Orçamento → Repescagem/);
  assert.match(tudo, /15 dias antes/);
  assert.doesNotMatch(tudo, /^\s*1\. /m);
});

test("abertura: quem veio do checkout é avisado e não repete o que já informou", () => {
  const { falas, perguntados } = conversar(base, {
    motivo_contato: "Vi que você começou o nosso checkout, então já estou com alguns dados aqui.",
    nome_fantasia: "Loja Sol", cnpj: "11.222.333/0001-81", resp_nome: "Ana Souza", resp_email: "ana@sol.com", proximo_acesso: "O seu acesso já foi enviado.",
  });
  assert.match(falas[0], /Vi que você começou o nosso checkout/);
  for (const sabido of ["nome_fantasia", "cnpj", "resp_nome", "resp_email"]) assert.ok(!perguntados.includes(sabido), sabido);
  assert.match(falas.join("\n"), /O seu acesso já foi enviado\./);
});

test("'agora não' encerra com educação e nada é gravado", () => {
  const { sessao, acoes, falas } = conversar({ boas_vindas: "agora não posso, te chamo depois" });
  assert.equal(sessao.status, "finished");
  assert.equal(gravacoes(acoes).length, 0);
  assert.match(falas.at(-1)!, /Sem problema/);
});

test("conferência: corrigir falando o que está errado; pedir a equipe grava sem criar o ambiente", () => {
  const c = conversar({ ...base, conferir: ["o e-mail está errado", "agora sim, certinho"], corrigir_email: "nova@sol.com" });
  assert.equal(gravacoes(c.acoes).at(-1).vars.resp_email, "nova@sol.com");
  const n = conversar({ ...base, conferir: ["o nome da empresa está errado", "certo"], corrigir_fantasia: "Sol Modas" });
  assert.deepEqual([gravacoes(n.acoes).at(-1).vars.nome_fantasia, gravacoes(n.acoes).at(-1).vars.resp_nome], ["Sol Modas", "Ana Souza"]);
  const h = conversar({ ...base, conferir: "quero falar com alguém da equipe" });
  assert.deepEqual([h.sessao.status, gravacoes(h.acoes)[0].provision, h.acoes.some((a) => a.kind === "handoff")], ["handoff", undefined, true]);
  const nao = flow.nodes.conferir as MenuNode;
  assert.equal(matchConversa(nao, "não está certo"), -1); // não diz o quê: pergunta de novo, nunca confirma
});

test("cada estrutura leva à sua explicação e grava os detalhes", () => {
  const casos = [["somos uma matriz e duas filiais", "unidades", /cada filial fica separada/], ["sou uma agência, atendo vários clientes", "carteira", /cada cliente atendido/], ["são empresas separadas", "outras_empresas", /próprio ambiente/]] as const;
  for (const [resposta, no, explica] of casos) {
    const { falas, acoes } = conversar({ ...base, estrutura: resposta, [no]: "Norte e Sul" });
    assert.match(falas.join("\n"), explica, resposta);
    assert.equal(gravacoes(acoes).at(-1).vars.estrutura_detalhes, "Norte e Sul");
  }
});

test("estilo de venda: entende a resposta escrita e pergunta de novo quando não dá para saber", () => {
  const menu = flow.nodes.estilo_venda as MenuNode;
  const de = (t: string) => menu.options[matchConversa(menu, t)]?.label;
  assert.equal(de("consultiva"), "Vendas consultivas");
  assert.equal(de("precisa de reunião e proposta"), "Vendas consultivas");
  assert.equal(de("é coisa rápida, direto no balcão"), "Vendas rápidas");
  assert.equal(de("depende"), undefined);
  const { falas } = conversar({ ...base, estilo_venda: ["depende muito", "consultiva"] });
  assert.match(falas.join("\n"), /ele precisa de reunião e proposta/);
  assert.match(falas.join("\n"), /Novo Lead → Qualificação → Diagnóstico/);
});

test("sim ou não escrito de várias formas; palavras parecidas não confundem", () => {
  const simNao = flow.nodes.meta_usa as MenuNode;
  const de = (m: MenuNode, t: string) => m.options[matchConversa(m, t)]?.label;
  for (const t of ["sim", "Sim!", "anunciamos bastante", "uso sim", "claro", "às vezes"]) assert.equal(de(simNao, t), "Sim", t);
  for (const t of ["não", "ainda não", "nunca anunciei", "não usamos", "nem pensar"]) assert.equal(de(simNao, t), "Não", t);
  assert.equal(de(simNao, "hum"), undefined);
  assert.equal(de(flow.nodes.ia_tom as MenuNode, "informal"), "Descontraído");
  assert.equal(de(flow.nodes.fin_formas as MenuNode, "tudo no pix"), "Pix");
  assert.equal(de(flow.nodes.whats_tipo as MenuNode, "não, é o do celular"), "WhatsApp Business (app)");
});

test("quem não tem técnico nem domínio não é perguntado do contato deles", () => {
  const sem = conversar(base).perguntados;
  for (const n of ["tec_nome", "tec_contato", "dominio", "dominio_dns_por"]) assert.ok(!sem.includes(n), n);
  const com = conversar({ ...base, tem_tecnico: "tenho sim", tem_dominio: "temos" }).perguntados;
  for (const n of ["tec_nome", "tec_contato", "dominio", "dominio_dns_por"]) assert.ok(com.includes(n), n);
});

test("duas perguntas diferentes: pessoas na empresa e usuários; o que foi contratado não se pergunta", () => {
  const sem = conversar(base);
  assert.ok(sem.perguntados.includes("qtd_colaboradores") && sem.perguntados.includes("qtd_usuarios"));
  assert.match(sem.falas.join("\n"), /quantas pessoas trabalham na empresa/);
  assert.doesNotMatch(sem.falas.join("\n"), /contratou/);
  const d = dadosGravados(gravacoes(sem.acoes).at(-1));
  assert.deepEqual([d.qtd_colaboradores, d.faixa_colaboradores, d.qtd_usuarios], ["12", "6–20", "5"]);
  const com = conversar(base, { qtd_usuarios: "3", aviso_usuarios: "Pelo que você contratou, são 3 usuários no sistema. ✅\n\n" });
  assert.ok(com.perguntados.includes("qtd_colaboradores") && !com.perguntados.includes("qtd_usuarios"));
  assert.match(com.falas.join("\n"), /são 3 usuários no sistema\. ✅\n\nMe manda o nome/);
  assert.equal(dadosGravados(gravacoes(com.acoes).at(-1)).qtd_usuarios, "3");
});

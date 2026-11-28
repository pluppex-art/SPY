import type { ChatbotFlow, FlowNode, FlowNodeType, ValidationKind } from "./types";

export interface ChatbotTemplate {
  id: string;
  name: string;
  description: string;
  flow: ChatbotFlow;
}

/** Id curto e único dentro do fluxo (ex.: "menu_3"). */
export function newNodeId(flow: ChatbotFlow, type: FlowNodeType): string {
  let n = Object.keys(flow.nodes).length + 1;
  while (flow.nodes[`${type}_${n}`]) n += 1;
  return `${type}_${n}`;
}

export const NODE_LABEL: Record<FlowNodeType, string> = {
  message: "Mensagem",
  menu: "Menu de opções",
  question: "Pergunta",
  media: "Imagem / arquivo",
  create_lead: "Criar lead em Vendas",
  save_data: "Salvar dados",
  handoff: "Passar para humano",
  end: "Encerrar",
};

export function createNode(flow: ChatbotFlow, type: FlowNodeType, position: { x: number; y: number }): FlowNode {
  const id = newNodeId(flow, type);
  switch (type) {
    case "message":
      return { id, type, text: "Olá! Como posso ajudar?", next: null, position };
    case "menu":
      return {
        id,
        type,
        text: "Escolha uma opção:",
        options: [
          { id: `${id}_o1`, label: "Opção 1", next: null },
          { id: `${id}_o2`, label: "Opção 2", next: null },
        ],
        position,
      };
    case "question":
      return { id, type, text: "Qual é o seu nome?", variable: "nome", validation: "text", next: null, position };
    case "media":
      return { id, type, kind: "document", url: "", caption: "", next: null, position };
    case "create_lead":
      return { id, type, next: null, position };
    case "save_data":
      return { id, type, target: "implementation", map: [], next: null, position };
    case "handoff":
      return { id, type, text: "Vou chamar um atendente para continuar com você. Aguarde um instante.", position };
    case "end":
      return { id, type, text: "Obrigado pelo contato! Se precisar, é só chamar.", position };
  }
}

const basico: ChatbotFlow = {
  start: "boas_vindas",
  nodes: {
    boas_vindas: { id: "boas_vindas", type: "message", text: "Olá! 👋 Bem-vindo(a). Eu sou o assistente virtual da empresa.", next: "menu" },
    menu: {
      id: "menu",
      type: "menu",
      text: "Como posso ajudar?",
      options: [
        { id: "menu_o1", label: "Quero um orçamento", next: "pergunta_nome" },
        { id: "menu_o2", label: "Saber mais sobre a empresa", next: "sobre" },
        { id: "menu_o3", label: "Falar com um atendente", next: "humano" },
      ],
    },
    sobre: { id: "sobre", type: "message", text: "Escreva aqui uma apresentação curta da sua empresa, horário de atendimento e endereço.", next: "menu" },
    pergunta_nome: { id: "pergunta_nome", type: "question", text: "Ótimo! Qual é o seu nome?", variable: "nome", validation: "text", next: "pergunta_email" },
    pergunta_email: {
      id: "pergunta_email",
      type: "question",
      text: "Obrigado, {{nome}}! Qual é o seu melhor e-mail?",
      variable: "email",
      validation: "email",
      error_text: "Esse e-mail não parece válido. Pode digitar de novo?",
      next: "pergunta_interesse",
    },
    pergunta_interesse: { id: "pergunta_interesse", type: "question", text: "O que você gostaria de orçar?", variable: "interesse", validation: "text", next: "lead" },
    lead: { id: "lead", type: "create_lead", next: "fim" },
    fim: { id: "fim", type: "end", text: "Perfeito, {{nome}}! Recebemos seu pedido e um especialista vai falar com você em breve. 🙂" },
    humano: { id: "humano", type: "handoff", text: "Certo! Já estou chamando um atendente. Aguarde um instante." },
  },
};

const vazio: ChatbotFlow = {
  start: "boas_vindas",
  nodes: {
    boas_vindas: { id: "boas_vindas", type: "message", text: "Olá! Como posso ajudar?", next: null },
  },
};


/**
 * Cadastro do cliente novo em uma conversa de uns 3 minutos: uma pergunta por mensagem, em tom de papo, e no fim o
 * ambiente é criado. Só o que é preciso para entrar no sistema: razão social, endereço e segmento saem do CNPJ
 * (o SPY consulta a Receita ao gravar) e o WhatsApp do responsável é o próprio número da conversa ({{telefone}}).
 * O resto da implantação a equipe completa depois, no formulário. Cada variável tem o MESMO nome do campo do
 * formulário; o que o SPY já sabe do cliente não é perguntado. Nunca pede senha.
 */
function implantacao(): ChatbotFlow {
  const nodes: ChatbotFlow["nodes"] = {};
  const add = (n: FlowNode) => { nodes[n.id] = n; };
  const fala = (id: string, text: string, next: string) => add({ id, type: "message", text, next });
  const pergunta = (variable: string, text: string, next: string, extra: { validation?: ValidationKind; opcional?: boolean; erro?: string } = {}) =>
    add({ id: variable, type: "question", text, variable, validation: extra.validation ?? "text", skip_if_known: true, allow_unknown: !!extra.opcional, error_text: extra.erro, next });

  fala("boas_vindas", "Oi! 👋 Aqui é {{bot_nome}}, do S.P.Y. Vou criar o seu acesso por aqui mesmo, numa conversa rápida de uns 3 minutos. 🔒 Não pedimos senha.", "cnpj");
  pergunta("cnpj", "Pra começar: qual é o CNPJ da empresa?", "nome_fantasia");
  pergunta("nome_fantasia", "Anotado! E como vocês chamam a empresa no dia a dia?", "resp_nome");
  pergunta("resp_nome", "Boa! E você, como se chama?", "resp_email");
  pergunta("resp_email", "Prazer, {{resp_nome}}! 😊 Em qual e-mail eu envio o seu acesso?", "operacao_descricao", { validation: "email", erro: "Acho que faltou alguma coisa nesse e-mail. Pode mandar de novo?" });
  pergunta("operacao_descricao", "Show. Me conta rapidinho: o que a {{nome_fantasia}} vende e por onde os clientes costumam chegar?", "qtd_usuarios", { opcional: true });
  pergunta("qtd_usuarios", "E quantas pessoas vão usar o sistema aí? (pode mandar só o número)", "mkt_usa", { validation: "number", opcional: true, erro: "Me manda só o número, por exemplo: 5" });
  add({ id: "mkt_usa", type: "menu", variable: "mkt_usa", skip_if_known: true, text: "Quer que a nossa equipe cuide do marketing de vocês também?",
    options: [{ id: "mkt_usa_1", label: "Sim", next: "conferir" }, { id: "mkt_usa_2", label: "Não", next: "conferir" }] });

  // Uma conferência só; cada correção pergunta de novo apenas aquele dado e volta para cá.
  const correcoes: [string, string, string, string, ValidationKind][] = [
    ["Corrigir CNPJ", "corrigir_cnpj", "cnpj", "Sem problema. Qual é o CNPJ correto?", "text"],
    ["Corrigir meu nome", "corrigir_nome", "resp_nome", "Desculpa! Qual é o seu nome?", "text"],
    ["Corrigir e-mail", "corrigir_email", "resp_email", "Certo. Qual é o e-mail correto?", "email"],
  ];
  add({
    id: "conferir", type: "menu",
    text: "Só pra confirmar, {{resp_nome}}:\n\n🏢 {{nome_fantasia}}\n🧾 CNPJ {{cnpj}}\n📧 {{resp_email}}\n\nPosso criar o seu acesso?",
    options: [
      { id: "conferir_ok", label: "Pode criar", next: "salvar" },
      ...correcoes.map(([label, id]) => ({ id: `conferir_${id}`, label, next: id })),
      { id: "conferir_equipe", label: "Falar com uma pessoa", next: "salvar_antes_de_chamar" },
    ],
  });
  for (const [, id, variable, text, validation] of correcoes) add({ id, type: "question", text, variable, validation, next: "conferir" });

  const map = ["cnpj", "nome_fantasia", "resp_nome", "resp_email", "operacao_descricao", "qtd_usuarios", "mkt_usa"].map((v) => ({ field: v, variable: v }));
  map.push({ field: "resp_whatsapp", variable: "telefone" });

  add({ id: "salvar", type: "save_data", target: "implementation", map, provision: true, next: "fim" });
  add({ id: "fim", type: "end", text: "Prontinho, {{resp_nome}}! 🎉 Estou criando o acesso da {{nome_fantasia}}: em instantes chega no seu e-mail o link para criar a senha. Se não chegar, a nossa equipe fala com você por aqui.\n\nSobre a mensalidade: avisamos 15 dias antes do vencimento; sem o pagamento na data o acesso fica pausado até a confirmação, e com 45 dias de atraso a conta pode ser excluída, com cópia de segurança antes." });
  // Quem pede uma pessoa não perde o que já respondeu (grava sem criar o ambiente).
  add({ id: "salvar_antes_de_chamar", type: "save_data", target: "implementation", map, next: "equipe" });
  add({ id: "equipe", type: "handoff", text: "Claro! Guardei o que você me contou e já vou chamar alguém da equipe. 🙂" });
  return { start: "boas_vindas", nodes };
}

export const CHATBOT_TEMPLATES: ChatbotTemplate[] = [
  { id: "basico", name: "Atendimento + captação de lead", description: "Boas-vindas, menu, coleta de nome/e-mail/interesse, cria o lead em Vendas e opção de falar com atendente.", flow: basico },
  { id: "implantacao", name: "Implantação de cliente (SPY)", description: "Conversa de uns 3 minutos: CNPJ, nome, e-mail e poucas perguntas; no fim cria o acesso do cliente. Razão social e endereço vêm do CNPJ.", flow: implantacao() },
  { id: "vazio", name: "Em branco", description: "Só uma mensagem de boas-vindas. Monte o resto do zero.", flow: vazio },
];

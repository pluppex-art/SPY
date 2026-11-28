import type { ChatbotFlow, FlowNode, FlowNodeType, ValidationKind } from "./types";
import { MODELOS_DE_FUNIL, etapasDoModelo } from "../modelosDeFunil";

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
 * Implantação em tom de conversa: todos os dados que o formulário de Implementações pede ao cliente, uma pergunta
 * por mensagem, sem listas numeradas (a resposta é escrita livremente). Cada variável tem o MESMO nome do campo do
 * formulário. O que o SPY já sabe (cadastro ou checkout) não é perguntado; a abertura ({{motivo_contato}}) muda
 * para quem veio do checkout. O bot se apresenta pelo próprio nome ({{bot_nome}} = responsável pela implementação),
 * aceita "não sei" no que é opcional, grava por blocos e só cria o ambiente no fim. Nunca pede senha.
 */
function implantacao(): ChatbotFlow {
  const nodes: ChatbotFlow["nodes"] = {};
  const add = (n: FlowNode) => { nodes[n.id] = n; };
  const fala = (id: string, text: string, next: string) => add({ id, type: "message", text, next });
  // Opcional aceita "não sei"; as exigidas para criar o ambiente (tenantReadiness) insistem.
  // Resposta a um "não sei": varia para não soar repetido.
  const tranquilo = ["Tranquilo! 🙂", "Sem problema, a gente vê isso depois.", "Beleza, fica pra depois.", "Tudo certo, seguimos!"];
  let quantas = 0;
  const pergunta = (variable: string, text: string, next: string, extra: { validation?: ValidationKind; obrigatoria?: boolean; erro?: string; id?: string } = {}) =>
    add({ id: extra.id ?? variable, type: "question", text, variable, validation: extra.validation ?? "text", skip_if_known: true, allow_unknown: !extra.obrigatoria,
      unknown_text: extra.obrigatoria ? undefined : tranquilo[quantas++ % tranquilo.length], error_text: extra.erro, next });
  /** Sim/não que só decide o caminho (não é campo do formulário). */
  const temOuNao = (id: string, text: string, sim: string, nao: string) =>
    add({ id, type: "menu", conversa: true, text, invalid_text: "É um sim ou um não? 🙂", options: [{ id: `${id}_1`, label: "Sim", next: sim }, { id: `${id}_2`, label: "Não", next: nao }] });
  // Escolha respondida por escrito. O texto de cada opção é o valor gravado: precisa ser igual ao do formulário.
  const escolha = (variable: string, text: string, opcoes: [string, string, string[]?, string[]?][], extra: { invalido: string; prioridade?: boolean; varias?: string }) =>
    add({ id: variable, type: "menu", text, variable, skip_if_known: true, conversa: true, invalid_text: extra.invalido, prioridade: extra.prioridade,
      varias: extra.varias ? `${variable}_${opcoes.findIndex(([l]) => l === extra.varias) + 1}` : undefined,
      options: opcoes.map(([label, next, palavras, exceto], i) => ({ id: `${variable}_${i + 1}`, label, next, palavras, exceto })) });
  const simNao = (variable: string, text: string, sim: string, nao: string = sim) =>
    escolha(variable, text, [["Sim", sim], ["Não", nao]], { invalido: "Só pra eu anotar certinho: é um sim ou um não? 🙂" });
  /** Grava o que já foi respondido (só preenche campo vazio); no fim, `provision` cria o ambiente. */
  const campos = [
    "nome_fantasia", "razao_social", "cnpj", "endereco", "segmento", "site", "operacao_descricao", "qtd_colaboradores",
    "resp_nome", "resp_cargo", "resp_email", "estrutura", "estrutura_detalhes", "decisor_nome", "tec_nome", "tec_contato",
    "qtd_usuarios", "usuarios_lista", "estilo_venda", "origens_leads", "meta_mensal", "importar_base", "importar_base_origem",
    "whats_usa", "whats_tipo", "whats_numero", "meta_usa", "meta_conta_id", "meta_pixel_id", "meta_acesso",
    "google_usa", "google_ads_id", "google_ga4_id", "google_acesso", "pag_gateway", "pag_conta_criada",
    "email_usa", "email_provedor", "email_remetente", "dominio", "dominio_dns_por", "agenda_usa", "maxdata_usa", "maxdata_id",
    "outras_integracoes", "fin_cobranca_auto", "fin_formas", "fin_importar", "fin_obs",
    "ia_usar", "ia_tom", "ia_horario", "ia_transferir", "ia_faq", "ia_produtos",
  ];
  const map = [...campos.map((v) => ({ field: v, variable: v })),
    { field: "faixa_colaboradores", variable: "qtd_colaboradores" }, // a faixa do formulário sai do mesmo número
    { field: "resp_whatsapp", variable: "telefone" }];
  const grava = (id: string, next: string, provision?: boolean) => add({ id, type: "save_data", target: "implementation", map, provision, next });

  // ── Abertura: se apresenta, diz por que está chamando e espera um "pode ser" ──
  add({
    id: "boas_vindas", type: "menu", conversa: true, prioridade: true,
    text: "Oi, tudo bem? 😊 Aqui é {{bot_nome}}, da implementação do S.P.Y.\n\n{{motivo_contato}}\n\nPodemos começar?",
    options: [
      { id: "abertura_depois", label: "Agora não", next: "depois", palavras: ["agora nao", "agora nao posso", "depois", "mais tarde", "ocupado", "ocupada", "amanha", "outra hora", "nao posso", "nao consigo"] },
      { id: "abertura_sim", label: "Pode ser", next: "comecar" },
    ],
    padrao: "abertura_sim",
  });
  add({ id: "depois", type: "end", text: "Sem problema! Quando ficar bom pra você, é só me mandar um oi que a gente começa. 👋" });
  fala("comecar", "Perfeito! Vamos no seu ritmo: o que você não souber, é só falar *não sei*. 🔒 E nunca pedimos senha por aqui.", "nome_fantasia");

  // ── Empresa ──
  pergunta("nome_fantasia", "Pra começar: como vocês chamam a empresa?", "razao_social", { obrigatoria: true });
  pergunta("razao_social", "Qual é a razão social, como está no CNPJ?", "cnpj", { obrigatoria: true });
  pergunta("cnpj", "Me passa o número do CNPJ?", "endereco", { obrigatoria: true });
  pergunta("endereco", "Onde vocês ficam? Pode mandar o endereço completo, com bairro, cidade e CEP.", "segmento", { obrigatoria: true });
  pergunta("segmento", "Qual é o ramo de vocês?", "site");
  pergunta("site", "Vocês têm site ou Instagram? Manda o link pra mim.", "operacao_descricao");
  pergunta("operacao_descricao", "Agora me conta como funciona o dia a dia aí, desde o primeiro contato do cliente até a cobrança.", "qtd_colaboradores");
  // Todo mundo da empresa; quantos vão USAR o sistema é outra pergunta (e vem do que foi contratado).
  pergunta("qtd_colaboradores", "E no total, quantas pessoas trabalham na empresa hoje? Pode contar todo mundo.", "resp_nome", { validation: "text" });

  // ── Quem está falando ──
  pergunta("resp_nome", "Show! E com quem eu estou falando? Me diz seu nome completo.", "resp_cargo", { obrigatoria: true });
  pergunta("resp_cargo", "Qual é a sua função na empresa?", "resp_email");
  pergunta("resp_email", "Qual e-mail você usa mais? É nele que o acesso ao sistema fica.", "conferir", { validation: "email", obrigatoria: true, erro: "Acho que faltou alguma coisa nesse e-mail. Pode mandar de novo?" });

  // Conferência do essencial antes de gravar: cada correção pergunta só aquele dado e volta para cá.
  const correcoes: [string, string, string, string, ValidationKind, string[]][] = [
    ["Corrigir razão social", "corrigir_razao", "razao_social", "Claro! Qual é a razão social certa?", "text", ["razao", "razao social"]],
    ["Corrigir CNPJ", "corrigir_cnpj", "cnpj", "Sem problema. Qual é o CNPJ certo?", "text", ["cnpj"]],
    ["Corrigir endereço", "corrigir_endereco", "endereco", "Certo, qual é o endereço correto?", "text", ["endereco", "rua", "bairro", "cep", "cidade"]],
    ["Corrigir nome da empresa", "corrigir_fantasia", "nome_fantasia", "Pode mandar: como vocês chamam a empresa?", "text", ["nome da empresa", "nome fantasia", "nome da loja"]],
    ["Corrigir meu nome", "corrigir_nome", "resp_nome", "Desculpa! Qual é o seu nome completo?", "text", ["nome"]],
    ["Corrigir e-mail", "corrigir_email", "resp_email", "Beleza, qual é o e-mail certo?", "email", ["email", "e mail"]],
  ];
  add({
    id: "conferir", type: "menu", conversa: true, prioridade: true,
    text: "Deixa eu confirmar o principal com você:\n\n🏢 {{nome_fantasia}} ({{razao_social}})\n🧾 CNPJ {{cnpj}}\n📍 {{endereco}}\n👤 {{resp_nome}}\n📧 {{resp_email}}\n\nTá tudo certo? Se tiver algo errado, é só me dizer o quê.",
    invalid_text: "Me diz assim: está *tudo certo*, ou qual dado eu preciso corrigir (razão social, CNPJ, endereço, nome ou e-mail)?",
    options: [
      ...correcoes.map(([label, id, , , , palavras]) => ({ id: `conferir_${id}`, label, next: id, palavras })),
      { id: "conferir_equipe", label: "Falar com a equipe", next: "salvar_antes_de_chamar", palavras: ["equipe", "pessoa", "atendente", "humano", "alguem"] },
      { id: "conferir_ok", label: "Está tudo certo", next: "salvar_empresa", palavras: ["sim", "certo", "certinho", "isso", "ok", "pode", "correto", "perfeito", "confirmado", "beleza", "ta bom", "tudo bem", "show", "exato"], exceto: ["nao", "errado", "errada", "incorreto"] },
    ],
  });
  for (const [, id, variable, text, validation] of correcoes) add({ id, type: "question", text, variable, validation, next: "conferir" });
  // Quem pede a equipe não perde o que já respondeu (grava sem criar o ambiente).
  grava("salvar_antes_de_chamar", "equipe");
  add({ id: "equipe", type: "handoff", text: "Claro! Guardei suas respostas e já vou chamar alguém da equipe para continuar com você. 🙂" });
  grava("salvar_empresa", "estrutura");

  // ── Estrutura: várias unidades, vários clientes ou várias empresas ──
  escolha("estrutura", "Boa, empresa anotada! ✅ Agora me fala: é uma empresa só, tem filiais, você atende vários clientes (como agência ou contabilidade) ou são empresas separadas?", [
    // A ordem importa: quando a resposta cabe em mais de uma, vale a primeira ("uma matriz e duas filiais" = filiais).
    ["Matriz com filiais", "info_filiais", ["filial", "filiais", "matriz", "unidades", "lojas"]],
    ["Atendo vários clientes", "info_clientes", ["clientes", "agencia", "contabilidade", "bpo", "carteira", "atendo varios", "atendo varias", "atendemos varios", "atendemos varias"]],
    ["Empresas separadas", "info_separadas", ["separadas", "empresas", "cnpjs", "diferentes"]],
    ["Uma empresa só", "decisor_nome", ["uma so", "so uma", "uma empresa", "unica", "apenas uma", "somente uma", "uma", "so essa", "so esta"]],
  ], { prioridade: true, invalido: "Me explica rapidinho: é *uma empresa só*, *matriz com filiais*, você *atende vários clientes* ou são *empresas separadas*?" });
  fala("info_filiais", "Legal! Dentro do seu ambiente cada filial fica separada: leads, tarefas, propostas, contratos, produtos, agenda, equipe e financeiro. Um seletor no menu mostra uma filial ou todas juntas. A base de clientes e o WhatsApp são compartilhados.", "unidades");
  pergunta("estrutura_detalhes", "Quais são as filiais? Manda o nome e a cidade de cada uma.", "decisor_nome", { id: "unidades" });
  fala("info_clientes", "Ótimo! Para agência, contabilidade ou BPO, cada cliente atendido fica separado dentro do seu ambiente, com seletor no menu, calendário de conteúdo e banco de arquivos próprios. O WhatsApp é compartilhado.", "carteira");
  pergunta("estrutura_detalhes", "Quais clientes você vai cuidar pelo sistema? Pode mandar os nomes.", "decisor_nome", { id: "carteira" });
  fala("info_separadas", "Entendi! Cada empresa separada ganha o *próprio ambiente*: dados, usuários e mensalidade não se misturam. Nesta conversa criamos o primeiro; os outros a equipe cria com você.", "outras_empresas");
  pergunta("estrutura_detalhes", "Quais são as outras empresas? Manda o nome e o CNPJ de cada uma.", "decisor_nome", { id: "outras_empresas" });
  pergunta("decisor_nome", "Quem é o sócio ou a pessoa que dá o ok final na entrega?", "tem_tecnico");
  temOuNao("tem_tecnico", "Tem alguém que cuida da parte técnica pra vocês, como domínio e contas de anúncio?", "tec_nome", "qtd_usuarios");
  pergunta("tec_nome", "Legal! Quem é essa pessoa?", "tec_contato");
  pergunta("tec_contato", "Qual o contato dessa pessoa?", "qtd_usuarios");

  // ── Vendas ──
  pergunta("qtd_usuarios", "Agora vamos falar de vendas. 🚀 Dessas pessoas, quantas vão usar o sistema?", "usuarios_lista", { validation: "text" });
  pergunta("usuarios_lista", "{{aviso_usuarios}}Me manda o nome, o e-mail e a função de quem vai usar o sistema, tudo numa mensagem só. Se preferir enviar depois, responde *depois*.", "estilo_venda");
  // Mesmos dois estilos do cadastro de empresa: cada resposta mostra o funil que vai nascer no ambiente.
  const palavrasDoEstilo: Record<string, string[]> = {
    vendas_consultivas: ["consultiva", "consultivas", "consultivo", "reuniao", "reunioes", "proposta", "diagnostico", "longa", "demorada", "demora", "contrato"],
    vendas_rapidas: ["rapida", "rapidas", "rapido", "orcamento", "balcao", "na hora", "pedido", "direta", "direto", "varejo", "loja"],
  };
  escolha("estilo_venda", "Como é a venda de vocês: é mais *consultiva* (com reunião, proposta e negociação) ou é uma *venda rápida* (o cliente pede, recebe o orçamento e fecha)?",
    MODELOS_DE_FUNIL.map((m): [string, string, string[]] => [m.titulo, `info_${m.id}`, palavrasDoEstilo[m.id] ?? []]),
    { invalido: "Pensa no seu cliente: ele precisa de reunião e proposta (*consultiva*) ou pede o preço e já decide (*rápida*)?" });
  for (const m of MODELOS_DE_FUNIL) {
    fala(`info_${m.id}`, `*${m.titulo}* 👍 ${m.descricao}\n\nO funil de vocês já nasce assim:\n${etapasDoModelo(m).join(" → ")}\n\nDepois a equipe ajusta as etapas com vocês, se precisar.`, "origens_leads");
  }
  pergunta("origens_leads", "E de onde os clientes mais chegam hoje? Instagram, indicação, anúncios…", "meta_mensal");
  pergunta("meta_mensal", "Vocês têm uma meta de vendas por mês? De quanto?", "importar_base");
  simNao("importar_base", "Vocês já têm uma lista de clientes ou contatos para trazer pro sistema?", "importar_base_origem", "salvar_vendas");
  pergunta("importar_base_origem", "Onde essa lista está hoje? Planilha, outro sistema…", "salvar_vendas");
  grava("salvar_vendas", "whats_usa");

  // ── Integrações ──
  simNao("whats_usa", "Quase lá! Agora as conexões. 🔌 Vocês vão usar o WhatsApp dentro do sistema?", "whats_tipo", "meta_usa");
  escolha("whats_tipo", "É o WhatsApp Business no celular ou a API oficial da Meta?", [
    ["Ainda não sei", "whats_numero", ["nao sei", "sei la", "nao faco ideia", "nao tenho certeza"]],
    ["API oficial (Meta)", "whats_numero", ["api", "oficial"]],
    ["WhatsApp Business (app)", "whats_numero", ["business", "app", "aplicativo", "celular", "normal", "comum"]],
  ], { prioridade: true, invalido: "Pode ser assim: é o do *celular* (Business), a *API oficial*, ou você *não sabe*?" });
  pergunta("whats_numero", "Qual número vai ser o principal? Manda com DDD.", "meta_usa", { validation: "phone", erro: "Manda o número com DDD, por exemplo: 63 99999-8888" });
  simNao("meta_usa", "Vocês fazem anúncios no Facebook ou no Instagram?", "meta_conta_id", "google_usa");
  pergunta("meta_conta_id", "Se tiver aí, qual é o ID da conta de anúncios?", "meta_pixel_id");
  pergunta("meta_pixel_id", "E o ID do Pixel, você sabe?", "meta_acesso");
  simNao("meta_acesso", "Já deram acesso para a nossa equipe no Gerenciador de Negócios?", "google_usa");
  simNao("google_usa", "E Google Ads ou Google Analytics, vocês usam?", "google_ads_id", "pag_gateway");
  pergunta("google_ads_id", "Qual é o ID da conta do Google Ads?", "google_ga4_id");
  pergunta("google_ga4_id", "E o ID da propriedade do Analytics (GA4)?", "google_acesso");
  simNao("google_acesso", "Já liberaram o acesso no Google para a nossa equipe?", "pag_gateway");
  escolha("pag_gateway", "Para receber pagamentos online, vocês usam Mercado Pago, Stripe, Asaas, outro, ou nenhum?", [
    ["Mercado Pago", "pag_conta_criada", ["mercado pago", "mercadopago"]],
    ["Stripe", "pag_conta_criada", ["stripe"]],
    ["Asaas", "pag_conta_criada", ["asaas", "asas"]],
    ["Outro", "pag_conta_criada", ["outro", "outra", "pagseguro", "pagbank", "cielo", "stone", "infinitepay", "sumup", "rede", "getnet", "pagarme"]],
    ["Nenhum", "email_usa", ["nenhum", "nenhuma", "nao", "ainda nao", "nada"]],
  ], { invalido: "Qual você usa: *Mercado Pago*, *Stripe*, *Asaas*, *outro* ou *nenhum*?" });
  simNao("pag_conta_criada", "Essa conta de pagamento já está criada?", "email_usa");
  simNao("email_usa", "Vocês querem enviar e-mails aos clientes pelo sistema?", "email_provedor", "tem_dominio");
  pergunta("email_provedor", "Qual serviço de e-mail vocês usam? Gmail, Outlook, Hostinger…", "email_remetente");
  pergunta("email_remetente", "De qual endereço os e-mails vão sair?", "tem_dominio");
  temOuNao("tem_dominio", "A empresa tem um domínio próprio, tipo suaempresa.com.br?", "dominio", "agenda_usa");
  pergunta("dominio", "Qual é o domínio?", "dominio_dns_por");
  pergunta("dominio_dns_por", "Quem cuida das configurações desse domínio?", "agenda_usa");
  simNao("agenda_usa", "Vocês usam o Google Agenda para marcar reuniões?", "maxdata_usa");
  simNao("maxdata_usa", "Vocês usam o sistema Max Data?", "maxdata_id", "outras_integracoes");
  pergunta("maxdata_id", "Sabe me dizer o ID da empresa no Max Data?", "outras_integracoes");
  pergunta("outras_integracoes", "Tem mais alguma ferramenta que precisa conversar com o sistema? Qual?", "salvar_integracoes");
  grava("salvar_integracoes", "fin_cobranca_auto");

  // ── Financeiro ──
  simNao("fin_cobranca_auto", "Agora o financeiro. 💰 Vocês querem que o sistema cobre os clientes automaticamente?", "fin_formas");
  escolha("fin_formas", "Como os clientes costumam pagar? Pix, boleto, cartão…", [
    ["Várias", "fin_importar", ["varias", "varios", "todas", "todos", "de tudo", "os tres", "mais de um", "mais de uma"]],
    ["Pix", "fin_importar", ["pix"]],
    ["Boleto", "fin_importar", ["boleto", "boletos"]],
    ["Cartão", "fin_importar", ["cartao", "cartoes", "credito", "debito", "maquininha"]],
  ], { varias: "Várias", invalido: "É mais no *Pix*, no *boleto*, no *cartão* ou de *várias* formas?" });
  simNao("fin_importar", "Precisa trazer lançamentos que vocês já têm (contas a pagar e a receber)?", "fin_obs");
  pergunta("fin_obs", "Tem alguma particularidade do financeiro que a gente precisa saber?", "ia_usar");

  // ── Aurora ──
  simNao("ia_usar", "Pra fechar: a *Aurora* é a inteligência artificial do sistema. 🤖 Querem usar ela no atendimento?", "ia_tom", "info_mensalidade");
  escolha("ia_tom", "Que jeito de falar combina com vocês: mais formal, consultivo ou descontraído?", [
    ["Descontraído", "ia_horario", ["descontraido", "descontraida", "leve", "informal", "solto", "amigavel", "divertido"]],
    ["Consultivo", "ia_horario", ["consultivo", "consultiva", "explicando", "especialista"]],
    ["Formal", "ia_horario", ["formal", "serio", "profissional"]],
  ], { invalido: "Qual combina mais: *formal*, *consultivo* ou *descontraído*?" });
  pergunta("ia_horario", "Qual é o horário de atendimento de vocês?", "ia_transferir");
  pergunta("ia_transferir", "Em que situação a Aurora deve passar a conversa para uma pessoa?", "ia_faq");
  pergunta("ia_faq", "Quais perguntas os clientes mais fazem? Pode mandar com as respostas, se quiser.", "ia_produtos");
  pergunta("ia_produtos", "E quais produtos ou serviços ela pode oferecer?", "info_mensalidade");

  fala("info_mensalidade", "💳 *Sobre a mensalidade*\n• O sistema avisa nos *15 dias antes* do vencimento.\n• Sem o pagamento na data, o acesso é bloqueado e volta quando o pagamento é conferido. Os dados ficam guardados.\n• Com 45 dias de atraso, a conta pode ser encerrada e excluída, com cópia de segurança antes.", "salvar");
  grava("salvar", "fim", true);
  add({ id: "fim", type: "end", text: "Prontinho, {{resp_nome}}, recebi tudo! 🎉\n\n{{proximo_acesso}}\n\nQuando entrar, o quadro *Primeiros passos* mostra o que fazer: cadastrar a equipe, conectar o Agente Secreto e começar a vender. A nossa equipe acompanha com você, com treinamento e 30 dias de acompanhamento. Qualquer dúvida, é só chamar por aqui." });
  return { start: "boas_vindas", nodes };
}

export const CHATBOT_TEMPLATES: ChatbotTemplate[] = [
  { id: "basico", name: "Atendimento + captação de lead", description: "Boas-vindas, menu, coleta de nome/e-mail/interesse, cria o lead em Vendas e opção de falar com atendente.", flow: basico },
  { id: "implantacao", name: "Implantação de cliente (SPY)", description: "Conversa completa, sem listas numeradas: empresa, estrutura, vendas (estilo e funil), conexões, financeiro e Aurora. Aproveita o que veio do checkout e preenche o formulário de Implementações.", flow: implantacao() },
  { id: "vazio", name: "Em branco", description: "Só uma mensagem de boas-vindas. Monte o resto do zero.", flow: vazio },
];

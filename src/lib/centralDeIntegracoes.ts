// Catálogo da Central de Integrações: o que cada ligação faz, em palavras simples, e o passo a passo para ligar.
// A tela de visão geral e o guia que aparece no topo de cada página leem daqui, então o texto muda num lugar só.

export type GrupoDeIntegracao = "contas" | "vendas" | "avisos";
export type Situacao = "ligada" | "preenchida" | "aguardando" | "desligada" | "desconhecida";

export interface Integracao {
  id: string;
  rota: string;
  titulo: string;
  grupo: GrupoDeIntegracao;
  /** Uma frase, sem termo técnico: o que a pessoa ganha. */
  paraQue: string;
  /** Situação do dia a dia em que isso ajuda. */
  exemplo: string;
  /** Tempo estimado para ligar. */
  tempo: string;
  /** Se precisa de ajuda de quem cuida do site, do servidor ou do e-mail da empresa. */
  precisaDeTI: boolean;
  /** O que ter em mãos antes de começar. */
  antes: string[];
  passos: string[];
  /** Como saber que deu certo. */
  deuCerto: string;
  duvidas: [pergunta: string, resposta: string][];
  /** Palavras que a pessoa digitaria ao procurar. */
  busca: string[];
  /** Respostas do "O que você quer fazer?". */
  objetivos: string[];
}

export const GRUPOS: { id: GrupoDeIntegracao; titulo: string; descricao: string }[] = [
  { id: "contas", titulo: "Suas contas e mensagens", descricao: "Ligue o que a sua equipe já usa todo dia." },
  { id: "vendas", titulo: "Anúncios, vendas e pagamentos", descricao: "Traga resultados e vendas de outras plataformas para o funil." },
  { id: "avisos", titulo: "Avisos automáticos entre sistemas", descricao: "Para quando o SPY precisa conversar com outro sistema." },
];

export const OBJETIVOS: { id: string; rotulo: string }[] = [
  { id: "agenda", rotulo: "Usar minha agenda do Google" },
  { id: "email", rotulo: "Enviar e-mails com o nome da minha empresa" },
  { id: "anuncios", rotulo: "Acompanhar meus anúncios" },
  { id: "vendas", rotulo: "Receber vendas de outra plataforma" },
  { id: "pagamento", rotulo: "Cobrar meus clientes" },
  { id: "outro", rotulo: "Avisar outro sistema do que acontece" },
  { id: "ia", rotulo: "Ensinar a IA com meus links" },
];

export const INTEGRACOES: Integracao[] = [
  {
    id: "conexoes", rota: "/app/configuracoes/integracoes/conexoes", titulo: "Google e outras contas", grupo: "contas",
    paraQue: "Ligue a sua conta do Google para o SPY ver a sua agenda e os seus e-mails e a Aurora responder com informações reais.",
    exemplo: "Você pergunta à Aurora “o que tenho amanhã?” e ela responde com os seus compromissos de verdade.",
    tempo: "2 min", precisaDeTI: false,
    antes: ["O e-mail e a senha da sua conta Google"],
    passos: ["Clique em Conectar ao lado do serviço que você quer usar.", "Entre com a sua conta Google na janela que abrir.", "Aceite as permissões que o Google mostrar. Elas só valem para o seu usuário.", "Volte para esta página: o serviço aparece como Conectado."],
    deuCerto: "O serviço mostra “Conectado” e a hora da última atualização.",
    duvidas: [
      ["Os meus colegas veem os meus e-mails?", "Não. Cada pessoa conecta a própria conta, e o que é lido fica disponível só para ela."],
      ["Apareceu “Reautorizar”. E agora?", "O Google pede a sua permissão de tempos em tempos. Clique em Reautorizar e entre de novo, leva meio minuto."],
    ],
    busca: ["google", "agenda", "calendar", "gmail", "conta", "calendario"], objetivos: ["agenda"],
  },
  {
    id: "smtp", rota: "/app/configuracoes/integracoes/smtp", titulo: "E-mail da empresa (SMTP)", grupo: "contas",
    paraQue: "Faça os e-mails do sistema saírem com o nome e o endereço da sua empresa, e não de um endereço genérico.",
    exemplo: "O cliente recebe a proposta de contato@suaempresa.com.br, e não de um endereço desconhecido.",
    tempo: "10 min", precisaDeTI: true,
    antes: ["Os dados do servidor de e-mail: endereço, porta, usuário e senha", "Quem cuida do e-mail da empresa (provedor ou TI) consegue passar tudo isso"],
    passos: ["Peça a quem cuida do e-mail da empresa os dados de SMTP.", "Preencha servidor, porta, usuário, senha e o e-mail que vai aparecer como remetente.", "Clique em Testar conexão e espere a confirmação.", "Só depois de testar, clique em Salvar."],
    deuCerto: "O teste mostra que a conexão e a senha foram aceitas.",
    duvidas: [
      ["Não sei o que é SMTP.", "É o endereço do “correio” que envia os seus e-mails. Quem criou o seu e-mail da empresa (Google Workspace, Locaweb, Hostinger…) tem esses dados."],
      ["O teste falhou. O que verifico?", "Quase sempre é a senha ou a porta. Em muitos provedores é preciso criar uma “senha de aplicativo” em vez de usar a senha normal."],
      ["Minha senha fica segura?", "Ela é guardada no servidor e não aparece de novo na tela."],
    ],
    busca: ["email", "e-mail", "smtp", "remetente", "servidor", "correio"], objetivos: ["email"],
  },
  {
    id: "apps", rota: "/app/configuracoes/integracoes/apps", titulo: "Anúncios, pagamentos e outros aplicativos", grupo: "vendas",
    paraQue: "Ligue Meta Ads, Google Ads, WhatsApp, Mercado Pago, Stripe, Asaas e outros para acompanhar o que cada anúncio vendeu.",
    exemplo: "Você descobre qual campanha trouxe os clientes que mais compraram, e não só quem mais clicou.",
    tempo: "15 min", precisaDeTI: false,
    antes: ["Acesso de administrador à conta do aplicativo que você quer ligar", "As chaves ou códigos que o aplicativo mostra no painel dele"],
    passos: ["Escolha o aplicativo na lista e clique em Configurar.", "Siga as dicas de cada campo: elas dizem onde achar a informação no painel do aplicativo.", "Salve e use o botão de teste para conferir.", "Ative a ligação quando o teste passar."],
    deuCerto: "O cartão do aplicativo passa a mostrar “Conectado”.",
    duvidas: [
      ["Onde acho as chaves?", "No painel do próprio aplicativo, em Configurações › Integrações ou API. Em cada campo há uma dica de onde procurar."],
      ["Posso ligar só um?", "Pode. Cada aplicativo é independente."],
      ["O que é “sandbox” ou “teste”?", "É um ambiente de ensaio, sem dinheiro de verdade. Use para conferir e troque para “produção” quando estiver tudo certo."],
    ],
    busca: ["meta", "facebook", "instagram", "google ads", "anuncio", "pixel", "whatsapp", "mercado pago", "stripe", "asaas", "pagamento", "max data", "estoque", "nota fiscal"],
    objetivos: ["anuncios", "pagamento"],
  },
  {
    id: "herospark", rota: "/app/configuracoes/integracoes/herospark", titulo: "HeroSpark (vendas e carrinhos)", grupo: "vendas",
    paraQue: "Cada compra, Pix, boleto e carrinho abandonado da sua conta na HeroSpark vira lead no funil, sem digitar nada.",
    exemplo: "Alguém abandona o carrinho de noite e, de manhã, o vendedor já vê o lead para chamar no WhatsApp.",
    tempo: "10 min", precisaDeTI: false,
    antes: ["Acesso à sua conta na HeroSpark", "O produto já criado lá"],
    passos: ["Clique em Ligar a HeroSpark para gerar o endereço e a senha desta integração.", "Na HeroSpark, abra Automações e crie um aviso (webhook) por evento que você quer receber.", "Cole o endereço e a senha que o SPY mostrou.", "Faça uma compra de teste para o primeiro aviso chegar."],
    deuCerto: "O estado muda de “Aguardando o primeiro aviso” para “Recebendo”.",
    duvidas: [
      ["A HeroSpark não tem integração pronta?", "Ela envia avisos automáticos (webhooks). O SPY recebe esses avisos, e por isso a ligação funciona sem programar."],
      ["Posso trocar a senha?", "Pode. Gere uma senha nova aqui e cole nas automações da HeroSpark, porque a antiga para de valer na hora."],
    ],
    busca: ["herospark", "hero spark", "carrinho", "boleto", "pix", "compra", "checkout", "hotmart"], objetivos: ["vendas"],
  },
  {
    id: "telefonia", rota: "/app/configuracoes/integracoes/telefonia", titulo: "Telefonia (ligar para o lead)", grupo: "contas",
    paraQue: "Ligue para o lead com um clique, pelo telefone da empresa, e veja no histórico dele quanto tempo durou a conversa.",
    exemplo: "O vendedor abre o lead, clica em Ligação VoIP e, ao desligar, a ligação já está anotada no histórico.",
    tempo: "30 min", precisaDeTI: true,
    antes: ["Um servidor de telefonia VoIPBin já instalado", "Uma operadora (linha SIP) contratada e o número da empresa", "A chave de acesso e o fluxo de chamada criados no VoIPBin"],
    passos: ["Peça a quem cuida do servidor o endereço, a chave de acesso e o identificador do fluxo.", "Preencha esses dados e o número da empresa e clique em Salvar.", "Copie o endereço do aviso de fim de ligação e cadastre-o no VoIPBin como webhook (método POST).", "Abra um lead com telefone e clique em Ligação VoIP para testar."],
    deuCerto: "A página mostra “Conectada” e a ligação de teste aparece no histórico do lead quando termina.",
    duvidas: [
      ["Preciso do VoIPBin para isso?", "Sim. O SPY não tem telefone próprio: ele comanda o servidor de telefonia da sua empresa e anota o resultado."],
      ["A ligação não apareceu no histórico.", "Confira se o endereço do aviso foi cadastrado no VoIPBin e se o telefone da ligação é o de um lead já cadastrado. Ligação de número desconhecido não cria lead."],
    ],
    busca: ["telefone", "telefonia", "ligar", "ligacao", "voip", "voipbin", "sip", "ramal"], objetivos: ["outro"],
  },
  {
    id: "webhooks", rota: "/app/configuracoes/integracoes/webhooks", titulo: "Avisos automáticos (webhooks)", grupo: "avisos",
    paraQue: "Mande um aviso para outro sistema sempre que algo acontecer no SPY, como uma venda fechada.",
    exemplo: "Quando um lead vira cliente, o seu sistema financeiro recebe os dados na hora.",
    tempo: "10 min", precisaDeTI: true,
    antes: ["O endereço (link) que o outro sistema fornece para receber avisos"],
    passos: ["Cadastre o endereço de destino.", "Escolha o que deve disparar o aviso.", "Use o botão de teste para mandar um aviso de exemplo.", "Acompanhe o registro dos envios nesta mesma página."],
    deuCerto: "No registro dos envios, o teste aparece com sucesso.",
    duvidas: [
      ["O que é um webhook?", "É um aviso automático: quando algo acontece aqui, o SPY “bate na porta” do outro sistema e entrega os dados."],
      ["O envio apareceu com erro.", "Abra o registro: ele mostra a resposta do outro sistema. Costuma ser endereço errado ou senha faltando."],
    ],
    busca: ["webhook", "aviso", "n8n", "zapier", "automacao", "make", "api"], objetivos: ["outro"],
  },
  {
    id: "conectores", rota: "/app/configuracoes/integracoes/conectores-externos", titulo: "Conectar outros sistemas", grupo: "avisos",
    paraQue: "Ligue o sistema próprio da sua empresa ao SPY de forma segura e escolha quais acontecimentos são enviados para ele.",
    exemplo: "O seu sistema de pedidos recebe cada lead novo sem ninguém copiar e colar.",
    tempo: "20 min", precisaDeTI: true,
    antes: ["Alguém da TI ou o fornecedor do outro sistema", "O endereço que recebe os dados"],
    passos: ["Cadastre o sistema com um nome fácil de reconhecer.", "Crie uma chave de acesso e entregue para quem cuida do outro sistema.", "Ative os eventos que devem ser enviados.", "Use o teste para conferir a resposta."],
    deuCerto: "O teste mostra resposta de sucesso e o tempo que levou.",
    duvidas: [
      ["Quem deve fazer isso?", "De preferência quem cuida do outro sistema. A chave dá acesso, então não mande por conversa aberta."],
      ["Perdi a chave.", "A chave só aparece uma vez. Crie uma nova e apague a antiga."],
    ],
    busca: ["api", "sistema", "chave", "conector", "erp", "externo"], objetivos: ["outro"],
  },
  {
    id: "sdr", rota: "/app/configuracoes/integracoes/sdr-webhooks", titulo: "Automações de pré-vendas", grupo: "avisos",
    paraQue: "Ligue as automações de pré-vendas (como o SDR) aos endereços que elas usam para receber lead qualificado.",
    exemplo: "Quando a IA qualifica um lead, a sua automação de agendamento recebe o contato.",
    tempo: "10 min", precisaDeTI: true,
    antes: ["Os endereços de integração das suas automações"],
    passos: ["Cole o endereço de cada automação no campo dela.", "Ative o que você quer usar.", "Clique em Disparar teste para conferir a conexão."],
    deuCerto: "O teste responde com sucesso.",
    duvidas: [["Posso deixar campos vazios?", "Pode. Só as automações com endereço preenchido e ativadas funcionam."]],
    busca: ["sdr", "pre-venda", "prevenda", "qualificado", "automacao"], objetivos: ["outro"],
  },
  {
    id: "links", rota: "/app/configuracoes/integracoes/links-dinamicos", titulo: "Links dos assistentes", grupo: "contas",
    paraQue: "Cadastre os links reais da empresa (pagamento, agendamento, contrato) para a Aurora e a IA enviarem o link certo ao cliente.",
    exemplo: "O cliente pede o link de pagamento e a IA responde com o seu link de verdade, não um inventado.",
    tempo: "5 min", precisaDeTI: false,
    antes: ["Os links que a sua equipe já manda para os clientes"],
    passos: ["Adicione um link com um nome claro, como “Pagamento do plano”.", "Diga em uma frase quando ele deve ser usado.", "Salve: a mudança vale na hora."],
    deuCerto: "O link aparece na lista e a IA passa a usá-lo.",
    duvidas: [["Posso ter vários links?", "Pode, quantos precisar. Quanto mais clara a frase de uso, melhor a IA escolhe."]],
    busca: ["link", "pagamento", "agendamento", "contrato", "ia", "aurora"], objetivos: ["ia"],
  },
];

export const integracaoPorRota = (caminho: string) => INTEGRACOES.find((i) => caminho.startsWith(i.rota));

interface Dados {
  appSettings?: Record<string, any> | null;
  globalWebhooks?: { active?: boolean }[] | null;
}

const preenchido = (v: unknown) => typeof v === "string" && v.trim().length > 0;

/** Estado de cada ligação, lido só do que já está salvo. "desconhecida" = a página mostra o estado por conta própria. */
export function situacaoDe(id: string, { appSettings, globalWebhooks }: Dados): Situacao {
  const s = appSettings ?? {};
  switch (id) {
    case "smtp": return preenchido(s.integracoes_smtp?.smtpServer) && preenchido(s.integracoes_smtp?.smtpUser) ? "preenchida" : "desligada";
    case "herospark": return s.integracoes_herospark?.ultimo ? "ligada" : s.integracoes_herospark?.token ? "aguardando" : "desligada";
    case "telefonia": return preenchido(s.integracoes_voipbin?.baseUrl) && preenchido(s.integracoes_voipbin?.accessKey) && preenchido(s.integracoes_voipbin?.flowId) ? "ligada" : "desligada";
    case "webhooks": return (globalWebhooks ?? []).some((w) => w.active) ? "ligada" : (globalWebhooks ?? []).length ? "preenchida" : "desligada";
    case "sdr": return Object.values(s.integracoes_sdr_webhooks ?? {}).some((v) => typeof v === "string" && /^https?:\/\//.test(v)) ? "preenchida" : "desligada";
    case "apps": {
      const pag = s.integracoes_payments ?? {};
      const alguma = s.integracoes_meta_ads?.connected || s.integracoes_google_ads?.connected || s.integracoes_maxdata?.connected || s.integracoes_maxdata_estoque?.connected
        || pag.mercadoPago?.connected || pag.stripe?.connected || pag.asaas?.connected;
      return alguma ? "ligada" : "desligada";
    }
    default: return "desconhecida";
  }
}

export const ROTULO_DA_SITUACAO: Record<Situacao, string> = {
  ligada: "Ligada", preenchida: "Falta testar", aguardando: "Aguardando o primeiro aviso", desligada: "Ainda não ligada", desconhecida: "",
};

/** O que fazer agora, por situação: o botão principal do cartão. */
export const ACAO_DA_SITUACAO: Record<Situacao, string> = {
  ligada: "Ajustar", preenchida: "Testar agora", aguardando: "Ver o passo a passo", desligada: "Ligar agora", desconhecida: "Abrir",
};

export function procurar(lista: Integracao[], termo: string): Integracao[] {
  const t = termo.trim().toLowerCase();
  if (!t) return lista;
  return lista.filter((i) => [i.titulo, i.paraQue, ...i.busca].some((x) => x.toLowerCase().includes(t)));
}

/** Quantas estão ligadas entre as que mostram estado (as "desconhecidas" ficam fora da conta). */
export function progresso(lista: Integracao[], dados: Dados) {
  const conta = lista.map((i) => situacaoDe(i.id, dados)).filter((s) => s !== "desconhecida");
  return { ligadas: conta.filter((s) => s === "ligada").length, total: conta.length };
}

/** Texto dos cartões da Central, sem termo técnico. Quem não está aqui mantém a descrição própria. */
export const DESCRICAO_SIMPLES: Record<string, string> = {
  "meta-ads": "Veja quanto cada anúncio do Facebook e do Instagram trouxe de clientes e de vendas.",
  "google-ads": "Acompanhe os resultados dos seus anúncios do Google e saiba o que virou venda.",
  whatsapp: "Conecte o WhatsApp da equipe para conversar com os clientes sem sair do SPY.",
  "whatsapp-oficial": "Use o número oficial de WhatsApp da empresa para atender e enviar mensagens.",
  mercadopago: "Receba dos clientes por Pix, cartão ou boleto usando a sua conta do Mercado Pago.",
  stripe: "Receba pagamentos com cartão, inclusive de clientes de outros países.",
  asaas: "Gere cobranças, Pix e boletos e saiba na hora quando o cliente pagou.",
  maxdata: "Traga as notas fiscais do seu sistema de gestão Max Data para dentro do SPY.",
  "maxdata-estoque": "Traga o estoque do seu sistema Max Data para o SPY mostrar o que está acabando.",
  n8n: "Mande um aviso para outro sistema sempre que algo acontecer, como uma venda fechada.",
  herospark: "Compras, Pix e carrinhos abandonados da HeroSpark viram leads no funil.",
  telefonia: "Ligue para o lead com um clique e veja a ligação no histórico dele.",
  smtp: "Faça os e-mails do sistema saírem com o nome e o endereço da sua empresa.",
};

/** De qual guia o botão "Como funciona" de cada cartão tira o passo a passo. */
export const GUIA_DO_CARTAO: Record<string, string> = {
  "meta-ads": "apps", "google-ads": "apps", mercadopago: "apps", stripe: "apps", asaas: "apps", maxdata: "apps", "maxdata-estoque": "apps", whatsapp: "apps", "whatsapp-oficial": "apps",
  n8n: "webhooks", herospark: "herospark", smtp: "smtp",
  "pg-conexoes": "conexoes", "pg-sdr": "sdr", "pg-conectores": "conectores", "pg-links": "links",
};

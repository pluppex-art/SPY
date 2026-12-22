// Gramáticas de classificação de etapa para os dois funis que o SPY oferece (src/lib/modelosDeFunil.ts):
// "Vendas Consultivas" e "Vendas Rápidas". Cada etapa tem um bloco com vários modelos de frase; cada modelo tem
// "espaços" ({quero}, {marcar}...) com várias palavras, e o gerador cruza tudo: um modelo com 15 × 8 × 10 × 17
// opções já dá mais de vinte mil frases. Depois vêm saudações, despedidas, abreviações, caixa alta, acento faltando e letra repetida.
// Aqui só ficam frases escritas por nós: elas provam que o classificador cumpre o desenho, não medem o acerto com conversas reais.
import type { Autor, Mensagem, TipoAtividade, TipoPrazo } from "../../server/classificadorEtapa.js";
import { normalizar } from "../../server/classificadorEtapa.js";

export type Esperado = "avancar" | "manter" | "sugerir_ganho" | "sugerir_perda" | "sugerir_desqualificar";
export type Cenario = { texto: string; autor: Autor; contexto?: Mensagem[]; modelo: string; prazo?: PrazoEsperado };
export type PrazoEsperado = { tipo: TipoPrazo; hora?: string };
export type AtividadeEsperada = { tipo: TipoAtividade; responsavel: "vendedor" | "cliente" };
export type Modelo = { id: string; autor: Autor; molde: string; espacos: Record<string, string[]>; contexto?: Mensagem; prazo?: PrazoEsperado };
export type Bloco = { etapa: string; esperado: Esperado; resumo: string; modelos: Modelo[]; atividade?: AtividadeEsperada };

// ───────────────────────── espaços reaproveitados ─────────────────────────
const QUERO = ["quero", "queria", "gostaria de", "preciso", "precisava", "queremos", "gostariamos de", "estou precisando de", "estou querendo", "tenho vontade de", "vou querer", "preciso muito de", "quero muito"];
const OBJ = ["o servico", "o produto", "o plano", "a assessoria", "o curso", "o treinamento", "a consultoria", "o sistema", "a mentoria", "a solucao", "o trabalho de voces", "o atendimento", "o programa", "o pacote", "o modelo"];
const SAUDACOES = ["", "oi", "ola", "bom dia", "boa tarde", "boa noite", "opa", "oi tudo bem", "e ai", "ola tudo bem", "fala", "oie"];
const MARCAR = ["marcar", "agendar", "combinar", "fazer", "ter", "bater", "alinhar", "definir"];
const DIA = ["", "amanha", "hoje", "ainda hoje", "essa semana", "na segunda", "na terca", "na quarta", "na quinta", "na sexta", "semana que vem", "de manha", "a tarde", "depois do almoco", "as 10h", "as 15h", "as 14h30", "no sabado"];
const SEGMENTO = ["loja", "clinica", "escola", "industria", "fabrica", "oficina", "startup", "rede de lojas", "franquia", "fazenda", "academia", "escritorio", "consultoria", "construtora", "restaurante", "padaria", "transportadora", "imobiliaria", "farmacia", "pet shop", "salao", "hotel", "marcenaria", "grafica", "revenda", "cooperativa"];
const QTD = ["2", "3", "4", "5", "6", "8", "10", "12", "15", "20", "25", "30", "40", "50", "80", "100", "150", "200", "300"];
const GENTE = ["funcionarios", "vendedores", "colaboradores", "atendentes", "lojas", "filiais", "clientes", "maquinas", "carros", "veiculos", "alunos", "pacientes", "obras", "projetos"];
const PROBLEMA = ["perder vendas", "desorganizacao", "falta de controle", "retrabalho", "atrasos nas entregas", "resposta lenta no whatsapp", "poucos clientes novos", "clientes que somem", "equipe sem padrao", "falta de previsibilidade", "controle do estoque", "inadimplencia", "custos altos", "demora para responder o cliente", "cobranca de clientes", "agenda bagunçada", "falta de leads", "vendedor sem acompanhamento", "planilha que quebra", "informacao espalhada"];
const ITEM = ["caixas", "pecas", "unidades", "metros", "kits", "pacotes", "sacos", "pares", "licencas", "placas", "banners", "cartoes", "camisetas", "adesivos", "rolos", "litros", "kg"];
const PRODUTO = ["do produto", "do plano", "do servico", "do pacote", "do modelo", "do kit", "do combo", "da instalacao", "da mensalidade", "do treinamento", "do curso", "da consultoria"];

const m = (id: string, autor: Autor, molde: string, espacos: Record<string, string[]>, contexto?: Mensagem): Modelo => ({ id, autor, molde, espacos, contexto });
const cli = (id: string, molde: string, espacos: Record<string, string[]> = {}, contexto?: Mensagem) => m(id, "cliente", molde, espacos, contexto);
const ven = (id: string, molde: string, espacos: Record<string, string[]> = {}) => m(id, "vendedor", molde, espacos);

// ───────────────────────── blocos (uma etapa = um bloco) ─────────────────────────
const NOVO_LEAD: Bloco = {
  etapa: "Novo Lead", esperado: "manter",
  resumo: "Primeiro contato: cumprimentos, 'tem alguém aí?', pedido de ajuda sem dizer o quê. Nada aqui move o lead; ele fica na entrada até aparecer um sinal de venda.",
  modelos: [
    cli("nl-saudacao", "{saud} {compl} {fim}", {
      saud: ["oi", "ola", "bom dia", "boa tarde", "boa noite", "opa", "e ai", "oie", "hey", "salve", "oi oi", "ola ola", "bom diaaa", "boa tardee", "eai", "hello", "oii tudo bem", "ola tudo bem", "bom dia tudo bem", "boa tarde tudo bem"],
      compl: ["", "tudo bem?", "tudo bom?", "como vai?", "td bem?", "tudo certo?", "alguem ai?", "tem alguem ai?", "posso falar com voces?", "voces estao ai?", "chegou minha mensagem?", "pode me atender?", "voce pode me ajudar?", "preciso de ajuda", "queria falar com voces", "uma duvida", "poderia me ajudar?", "tem alguem para me atender?", "estao atendendo?", "vcs estao online?", "ja estao funcionando?", "me respondem por aqui?", "e esse o numero certo?", "esse numero e de vcs?", "posso mandar mensagem aqui?"],
      fim: ["", "por favor", "obrigado", "pfv", "ok?", "valeu", "😊", "🙏", "!", "kkk", "👍", "rs"],
    }),
    cli("nl-chegou", "{abre} {nome} {fecha}", {
      abre: ["me chamo", "meu nome e", "aqui e o", "aqui e a", "sou o", "sou a", "falo com o", "falo com a", "e o", "e a"],
      nome: ["joao", "maria", "carlos", "ana", "pedro", "juliana", "marcos", "fernanda", "rafael", "patricia", "lucas", "camila", "bruno", "aline", "diego", "renata", "paulo", "tatiane", "andre", "vanessa", "felipe", "luciana", "gustavo", "bianca", "rodrigo", "carla", "thiago", "debora", "leandro", "simone"],
      fecha: ["", "tudo bem?", "boa tarde", "bom dia", "obrigado", "prazer", "😊", "boa noite", "tudo certo?", "como vai?", "td bem?"],
    }),
    cli("nl-ajuda", "{saud} {frase}", {
      saud: SAUDACOES,
      frase: ["preciso de ajuda", "voce pode me ajudar", "tem alguem que possa me atender", "pode me ajudar por favor", "estou com uma duvida", "tenho uma pergunta", "posso te fazer uma pergunta", "pode me responder uma coisa", "posso tirar uma duvida", "estou procurando uma pessoa", "quem esta atendendo", "com quem eu falo", "e com voce que eu falo", "quem e voce", "pode me dar um minutinho", "tem um minuto", "voce esta ai", "ola alguem pode me ajudar"],
    }),
  ],
};

const QUALIFICACAO: Bloco = {
  etapa: "Qualificação", esperado: "avancar",
  resumo: "O cliente demonstra interesse ou pergunta como funciona: viu o anúncio, quer saber mais, pergunta o que a empresa faz. Sobe para Qualificação (só existe no funil consultivo).",
  modelos: [
    cli("q-saber", "{saud} {quero} saber {mais} {obj}", { saud: SAUDACOES, quero: QUERO, mais: ["mais sobre", "como funciona", "tudo sobre", "melhor sobre", "um pouco mais sobre", "detalhes sobre"], obj: OBJ }),
    cli("q-origem", "{saud} {vi} {onde}", {
      saud: SAUDACOES,
      vi: ["vi", "vimos", "achei", "encontrei", "descobri", "conheci", "acabei de ver", "acabei de achar"],
      onde: ["o anuncio de voces no instagram", "o anuncio no facebook", "voces no google", "o site de voces", "o perfil de voces", "um video de voces", "um post de voces", "a pagina de voces", "o anuncio de voces", "o instagram de voces", "o story de voces", "uma propaganda de voces", "o folheto de voces", "o panfleto de voces", "o youtube de voces", "o canal de voces", "o tiktok de voces", "o anuncio que voces fizeram"],
    }),
    cli("q-funciona", "{saud} {perg} {obj} {fim}", { saud: SAUDACOES, perg: ["como funciona", "me explica como funciona", "pode explicar como funciona", "como e", "como e que funciona", "queria entender como funciona", "poderia me explicar como funciona", "me fala como funciona", "como seria", "como voces trabalham com"], obj: OBJ, fim: ["", "por favor", "pfv", "obrigado", "?"] }),
    cli("q-oferta", "{saud} {voces} {verbo} {coisa}", {
      saud: SAUDACOES, voces: ["voces", "vcs"],
      verbo: ["trabalham com", "fazem", "vendem", "atendem", "oferecem", "possuem", "tem", "entregam", "instalam", "prestam servico de"],
      coisa: ["atacado", "varejo", "empresas", "pessoa fisica", "pequenas empresas", "todo o brasil", "a minha regiao", "projetos sob medida", "pronta entrega", "nota fiscal", "suporte", "garantia", "visita tecnica", "personalizacao", "assistencia", "treinamento", "implantacao", "consultoria", "mentoria"],
    }),
    cli("q-interesse", "{saud} {tenho} {em} {obj}", { saud: SAUDACOES, tenho: ["tenho interesse", "temos interesse", "estou interessado", "estou interessada", "estamos interessados", "me interessei", "fiquei interessado", "fiquei interessada", "me interessa"], em: ["em", "no", "nisso:", "em saber sobre", "em conhecer"], obj: ["o servico", "o produto", "o plano", "a assessoria", "o curso", "o treinamento", "a consultoria", "o sistema", "a mentoria", "a solucao", "o trabalho de voces", "o atendimento", "o programa", "o pacote", "o modelo"] }),
    cli("q-quais", "{saud} {quais} {tipo} {voces} {tem}", { saud: SAUDACOES, quais: ["quais", "que", "quais sao os", "quais sao as", "me fala quais"], tipo: ["produtos", "servicos", "planos", "opcoes", "modelos", "tipos", "marcas", "categorias", "cursos", "pacotes", "cores"], voces: ["voces", "vcs", "a empresa", "voce"], tem: ["tem", "oferecem", "possuem", "vendem", "trabalham", "fazem", "disponibilizam"] }),
    cli("q-conhecer", "{saud} {quero} conhecer {obj}", { saud: SAUDACOES, quero: QUERO, obj: OBJ }),
  ],
};

const DIAGNOSTICO: Bloco = {
  etapa: "Diagnóstico", esperado: "avancar",
  resumo: "O cliente conta do negócio, do problema ou da meta: tamanho da empresa, dor, o que faz hoje, quanto fatura, o que quer resolver.",
  modelos: [
    cli("d-empresa", "{saud} {tenho} {qtd} {gente}", { saud: SAUDACOES, tenho: ["tenho", "temos", "possuimos", "possuo", "hoje temos", "hoje tenho", "aqui temos", "aqui tenho", "atualmente temos", "atualmente tenho"], qtd: QTD, gente: GENTE }),
    cli("d-somos", "{saud} {somos} {uma} {seg} {compl}", { saud: SAUDACOES, somos: ["somos", "sou", "temos", "tenho"], uma: ["uma", "um"], seg: SEGMENTO, compl: ["", "pequena", "de medio porte", "familiar", "aqui na cidade", "com 10 anos de mercado", "que esta crescendo", "nova", "tradicional", "em expansao"] }),
    cli("d-dor", "{saud} {meu} {tipo} {e} {prob}", { saud: SAUDACOES, meu: ["meu", "nosso", "o meu", "o nosso"], tipo: ["maior problema", "principal problema", "maior desafio", "principal desafio", "gargalo", "maior dor", "problema", "desafio", "maior dificuldade", "incomodo"], e: ["e", "hoje e", "atualmente e", "agora e", "seria", "eh"], prob: PROBLEMA }),
    cli("d-hoje", "{saud} {hoje} {fazemos} {coisa}", {
      saud: SAUDACOES, hoje: ["hoje", "atualmente", "no momento", "ate agora", "aqui", "hoje em dia", "ate hoje"],
      fazemos: ["a gente controla", "nos controlamos", "eu controlo", "fazemos", "faco", "usamos", "uso", "gerenciamos", "gerencio", "atendemos", "vendemos", "perdemos", "perco", "dependemos de", "trabalhamos com"],
      coisa: ["tudo na planilha", "tudo no papel", "tudo pelo whatsapp", "tudo manualmente", "tudo no caderno", "no excel", "no grupo do whatsapp", "na memoria", "com um sistema antigo", "sem nenhum controle", "com varias ferramentas soltas", "so por indicacao", "tudo pelo telefone", "pelo instagram", "com poucos clientes", "muitos clientes por mes"],
    }),
    cli("d-dificuldade", "{saud} {estamos} {com} {prob}", { saud: SAUDACOES, estamos: ["estamos", "estou", "to", "tamos", "vivemos", "vivo"], com: ["com muito", "com", "enfrentando", "sofrendo com", "lidando com", "tendo", "batendo cabeca com", "passando por"], prob: PROBLEMA }),
    cli("d-objetivo", "{saud} {meta} {e} {obj}", {
      saud: SAUDACOES, meta: ["o objetivo", "a meta", "a ideia", "o plano", "o foco", "nossa meta", "minha meta", "nosso objetivo", "meu objetivo", "a necessidade", "nossa necessidade", "minha necessidade"],
      e: ["e", "seria", "era", "principal e"],
      obj: ["dobrar as vendas", "organizar o comercial", "parar de perder cliente", "aumentar o ticket medio", "reduzir o custo", "automatizar o atendimento", "ter previsibilidade", "bater a meta do mes", "abrir uma segunda unidade", "profissionalizar a equipe", "vender mais pelo whatsapp", "acompanhar cada vendedor", "responder mais rapido", "organizar os leads", "fechar mais propostas", "crescer 30% no ano"],
    }),
    cli("d-resolver", "{saud} {preciso} {verbo} {prob}", { saud: SAUDACOES, preciso: ["preciso", "precisamos", "quero", "queremos", "queria", "busco", "buscamos", "procuramos"], verbo: ["resolver", "acabar com", "evitar", "reduzir", "controlar", "organizar", "melhorar", "diminuir", "parar de ter", "deixar de ter"], prob: PROBLEMA }),
    cli("d-faturamento", "{saud} {fat} {valor} {por}", { saud: SAUDACOES, fat: ["faturamos", "faturo", "vendemos", "vendo", "atendemos", "atendo", "emitimos", "recebemos"], valor: ["cerca de 50", "uns 80", "mais ou menos 120", "em media 200", "aproximadamente 30", "por volta de 300", "uns 15", "cerca de 500", "50", "100", "250", "1000"], por: ["mil por mes", "mil reais por mes", "pedidos por mes", "clientes por mes", "vendas por mes", "atendimentos por dia", "contratos por mes", "mil ao mes", "propostas por mes", "leads por mes"] }),
  ],
};

const REUNIAO: Bloco = {
  etapa: "Reunião / Apresentação", esperado: "avancar",
  resumo: "O cliente pede reunião, ligação ou visita, ou a reunião é combinada: o vendedor confirma dia e hora, manda o link, ou o cliente aceita a oferta ('pode ser', 'amanhã às 15h').",
  modelos: [
    cli("r-marcar", "{saud} {quero} {marcar} {uma} {quando}", { saud: SAUDACOES, quero: ["quero", "queria", "gostaria de", "preciso", "podemos", "vamos", "bora", "seria possivel", "da pra", "podia", "poderiamos", "queremos", "gostariamos de", "precisamos"], marcar: MARCAR, uma: ["uma reuniao", "uma call", "uma videochamada", "um bate papo", "uma conversa", "uma apresentacao", "uma demonstracao", "uma visita", "uma ligacao", "um papo"], quando: DIA }),
    cli("r-ligar", "{saud} {liga} {quando}", { saud: SAUDACOES, liga: ["me liga", "me ligue", "pode me ligar", "podem me ligar", "liga pra mim", "liga para mim", "pode ligar", "podem ligar", "me telefona", "pode me telefonar", "me chama no telefone", "consegue me ligar"], quando: ["", "amanha", "hoje", "agora", "quando puder", "de tarde", "de manha", "no horario do almoco", "assim que possivel", "na segunda"] }),
    cli("r-horario", "{saud} {tem} {horario} {quando}", { saud: SAUDACOES, tem: ["tem", "teria", "voce tem", "voces tem", "existe", "ha"], horario: ["horario", "disponibilidade", "agenda", "um horario", "disponibilidade de agenda"], quando: ["amanha", "hoje", "na sexta", "na segunda", "essa semana", "semana que vem", "de manha", "a tarde", "para uma reuniao", "para conversarmos", "para uma call", "para uma apresentacao"] }),
    cli("r-conversar", "{saud} {podemos} {falar} {quando}", { saud: SAUDACOES, podemos: ["podemos", "posso", "da para", "vamos", "pode", "podem", "podiamos"], falar: ["conversar", "falar", "marcar", "agendar", "ligar"], quando: ["amanha", "hoje a tarde", "agora", "hoje de manha", "na segunda de manha", "na quarta as 15h", "sexta as 10h", "hoje a noite", "por video", "por telefone", "por ligacao", "por chamada"] }),
    cli("r-visita", "{saud} {pode} {visita}", { saud: SAUDACOES, pode: ["podem", "pode", "poderiam", "poderia", "voces podem", "voce pode"], visita: ["vir aqui na empresa", "passar aqui na minha loja", "aparecer aqui no escritorio", "visitar a minha empresa", "vir na minha casa", "passar aqui amanha", "vir aqui na fabrica", "visitar nossa unidade", "passar aqui na clinica", "aparecer aqui na obra"] }),
    cli("r-falar", "{saud} {quero} falar com {quem}", { saud: SAUDACOES, quero: ["quero", "queria", "gostaria de", "preciso"], quem: ["um consultor", "um vendedor", "o responsavel", "um atendente", "alguem por telefone", "alguem da equipe por video", "um especialista ao vivo", "voce por ligacao"] }),
    ven("r-v-marcada", "{ok} {reuniao} {dia}", { ok: ["perfeito", "combinado", "otimo", "fechado", "confirmado", "beleza", "ok", "certo"], reuniao: ["reuniao marcada para", "reuniao agendada para", "ficou agendado para", "ficou marcado para", "agendei para", "marquei para", "confirmei para", "visita agendada para", "call marcada para", "nos falamos", "nos vemos", "te ligo", "te espero"], dia: ["amanha as 15h", "quinta as 10h", "sexta as 14h", "segunda as 9h", "quarta as 16h", "terca as 11h", "hoje as 17h", "sabado as 10h", "amanha de manha", "quinta de tarde", "dia 15 as 10h", "dia 20 as 14h", "dia 8 as 9h", "terca as 15h30"] }),
    ven("r-v-link", "{segue} {link} {da} {reuniao}", { segue: ["segue", "aqui esta", "olha", "mandei", "enviei", "te mandei", "vai"], link: ["o link", "o convite", "o endereco", "a localizacao"], da: ["da", "do", "para a", "para o"], reuniao: ["reuniao", "meet", "zoom", "call", "chamada", "visita", "apresentacao", "demonstracao"] }),
    cli("r-aceita", "{resp}", { resp: ["sim", "pode ser", "pode sim", "combinado", "fechado", "beleza", "perfeito", "otimo", "claro", "bora", "topo", "ok", "show", "quero sim", "amanha as 15h", "pode ser amanha", "hoje a tarde", "sexta de manha", "segunda as 10h", "quinta as 14h30", "pode ser as 9h", "terca de tarde", "dia 20 as 10h", "amanha de manha"] }, { autor: "vendedor", texto: "Podemos marcar uma reuniao para te mostrar como funciona?" }),
  ],
};

const PROPOSTA: Bloco = {
  etapa: "Proposta", esperado: "avancar",
  resumo: "O cliente pede preço, orçamento ou proposta, ou o vendedor envia valores, proposta ou orçamento.",
  modelos: [
    cli("p-quanto", "{saud} {quanto} {prod}", { saud: SAUDACOES, quanto: ["quanto custa", "quanto fica", "quanto sai", "quanto vale", "quanto sairia", "quanto ficaria", "quanto e", "quanto voces cobram", "quanto vou pagar", "quanto seria"], prod: PRODUTO.concat(["", "isso", "tudo", "para minha empresa", "para 10 pessoas", "no total"]) }),
    cli("p-qual", "{saud} {qual} {valor}", { saud: SAUDACOES, qual: ["qual o", "qual e o", "qual seria o", "me fala o", "me diz o", "queria saber o"], valor: ["valor", "preco", "investimento", "custo", "valor da mensalidade", "valor do plano", "preco do servico", "valor total", "valor de implantacao", "valor da adesao", "valor por mes", "preco por usuario"] }),
    cli("p-peco", "{saud} {pode} {mandar} {coisa}", { saud: SAUDACOES, pode: ["pode me", "podem me", "poderia me", "consegue me", "voce pode me", "voces podem me"], mandar: ["passar", "mandar", "enviar", "montar", "preparar", "informar"], coisa: ["o valor", "os valores", "o orcamento", "uma proposta", "uma cotacao", "a tabela de precos", "o preco", "uma simulacao", "o catalogo com precos", "a proposta comercial"] }),
    cli("p-quero-orc", "{saud} {quero} {um} {orc}", { saud: SAUDACOES, quero: ["quero", "queria", "preciso de", "gostaria de", "necessito de", "solicito", "queremos", "precisamos de"], um: ["um", "uma", ""], orc: ["orcamento", "proposta", "cotacao", "simulacao", "tabela de precos", "lista de precos", "orcamento detalhado", "proposta comercial"] }),
    cli("p-manda", "{saud} {manda} {a} {coisa} {fim}", { saud: SAUDACOES, manda: ["manda", "mande", "envia", "envie", "passa", "passe", "encaminha", "encaminhe"], a: ["a", "o", "uma", "um"], coisa: ["proposta", "orcamento", "cotacao", "tabela", "catalogo", "valores", "simulacao"], fim: ["", "por favor", "pfv", "por aqui", "no whatsapp", "por email", "pra mim"] }),
    ven("p-v-segue", "{segue} {a} {coisa} {fim}", { segue: ["segue", "segue em anexo", "segue anexo", "aqui esta", "te enviei", "te mandei", "mandei", "enviei", "encaminhei", "montei"], a: ["a", "o", "uma", "sua", "seu"], coisa: ["proposta", "orcamento", "cotacao", "tabela de valores", "simulacao", "catalogo com os precos", "proposta comercial", "orcamento detalhado"], fim: ["", "para voce analisar", "qualquer duvida me chama", "no seu email", "completa", "com as condicoes"] }),
    ven("p-v-valor", "{o} {valor} {fica} {num} {por}", { o: ["o", "seu", "o seu", "nosso", "o nosso"], valor: ["valor", "investimento", "preco", "total", "orcamento", "plano", "pacote"], fica: ["fica", "ficou", "ficaria", "sera", "seria", "e", "sai", "totaliza"], num: ["R$ 1.500", "R$ 890", "R$ 3.200", "R$ 12.000", "R$ 497", "R$ 2.750", "R$ 199", "R$ 6.400", "R$ 980", "R$ 15.800", "R$ 350", "R$ 4.900"], por: ["por mes", "no total", "a vista", "no pix", "por usuario", "mensais", "no cartao", "por ano", "por unidade", ""] }),
  ],
};

const FOLLOW_UP: Bloco = {
  etapa: "Follow-Up", esperado: "avancar",
  resumo: "O cliente adia ('vou pensar', 'me chama semana que vem', 'preciso falar com meu sócio') ou o vendedor cobra resposta ('conseguiu ver a proposta?').",
  modelos: [
    cli("f-pensar", "{saud} {vou} {pensar} {compl}", { saud: SAUDACOES, vou: ["vou", "vamos", "preciso", "precisamos", "deixa eu", "deixe eu"], pensar: ["pensar", "analisar", "avaliar", "ver", "estudar", "consultar"], compl: ["com calma e te falo", "e depois te retorno", "com meu socio", "com minha esposa", "com o financeiro", "melhor", "essa semana", "e te aviso", "com a equipe", "com o contador", "isso com carinho", "e retorno em breve"] }),
    cli("f-depois", "{saud} {quando} {falo} {fim}", { saud: SAUDACOES, quando: ["depois", "mais tarde", "amanha", "semana que vem", "mes que vem", "em breve", "na semana que vem", "no proximo mes", "mais para frente", "daqui a uns dias"], falo: ["eu te falo", "te retorno", "te aviso", "te chamo", "eu volto", "eu entro em contato", "eu retorno", "a gente conversa", "te procuro", "dou retorno"], fim: ["", "tudo bem?", "ok?", "combinado?", "obrigado", "valeu"] }),
    cli("f-chama", "{saud} {me} {chama} {quando}", { saud: SAUDACOES, me: ["me", "pode me", "podem me", "da pra me", "por favor me"], chama: ["chama", "procura", "liga", "retorna", "contata", "fala"], quando: ["mais tarde", "depois", "semana que vem", "mes que vem", "no proximo mes", "em uns 15 dias", "em 2 semanas", "daqui a 3 dias", "em janeiro", "no ano que vem", "em breve", "em 30 dias"] }),
    cli("f-momento", "{saud} {agora} {nao}", { saud: SAUDACOES, agora: ["agora", "neste momento", "no momento", "por enquanto", "hoje"], nao: ["nao da", "nao e o momento", "nao posso", "nao consigo", "nao estou podendo", "esta complicado", "estou sem tempo", "estamos sem caixa", "nao e prioridade", "estou viajando", "estou ocupado", "estamos no meio de uma reforma"] }),
    cli("f-socio", "{saud} {vou} falar com {meu} {quem}", { saud: SAUDACOES, vou: ["vou", "preciso", "vamos", "deixa eu"], meu: ["meu", "minha", "o", "a"], quem: ["socio", "socia", "marido", "esposa", "chefe", "diretor", "contador", "gerente", "financeiro", "time", "equipe", "patrao"] }),
    cli("f-tempo", "{saud} {me} {da} {tempo}", { saud: SAUDACOES, me: ["me", "nos"], da: ["da"], tempo: ["um tempo", "uns dias", "mais um tempo", "um prazo", "uma semana", "alguns dias", "duas semanas", "um tempinho"] }),
    ven("f-v-cobra", "{abre} {pergunta}", { abre: ["oi", "ola", "bom dia", "boa tarde", "tudo bem?", "e ai", "oi tudo bem?", "ola tudo bem?"], pergunta: ["conseguiu ver a proposta?", "conseguiu avaliar o orcamento?", "ja viu a proposta?", "ja avaliou os valores?", "so passando para saber se ficou alguma duvida", "passando para saber da proposta", "ainda tem interesse?", "continua com interesse?", "ficou alguma duvida?", "alguma duvida sobre a proposta?", "como ficou a decisao?", "alguma novidade sobre a proposta?", "so lembrando da nossa conversa", "retomando nossa conversa", "aguardo seu retorno", "fico no aguardo", "posso ajudar em algo mais?", "me avisa se precisar de algo", "como esta a analise da proposta?", "tentei contato antes"] }),
  ],
};

const NEGOCIACAO: Bloco = {
  etapa: "Negociação", esperado: "avancar",
  resumo: "O cliente pede desconto, parcelamento, compara com concorrente, acha caro ou impõe condição ('se baixar eu fecho').",
  modelos: [
    cli("n-desc", "{saud} {desc} {compl}", { saud: SAUDACOES, desc: ["tem desconto", "consegue desconto", "da pra fazer um desconto", "pode fazer um desconto", "tem como dar um desconto", "faz um desconto", "tem algum desconto", "seria possivel um desconto", "tem desconto a vista", "tem desconto no pix"], compl: ["", "no plano anual", "a vista", "se fechar hoje", "para pagar no pix", "pra fechar agora", "se eu levar dois", "para pagamento antecipado", "se indicar um amigo", "por ser meu primeiro pedido"] }),
    cli("n-caro", "{saud} {achei} {caro}", { saud: SAUDACOES, achei: ["achei", "ficou", "esta", "ta", "achamos", "considero", "esta meio", "ta meio"], caro: ["caro", "muito caro", "salgado", "puxado", "alto", "acima do esperado", "pesado", "fora do que eu esperava", "acima do meu orcamento", "um pouco caro", "bem caro", "meio caro"] }),
    cli("n-parcela", "{saud} {parc} {compl}", { saud: SAUDACOES, parc: ["posso parcelar", "da pra parcelar", "tem parcelamento", "parcela em quantas vezes", "aceita parcelado", "da para dividir", "parcelam em quantas vezes", "tem como parcelar"], compl: ["", "em 10x", "no cartao", "no boleto", "em ate 12x", "sem juros", "em 3x", "em 6x", "em 5 vezes", "em 12 vezes"] }),
    cli("n-concorrente", "{saud} {outra} {coisa} {mais}", { saud: SAUDACOES, outra: ["outra empresa", "outro fornecedor", "um concorrente", "outra loja", "a concorrencia", "outra agencia", "outro escritorio"], coisa: ["me passou um orcamento", "me passou uma proposta", "me ofereceu", "esta cobrando", "fez uma proposta", "me cobrou", "me deu um preco", "me mandou valores"], mais: ["mais barato", "menor", "em conta", "mais em conta", "por menos", "bem menor", "mais barato que o de voces", "melhor"] }),
    cli("n-condicao", "{saud} {se} {cond} {fecho}", { saud: SAUDACOES, se: ["se", "caso", "desde que"], cond: ["tiver desconto", "baixar um pouco", "incluir a instalacao", "melhorar o prazo", "der um brinde", "reduzir o valor", "parcelar em 12x", "incluir o frete", "dar garantia estendida", "fizer 10% a menos", "tiver bonus", "incluir o treinamento"], fecho: ["eu fecho", "nos fechamos", "a gente fecha", "eu levo", "nos levamos", "eu compro", "nos compramos", "eu contrato", "nos contratamos", "eu topo", "nos topamos", "eu aceito", "fecho", "fechamos", "levo"] }),
    cli("n-melhorar", "{saud} {consegue} {melhorar} {preco}", { saud: SAUDACOES, consegue: ["consegue", "conseguem", "pode", "podem", "da para", "tem como", "seria possivel", "e possivel"], melhorar: ["melhorar", "baixar", "reduzir", "abaixar", "diminuir"], preco: ["o preco", "o valor", "um pouco", "a proposta", "o orcamento", "a mensalidade", "um pouquinho", "o investimento", "a parcela"] }),
    cli("n-pagto", "{saud} {pagto}", { saud: SAUDACOES, pagto: ["quais as formas de pagamento", "qual a condicao de pagamento", "tem condicao especial", "tem condicao melhor", "qual o menor valor que voce faz", "da para dar entrada e parcelar o resto", "pago a vista com desconto", "fecho no pix se tiver desconto", "posso pagar so no mes que vem", "posso pagar dia 10", "qual a condicao para pagamento antecipado", "aceita cartao em 3x", "tem desconto para pagamento a vista"] }),
  ],
};

const CONTRATO: Bloco = {
  etapa: "Contrato", esperado: "avancar",
  resumo: "O cliente aceita e quer fechar (pede contrato, chave Pix, link de pagamento, diz 'vou contratar') ou o vendedor envia contrato, boleto, Pix ou link de assinatura.",
  modelos: [
    cli("c-fechar", "{saud} {vou} {fechar} {fim}", { saud: SAUDACOES, vou: ["vou", "vamos", "quero", "queremos", "podemos", "pode", "bora", "topo"], fechar: ["fechar", "contratar", "comprar", "levar", "assinar", "formalizar", "aceitar", "avancar", "fechar negocio", "fechar o pacote"], fim: ["", "entao", "agora", "hoje", "ainda hoje", "com voces", "ja", "pode ser"] }),
    cli("c-pedido", "{saud} {pode} {gerar} {coisa}", { saud: SAUDACOES, pode: ["pode", "podem", "poderia", "poderiam", "consegue", "conseguem"], gerar: ["emitir", "gerar", "mandar", "enviar", "fazer", "preparar", "criar", "passar"], coisa: ["o contrato", "o boleto", "o pix", "o link de pagamento", "a nota", "o pedido", "a fatura", "a cobranca", "o cadastro", "a ficha de cadastro", "o termo"] }),
    cli("c-pagar", "{saud} {como} {pagar}", { saud: SAUDACOES, como: ["como faco para", "como fazemos para", "onde eu", "como eu", "qual a forma de", "me fala como"], pagar: ["pagar", "contratar", "fechar", "comprar", "assinar", "garantir", "reservar", "fazer o pagamento", "efetuar o pagamento", "assinar o contrato"] }),
    cli("c-pix", "{saud} {qual} {chave}", { saud: SAUDACOES, qual: ["qual a", "me passa a", "manda a", "me manda a", "qual e a", "me envia a", "passa a"], chave: ["chave pix", "chave", "conta para pagamento", "chave pix da empresa", "chave pix do cnpj", "conta para deposito", "chave do pix"] }),
    cli("c-aceito", "{saud} {aceito} {fim}", { saud: SAUDACOES, aceito: ["aceito a proposta", "aceitamos a proposta", "estou de acordo com a proposta", "estamos de acordo", "concordo com as condicoes", "concordo com a proposta", "concordo com os valores", "fico com esse plano", "levo esse modelo", "fico com esse pacote", "vou querer esse plano", "vamos querer o plano", "pode fazer o pedido", "pode abrir a matricula", "pode fazer a reserva", "pode mandar os dados para pagamento", "quero fazer a matricula", "quero fazer a inscricao", "quero fazer o pedido"], fim: ["", "pode mandar", "pode seguir", "vamos em frente", "obrigado", "pfv", "pode ser", "ok"] }),
    ven("c-v-contrato", "{segue} {contrato} {fim}", { segue: ["segue", "segue em anexo", "enviei", "mandei", "encaminhei", "gerei", "emiti", "te enviei", "te mandei", "aqui esta"], contrato: ["o contrato", "o termo", "o link de assinatura", "o link de pagamento", "o boleto", "o pix", "a chave pix", "a fatura", "a cobranca", "a ficha de cadastro", "o checkout"], fim: ["", "para assinatura", "para voce assinar", "no seu email", "para pagamento", "qualquer duvida me chama", "para confirmar", "agora", "para fechar"] }),
    ven("c-v-falta", "{so} {falta} {acao}", { so: ["so", "agora", "basta", "e so", "falta so", "para finalizar"], falta: ["assinar", "falta assinar", "falta o pagamento", "pagar", "enviar o comprovante", "confirmar o pagamento", "assinar o contrato", "mandar o comprovante"], acao: ["", "e ja iniciamos", "e liberamos o acesso", "e ja agendamos", "e fechamos"] }),
  ],
};

const GANHO: Bloco = {
  etapa: "Ganho", esperado: "sugerir_ganho",
  resumo: "Pagamento: o cliente diz que pagou ou manda comprovante, ou o vendedor confirma o recebimento. O sistema só SUGERE Ganho (decisão final é de uma pessoa) porque Ganho vira receita.",
  modelos: [
    cli("g-paguei", "{saud} {paguei} {fim}", { saud: SAUDACOES, paguei: ["paguei", "ja paguei", "acabei de pagar", "pagamento feito", "pagamento efetuado", "pix feito", "pix enviado", "fiz o pix agora", "fiz a transferencia", "realizei o pagamento", "mandei o pix", "transferi agora", "depositei agora", "ja ta pago", "efetuei o pagamento do boleto", "acabei de fazer o deposito", "fiz o pagamento agora", "acabamos de pagar", "pagamos agora"], fim: ["", "pode conferir", "ja caiu?", "obrigado", "segue o comprovante", "confere ai", "pfv", "agora"] }),
    cli("g-comprovante", "{saud} {segue} {comp}", { saud: SAUDACOES, segue: ["segue", "segue o", "anexo", "em anexo", "aqui esta", "aqui o", "olha o", "vai o"], comp: ["comprovante", "comprovante do pix", "comprovante de pagamento", "comprovante da transferencia", "comprovante do deposito", "comprovante do boleto"] }),
    ven("g-v-recebi", "{recebi} {coisa} {fim}", { recebi: ["recebi", "recebemos", "identifiquei", "identificamos", "localizei", "conferi", "ja vi", "vi aqui"], coisa: ["o pagamento", "o pix", "o comprovante", "o deposito", "a transferencia", "o valor", "o boleto", "seu pagamento"], fim: ["", "obrigado", "tudo certo", "ja liberamos", "ja estamos iniciando", "muito obrigado pela confianca", "vamos comecar"] }),
    ven("g-v-conf", "{coisa} {conf} {fim}", { coisa: ["pagamento", "pix", "deposito", "transferencia", "boleto", "valor"], conf: ["confirmado", "recebido", "identificado", "aprovado", "compensado", "creditado", "liquidado", "caiu", "entrou"], fim: ["", "obrigado", "tudo certo", "bem vindo", "vamos comecar", "ja liberamos o acesso"] }),
    ven("g-v-bemvindo", "{bem} {fim}", { bem: ["seja bem vindo", "sejam bem vindos", "bem vindo", "bem vinda", "bem vindos"], fim: ["a familia", "a nossa familia", "ao time", "a nossa equipe", "ao grupo", "aos nossos clientes", "ao clube", "a equipe"] }),
    ven("g-v-obrigado", "{obg} {fim}", { obg: ["obrigado", "muito obrigado", "agradecemos", "agradeco"], fim: ["pela compra", "pela confianca", "pela preferencia", "pela contratacao", "pela escolha", "pela compra e pela confianca", "pelo pagamento", "pela parceria"] }),
  ],
};

const PERDIDO: Bloco = {
  etapa: "Perdido", esperado: "sugerir_perda",
  resumo: "O cliente recusou de vez: não tem interesse, desistiu, fechou com outro, cancelou. O sistema só SUGERE Perdido; uma pessoa confirma.",
  modelos: [
    cli("pe-nao", "{saud} {nao} {fim}", { saud: SAUDACOES, nao: ["nao tenho interesse", "nao temos interesse", "sem interesse", "nao me interessa", "perdi o interesse", "nao quero", "nao preciso", "nao vou querer", "nao vamos querer mais", "nao quero mais", "nao preciso disso", "nao tenho mais interesse", "nao nos interessa"], fim: ["", "obrigado", "no momento", "mais", "agradeco", "por favor", "valeu", "desculpa", "de vez", "agora"] }),
    cli("pe-nao-vou", "{saud} {nao} {verbo} {fim}", { saud: SAUDACOES, nao: ["nao vou", "nao vamos", "nao iremos", "nao pretendo", "nao pretendemos"], verbo: ["contratar", "comprar", "fechar", "seguir", "continuar", "avancar", "levar", "assinar", "adquirir", "aceitar", "prosseguir"], fim: ["", "obrigado", "agora", "mais", "isso", "esse plano", "com voces"] }),
    cli("pe-outro", "{saud} {ja} {fechei} {com}", { saud: SAUDACOES, ja: ["ja", "", "acabei de", "ontem"], fechei: ["fechei", "fechamos", "contratei", "contratamos", "comprei", "compramos", "resolvi", "resolvemos", "peguei", "pegamos"], com: ["com outra empresa", "com outro fornecedor", "com a concorrencia", "com outro profissional", "com outra loja", "com outro escritorio", "em outro lugar", "com outra agencia", "com um concorrente"] }),
    cli("pe-tenho", "{saud} {ja} {tenho} {quem}", { saud: SAUDACOES, ja: ["ja", "ja", "no momento"], tenho: ["tenho", "temos", "possuo", "possuimos"], quem: ["fornecedor", "empresa", "parceiro", "contador", "sistema", "plano", "servico", "solucao", "escritorio", "um fornecedor fixo", "um contador", "uma empresa que atende"] }),
    cli("pe-desisti", "{saud} {desisti}", { saud: SAUDACOES, desisti: ["desisti", "desistimos", "desisti da compra", "desistimos do projeto", "vou desistir", "vamos desistir", "cancelei", "cancelamos", "pode cancelar", "pode cancelar tudo", "cancela o pedido", "cancelem a proposta", "cancele por favor", "quero cancelar"] }),
    cli("pe-caro", "{saud} {caro} {entao} {nao}", { saud: SAUDACOES, caro: ["ficou muito caro", "e muito caro", "caro demais", "esta fora do meu orcamento", "fora do nosso orcamento", "nao cabe no meu orcamento", "nao cabe no nosso orcamento", "nao tenho esse dinheiro", "nao tenho como pagar", "nao temos como pagar", "inviavel pra mim", "nao compensa"], entao: ["entao", "ai", "por isso", "portanto", "dai"], nao: ["nao vou seguir", "vou deixar", "vou desistir", "desisto", "fica para outra", "deixa para la", "deixa pra la", "nao vou querer", "nao vai dar"] }),
  ],
};

const DESQUALIFICADO: Bloco = {
  etapa: "Desqualificado", esperado: "sugerir_desqualificar",
  resumo: "Não é cliente: número errado, não conhece a empresa, quer vaga de emprego, é fornecedor oferecendo serviço, estudante, golpe/spam ou pediu para sair da lista. O sistema só SUGERE Desqualificado.",
  modelos: [
    cli("dq-errado", "{saud} {errado} {fim}", { saud: SAUDACOES, errado: ["numero errado", "contato errado", "foi engano", "deve ser engano", "isso e um engano", "acho que errou o numero", "voce errou de numero", "nao sou essa pessoa", "nao sou eu", "nao sou ele", "nao sou ela", "nao sou dessa empresa", "nao conheco essa empresa", "nao conheco voces", "nao conheco ninguem ai", "nao conheco"], fim: ["", "desculpa", "obrigado", "pfv", "ok", "boa tarde", "bom dia"] }),
    cli("dq-lista", "{saud} {lista} {fim}", { saud: SAUDACOES, lista: ["pode tirar meu numero da lista", "me remove da lista", "me tira da lista", "tire meu contato da lista", "remova meu numero", "descadastra meu numero", "quero sair da lista", "quero parar de receber", "pare de me mandar mensagem", "para de me ligar", "nao me chame mais", "nao me ligue mais", "nao me envie mais nada", "nao me mande mais mensagem", "chega de mensagem", "pode parar de me enviar", "pare de me incomodar", "nao me incomode mais"], fim: ["", "por favor", "obrigado", "pfv", "agora", "de vez", "ja falei"] }),
    cli("dq-vaga", "{saud} {vaga} {fim}", { saud: SAUDACOES, vaga: ["procuro uma vaga de emprego", "estou procurando emprego", "tem vaga de emprego", "quero uma vaga de emprego", "queria uma oportunidade de trabalho", "gostaria de uma vaga de emprego", "busco uma vaga de emprego", "estou buscando uma oportunidade de trabalho", "tem vaga de estagio", "tem vaga de emprego ai", "mando meu curriculo", "segue meu curriculo", "envio o curriculo", "queria enviar meu curriculo", "enviei meu cv", "quero trabalhar com voces", "tem vaga de emprego disponivel"], fim: ["", "para voces", "ai", "pfv", "obrigado", "ai na empresa"] }),
    cli("dq-fornecedor", "{saud} {sou} {quem} {fim}", { saud: SAUDACOES, sou: ["sou", "somos"], quem: ["um fornecedor", "uma fornecedora", "fornecedor de materiais", "representante comercial", "representante", "fabricante", "um fabricante", "fornecedor de embalagens"], fim: ["", "e queria apresentar nossos servicos", "queria falar com o comprador", "gostaria de oferecer", "e tenho uma proposta para voces", "de outra empresa", "de marketing"] }),
    cli("dq-ofereco", "{saud} {ofereco} {coisa}", { saud: SAUDACOES, ofereco: ["ofereco", "oferecemos", "temos uma solucao de", "tenho uma solucao de", "gostaria de apresentar", "queria apresentar", "quero apresentar", "queremos apresentar"], coisa: ["nossos servicos", "meus servicos", "nossos produtos", "meu produto", "nossa solucao", "nossa parceria", "meu portfolio", "marketing digital", "seguros", "consorcios", "sites e aplicativos", "trafego pago"] }),
    cli("dq-estudante", "{saud} {estudante} {fim}", { saud: SAUDACOES, estudante: ["sou estudante", "somos estudantes", "sou aluno", "sou aluna", "sou universitario", "sou universitaria", "sou pesquisador", "sou jornalista", "estou fazendo um trabalho escolar", "e um trabalho da faculdade", "preciso para um tcc", "e uma pesquisa academica", "e para um trabalho de conclusao"], fim: ["", "so quero uma informacao", "e queria uma entrevista", "pfv", "obrigado", "preciso de umas respostas"] }),
    cli("dq-pessoal-afeto", "{saud} {afeto} {compl}", { saud: ["", "oi", "bom dia", "boa tarde", "boa noite", "oi tudo bem", "e ai", "opa", "oie"], afeto: ["meu amor", "amorzinho", "meu bem", "mozao", "benzinho", "minha vida", "meu anjo", "princesa", "meu lindo", "minha linda", "minha gata", "meu gato"], compl: ["ja almocou?", "como foi o dia?", "chegou bem?", "to com saudade", "te amo", "beijo", "dormiu bem?", "ja chegou em casa?", "vai sair hoje?", "ja jantou?", "acordou bem?", "te adoro", "estou com saudade", "ta em casa?", "vai pra casa agora?", "um beijo no coracao", "beijinho", "bjs", "saudade de voce", "bom dia meu bem"] }),
    cli("dq-pessoal-vida", "{saud} {frase} {fim}", { saud: ["", "oi", "e ai", "opa", "bom dia", "boa noite", "fala", "oie"], frase: ["bora tomar uma cerveja hoje", "vamos no churrasco no sabado", "viu o jogo do flamengo ontem", "quem ganhou o jogo", "resultado do jogo de ontem", "vai ter churrasco domingo", "bora sair hoje a noite", "vamos pra balada", "vai no happy hour", "vamos beber alguma coisa", "bora no barzinho", "festa de aniversario do joao sabado", "cha de bebe da maria domingo", "casamento da prima no mes que vem", "o brasileirao ta pegando fogo", "time do coracao perdeu de novo", "viu o jogo do corinthians", "gol do palmeiras ontem foi lindo", "campeonato esta emocionante", "escalacao do time ta fraca"], fim: ["", "kkk", "rs", "hein", "ne", "viu", "kkkk", "😂", "haha", "bjs"] }),
    cli("dq-pessoal-familia", "{saud} {meu} {estado} {fim}", { saud: ["", "oi", "e ai", "opa", "bom dia", "boa noite", "oie", "fala"], meu: ["meu filho", "minha filha", "meu marido", "minha esposa", "minha mae", "meu pai", "meu irmao", "minha irma", "meu tio", "minha tia", "meu primo", "minha prima", "meu cunhado", "minha cunhada", "meu sobrinho", "minha sogra", "meu sogro", "minha namorada", "meu namorado", "meu avo"], estado: ["ta doente", "esta gravida", "foi pra praia", "ganhou um premio", "chegou de viagem", "vai fazer aniversario", "passou no vestibular", "quebrou o braco", "me ligou ontem", "viajou ontem", "teve alta", "ficou noivo", "fez 15 anos", "nasceu ontem", "foi internado", "ficou doente", "esta de ferias", "vai casar", "foi morar fora", "ganhou um cachorro"], fim: ["", "kkk", "rs", "gente", "ne", "viu", "ate que enfim", "que bom", "graças a deus", "nossa"] }),
    cli("dq-pessoal-saude", "{saud} {frase}", { saud: ["", "oi", "bom dia", "e ai", "opa", "boa noite", "oie"], frase: ["estou doente hoje", "to com febre desde ontem", "estou com gripe", "to com dor de cabeca", "estou com dor de barriga", "tenho consulta medica amanha", "consulta no dentista na quinta", "vou fazer exame de sangue", "o pediatra mandou repouso", "preciso buscar as criancas na escola", "tenho reuniao de pais amanha", "vou levar as criancas na natacao", "o boletim do menino chegou", "dever de casa do joao ta dificil", "to com covid", "estou gripado", "me deu uma dor nas costas", "fui no medico hoje", "estou de repouso"] }),
    cli("dq-pessoal-fe", "{saud} {frase}", { saud: ["", "oi", "bom dia", "boa noite", "boa tarde", "ola", "paz do senhor"], frase: ["deus te abencoe", "deus abencoe sua familia", "gloria a deus", "gracas a deus deu tudo certo", "tem culto hoje a noite", "vai na missa domingo", "vou pra igreja agora", "ore por mim", "reze por mim", "estou orando por voce", "santa ceia no domingo", "retiro espiritual no fim de semana", "batismo do meu sobrinho", "paz do senhor irmao", "que deus guarde voce", "vamos orar juntos"] }),
    cli("dq-pessoal-lazer", "{saud} {frase} {fim}", { saud: ["", "oi", "e ai", "opa", "bom dia", "boa noite", "oie"], frase: ["viu a novela ontem", "assistiu a serie nova", "viu o filme que te falei", "olha esse video engracado", "olha essa foto da viagem", "assiste isso aqui", "viu o que aconteceu no bbb", "o capitulo de ontem foi forte", "netflix tem filme novo", "mandou o meme no grupo", "ve esse meme", "viu a fofoca", "ferias na praia foram otimas", "viagem pra bahia foi demais", "foto da familia ficou linda", "estou no sitio com a familia", "na chacara hoje", "voltei do clube agora"], fim: ["", "kkk", "rs", "haha", "😂", "olha so", "nossa", "gente"] }),
    cli("dq-pessoal-dinheiro", "{saud} {frase}", { saud: ["", "oi", "e ai", "opa", "oie"], frase: ["me empresta uns trocados", "me empresta cem reais", "vaquinha do churrasco", "entrei na rifa", "rifa do time", "amigo secreto da familia", "bolao da copa", "me paga o que me deve", "te devo um favor", "me da uma carona ate o centro", "me da carona amanha", "me ajuda na mudanca sabado", "mudanca do meu irmao domingo", "vaquinha pro presente da vovo"] }),
    cli("dq-interna-turno", "{saud} {frase}", { saud: ["", "oi", "gente", "pessoal", "galera", "bom dia", "boa tarde", "e ai", "opa"], frase: ["quem cobre meu turno amanha", "troca de turno na sexta?", "quem vai abrir a loja amanha", "quem fecha o caixa hoje", "a chave da loja ta com voce", "quem vai cobrir meu plantao sabado", "preciso trocar o plantao", "escala da proxima semana saiu", "escala de domingo ta fechada", "abrir o caixa as 8h", "fazer a sangria do caixa", "fechar a loja hoje as 19h", "quem fecha o escritorio hoje", "troca de escala com a maria", "cobrir meu horario na terca", "quem abre o caixa amanha"] }),
    cli("dq-interna-rh", "{saud} {frase}", { saud: ["", "oi", "gente", "pessoal", "galera", "bom dia", "boa tarde", "e ai", "opa"], frase: ["esqueci de bater o ponto", "ajuste de ponto pendente", "banco de horas zerou", "fiz hora extra ontem", "preciso justificar a falta", "o atestado ja foi pro rh", "saiu o holerite", "o contracheque chegou", "a folha de pagamento atrasou", "vale refeicao caiu", "vale transporte do mes", "vou pedir ferias em janeiro", "minhas ferias saem quando", "folga amanha", "rescisao do carlos saiu", "decimo terceiro cai quando", "adiantamento salarial", "exame admissional marcado", "folha de ponto assinada", "ponto eletronico fora do ar"] }),
    cli("dq-interna-chefe", "{saud} {quem} {fez}", { saud: ["", "oi", "gente", "pessoal", "galera", "bom dia", "e ai"], quem: ["o chefe", "a chefe", "o gerente", "a gerente", "o diretor", "a diretora", "o supervisor", "a supervisora", "o coordenador", "o dono", "o patrao", "a patroa"], fez: ["pediu o relatorio", "mandou avisar", "quer falar com voce", "chamou a gente", "esta procurando voce", "cobrou o fechamento", "reclamou do atraso", "liberou a folga", "aprovou as ferias", "autorizou a hora extra", "passou aqui agora", "disse que nao vem hoje"] }),
    cli("dq-interna-reuniao", "{saud} {frase}", { saud: ["", "oi", "gente", "pessoal", "galera", "bom dia", "e ai"], frase: ["reuniao da equipe as 14h", "reuniao do time amanha cedo", "daily as 9h", "daily do time", "reuniao interna sexta", "alinhamento interno hoje", "reuniao com a diretoria amanha", "retro do time quinta", "planning da semana", "reuniao de lideranca as 16h", "alinhamento do time comercial", "reuniao da gerencia na segunda", "reuniao de equipe cancelada", "adiaram a reuniao da equipe"] }),
    cli("dq-interna-metas", "{saud} {frase}", { saud: ["", "oi", "gente", "pessoal", "galera", "bom dia", "e ai"], frase: ["bati a meta do mes", "batemos a meta da semana", "ranking de vendas saiu", "minha comissao atrasou", "comissao do mes caiu", "relatorio do mes pronto", "relatorio semanal enviado", "planilha de metas atualizada", "planilha de escala atualizada", "treinamento interno amanha", "onboarding da equipe nova", "apresentacao interna sexta", "meta do time ta dificil", "relatorio de vendas atrasou"] }),
    cli("dq-interna-colegas", "{saud} {frase}", { saud: ["", "oi", "gente", "pessoal", "galera", "bom dia", "e ai"], frase: ["almoco da equipe sexta", "confraternizacao da empresa dia 20", "amigo secreto da empresa", "festa da empresa sabado", "grupo da equipe esta parado", "o pessoal do trabalho vai sair hoje", "galera do trabalho vai no happy hour", "meu colega de trabalho faltou", "minha colega esta de ferias", "grupo do trabalho bombando", "colegas de trabalho vao no churrasco", "pessoal do financeiro esta de folga", "o pessoal do ti resolveu", "setor de compras avisou", "equipe do comercial viajou", "o pessoal da logistica atrasou"] }),
    cli("dq-interna-sistema", "{saud} {frase}", { saud: ["", "oi", "gente", "pessoal", "galera", "bom dia", "e ai"], frase: ["o sistema caiu aqui", "o sistema travou de novo", "o sistema esta fora do ar", "a internet caiu", "a internet ta ruim aqui", "a impressora nao funciona", "o computador travou", "o wifi caiu", "a maquininha caiu", "a maquininha nao funciona", "o ar condicionado quebrou", "faltou luz aqui", "o elevador parou", "o sistema ficou lento hoje", "a luz acabou na loja"] }),
    cli("dq-golpe", "{saud} {golpe} {fim}", { saud: SAUDACOES, golpe: ["isso e golpe", "isso e spam", "voces sao golpistas", "e fraude", "vou denunciar", "vou bloquear voces", "e um trote", "foi so brincadeira", "era pegadinha", "so estava curiosando", "foi so curiosidade", "foi por curiosidade", "so estava testando"], fim: ["", "obrigado", "pfv", "ok", "ja avisei"] }),
  ],
};

const NOVO_LEAD_RAPIDO: Bloco = { ...NOVO_LEAD, resumo: NOVO_LEAD.resumo + " No funil rápido, perguntas de interesse ('como funciona', 'vi o anúncio') também deixam o lead aqui, porque não existe etapa de qualificação." };
const NOVO_LEAD_INTERESSE: Modelo[] = QUALIFICACAO.modelos;

const ORCAMENTO: Bloco = {
  etapa: "Orçamento", esperado: "avancar",
  resumo: "O cliente pede preço ou orçamento, ou lista o que quer comprar e quanto ('quero 10 caixas de...'); o vendedor envia o orçamento. É a etapa central do funil rápido.",
  modelos: [
    ...PROPOSTA.modelos,
    cli("o-item", "{saud} {quero} {qtd} {item} {fim}", { saud: SAUDACOES, quero: ["quero", "queria", "preciso de", "vou querer", "gostaria de", "me ve", "separa", "reserva", "queremos", "precisamos de"], qtd: ["2", "3", "5", "10", "12", "20", "30", "50", "100", "200", "meia duzia de", "uma duzia de", "duas", "tres", "quatro", "dez"], item: ITEM, fim: ["", "para amanha", "para essa semana", "com entrega", "para retirar", "para o dia 20", "para segunda", "para o evento"] }),
    cli("o-qtd", "{saud} {qtd} {item} {fim}", { saud: SAUDACOES, qtd: ["2", "5", "10", "15", "20", "30", "40", "50", "100", "250"], item: ITEM, fim: ["", "de", "do mesmo modelo", "iguais", "para entrega", "para sexta", "pra hoje", "azul", "brancas", "tamanho m", "tamanho g"] }),
    cli("o-orc-de", "{saud} {orc} {de} {coisa}", { saud: SAUDACOES, orc: ["orcamento", "cotacao", "preco", "valor"], de: ["de", "para", "pra"], coisa: ["20 caixas", "10 metros", "uma instalacao", "3 unidades", "100 pecas", "uma obra", "2 placas", "um banner", "50 kits", "um evento", "meio milheiro", "5 mudas"] }),
  ],
};

const REPESCAGEM: Bloco = {
  etapa: "Repescagem", esperado: "avancar",
  resumo: "O cliente sumiu ou adiou depois do orçamento: 'vou ver e te falo', 'depois eu volto', ou o vendedor volta a chamar ('ainda tem interesse?'). Fica na Repescagem até responder.",
  modelos: [...FOLLOW_UP.modelos],
};


// ───────────────────────── atividades (Ligação, E-mail, Reunião, Outro) ─────────────────────────
// Cada modelo de atividade vira vários, um por tipo de prazo (hoje, amanhã, dia da semana, em N dias, com hora...),
// para conferir também QUANDO a atividade deve acontecer.
const PRAZOS: { tipo: TipoPrazo; itens: string[] }[] = [
  { tipo: "hoje", itens: ["hoje", "ainda hoje", "hoje a tarde", "hoje de manha", "hoje a noite", "hoje no fim do dia"] },
  { tipo: "agora", itens: ["agora", "agora mesmo", "neste momento"] },
  { tipo: "mais_tarde", itens: ["mais tarde", "daqui a pouco", "logo mais", "em instantes"] },
  { tipo: "amanha", itens: ["amanha", "amanha cedo", "amanha de manha", "amanha a tarde", "amanha logo cedo", "amanha no fim do dia"] },
  { tipo: "depois_de_amanha", itens: ["depois de amanha", "depois de amanha cedo", "depois de amanha a tarde"] },
  { tipo: "dia_da_semana", itens: ["na segunda", "na terca", "na quarta", "na quinta", "na sexta", "no sabado", "segunda feira", "terca feira", "quarta feira", "quinta feira", "sexta feira", "na segunda de manha", "na sexta a tarde", "quinta de manha", "na quarta a noite"] },
  { tipo: "semana_que_vem", itens: ["semana que vem", "na semana que vem", "na proxima semana", "proxima semana", "semana que vem de manha"] },
  { tipo: "mes_que_vem", itens: ["mes que vem", "no mes que vem", "no proximo mes", "proximo mes"] },
  { tipo: "dia_do_mes", itens: ["dia 5", "dia 10", "dia 15", "dia 20", "dia 25", "dia 30", "no dia 12", "no dia 8", "dia 3", "dia 18", "no dia 22", "dia 28"] },
  { tipo: "em_dias", itens: ["em 2 dias", "em 3 dias", "em uns 5 dias", "daqui a 3 dias", "daqui a 7 dias", "em 10 dias", "em 15 dias", "daqui a 15 dias", "em dois dias", "em tres dias", "daqui a dois dias", "em 20 dias"] },
  { tipo: "em_semanas", itens: ["em 2 semanas", "daqui a 2 semanas", "em 3 semanas", "em duas semanas", "daqui a 3 semanas", "em uma semana", "daqui a uma semana"] },
  { tipo: "em_meses", itens: ["em 2 meses", "daqui a 3 meses", "em 6 meses", "em um mes", "daqui a um mes", "em tres meses", "daqui a seis meses"] },
];
const HORAS: [string, string][] = [["8h", "08:00"], ["9h", "09:00"], ["10h30", "10:30"], ["11h", "11:00"], ["14h", "14:00"], ["15h", "15:00"], ["16h30", "16:30"], ["17h", "17:00"], ["meio dia", "12:00"], ["13h30", "13:30"]];
const DIAS_HORA: { tipo: TipoPrazo; dia: string }[] = [{ tipo: "hoje", dia: "hoje" }, { tipo: "amanha", dia: "amanha" }, { tipo: "dia_da_semana", dia: "na sexta" }, { tipo: "dia_da_semana", dia: "na terca" }, { tipo: "dia_do_mes", dia: "dia 15" }];

/** Um molde com {quando} vira um modelo por tipo de prazo (+ um sem prazo + alguns com hora). */
function comPrazos(id: string, autor: Autor, molde: string, espacos: Record<string, string[]>, opcoes: { semPrazo?: boolean; horas?: boolean; tipos?: TipoPrazo[] } = {}): Modelo[] {
  const out: Modelo[] = [];
  for (const pz of PRAZOS) {
    if (opcoes.tipos && !opcoes.tipos.includes(pz.tipo)) continue;
    out.push({ id: `${id}@${pz.tipo}`, autor, molde, espacos: { ...espacos, quando: pz.itens }, prazo: { tipo: pz.tipo } });
  }
  if (opcoes.semPrazo !== false) out.push({ id: `${id}@sem-prazo`, autor, molde, espacos: { ...espacos, quando: [""] } });
  if (opcoes.horas !== false) {
    for (const d of DIAS_HORA) for (const [h, hh] of HORAS.slice(0, 5)) {
      out.push({ id: `${id}@hora-${d.tipo}-${h.replace(/\W/g, "")}`, autor, molde, espacos: { ...espacos, quando: [`${d.dia} as ${h}`, `${d.dia} ${h === "meio dia" ? "ao" : "as"} ${h}`] }, prazo: { tipo: d.tipo, hora: hh } });
    }
  }
  return out;
}
const SAUD2 = ["", "oi", "ola", "bom dia", "boa tarde", "boa noite", "opa", "e ai", "oie", "oi tudo bem"];
const OBJ_EMAIL = ["a proposta", "o orcamento", "as informacoes", "o contrato", "o material", "os detalhes", "a tabela", "o catalogo", "a cotacao", "a apresentacao", "os valores", "o resumo", "o link", "o boleto", "a nota fiscal"];
const POR_EMAIL = ["por email", "por e mail", "no email", "pelo email", "via email", "por gmail", "no meu email", "no seu email", "por e-mail", "no e-mail"];
const OBJ_ENVIAR = ["a proposta", "o orcamento", "a cotacao", "a simulacao", "a tabela", "o catalogo", "o material", "a apresentacao", "o contrato", "o boleto", "o link de pagamento", "os valores", "o cronograma", "o termo", "a minuta", "a fatura", "a chave pix", "os dados para pagamento"];

const AT_LIGACAO: Bloco = {
  etapa: "Atividade — Ligação", esperado: "manter", atividade: { tipo: "Ligação", responsavel: "vendedor" },
  resumo: "O cliente pede que liguem ou o vendedor promete ligar. A atividade é do vendedor, tipo Ligação, com o prazo que a fala trouxer (hoje, amanhã, dia da semana, dia do mês, em N dias, com hora).",
  modelos: [
    ...comPrazos("al-cliente-pede", "cliente", "{saud} {pede} {quando}", { saud: SAUD2, pede: ["me liga", "me ligue", "pode me ligar", "podem me ligar", "consegue me ligar", "liga para mim", "ligue para mim", "me telefona", "pode ligar", "podem ligar", "me da uma ligada", "da uma ligada", "me liguem", "me retorna por telefone", "retorna a ligacao", "prefiro ligacao", "quero uma ligacao", "me da um toque"] }),
    ...comPrazos("al-vendedor-promete", "vendedor", "{saud} {liga} {quando}", { saud: SAUD2, liga: ["te ligo", "vou te ligar", "ligo para voce", "ligo pra voce", "te telefono", "vou te telefonar", "ligarei", "te dou uma ligada", "estarei ligando", "vou ligar", "te dou um toque", "retorno a ligacao"] }),
  ],
};
const AT_EMAIL: Bloco = {
  etapa: "Atividade — E-mail", esperado: "manter", atividade: { tipo: "E-mail", responsavel: "vendedor" },
  resumo: "O cliente pede que mandem algo por e-mail ou o vendedor promete enviar por e-mail. A atividade é do vendedor, tipo E-mail, com o prazo da fala.",
  modelos: [
    ...comPrazos("ae-cliente-pede", "cliente", "{saud} {manda} {obj} {via} {quando}", { saud: SAUD2, manda: ["manda", "mande", "envia", "envie", "pode mandar", "pode enviar", "podem mandar", "podem enviar", "me manda", "me envie", "me envia", "me mande", "encaminha", "encaminhe"], obj: OBJ_EMAIL, via: POR_EMAIL }),
    ...comPrazos("ae-vendedor-promete", "vendedor", "{saud} {vou} {obj} {via} {quando}", { saud: SAUD2, vou: ["vou enviar", "vou mandar", "irei enviar", "ja vou enviar", "vou te enviar", "vou te mandar", "te envio", "te mando", "vou encaminhar", "te encaminho", "estarei enviando", "estou enviando"], obj: OBJ_EMAIL, via: POR_EMAIL }),
  ],
};
const AT_REUNIAO: Bloco = {
  etapa: "Atividade — Reunião", esperado: "manter", atividade: { tipo: "Reunião", responsavel: "vendedor" },
  resumo: "O cliente pede reunião, call, apresentação ou visita, ou o vendedor marca/confirma. A atividade é do vendedor, tipo Reunião, com dia e hora.",
  modelos: [
    ...comPrazos("ar-cliente-pede", "cliente", "{saud} {quero} {marcar} {uma} {quando}", { saud: SAUD2, quero: ["quero", "queria", "gostaria de", "preciso", "podemos", "vamos", "bora", "seria possivel", "da pra", "queremos", "gostariamos de", "precisamos"], marcar: ["marcar", "agendar", "combinar", "fazer", "ter", "definir", "alinhar"], uma: ["uma reuniao", "uma call", "uma videochamada", "um bate papo", "uma conversa", "uma apresentacao", "uma demonstracao"] }),
    ...comPrazos("ar-cliente-visita", "cliente", "{saud} {pode} {visita} {quando}", { saud: SAUD2, pode: ["pode", "podem", "poderia", "poderiam"], visita: ["vir aqui na empresa", "passar aqui na minha loja", "aparecer aqui no escritorio", "vir aqui na fabrica", "passar aqui na clinica", "aparecer aqui na nossa unidade"] }),
    ...comPrazos("ar-vendedor-marca", "vendedor", "{ok} {reuniao} {quando}", { ok: ["perfeito", "combinado", "otimo", "fechado", "confirmado", "beleza", "ok", "certo"], reuniao: ["reuniao marcada para", "reuniao agendada para", "ficou agendado para", "ficou marcado para", "agendei para", "marquei para", "confirmei para", "visita agendada para", "call marcada para", "te espero", "nos vemos", "nos falamos"] }, { tipos: ["hoje", "amanha", "depois_de_amanha", "dia_da_semana", "semana_que_vem", "dia_do_mes"], semPrazo: false }),
    ...comPrazos("ar-vendedor-visita", "vendedor", "{saud} {visita} {quando}", { saud: SAUD2, visita: ["passo ai", "vou ai", "vou ate ai", "vou visitar voces", "vou passar ai", "passarei ai", "estarei ai", "chego ai", "faco uma visita", "fazemos uma visita"] }),
  ],
};
const AT_PROPOSTA: Bloco = {
  etapa: "Atividade — Outro (proposta/orçamento)", esperado: "manter", atividade: { tipo: "Outro", responsavel: "vendedor" },
  resumo: "O cliente pede preço, orçamento ou proposta, ou o vendedor promete enviar valores. Vira atividade Outro do vendedor (“Enviar proposta/orçamento”), com prazo.",
  modelos: [
    ...comPrazos("ap-cliente-pede", "cliente", "{saud} {pede} {obj} {quando}", { saud: SAUD2, pede: ["me manda", "me mande", "me envia", "me envie", "pode me mandar", "pode me enviar", "podem me enviar", "preciso de", "quero", "queria", "gostaria de"], obj: ["um orcamento", "uma proposta", "uma cotacao", "uma simulacao", "a tabela de precos", "a lista de precos", "os valores"] }),
    ...comPrazos("ap-vendedor-promete", "vendedor", "{saud} {vou} {obj} {quando}", { saud: SAUD2, vou: ["vou te enviar", "vou te mandar", "vou enviar", "vou mandar", "vou preparar", "vou montar", "vou fazer", "te envio", "te mando", "te passo", "te encaminho", "irei enviar", "ja vou te enviar"], obj: OBJ_ENVIAR.slice(0, 8) }),
  ],
};
const AT_CONTRATO: Bloco = {
  etapa: "Atividade — Outro (contrato/pagamento)", esperado: "manter", atividade: { tipo: "Outro", responsavel: "vendedor" },
  resumo: "O cliente quer fechar (pede contrato, boleto, Pix) ou avisa quando vai pagar; o vendedor promete enviar contrato ou dados. Vira atividade Outro do vendedor, com prazo.",
  modelos: [
    ...comPrazos("ac-cliente-pede", "cliente", "{saud} {pode} {obj} {quando}", { saud: SAUD2, pode: ["pode gerar", "podem gerar", "pode mandar", "podem mandar", "manda", "mande", "envia", "envie", "emite", "emita", "pode emitir"], obj: ["o contrato", "o boleto", "o pix", "a chave pix", "o link de pagamento", "a nota fiscal", "a fatura", "o termo", "os dados para pagamento"] }),
    ...comPrazos("ac-cliente-paga", "cliente", "{saud} {pago} {quando}", { saud: SAUD2, pago: ["vou pagar", "vamos pagar", "pago", "pagamos", "faco o pix", "fazemos o pix", "deposito", "depositamos", "transfiro", "transferimos", "quito", "quitamos", "acerto", "acertamos"] }, { tipos: ["hoje", "amanha", "depois_de_amanha", "dia_da_semana", "semana_que_vem", "mes_que_vem", "dia_do_mes", "em_dias"], semPrazo: false }),
    ...comPrazos("ac-vendedor-promete", "vendedor", "{saud} {vou} {obj} {quando}", { saud: SAUD2, vou: ["vou te enviar", "vou te mandar", "vou enviar", "vou mandar", "vou gerar", "te envio", "te mando", "te passo", "te encaminho", "ja vou te enviar"], obj: ["o contrato", "o boleto", "o link de pagamento", "a chave pix", "os dados para pagamento", "a minuta", "o termo", "a fatura"] }),
  ],
};
const AT_RETORNO: Bloco = {
  etapa: "Atividade — Outro (retorno/follow-up)", esperado: "manter", atividade: { tipo: "Outro", responsavel: "vendedor" },
  resumo: "O cliente adia com data (“me chama semana que vem”), o vendedor promete retornar, verificar com outro setor ou acompanhar. Vira atividade Outro com prazo; quando é o cliente quem vai voltar, o responsável é o cliente.",
  modelos: [
    ...comPrazos("ar2-cliente-chama", "cliente", "{saud} {chama} {quando}", { saud: SAUD2, chama: ["me chama", "me chame", "me procura", "me procure", "me avisa", "me contata", "me contate", "volta a falar comigo", "entra em contato comigo"] }, { semPrazo: false, tipos: ["mais_tarde", "amanha", "semana_que_vem", "mes_que_vem", "dia_do_mes", "em_dias", "em_semanas", "dia_da_semana"] }),
    ...comPrazos("ar2-vendedor-retorna", "vendedor", "{saud} {retorno} {quando}", { saud: SAUD2, retorno: ["te retorno", "te dou retorno", "volto a falar", "retorno para voce", "retorno pra voce", "te aviso", "entro em contato", "te procuro", "volto a te chamar", "te respondo", "te trago uma resposta", "te passo um posicionamento"] }),
    ...comPrazos("ar2-vendedor-verifica", "vendedor", "{saud} {vou} {com} e te retorno {quando}", { saud: SAUD2, vou: ["vou verificar", "vou conferir", "vou checar", "vou consultar", "vou confirmar", "vou alinhar", "vou levantar"], com: ["com o estoque", "com o financeiro", "com a diretoria", "com o gerente", "com a producao", "com a logistica", "com o juridico", "com a equipe", "com o time", "com o setor responsavel"] }),
  ],
};
const AT_CLIENTE_VOLTA: Bloco = {
  etapa: "Atividade — Outro (cliente vai retornar)", esperado: "manter", atividade: { tipo: "Outro", responsavel: "cliente" },
  resumo: "O cliente diz que vai voltar a falar numa data (“eu te retorno semana que vem”). A atividade fica como Outro, com o cliente como responsável, para o vendedor acompanhar e cobrar se passar do prazo.",
  modelos: [
    ...comPrazos("acv-cliente-volta", "cliente", "{saud} {volta} {quando}", { saud: SAUD2, volta: ["eu te retorno", "te retorno", "te falo", "eu te falo", "te aviso", "eu te aviso", "te chamo", "eu te chamo", "te procuro", "eu te procuro", "dou retorno", "eu volto", "volto a falar", "entro em contato"] }, { semPrazo: false, tipos: ["mais_tarde", "amanha", "semana_que_vem", "mes_que_vem", "dia_do_mes", "em_dias", "em_semanas", "dia_da_semana", "hoje"] }),
  ],
};
const ATIVIDADES: Bloco[] = [AT_LIGACAO, AT_EMAIL, AT_REUNIAO, AT_PROPOSTA, AT_CONTRATO, AT_RETORNO, AT_CLIENTE_VOLTA];

const sistemaGanho = (b: Bloco): Bloco => ({ ...b, modelos: b.modelos.slice() });

export const FUNIS = {
  consultivo: {
    titulo: "Vendas Consultivas",
    atividades: ATIVIDADES,
    etapas: ["Novo Lead", "Qualificação", "Diagnóstico", "Reunião / Apresentação", "Proposta", "Follow-Up", "Negociação", "Contrato", "Ganho", "Perdido", "Desqualificado"],
    blocos: [NOVO_LEAD, QUALIFICACAO, DIAGNOSTICO, REUNIAO, PROPOSTA, FOLLOW_UP, NEGOCIACAO, CONTRATO, GANHO, PERDIDO, DESQUALIFICADO],
  },
  rapido: {
    titulo: "Vendas Rápidas",
    atividades: ATIVIDADES,
    etapas: ["Novo Lead", "Orçamento", "Repescagem", "Ganho", "Perdido", "Desqualificado"],
    blocos: [{ ...NOVO_LEAD_RAPIDO, modelos: [...NOVO_LEAD.modelos, ...NOVO_LEAD_INTERESSE] }, ORCAMENTO, REPESCAGEM, sistemaGanho(GANHO), sistemaGanho(PERDIDO), sistemaGanho(DESQUALIFICADO)],
  },
} as const;

export type ChaveFunil = keyof typeof FUNIS;

// ───────────────────────── gerador ─────────────────────────
function hash(n: number): number { let x = (n ^ 0x9e3779b9) >>> 0; x = Math.imul(x ^ (x >>> 16), 0x85ebca6b) >>> 0; x = Math.imul(x ^ (x >>> 13), 0xc2b2ae35) >>> 0; return (x ^ (x >>> 16)) >>> 0; }
const PRIMOS = [7919, 104729, 1299709, 15485863, 32452843];

function total(esp: Record<string, string[]>, molde: string): { chaves: string[]; tamanhos: number[]; total: number } {
  const chaves = [...new Set([...molde.matchAll(/\{(\w+)\}/g)].map((x) => x[1]))];
  const tamanhos = chaves.map((c) => (esp[c] ?? [""]).length);
  return { chaves, tamanhos, total: tamanhos.reduce((a, b) => a * b, 1) };
}

/** Quantas frases-base o modelo consegue formar (antes de saudação/ruído). */
export const combinacoes = (mo: Modelo): number => total(mo.espacos, mo.molde).total;

function montar(mo: Modelo, idx: number): string {
  const { chaves, tamanhos, total: t } = total(mo.espacos, mo.molde);
  const passo = PRIMOS.find((p) => t % p !== 0) ?? 1;
  let r = (idx * passo) % t;
  const valores: Record<string, string> = {};
  for (let i = 0; i < chaves.length; i++) { valores[chaves[i]] = (mo.espacos[chaves[i]] ?? [""])[r % tamanhos[i]]; r = Math.floor(r / tamanhos[i]); }
  return mo.molde.replace(/\{(\w+)\}/g, (_, k) => valores[k]).replace(/\s+/g, " ").replace(/\s+([?!.,])/g, "$1").trim();
}

const ABREV: [RegExp, string][] = [[/\bvoce\b/g, "vc"], [/\bvoces\b/g, "vcs"], [/\bque\b/g, "q"], [/\bnao\b/g, "n"], [/\bpara\b/g, "pra"], [/\bpor favor\b/g, "pfv"], [/\bobrigado\b/g, "obg"], [/\borcamento\b/g, "orc"], [/\btambem\b/g, "tbm"], [/\bcomo\b/g, "cm"]];
const SEM_ACENTO = (t: string) => t.normalize("NFD").replace(/[\u0300-\u036f]/g, "");
const TRANSFORMA: ((t: string) => string)[] = [
  (t) => t, (t) => t, (t) => t, (t) => t.toUpperCase(), (t) => ABREV.reduce((a, [re, to]) => a.replace(re, to), t), (t) => t.replace(/[,.?!]/g, ""),
  (t) => t.charAt(0).toUpperCase() + t.slice(1), (t) => t.replace(/\b(\w*?)([aeiou])\b/, "$1$2$2$2"), (t) => SEM_ACENTO(t),
  (t) => ABREV.reduce((a, [re, to]) => a.replace(re, to), t).toUpperCase(),
];
const ABRE = ["", "", "", "oi, ", "ola, ", "bom dia, ", "boa tarde, ", "boa noite, ", "opa, ", "e ai, ", "oi! ", "ola! ", "oi tudo bem? ", "ola tudo bem, ", "fala, ", "hey, ", "oie, ", "salve, ", "bom dia! ", "boa tarde! ", "ei, ", "oi gente, ", "oii "];
const FECHA = ["", "", "", " 😊", " 🙏", " 👍", " kkk", " rs", "!", "...", " 😉", " ✅", " 🙌", " por favor", " pfv", " obrigado", " valeu", " ok?", " desde ja agradeco", " obg", " tmj", " tudo bem", " 😅", " 🤝", " blz"];
function ruido(texto: string, h: number): string {
  const t = ABRE[h % ABRE.length] + texto + FECHA[(h >>> 7) % FECHA.length];
  return TRANSFORMA[(h >>> 14) % TRANSFORMA.length](t);
}

/** Gera até `alvo` cenários distintos (distintos depois de tirar acento, caixa e pontuação) para o bloco. */
export function gerarBloco(b: Bloco, alvo: number, semente = 1): Cenario[] {
  const vistos = new Set<string>();
  const out: Cenario[] = [];
  const porModelo = Math.ceil(alvo / b.modelos.length);
  const sobras: Modelo[] = [];
  for (const mo of b.modelos) {
    let feitos = 0;
    for (let i = 0; i < porModelo * 12 && feitos < porModelo; i++) {
      const h = hash(semente * 7919 + i * 31 + mo.id.length * 17 + mo.id.charCodeAt(0));
      let texto = montar(mo, i);
      texto = ruido(texto, h);
      const k = normalizar(texto);
      if (!k || vistos.has(mo.id + "|" + k) || vistos.has(k)) continue;
      vistos.add(k);
      out.push({ texto, autor: mo.autor, contexto: mo.contexto ? [mo.contexto] : undefined, modelo: mo.id, prazo: mo.prazo });
      feitos++;
    }
    if (feitos < porModelo) sobras.push(mo);
  }
  // modelos pequenos não chegam na cota: os grandes completam
  const grandes = b.modelos.filter((x) => !sobras.includes(x));
  for (let rodada = 1; out.length < alvo && grandes.length && rodada < 40; rodada++) {
    for (const mo of grandes) {
      for (let i = porModelo * 12 * rodada; i < porModelo * 12 * (rodada + 1) && out.length < alvo; i++) {
        const h = hash(semente * 104729 + i * 13 + mo.id.length);
        const texto = ruido(montar(mo, i), h);
        const k = normalizar(texto);
        if (!k || vistos.has(k)) continue;
        vistos.add(k);
        out.push({ texto, autor: mo.autor, contexto: mo.contexto ? [mo.contexto] : undefined, modelo: mo.id, prazo: mo.prazo });
      }
    }
  }
  return out.slice(0, alvo);
}

// ───────────────────────── negativos: nada disso deve mover o lead ─────────────────────────
export const NEUTROS: Modelo[] = [
  cli("neutro-papo", "{saud} {frase}", {
    saud: SAUDACOES,
    frase: ["ok", "obrigado", "valeu", "kkk", "kkkkk", "blz", "tudo certo", "recebi", "visto", "certo", "entendi", "show de bola", "onde fica a loja", "qual o endereco", "que horas voces abrem", "feliz natal", "feliz ano novo", "parabens pelo trabalho", "obrigada pela atencao", "voce e de que cidade", "preciso de ajuda com a minha senha", "meu pedido ainda nao chegou", "o produto veio com defeito", "quero trocar o produto", "qual o prazo de entrega do meu pedido", "como acompanho minha entrega", "ja recebi muito obrigado", "o suporte nao responde", "estou sem internet aqui", "boa semana", "bom fim de semana", "parabens pela empresa", "ate logo", "tchau", "falou", "abraco", "ate mais", "ate amanha", "bom descanso", "tenha um bom dia", "boa sorte", "fica com deus"],
  }),
  cli("neutro-negado", "{saud} {neg}", {
    saud: SAUDACOES,
    neg: ["nunca paguei isso", "nao paguei ainda", "ainda nao paguei", "nao preciso parcelar", "nao quero desconto quero o produto", "ainda nao fechei", "nao fechei nada ainda", "ainda nao decidi", "nao recebi o boleto ainda", "nao vi o contrato ainda", "nao recebi a proposta", "ainda nao recebi o orcamento", "nao assinei ainda", "nao marquei nada ainda"],
  }),
  ven("neutro-vend", "{saud} {frase}", {
    saud: ["", "oi", "ola", "bom dia", "boa tarde", "boa noite", "tudo bem?"],
    frase: ["como posso ajudar", "em que posso ajudar", "seja bem vindo", "um momento por favor", "ja vou verificar", "vou olhar aqui", "estou verificando", "so um instante", "obrigado pelo contato", "fico a disposicao", "qualquer coisa estou por aqui", "um minutinho", "ja te respondo", "pode me dizer seu nome", "qual o seu nome", "de qual cidade voce fala", "como conheceu a gente", "tudo bem com voce", "que bom falar com voce", "vou conferir e ja volto", "nosso horario e de segunda a sexta das 8h as 18h", "estamos na rua principal numero 100", "o endereco e rua das flores", "foi um prazer"],
  }),
];

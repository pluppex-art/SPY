// Classificador de etapa do funil por regra (sem IA). Lê as últimas mensagens de uma conversa de WhatsApp,
// reconhece "eventos" de venda (pediu preço, quer reunião, proposta enviada, fechou...) e diz em qual tipo de etapa o lead deveria estar.
// Os padrões são escritos como gramática: cada padrão cobre muitas formas de dizer a mesma coisa (veja tests/servidor/cenariosEtapa.ts).
// Quando nenhum padrão basta, o resultado é "duvida" e quem decide é a IA (revisão depois de gravar o lead).
// Sem dependências: pode ser testado sozinho e copiado para o n8n sem mudanças.

export type Autor = "cliente" | "vendedor";

export type Evento =
  | "interesse" // quer saber mais, viu o anúncio
  | "pediu_preco" // pediu valor, orçamento ou proposta
  | "quer_reuniao" // pediu reunião, ligação, horário
  | "reuniao_marcada" // reunião combinada (vendedor confirmou ou cliente aceitou a oferta)
  | "proposta_enviada" // vendedor mandou valores, proposta ou orçamento
  | "negociando" // desconto, parcelamento, concorrente, "está caro"
  | "quer_fechar" // aceitou, quer contratar, pediu contrato ou chave pix
  | "contrato_enviado" // vendedor mandou contrato, link de pagamento ou pix
  | "pagou" // cliente disse que pagou ou mandou comprovante
  | "pagamento_recebido" // vendedor confirmou o recebimento
  | "retornar_depois" // vou pensar, me chama depois
  | "sem_interesse" // desistiu: caro demais, fechou com outro, não quer mais
  | "desqualifica" // número errado, vaga de emprego, fornecedor oferecendo serviço, pediu para sair da lista
  | "descreve_necessidade" // conta o negócio, o problema ou a meta (diagnóstico)
  | "pedido_item" // lista o que quer comprar e quanto (pedido para orçamento)
  | "cobrou_retorno" // o vendedor cobrando resposta ("conseguiu ver a proposta?")
  | "conversa_pessoal" // papo de família, amigos, namoro, igreja, futebol: não é cliente
  | "conversa_interna"; // papo de colegas de trabalho (escala, ponto, chefe, RH): não é cliente

type EventoInterno = Evento | "oferece_reuniao" | "oferece_proposta" | "oferece_contrato";

export type TipoEtapa = "entrada" | "qualificacao" | "diagnostico" | "reuniao" | "proposta" | "negociacao" | "followup" | "contrato" | "ganho" | "perdido";

export type Mensagem = { autor: Autor; texto: string };

export type Sinal = { evento: Evento; autor: Autor; peso: number; trecho: string; indice: number };

// ───────────────────────── normalização ─────────────────────────

const ABREVIACOES: Record<string, string> = {
  vc: "voce", vcs: "voces", voc: "voce", tbm: "tambem", tb: "tambem", pq: "porque", porq: "porque", q: "que", n: "nao", nn: "nao", naum: "nao",
  blz: "beleza", obg: "obrigado", obgd: "obrigado", obrigada: "obrigado", vlw: "valeu", pfv: "por favor", pf: "por favor", plmdds: "por favor", pls: "por favor",
  orc: "orcamento", orcamentos: "orcamento", hrs: "horas", hr: "hora", hs: "horas", amanha: "amanha", dps: "depois", msm: "mesmo", mt: "muito", mto: "muito",
  qdo: "quando", qnd: "quando", qto: "quanto", qnto: "quanto", qual: "qual", cmg: "comigo", cm: "como", td: "tudo", tds: "todos", ctt: "contato", info: "informacao", infos: "informacoes",
  rs: "rs", pix: "pix", tá: "ta", ta: "ta", pra: "para", pro: "para", num: "num", p: "para", c: "com", s: "sim", ss: "sim", sim: "sim", fds: "fim de semana",
  reuniao: "reuniao", reuniaozinha: "reuniao", ligaçao: "ligacao", agr: "agora", hj: "hoje", amanhã: "amanha", mes: "mes", mês: "mes", semana: "semana", cnpj: "cnpj",
};

export function normalizar(texto: string): string {
  let t = String(texto ?? "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
  t = t.replace(/https?:\/\/\S+|www\.\S+/g, " link ");
  t = t.replace(/r\$\s*/g, "rs ");
  t = t.replace(/(\d)\.(?=\d{3}(?!\d))/g, "$1"); // 1.500 -> 1500
  t = t.replace(/(.)\1{2,}/g, "$1"); // "querooo" -> "quero"
  t = t.replace(/[^a-z0-9\s]/g, " ");
  const palavras = t.split(/\s+/).filter(Boolean).map((w) => ABREVIACOES[w] ?? w);
  return palavras.join(" ");
}

type Frase = { norm: string; pergunta: boolean };

const SAUDACAO = /^(?:(?:gente|pessoal(?! d[aeo]s?\b)|galera(?! d[aeo]s?\b)|oie+|hey|hello|hi|opaa+|oi+|ola+|opa+|eai|e ai|ei|fala ai|fala|bom dia+|boa tarde|boa noite|tudo bem|tudo certo|eee ai|salve)\s+)+/;
const CORTESIA = /(?:\s+(?:por favor|obrigado|ok|k+|kkk+|desde ja agradeco|valeu|rs|tmj))+$/;
function limpar(n: string): string {
  let r = n;
  for (let i = 0; i < 3; i++) r = r.replace(SAUDACAO, "").replace(CORTESIA, "");
  return r.trim() || n;
}

function frasesDe(texto: string): Frase[] {
  const cru = String(texto ?? "");
  const partes = cru.split(/(?<=[.!?;\n])\s*/).map((s) => s.trim()).filter(Boolean);
  const out: Frase[] = [];
  for (const p of partes.length ? partes : [cru]) {
    const norm = limpar(normalizar(p));
    if (norm) out.push({ norm, pergunta: /\?/.test(p) });
  }
  return out;
}

// ───────────────────────── padrões ─────────────────────────
// Blocos reaproveitados. Tudo em texto já normalizado (minúsculo, sem acento, sem pontuação).

const GAP = "(?:\\s+\\w+){0,3}\\s+"; // até 3 palavras de enchimento entre dois blocos
const DOR = "(?:vendas|desorganizacao|controle|retrabalho|atrasos?|resposta lenta|demora|clientes novos|clientes que somem|padrao|previsibilidade|estoque|inadimplencia|custos?|cobranca|agenda|leads?|acompanhamento|planilha|informacao|equipe sem|vendedor sem|cliente que some|gargalos?)";

const EU_QUERO = "(?:quero|queria|gostaria|gostaria de|gostariamos de|gostariamos|queremos|precisamos|precisaremos|estou querendo|estamos querendo|preciso|precisava|pretendo|topo|bora|vamos|vamo|podemos|podia|podiamos|poderia|poderiamos|pode|podem|da para|seria possivel|e possivel|tem como|como faco para|como fazemos para|vou querer|vou precisar)";
const MARCAR = "(?:marcar|marcamos|agendar|agendamos|combinar|combinamos|definir|alinhar|bater|ter|fazer|conversar|conversamos|conversarmos|falar|falamos|falarmos|ver|vermos|nos falar|nos ver|nos encontrar|encontrar|agenda)";
const REUNIAO = "(?:reuniao|reuniao online|call|chamada|chamada de video|videochamada|video chamada|meet|google meet|zoom|teams|visita|apresentacao|demonstracao|demo|bate papo|batepapo|papo|conversa|encontro|atendimento|ligacao|telefonema|horario)";
const DIAS = "(?:hoje|amanha|depois de amanha|segunda|terca|quarta|quinta|sexta|sabado|domingo|segunda feira|terca feira|quarta feira|quinta feira|sexta feira|semana que vem|proxima semana)";
const HORA = "(?:\\d{1,2}\\s?(?:h|horas|hora|e meia)|\\d{1,2}\\s\\d{2}|de manha|a tarde|a noite|no fim do dia|meio dia)";
const PRODUTO = "(?:proposta|orcamento|cotacao|simulacao|valores|valor|preco|precos|tabela|tabela de precos|investimento|catalogo|lista de precos)";

type Padrao = { re: RegExp; peso: number; aceitaNegacao?: boolean };

function p(src: string, peso = 0.9, aceitaNegacao = true): Padrao {
  return { re: new RegExp(src), peso, aceitaNegacao };
}

type DefEvento = { autor: Autor; padroes: Padrao[]; condicional?: boolean };

const CLIENTE: Partial<Record<Evento, Padrao[]>> = {
  interesse: [
    p("\\b(?:tenho|temos) interesse\\b"),
    p("\\b(?:me|nos) interessa(?:ou)?\\b"),
    p("\\b(?:gostei|adorei|curti)\\b" + GAP + "(?:produto|servico|proposta|trabalho|anuncio|video|post|site|opcao|modelo|plano)", 0.7),
    p("\\bquero saber (?:mais|sobre|como|qual|quais|quanto)\\b"),
    p("\\b(?:quero|queria|gostaria de|queremos|preciso|precisava|precisamos|gostariamos de|tenho vontade de) (?:muito )?(?:de )?conhecer\\b"),
    p("\\bfalaram (?:muito )?bem (?:de|do|da)\\b", 0.8),
    p("\\bgostaria de (?:saber|conhecer|entender|informacoes|mais informacoes|ter mais)\\b"),
    p("\\bqueria (?:saber|conhecer|entender|informacoes|mais informacoes|tirar uma duvida|tirar duvida|fazer uma pergunta)\\b"),
    p("\\bcomo (?:e que |que )?funciona(?:m)?\\b"),
    p("\\bquais (?:sao )?(?:os |as )?(?:produtos|servicos|planos|opcoes|modelos|tipos|marcas|categorias|cursos|pacotes|cores)\\b"),
    p("\\bvoces (?:tem|trabalham|fazem|vendem|atendem|oferecem|possuem|entregam|instalam|prestam)\\b"),
    p("\\b(?:voce|vc) (?:tem|trabalha|faz|vende|atende|oferece|possui|entrega|instala|presta)\\b", 0.8),
    p("\\b(?:vi|vimos|achei|encontrei|descobri|conheci)\\b" + GAP + "(?:anuncio|post|instagram|insta|facebook|site|perfil|video|pagina|indicacao|google|panfleto|vitrine)", 0.85),
    p("\\b(?:acabei de|acabamos de) (?:ver|achar|encontrar|descobrir|conhecer)\\b" + GAP + "(?:anuncio|post|instagram|insta|facebook|site|perfil|video|pagina|indicacao|google|voces|vcs|story|stories|tiktok|youtube|canal|propaganda|folheto|panfleto)", 0.85),
    p("\\b(?:vi|vimos|achei|encontrei|descobri|conheci)\\b" + GAP + "(?:voces|vcs|story|stories|tiktok|youtube|canal|propaganda|folheto|panfleto)", 0.85),
    p("\\b(?:quero|queria|gostaria de|gostariamos de|queremos|preciso|precisava|precisamos|precisavamos|tenho vontade de|vou querer|estou querendo|estou precisando de) (?:muito )?(?:de )?(?:saber|conhecer|entender)\\b"),
    p("^como e (?:o|a|que|os|as)\\b", 0.8),
    p("\\b(?:gostaria de|queria|quero|gostariamos de|preciso de|precisamos de) (?:mais )?(?:detalhes|informacoes|informacao|esclarecimentos)\\b", 0.85),
    p("\\bque (?:produtos|servicos|planos|opcoes|modelos|tipos|marcas|categorias|cursos|pacotes|cores)\\b", 0.8),
    p("\\b(?:estou|estamos|fiquei|ficamos|me|nos) (?:muito )?(?:interessad[oa]s?|interessei|interessamos)\\b"),
    p("\\bcomo seria\\b", 0.8),
    p("\\b(?:a empresa|a equipe) (?:de voces )?(?:trabalha|faz|vende|atende|oferece|possui|entrega|instala)\\b", 0.8),
    p("\\b(?:vim|viemos)\\b" + GAP + "(?:pelo|pela|pelo seu|atraves|por causa|indicado|indicada|indicacao)", 0.85),
    p("\\b(?:mais )?informac(?:ao|oes)\\b", 0.7),
    p("\\b(?:pode|poderia|consegue) (?:me )?(?:explicar|detalhar|falar mais|contar mais|passar mais detalhes|mandar detalhes)\\b"),
    p("\\b(?:tem|teria|ha) (?:disponibilidade|estoque|vaga|vagas|pronta entrega)\\b", 0.75),
    p("\\b(?:atende|entrega|instala|trabalha|funciona) (?:em|na|no|aqui|aos|nas)\\b", 0.7),
  ],
  pediu_preco: [
    p("\\b(?:me )?(?:fala|diz|fale|diga|passa|passe|informa|informe)\\s+(?:o |qual o |qual e o )(?:valor|preco|custo|investimento)\\b", 0.9),
    p("\\bquanto\\b(?:\\s+\\w+){0,2}\\s+(?:cobram|cobra|cobrando|custa|custam|fica|ficam|sai|saem|pagar)\\b"),
    p("^quanto$", 0.75),
    p("\\bquanto (?:custa|custam|fica|ficam|sai|saem|sairia|e|vale|valem|cobram|cobra|cobrando|pagaria|vou pagar|seria|ficaria|ficaria o|pago)\\b"),
    p("\\bqual (?:o |e o |seria o |sera o )?(?:valor|preco|investimento|custo|orcamento|mensalidade|taxa)\\b"),
    p("\\bqual (?:a |e a |seria a )?(?:mensalidade|taxa|comissao|parcela|entrada)\\b"),
    p("\\b(?:tabela|lista) de precos?\\b"),
    p("\\bme (?:passa|passe|manda|mande|envia|envie|fala|diz|informa|informe|mostra|mostre)\\b" + GAP + PRODUTO),
    p("\\b(?:pode|poderia|consegue|conseguem|podem|podiam|poderiam) (?:me )?(?:passar|mandar|enviar|fazer|montar|preparar|calcular|informar)\\b" + GAP + PRODUTO),
    p("\\b(?:quero|queria|preciso|precisava|precisamos|queremos|gostaria|gostaria de|gostariamos de|necessito|necessitamos|solicito|solicitamos)\\b" + GAP + "(?:um |uma |de |de um |de uma )?(?:orcamento|cotacao|proposta|simulacao|tabela|valores|precos|lista de precos)"),
    p("\\b(?:queria|quero|gostaria de|gostariamos de|preciso|precisamos) saber (?:o |qual o |qual e o |quanto |os )?(?:preco|valor|valores|custo|investimento|precos)\\b", 0.9),
    p("\\b(?:faz|fazem|fazer|faca|facam|monta|monte|calcula|calcule)\\b" + GAP + "(?:um |uma )?(?:orcamento|cotacao|simulacao|proposta)"),
    p("\\b(?:manda|mande|envia|envie|passa|passe|encaminha|encaminhe)\\b" + GAP + "(?:a |o |uma |um )?(?:proposta|orcamento|cotacao|valores|tabela|catalogo|simulacao)"),
    p("\\b(?:orcamento|cotacao|proposta|simulacao)\\b" + GAP + "(?:por favor|pfv|para (?:mim|nos|minha empresa|a empresa))", 0.8),
    p("\\bsimular\\b|\\bsimulacao\\b", 0.7),
    p("\\b(?:valor|valores|preco|precos)\\b\\s*$", 0.7),
    p("^(?:valor|valores|preco|precos|orcamento|quanto|tabela)(?:\\s+\\w+){0,2}$", 0.75),
  ],
  quer_reuniao: [
    p("\\b(?:" + EU_QUERO + "|precisamos|precisaremos|temos que|tem que|devemos|deveriamos)" + GAP + MARCAR + GAP + REUNIAO + "\\b"),
    p("\\b" + EU_QUERO + GAP + "(?:uma |um )" + REUNIAO + "\\b", 0.8),
    p("\\b(?:consegue|conseguem|pode|podem|poderia|poderiam) (?:me |nos )?(?:ligar|telefonar|chamar por video|chamar no telefone)\\b"),
    p("\\b(?:podiamos|podemos|poderiamos|posso|da para|da pra|vamos) (?:ligar|se falar|nos falar|conversar)\\b" + GAP + "(?:" + DIAS + "|" + HORA + "|agora|hoje|mais tarde|por telefone|por video|por ligacao|por chamada)?", 0.85),
    p("\\b(?:pode|podem|poderia|poderiam) (?:visitar|visitarem|conhecer) (?:a |o |nossa|nosso|minha|meu|as |os )", 0.85),
    p("\\b(?:precisamos|precisaremos|temos que|tem que|devemos|deveriamos) (?:nos )?(?:falar|conversar|reunir|ver|encontrar)\\b", 0.85),
    p("\\b(?:seria|era|sera) (?:bom|legal|otimo|ideal|melhor|bacana|interessante)\\b" + GAP + "(?:a gente|nos)?\\s*(?:se )?(?:falar|conversar|encontrar|ver|reunir|ligar)\\b", 0.85),
    p("\\b(?:preciso|precisamos|quero|queremos|queria|gostaria de) falar com (?:um |uma |o |a )?(?:consultor|consultora|vendedor|vendedora|atendente|especialista|responsavel|gerente|diretor|comercial|alguem)\\b", 0.85),
    p("\\b(?:vamos|vamo|bora|podemos|podiamos)\\b" + GAP + "(?:marcar|agendar|combinar|conversar|falar|fazer|bater|ver)\\b"),
    p("\\b(?:me liga|me ligue|me liguem|pode me ligar|podem me ligar|pode ligar|podem ligar|liga para mim|ligue para mim|ligar para mim|me chama no telefone|me telefona)\\b"),
    p("\\bqual (?:o |e o |seria o )?(?:melhor )?(?:horario|dia)\\b" + GAP + "(?:para|pra|voce|voces|vc|vcs|ai|pode|podem)", 0.8),
    p("\\b(?:que horas|que hora|quando)\\b" + GAP + "(?:voce|voces|vc|vcs|podem|pode|vamos|podemos|da|dá|fica bom)\\b" + GAP + "(?:falar|conversar|marcar|ligar|ver|atender|agendar|chamar|ser)\\b", 0.75),
    p("\\b(?:tem|teria|ha|existe) (?:horario|disponibilidade|agenda|vaga na agenda|um horario)\\b", 0.8),
    p("\\bdisponibilidade para\\b" + GAP + REUNIAO, 0.85),
    p("\\b(?:podemos|posso|pode|podem|da para|vamos) (?:conversar|falar|marcar|agendar|ligar)\\b" + GAP + "(?:" + DIAS + "|" + HORA + "|agora|hoje|mais tarde|por telefone|por video|por ligacao|por chamada)", 0.85),
    p("\\b(?:prefiro|preferia|melhor|prefere) (?:uma )?(?:ligacao|chamada|call|reuniao|conversa por telefone|por telefone|por video)\\b", 0.8),
    p("\\b(?:quero|queria|gostaria de|preciso|precisava) (?:falar|conversar|ter uma conversa|bater um papo|tirar duvidas) (?:com (?:alguem|um consultor|um vendedor|voce|vc|o responsavel|um atendente)|por telefone|por ligacao|por video|ao vivo|pessoalmente)\\b", 0.85),
    p("\\b(?:pode|podem|poderia|poderiam) (?:vir|passar|aparecer|visitar) (?:aqui|na minha|no meu|na nossa|no nosso|em minha|em nossa)\\b", 0.85),
    p("\\b(?:posso|podemos|quero|queria|gostaria de) (?:ir|passar|visitar|aparecer)\\b" + GAP + "(?:ai|na loja|ai na|no escritorio|na empresa|a loja|o escritorio|a empresa|o showroom|o espaco|a sede)", 0.85),
  ],
  negociando: [
    p("\\b(?:desconto|descontos|descontinho|abatimento)\\b"),
    p("\\b(?:baixar|baixa|baixe|reduzir|reduz|reduza|abaixar|abaixe|diminuir|melhorar|melhore)\\s+(?:um )?(?:pouco|pouquinho)\\b", 0.85),
    p("\\b(?:se|caso)\\b" + GAP + "(?:incluir|incluisse|baixar|baixasse|reduzir|reduzisse|melhorar|melhorasse|der|desse|tiver|tivesse)\\b" + GAP + "(?:eu |nos |a gente )?(?:fecho|fechamos|levo|levamos|compro|compramos|contrato|contratamos|topo|topamos|aceito|aceitamos|fecha)\\b", 0.85),
    p("\\b(?:concorrencia|concorrentes?)\\b" + GAP + "(?:ta|esta|estao|fez|faz|cobra|oferece|passou)\\b" + GAP + "(?:mais )?(?:barat\\w+|em conta|menor|melhor)", 0.85),
    p("\\bdividir\\b", 0.75),
    p("\\b(?:melhorar|melhora|melhore|baixar|baixa|baixe|reduzir|reduz|reduza|abaixar|abaixa|abaixe|diminuir|diminui|diminua)\\b" + GAP + "(?:o |esse |este |um pouco o |um pouquinho o )?(?:preco|valor|orcamento|proposta|investimento|mensalidade|parcela)"),
    p("\\b(?:esta|ta|ficou|achei|acho|esta meio|ta meio|achamos|considero)\\b" + GAP + "(?:caro|cara|salgado|salgada|puxado|puxada|alto|alta|acima|fora do (?:meu|nosso|que|orcamento|budget|limite)|pesado|pesada)\\b", 0.85),
    p("\\b(?:muito|bem|meio|bastante|um pouco|um pouquinho)\\s+(?:caro|salgado|puxado|alto|pesado)\\b", 0.85),
    p("\\b(?:consegue|conseguem|pode|podem|da para|tem como|seria possivel|e possivel|topa|topam|aceita|aceitam)\\b" + GAP + "(?:fazer|dar|baixar|melhorar|reduzir|abaixar|dividir|parcelar|incluir|negociar|cobrir|igualar|chegar)\\b" + GAP + "(?:um |uma |o |a |em |ate |por )?(?:desconto|preco|valor|condicao|parcelamento|menos|em)\\b", 0.85),
    p("\\bparcel(?:a|as|ar|ado|amento|amentos|o|amos)\\b", 0.8),
    p("\\b(?:em|ate|de)\\s+\\d{1,2}\\s?x\\b", 0.85),
    p("\\b(?:\\d{1,2}|duas|tres|quatro|cinco|seis|dez|doze) (?:vezes|parcelas|x)\\b", 0.75),
    p("\\b(?:entrada de|dar entrada|com entrada|sem entrada|entrada e|a vista|avista|no cartao|no boleto|no pix)\\b" + GAP + "?(?:fica|sai|tem|da|tem desconto|e mais barato|desconto|\\d)", 0.75),
    p("\\b(?:outra|outro|segunda|duas)\\b" + GAP + "(?:proposta|orcamento|cotacao|fornecedor|empresa|opcao|loja|concorrente)\\b", 0.8),
    p("\\bconcorrente(?:s)?\\b", 0.8),
    p("\\b(?:achei|encontrei|vi|me ofereceram|me passaram|me cobraram|recebi)\\b" + GAP + "(?:mais )?(?:barato|em conta|menor|mais em conta|por menos|melhor preco|proposta melhor|orcamento menor)", 0.85),
    p("\\b(?:cobrir|cobre|cobrem|igualar|iguala|igualem)\\b" + GAP + "(?:a |essa |esta |uma )?(?:oferta|proposta|valor|preco|concorrente|orcamento)", 0.85),
    p("\\b(?:condicao|condicoes) (?:melhor|especial|diferenciada|especiais|melhores|de pagamento)\\b", 0.85),
    p("\\b(?:forma|formas|opcao|opcoes) de pagamento\\b", 0.85),
    p("\\b(?:condicao|condicoes) para (?:pagamento|pagar)\\b", 0.85),
    p("\\b(?:se|caso|desde que)\\b(?:\\s+\\w+){0,6}\\s+(?:eu|nos|a gente)?\\s*(?:fecho|fechamos|fecha|levo|levamos|compro|compramos|contrato|contratamos|topo|topamos|aceito|aceitamos|fechar|levar)\\b", 0.85),
    p("\\b(?:outra|outro|um|a)\\s+(?:empresa|fornecedor|concorrente|loja|agencia|escritorio|concorrencia)" + GAP + "(?:me )?(?:passou|ofereceu|esta cobrando|fez|cobrou|deu|mandou|cobra)\\b", 0.85),
    p("\\bem\\s+\\d{1,2}\\s+(?:vezes|parcelas)\\b", 0.85),
    p("\\bparcelam\\b|\\bparcelamos\\b|\\bparcele\\b", 0.85),
    p("\\bdividir\\b", 0.8),
    p("\\b(?:quantas|quantos)\\s+(?:vezes|parcelas|meses)\\b", 0.8),
    p("\\b(?:qual|quais) (?:a |as |e a |sao as )?(?:forma|formas|condicao|condicoes) de pagamento\\b", 0.75),
    p("\\b(?:fecha|fechamos|fechar|fecho|levo|levamos|compro|compramos|contrato|contratamos)\\b" + GAP + "(?:se|caso|desde que|mas so se|se voce|se vc)\\b", 0.85),
    p("^(?:se|caso)\\b" + GAP + "(?:tiver|tivesse|fizer|fizesse|der|desse|baixar|baixasse|melhorar|melhorasse|incluir|incluisse|reduzir|reduzisse)\\b", 0.8),
    p("\\b(?:posso|podemos|da para|consigo|conseguimos) pagar\\b" + GAP + "(?:em|no|na|com|ate|depois|so|apenas|dia|mes)", 0.8),
    p("\\b(?:qual|que) (?:e )?(?:o )?(?:menor|ultimo|melhor)\\b" + GAP + "(?:valor|preco|oferta|proposta)", 0.8),
  ],
  quer_fechar: [
    p("\\b(?:vou|vamos|vamo|vai|iremos|irei|quero|queremos|queria|podemos|pode|podem|bora|topo|topamos)\\b" + GAP + "(?:fechar|contratar|comprar|levar|assinar|formalizar|aceitar|seguir|avancar|fechamos|contratamos|pegar|adquirir)\\b(?! (?:(?:as|os|a|o) (?:criancas|meninos|meninas|filhos|filhas|menino|menina|neto|neta)|(?:no|na|ao|em|pra|para)\\b))" + "(?!" + GAP + "(?:se|caso)\\b)"),
    p("\\b(?:fechamos|fechado entao|fechou entao|fechado combinado|esta fechado|ta fechado|negocio fechado|pode fechar|podem fechar|pode ser fechado|aceito|aceitamos|aceitei|aceitamos a proposta|fechei)\\b", 0.85),
    p("\\b(?:pode|podem|poderia|poderiam|consegue|conseguem)\\b" + GAP + "(?:emitir|gerar|mandar|enviar|fazer|preparar|criar|passar|encaminhar|abrir)\\b" + GAP + "(?:o |a |um |uma )?(?:contrato|boleto|pix|link de pagamento|link|nota|pedido|nota fiscal|fatura|cobranca|cadastro|ficha|termo)"),
    p("\\bcomo (?:eu |a gente |nos )?(?:faco|fazemos|fazer|se faz) (?:para|pra) (?:efetuar|fazer|realizar) o pagamento\\b", 0.85),
    p("\\b(?:como|onde|qual a forma de)\\s+(?:eu |a gente |nos )?(?:posso |podemos )?(?:pagar|contratar|fechar|comprar|assinar|garantir|reservar|fazer o pagamento|efetuar o pagamento)\\b", 0.85),
    p("\\b(?:me |nos )?(?:passa|passe|manda|mande|envia|envie)\\s+(?:a |os )?(?:conta|chave|dados)\\s+(?:para|pra)\\s+(?:pagamento|deposito|transferencia|pagar)\\b", 0.85),
    p("\\b(?:manda|mande|envia|envie|gera|gere|passa|passe|encaminha|encaminhe)\\b" + GAP + "(?:o |a |um |uma )?(?:contrato|boleto|pix|link de pagamento|chave|chave pix|dados para pagamento|dados bancarios|fatura|ficha de cadastro|termo)"),
    p("\\bcomo (?:faco|fazemos|fazer|eu faco|a gente faz|se faz) (?:para|pra)? ?(?:pagar|contratar|fechar|comprar|assinar|adquirir|garantir|reservar)\\b"),
    p("\\bqual (?:a |e a |seria a )?(?:chave )?(?:pix|conta|chave)\\b", 0.8),
    p("\\b(?:onde|como) (?:eu )?(?:assino|pago|pagamos|assinamos|faco o pagamento|realizo o pagamento)\\b", 0.85),
    p("\\b(?:pode|podem) (?:fazer|gerar|abrir|lancar|registrar) (?:o |a )?(?:pedido|venda|reserva|matricula|inscricao|cadastro)\\b", 0.85),
    p("\\b(?:quero|queremos|vou|vamos) (?:fazer|realizar|efetuar) (?:o |a |meu |minha )?(?:pedido|compra|matricula|inscricao|reserva|pagamento|cadastro)\\b", 0.85),
    p("\\b(?:me |nos )?(?:inscreve|inscreva|matricula|matricule|cadastra|cadastre|reserva|reserve)\\b", 0.75),
    p("\\b(?:vou|vamos) querer\\b(?! (?:conhecer|saber|entender|\\d|um |uma |dois|duas|tres|quatro|cinco|seis|sete|oito|nove|dez|meia))", 0.8),
    p("\\b(?:eu )?(?:fico|ficamos|levo|levamos|pego|pegamos) com (?:esse|essa|esta|este|o |a |essa opcao|esse plano|esse modelo)\\b", 0.85),
    p("\\b(?:estou de acordo|estamos de acordo|de acordo com a proposta|concordo com (?:a |as |o |os )?(?:proposta|valor|valores|condicoes|condicao|termos|preco))\\b", 0.85),
    p("\\b(?:levo|levamos|pego|pegamos|quero|queremos|fecho|fechamos) (?:esse|essa|este|esta|o|a) (?:modelo|plano|pacote|produto|servico|opcao|kit|combo)\\b", 0.85),
    p("\\b(?:pode|podem) (?:mandar|enviar|passar) (?:os |as )?(?:dados|informacoes) (?:para|pra) (?:pagamento|deposito|transferencia|pix|pagar)\\b", 0.85),
  ],
  pagou: [
    p("\\b(?:paguei|pagamos|ja paguei|ja pagamos|acabei de pagar|acabamos de pagar|ja ta pago|ja esta pago)\\b", 0.9),
    p("\\b(?:pagamento|pix|transferencia|deposito|boleto)\\b" + GAP + "(?:feito|efetuado|realizado|enviado|concluido|ja pago|esta pago|foi pago|ta pago|pronto|na conta|confirmado)\\b", 0.85),
    p("\\b(?:fiz|fizemos|realizei|efetuei|mandei|enviei|acabei de fazer|acabamos de fazer)\\b" + GAP + "(?:o |a |um |uma )?(?:pix|pagamento|transferencia|deposito|ted|doc|boleto)\\b", 0.85),
    p("\\b(?:transferi|depositei|pixei|mandei o pix)\\b", 0.85),
    p("\\b(?:segue|segue o|anexo|em anexo|aqui esta|aqui o|olha o|vai o)\\b" + GAP + "comprovante\\b", 0.9),
    p("\\bcomprovante\\b" + GAP + "(?:do pix|de pagamento|da transferencia|do deposito|em anexo|anexo|do boleto)\\b", 0.9),
    p("^imagem comprovante\\b|\\bimagem comprovante de pagamento\\b", 0.9, false),
  ],
  retornar_depois: [
    p("\\b(?:vou|vamos|deixa eu|deixe eu|vou so|vamos so)\\b" + GAP + "(?:pensar|analisar|avaliar|ver|verificar|consultar|conversar|falar|discutir|olhar|estudar)\\b" + GAP + "(?:com|sobre|melhor|isso|um pouco|e|depois|antes|a respeito|daqui|aqui|em casa|na equipe|essa semana)\\b", 0.85),
    p("\\b(?:preciso|precisamos)\\b" + GAP + "(?:pensar|analisar|avaliar|consultar|estudar|discutir)\\b", 0.85),
    p("\\b(?:preciso|precisamos)\\b" + GAP + "ver\\b" + GAP + "(?:com|isso|melhor|bem|depois|antes|e te|e retorno|e volto|essa semana)\\b", 0.85),
    p("\\b(?:vou|vamos|deixa eu|preciso)\\b" + GAP + "(?:pensar|analisar|avaliar|consultar|estudar)\\b", 0.8),
    p("\\b(?:depois|mais tarde|em breve|amanha|na semana que vem|semana que vem|mes que vem|no proximo mes|ano que vem|mais para frente|daqui a)\\b" + GAP + "(?:eu |nos )?(?:te |lhe |vos |a gente )?(?:falo|retorno|chamo|aviso|procuro|entro em contato|volto|respondo|mando|ligo|dou retorno)\\b", 0.9),
    p("\\b(?:depois|mais tarde|em breve|amanha|semana que vem|na semana que vem|mes que vem|no proximo mes|ano que vem|mais para frente|mais pra frente|daqui a uns dias)\\b" + GAP + "(?:a gente|nos|eu)?\\s*(?:conversa|conversamos|falamos|fala|se fala|nos falamos|nos vemos|vemos|retomamos)\\b", 0.85),
    p("\\b(?:eu |nos |a gente )?(?:te |lhe )?(?:aviso|retorno|falo|chamo|procuro|dou retorno|volto)\\b" + GAP + "(?:depois|mais tarde|em breve|amanha|semana que vem|mes que vem|quando|assim que)", 0.9),
    p("\\b(?:me |nos )?(?:chama|chame|procura|procure|liga|ligue|retorna|retorne|fala|fale|contata|contate)\\b" + GAP + "(?:mais tarde|depois|na semana que vem|semana que vem|no mes que vem|mes que vem|no proximo mes|em uns? \\d+ (?:dias|semanas|meses)|daqui a \\d+|em \\d+ (?:dias|semanas|meses)|em janeiro|em fevereiro|no ano que vem|em breve)", 0.9),
    p("\\b(?:agora nao|nao e (?:o )?momento|nao agora|no momento nao|por enquanto nao|ainda nao e|ainda nao vai|ainda nao estamos|nao e hora|nao tenho como agora|agora estou sem|agora estamos sem)\\b", 0.85, false),
    p("\\b(?:vou|vamos|preciso|precisamos|deixa eu|deixe eu)\\b" + GAP + "(?:falar|ver|conversar|consultar)\\b" + GAP + "(?:com (?:meu|minha|o|a|os|as|nosso|nossa) (?:socio|socia|marido|esposa|mulher|chefe|diretor|diretora|contador|contadora|pai|mae|gerente|financeiro|time|equipe|esposo|filho|filha|patrao|conselho|familia))", 0.9),
    p("\\b(?:estou|estamos|to|ta)\\b" + GAP + "(?:viajando|ocupado|ocupada|sem tempo|corrido|corrida|de ferias|no meio de|fechando|aguardando|esperando|sem dinheiro|sem caixa|apertado|apertada)\\b", 0.8),
    p("\\b(?:me da|nos da|deixa eu ter|preciso de) (?:mais )?(?:um |uma |uns? |umas |duas |alguns |algumas )?(?:tempo|tempinho|dias|prazo|semana|semanas)\\b", 0.85),
    p("\\b(?:agora|neste momento|no momento|por enquanto|hoje)\\s+(?:nao (?:da|posso|consigo|estou podendo)|esta complicado|estou sem tempo|estamos sem caixa|nao e prioridade|nao e o momento|estamos no meio|estou no meio)", 0.85, false),
    p("\\b(?:daqui a|dentro de)\\b" + GAP + "(?:uns |umas |alguns |algumas )?(?:dias|semanas|meses|\\d+ dias|\\d+ semanas|\\d+ meses)\\b" + GAP + "(?:a gente|nos|eu)?\\s*(?:conversa|conversamos|fala|falamos|retorno|volto|chamo|aviso)", 0.85),
    p("\\b(?:mais para frente|mais pra frente|daqui a uns dias)\\b" + GAP + "(?:a gente|nos|eu)?\\s*(?:conversa|conversamos|fala|falamos|retorno|volto|chamo|aviso|vejo|vemos)", 0.85),
    p("\\b(?:me liga|me ligue|me chama|me chame|me procura)\\b" + GAP + "(?:no ano que vem|em (?:janeiro|fevereiro|marco|abril|maio|junho|julho|agosto|setembro|outubro|novembro|dezembro)|daqui a \\d+|em uns? \\d+|em \\d+|mes que vem|no mes que vem|semana que vem|na semana que vem)", 0.9),
    p("\\b(?:apos|depois d[oae]s?|quando passar)\\b" + GAP + "(?:feriado|ferias|carnaval|natal|ano novo|fechamento|mudanca|obra|reforma|viagem|inventario|balanco|eleicao)\\b", 0.8),
  ],
  desqualifica: [
    p("\\berrou (?:de |o )?numero\\b|\\bnumero errado\\b", 0.9, false),
    p("\\b(?:pode|podem|favor|por favor)\\s+(?:tirar|remover|excluir|apagar|descadastrar|retirar|deletar)\\b", 0.9, false),
    p("\\b(?:me )?(?:remove|remova|tira|tire|exclui|exclua)\\b" + GAP + "(?:da|de) (?:sua |essa |esta )?(?:lista|base)\\b", 0.95, false),
    p("\\b(?:pare|parem|parar|chega)\\b" + GAP + "(?:de )?(?:me )?(?:enviar|mandar|ligar|chamar|mandar mensagem|incomodar|perturbar|insistir|encher|spam|contato)\\b|\\bpara de\\b" + GAP + "(?:me )?(?:enviar|mandar|ligar|chamar|incomodar|perturbar|insistir|encher)\\b|\\bchega de (?:mensagem|mensagens|ligacao|ligacoes|spam|contato|contatos)\\b", 0.95, false),
    p("\\bnao (?:me )?(?:chame|chamem|ligue|liguem|mande|mandem|procure|procurem|envie|enviem|incomode|incomodem|perturbe|perturbem|insista|insistam|contate|contatem)\\b", 0.95, false),
    p("\\bdescadastr\\w*|\\bremov(?:a|am|er|e) (?:meu|o meu|nosso) (?:numero|contato|cadastro)\\b|\\bsair da lista\\b|\\bparar de receber\\b", 0.95, false),
    p("\\b(?:numero|contato) errado\\b|\\bengano\\b|\\bnao sou (?:eu|essa pessoa|ele|ela|essa empresa|dessa empresa)\\b|\\bnao conheco\\b", 0.9, false),
    p("\\b(?:procuro|procuramos|estou procurando|estou buscando|busco|buscamos|quero|queria|gostaria de|tem|ha|existe)(?: alguma| uma)? (?:vaga de (?:emprego|estagio|trabalho)|emprego|oportunidade de trabalho|oportunidade|estagio|curriculo)\\b", 0.9, false),
    p("\\b(?:mando|envio|enviei|mandei|enviar|mandar|segue|anexo) (?:o |meu )?(?:curriculo|cv)\\b", 0.9, false),
    p("\\b(?:quero|queria|gostaria de) trabalhar (?:com voces|ai|na empresa|para voces|pra voces)\\b", 0.9, false),
    p("\\b(?:sou|somos|represento|representamos) (?:um |uma |o |a )?(?:fornecedor|fornecedora|representante comercial|representante|fabricante)\\b", 0.8, false),
    p("\\b(?:ofereco|oferecemos|gostaria de apresentar|queria apresentar|quero apresentar|queremos apresentar|temos uma solucao de|tenho uma solucao de)\\b", 0.85, false),
    p("\\b(?:sou|somos) (?:estudantes?|alunos?|alunas?|universitari[oa]s?|pesquisador(?:es|a|as)?|jornalistas?)\\b|\\btrabalho (?:escolar|da faculdade|de faculdade|academico|de conclusao)\\b|\\b(?:tcc|pesquisa academica)\\b", 0.85, false),
    p("\\b(?:e|era|foi|isso e|isso era) (?:so )?(?:um |uma )?(?:golpe|spam|fraude|trote|brincadeira|pegadinha)\\b|\\b(?:isso|voces) (?:e|sao) (?:golpe|golpistas?|spam|fraude)\\b|\\bvou (?:denunciar|bloquear)\\b", 0.9, false),
    p("\\b(?:so|apenas) (?:estava|estou|to) (?:curiosando|olhando|vendo|testando|brincando|conhecendo por curiosidade)\\b|\\b(?:e|foi) (?:so )?(?:por )?curiosidade\\b", 0.8, false),
    p("\\b(?:e|era|e o|e a) (?:meu )?(?:pessoal|particular|de casa|da familia|uso proprio|pessoa fisica)\\b|\\b(?:nao e|nao era) (?:para|pra) (?:empresa|negocio|trabalho)\\b", 0.7, false),
  ],
  descreve_necessidade: [
    p("\\b(?:equipe|time|empresa|loja|clinica|escola|operacao|escritorio|fabrica)\\b" + GAP + "(?:tem|possui|conta com)\\b" + GAP + "(?:\\d+|duas|tres|quatro|cinco|seis|sete|oito|dez|doze|vinte)\\s+(?:pessoas|vendedores|funcionarios|colaboradores|atendentes|dentistas|medicos|professores|unidades|lojas|clientes|alunos)\\b", 0.85),
    p("\\b(?:somos|sou|temos|tenho)\\s+(?:uma |um )\\w+(?:\\s+\\w+)?\\s+(?:de (?:pequeno|medio|grande) porte|pequen[ao]|tradicional|familiar|aqui na cidade|com \\d+ anos|que esta crescendo|nov[ao]|em expansao)\\b", 0.85),
    p("\\b(?:estamos|estou|to|tamos|vivemos|vivo)\\b" + GAP + "(?:enfrentando|sofrendo|tendo|perdendo|lidando|passando por|batendo cabeca|vivendo|com)\\b" + GAP + "(?:muit\\w+ |pouc\\w+ |de )?" + DOR, 0.9),
    p("\\b(?:preciso|precisamos|quero|queremos|queria|busco|buscamos|procuramos)\\b" + GAP + "(?:evitar|reduzir|controlar|organizar|melhorar|diminuir|acabar com|resolver|parar de ter|deixar de ter)\\b" + GAP + DOR, 0.85),
    p("\\b(?:a gente|nos|eu)\\s+(?:controla|controlamos|controlo|usa|usamos|uso|gerencia|gerenciamos|gerencio|atende|atendemos|atendo|perde|perdemos|perco|depende|dependemos|dependo|faz|fazemos|faco)\\b" + GAP + "(?:tudo|so|apenas|no|na|pelo|pela|em|com|sem|manualmente|por)", 0.8),
    p("\\b(?:minha|nossa|a minha|a nossa) (?:empresa|loja|clinica|escola|industria|fabrica|oficina|agencia|startup|rede|franquia|equipe|operacao|fazenda|academia|escritorio|consultoria|distribuidora|construtora|restaurante|padaria)\\b" + GAP + "(?:tem|possui|fatura|atende|vende|trabalha|funciona|opera|esta|fica|cresceu|precisa|tem uns|e uma)", 0.85),
    p("\\b(?:somos|sou|temos|tenho|possuimos|possuo)\\s+(?:uma |um )?(?:\\w+\\s+)?(?:empresa|imobiliaria|salao|hotel|pet shop|farmacia|revenda|marcenaria|grafica|transportadora|cooperativa|barbearia|mercado|loja|clinica|escola|industria|fabrica|oficina|agencia|startup|rede|franquia|equipe|fazenda|academia|escritorio|consultoria|distribuidora|construtora|restaurante|padaria|negocio|operacao|time|(?:\\d+|duas|tres|quatro|cinco|seis|dez|doze|vinte) (?:lojas|unidades|filiais|funcionarios|vendedores|colaboradores|pessoas|atendentes|clientes|maquinas|carros|veiculos|alunos|pacientes|obras|projetos|mesas|salas))", 0.85),
    p("\\b(?:meu|nosso|o meu|o nosso) (?:maior |principal |grande )?(?:problema|desafio|gargalo|dor|obstaculo|dificuldade|incomodo)\\b", 0.9),
    p("\\b(?:hoje|atualmente|no momento|agora|ate hoje|ate agora|aqui)\\b" + GAP + "(?:eu |nos |a gente )?(?:fazemos|faco|usamos|uso|controlamos|controlo|gerenciamos|gerencio|atendemos|atendo|vendemos|vendo|perdemos|perco|temos|tenho|sofremos|sofro|enfrentamos|enfrento|dependemos|dependo|trabalhamos|trabalho)", 0.85),
    p("\\b(?:estamos|estou|to|ta|tamos|vivemos|vivo)\\b" + GAP + "(?:com|enfrentando|sofrendo|tendo|perdendo|lidando com|passando por|batendo cabeca com)\\b" + GAP + "(?:dificuldade|problema|problemas|prejuizo|atraso|atrasos|erro|erros|retrabalho|desorganizacao|bagunca|falta|queda|baixa|muita|muito|pouca|pouco)", 0.9),
    p("\\b(?:preciso|precisamos|precisava|precisavamos|queremos|quero|queria|buscamos|busco|procuramos|procuro)\\b" + GAP + "(?:resolver|organizar|melhorar|aumentar|reduzir|diminuir|automatizar|controlar|estruturar|profissionalizar|escalar|acabar com|evitar|parar de|deixar de|de uma solucao)", 0.85),
    p("\\b(?:o objetivo|a meta|a ideia|o plano|o foco|nossa meta|minha meta|nosso objetivo|meu objetivo|a necessidade|nossa necessidade|minha necessidade)\\b" + GAP + "(?:e|seria|era|eh|principal)", 0.85),
    p("\\b(?:faturamos|fatura|faturo|vendemos|vendo|atendemos|atendo|temos|tenho|recebemos|recebo|emitimos|emito)\\b" + GAP + "(?:cerca de |mais ou menos |em media |aproximadamente |uns |umas |por volta de )?(?:\\d+|rs|mil|cem|duzentos|trezentos|quinhentos)", 0.85),
    p("\\b(?:ha|faz|ja faz|tem)\\b" + GAP + "(?:\\d+|um|uma|dois|duas|tres|quatro|cinco|seis|dez) (?:anos|ano|meses|mes)\\b" + GAP + "(?:no mercado|que|que atuamos|que atuo|de mercado|de estrada|de empresa|de atuacao)", 0.8),
    p("\\b(?:o que (?:eu )?(?:mais )?(?:preciso|quero|busco|procuro|espero)|o que (?:a gente|nos) (?:precisa|quer|busca|espera))\\b", 0.8),
    p("\\b(?:nosso|meu|o nosso|o meu)\\b" + GAP + "(?:time|equipe|processo|sistema|controle|atendimento|financeiro|estoque|comercial|funil|crm|vendas)\\b" + GAP + "(?:e|esta|ta|fica|funciona|nao|tem|ainda|precisa|so)", 0.8),
  ],
  pedido_item: [
    p("\\b(?:quero|queria|preciso|precisava|gostaria|vou querer|queremos|precisamos|me ve|me veja|separa|separe|reserva|reserve)\\b" + GAP + "(?:de )?(?:\\d+|dois|duas|tres|quatro|cinco|seis|sete|oito|nove|dez|doze|vinte|cinquenta|cem|meia duzia|uma duzia)\\s+(?!(?:h|hora|horas|minutos?|dias?|semanas?|meses|anos?|funcionarios|vendedores|lojas|filiais|pessoas|clientes)\\b)(?:\\w+)", 0.85),
    p("\\b(?:\\d+)\\s?(?:unidades|unidade|pecas|peca|caixas|caixa|pacotes|pacote|metros|metro|m2|kg|quilos|litros|sacos|saco|fardos|fardo|pares|par|kits|kit|conjuntos|lotes|lote|diarias|horas|licencas|usuarios|vagas|convites|ingressos|mesas|cadeiras|camisetas|banners|cartoes|folhetos|adesivos|placas|faixas|mudas|toneladas|ton|rolos|rolo|latas|lata|garrafas|garrafa)\\b", 0.85),
    p("\\b(?:orcamento|cotacao|preco|valor)\\b" + GAP + "(?:de|do|da|dos|das|para|pra)\\b" + GAP + "(?:\\d+|um|uma|dois|duas|tres|quatro|cinco|seis|dez|\\w{4,})", 0.8),
  ],
  sem_interesse: [
    p("\\b(?:nao tenho|nao temos|sem|nao ha|nao tem|nao mais|perdi o) interesse\\b", 0.95, false),
    p("\\b(?:nao me interessa|nao nos interessa|nao tem interesse|nao tenho mais interesse|nao temos mais interesse|perdi o interesse|perdemos o interesse|nao me interessei)\\b", 0.95, false),
    p("\\bnao (?:quero|queremos|preciso|precisamos|vou querer|vamos querer|desejo|desejamos)\\b\\s*(?:mais|isso|disso|nada|esse|essa|o servico|o produto|contratar|comprar|obrigado|obrigada|agradeco|por enquanto|no momento|nenhum|nenhuma|desculpa|valeu|por favor|de vez|de verdade|agora|combinado|ok|tmj|tudo bem|blz|beleza)(?:\\s|$)", 0.85, false),
    p("\\b(?:quero|queremos|vou|vamos) cancelar\\b", 0.9, false),
    p("^nao (?:quero|preciso|vou querer|vamos querer|queremos|precisamos)$", 0.85, false),
    p("\\bnao (?:vou|vamos|iremos|irei|pretendo|pretendemos) (?:contratar|comprar|fechar|seguir|continuar|avancar|levar|assinar|adquirir|aceitar|prosseguir)\\b", 0.9, false),
    p("\\b(?:ja )?(?:fechei|fechamos|contratei|contratamos|comprei|compramos|resolvi|resolvemos|peguei|pegamos|adquiri|adquirimos)\\b" + GAP + "(?:com|em|de|na|no)\\b" + GAP + "(?:outr[oa]|outra empresa|outro fornecedor|concorrente|uma empresa|um fornecedor|outro lugar|outra loja|outro profissional|outro escritorio|a concorrencia)", 0.95, false),
    p("\\b(?:(?:ja|no momento) (?:tenho|temos|possuo|possuimos)|resolvi|resolvemos|contratei|contratamos|fechamos|fechei)\\s+(?:um |uma |o |a |outro |outra )?(?:fornecedor|empresa|alguem|parceiro|profissional|contador|sistema|plano|servico|solucao|seguro|escritorio)\\b", 0.8, false),
    p("\\b(?:desisti|desistimos|desistiu|vou desistir|vamos desistir|cancelei|cancelamos|cancela|cancelem|cancele)\\b", 0.9, false),
    p("\\b(?:pode|podem|favor|por favor)\\s+(?:cancelar|cancela)\\b", 0.9, false),
    p("\\b(?:muito caro|caro demais|fora do meu orcamento|fora do nosso orcamento|nao cabe no (?:meu|nosso) orcamento|nao tenho (?:esse )?(?:dinheiro|valor|condicoes)|nao tenho como pagar|nao temos como pagar|inviavel|nao compensa)\\b" + GAP + "(?:entao |ai |por isso |portanto )?(?:nao|vou deixar|vou desistir|desisto|fica para outra|deixa para la|deixa pra la)", 0.85, false),
  ],
};

const VENDEDOR: Partial<Record<EventoInterno, Padrao[]>> = {
  cobrou_retorno: [
    p("\\b(?:conseguiu|conseguiram|deu para|deu pra|teve (?:um )?tempo|ja (?:viu|olhou|analisou|avaliou|leu|pensou|decidiu))\\b(?:\\s+\\w+){0,4}\\s+(?:proposta|orcamento|contrato|valores|material|simulacao|cotacao|apresentacao|condicoes|nossa conversa)\\b", 0.85),
    p("\\b(?:so passando|passando aqui|passando para|passando pra|so lembrando|so para lembrar|so pra lembrar|lembrando|venho acompanhar|vim acompanhar|retomando|so retomando|dando continuidade|dando seguimento)\\b", 0.85),
    p("\\b(?:ainda (?:tem|tem algum|tem o|existe) interesse|continua (?:com )?interesse|ainda quer|ainda pretende|ainda precisa|ainda faz sentido|segue (?:com )?interesse|ficou alguma duvida|alguma duvida|ficou com (?:alguma )?duvida|posso ajudar em (?:algo|mais alguma coisa)|precisa de (?:mais )?alguma (?:informacao|ajuda|coisa))\\b", 0.85),
    p("\\b(?:sem (?:retorno|resposta)|nao (?:tive|obtive|recebi) (?:retorno|resposta)|aguardo (?:seu |o seu )?(?:retorno|resposta|posicionamento|contato)|fico no aguardo|aguardando (?:seu |o seu )?(?:retorno|resposta|posicionamento)|me (?:avisa|avise|retorna|retorne|da um retorno|de um retorno|responde|responda)|(?:qual|como) (?:e|foi|ficou|esta) (?:sua|a sua|a) (?:decisao|posicao|avaliacao|opiniao|resposta))\\b", 0.85),
    p("\\b(?:chamei|mandei mensagem|tentei contato|tentei falar|liguei|entrei em contato)\\b" + GAP + "(?:antes|ontem|semana passada|outro dia|mais cedo|hoje cedo|ha alguns dias|ha uns dias)", 0.8),
    p("\\b(?:como (?:esta|andam|anda|ficou|foi)|e ai|e entao|novidades|alguma novidade|algum retorno)\\b" + GAP + "(?:a |o |as |os |sua |seu |nossa |nosso )?(?:proposta|orcamento|decisao|analise|avaliacao|situacao|conversa|negociacao|projeto|ideia)\\b", 0.85),
  ],
  proposta_enviada: [
    p("\\b(?:segue|aqui esta|aqui vai|aqui a|aqui o|olha a|olha o)\\b" + GAP + "(?:a |o |sua |seu |uma |um |em anexo |anexo |aqui )?(?:proposta|orcamento|cotacao|valores|tabela|simulacao|catalogo|tabela de precos)\\b"),
    p("\\b(?:proposta|orcamento|cotacao|simulacao)\\b" + GAP + "(?:enviada|enviado|em anexo|anexa|anexo|pronta|pronto|aqui|acima|segue|montada|montado|preparada|preparado)\\b"),
    p("\\b(?:te |lhe |vos )?(?:enviei|mandei|encaminhei|passei|montei|preparei|fiz|elaborei)\\b" + GAP + "(?:a |o |uma |um |sua |seu )?(?:proposta|orcamento|cotacao|simulacao|tabela|valores|catalogo)\\b"),
    p("\\b(?:o |os |seu |sua |nosso |nossa )?(?:valor|valores|investimento|preco|total|orcamento|mensalidade|plano|pacote|produto|servico)\\b" + GAP + "(?:fica|ficou|ficaria|sera|seria|e|sao|sai|saiu|custa|totaliza|total|de|por|em)\\b" + GAP + "(?:de |em |por |no total |um total de )?(?:rs|reais|\\d)", 0.85),
    p("\\b(?:fica|ficou|ficaria|sai|saiu|custa|cobramos|cobro|e|seria)\\b" + GAP + "(?:por |em |de |a |apenas |so |somente |ate |um total de )?(?:rs )\\d", 0.8),
    p("\\b(?:fica|ficou|ficaria|sai|saiu|custa|cobramos|cobro|seria)\\b" + GAP + "(?:por |em |de |a |apenas |so |somente |ate |um total de )?\\d{3,}\\b(?!\\s?h)", 0.8),
    p("\\b\\d{2,}\\s?(?:reais|rs|mil|k)\\b" + GAP + "(?:por mes|mensais|mensal|a vista|no pix|total|no total|cada|por unidade|a unidade|parcelado|em \\d+x)", 0.8),
    p("\\b(?:o )?(?:plano|pacote|modelo|produto|servico)\\b" + GAP + "(?:basico|simples|completo|premium|pro|plus|start|standard|gold|black)\\b" + GAP + "(?:custa|fica|sai|e|por|rs|\\d)", 0.75),
  ],
  oferece_reuniao: [
    p("\\b(?:podemos|vamos|vamo|posso|poderia|podiamos|que tal|bora|quer|gostaria de|topa|topam|prefere|pode ser|combinamos de)\\b" + GAP + "(?:marcar|agendar|combinar|fazer|ter|conversar|falar|bater|ver|ligar|passar|visitar|apresentar|mostrar|alinhar)\\b" + GAP + "(?:uma |um |com voce |a gente |por |pessoalmente |aqui |na )?(?:reuniao|call|chamada|conversa|videochamada|video|visita|papo|bate papo|apresentacao|demonstracao|demo|ligacao|telefone|meet|zoom|teams)?", 0.85),
    p("\\bqual (?:o |e o |seria o |sera o )?(?:melhor )?(?:dia|horario|periodo|turno|hora)\\b" + GAP + "(?:para|pra|voce|voces|vc|vcs|fica|e|ai|bom|melhor)?", 0.8),
    p("\\b(?:que horas|que hora|quando)\\b" + GAP + "(?:voce|voces|vc|vcs|fica|ficaria|seria|podemos|posso|pode)\\b" + GAP + "(?:melhor|bom|livre|disponivel|falar|conversar|ligar|marcar|atender)", 0.8),
    p("\\b(?:tem|teria|voce tem|voces tem) (?:disponibilidade|horario|um horario|agenda|um tempinho|um tempo)\\b", 0.85),
    p("\\bque tal\\b" + GAP + "(?:uma |um )?(?:reuniao|call|conversa|chamada|videochamada|visita|papo|bate papo|apresentacao|demonstracao|ligacao)\\b", 0.85),
    p("\\bposso (?:te )?(?:ligar|chamar|telefonar|passar ai|ir ai|visitar|fazer uma visita)\\b", 0.8),
  ],
  reuniao_marcada: [
    p("\\b(?:reuniao|call|visita|apresentacao|demonstracao|atendimento|encontro|conversa|ligacao|chamada|videochamada|horario)\\b" + GAP + "(?:marcada|marcado|agendada|agendado|confirmada|confirmado|combinada|combinado|reservada|reservado|fechada|fechado|anotada|anotado)\\b", 0.9),
    p("\\b(?:agendei|marquei|agendamos|marcamos|reservei|reservamos|deixei agendado|deixei marcado|deixei reservado|anotei|anotamos|confirmei|confirmamos|ja agendei|ja marquei)\\b" + GAP + "(?:a |o |uma |um |sua |seu |para |pra |no |na |as |dia |nossa |nosso )?", 0.9),
    p("\\b(?:ficou|esta|ta|fica|ficamos|ficam)\\b" + GAP + "(?:agendad[oa]|marcad[oa]|confirmad[oa]|combinad[oa]|reservad[oa]|para|pra)\\b" + GAP + "(?:" + DIAS + "|" + HORA + "|dia \\d{1,2}|amanha|hoje|\\d{1,2} \\d{1,2})", 0.9),
    p("\\b(?:combinado|certo|perfeito|fechado|confirmado|otimo|entao|ok|blz|beleza)\\b" + GAP + "(?:para|pra|entao|nos falamos|nos vemos|nos ligamos|te ligo|ligo|te espero|nos encontramos|encontramos)\\b" + GAP + "(?:" + DIAS + "|" + HORA + "|dia \\d{1,2})", 0.9),
    p("\\b(?:nos vemos|nos falamos|te ligo|ligo para voce|te espero|te aguardo|aguardo voce|aguardamos voce|estarei esperando|estaremos esperando|te vejo|nos vemos la|ate la|ate amanha|ate segunda|ate terca|ate quarta|ate quinta|ate sexta)\\b" + GAP + "(?:" + DIAS + "|" + HORA + "|dia \\d{1,2})", 0.85),
    p("\\b(?:segue|aqui esta|olha|vai|mandei|enviei|te mandei|te enviei)\\b" + GAP + "(?:o |a |um |uma )?(?:link|convite|endereco|localizacao)\\b" + GAP + "(?:da|de|do|para a|para o|pra|pro)?\\s*(?:reuniao|call|meet|zoom|teams|chamada|videochamada|visita|encontro|apresentacao|demonstracao)?", 0.8),
    p("\\b(?:convite|invite|link)\\b" + GAP + "(?:enviado|mandado|enviei|mandei|da reuniao|do meet|do zoom|do teams|da call)\\b", 0.85),
    p("\\bconfirm(?:o|ado|amos|ei|ou) (?:a |o |sua |seu |nossa |nosso )?(?:reuniao|visita|horario|call|conversa|encontro|atendimento|presenca)\\b", 0.9),
  ],
  oferece_proposta: [
    p("\\b(?:posso|quer que eu|gostaria que eu|quer|deseja|prefere que eu|podemos)\\b" + GAP + "(?:te |lhe |vos )?(?:enviar|mandar|passar|montar|preparar|fazer|encaminhar|elaborar|gerar|envie|mande|passe|monte|prepare|faca|encaminhe|elabore)\\b" + GAP + "(?:uma |um |a |o |os |as |sua |seu )?(?:proposta|orcamento|cotacao|simulacao|tabela|valores)", 0.85),
  ],
  oferece_contrato: [
    p("\\b(?:posso|quer que eu|gostaria que eu|quer|deseja|prefere que eu|podemos|vamos)\\b" + GAP + "(?:te |lhe |vos )?(?:enviar|mandar|passar|gerar|preparar|encaminhar|emitir|fazer|formalizar|fechar|envie|mande|passe|gere|prepare|encaminhe|emita|faca)\\b" + GAP + "(?:o |a |um |uma |seu |sua )?(?:contrato|pedido|cadastro|pagamento|link|pix|boleto|fechamento|matricula|reserva)", 0.85),
  ],
  contrato_enviado: [
    p("\\bsegue\\b" + GAP + "(?:o |a |em anexo |anexo |aqui )?(?:contrato|termo|minuta|link de assinatura|link para assinatura|link de pagamento|link para pagamento|boleto|pix|chave pix|fatura|dados para pagamento|dados bancarios|cobranca|ficha de cadastro|checkout)\\b", 0.9),
    p("\\b(?:enviei|mandei|encaminhei|gerei|emiti|passei|preparei|te enviei|te mandei)\\b" + GAP + "(?:o |a |um |uma |seu |sua )?(?:contrato|termo|minuta|link de pagamento|link de assinatura|link para pagamento|link para assinatura|link para assinar|boleto|pix|fatura|cobranca|ficha|checkout|chave)\\b", 0.85),
    p("\\b(?:aqui esta|aqui vai|aqui a|aqui o|olha o|olha a|vai o|vai a)\\b" + GAP + "(?:o |a |um |uma |seu |sua )?(?:contrato|termo|minuta|link de pagamento|link de assinatura|boleto|pix|chave pix|fatura|dados para pagamento|dados bancarios|cobranca|ficha de cadastro|checkout)\\b", 0.9),
    p("\\b(?:so|agora|e so|basta|falta so|so falta|falta|para finalizar|pra finalizar|para fechar|pra fechar)\\s+(?:assinar|pagar|enviar o comprovante|mandar o comprovante|confirmar o pagamento|assinar o contrato|o pagamento|a assinatura)\\b", 0.85),
    p("\\b(?:contrato|termo|minuta|boleto|fatura|cobranca|link de pagamento|link de assinatura)\\b" + GAP + "(?:enviado|enviada|em anexo|anexo|aqui|pronto|pronta|gerado|gerada|emitido|emitida|disponivel|na sua caixa|no seu e mail|por e mail|por email)\\b", 0.85),
    p("\\b(?:para|pra|e so|basta|so falta|falta so)\\b" + GAP + "(?:assinar|assinatura|pagar|pagamento|efetuar o pagamento|confirmar o pagamento|enviar o comprovante|mandar o comprovante)\\b", 0.8),
    p("\\b(?:assinatura|assinar)\\b" + GAP + "(?:digital|eletronica|online|pelo celular|no link|pelo link|do contrato|do termo)\\b", 0.85),
    p("\\b(?:chave pix|pix)\\b" + GAP + "(?:e|eh|:|cnpj|cpf|email|e mail|telefone|celular|aleatoria)\\b", 0.8),
    p("\\bdados (?:para|pra) (?:pagamento|deposito|transferencia|pix)\\b", 0.85),
  ],
  pagamento_recebido: [
    p("\\b(?:recebi|recebemos|identifiquei|identificamos|localizei|localizamos|vi aqui|vimos aqui|ja vi|ja vimos|conferi|conferimos)\\b" + GAP + "(?:o |a |seu |sua |aqui o |aqui a )?(?:pagamento|pix|comprovante|valor|deposito|transferencia|ted|boleto)\\b", 0.9),
    p("\\b(?:pagamento|pix|deposito|transferencia|boleto|valor)\\b" + GAP + "(?:confirmado|recebido|identificado|aprovado|compensado|conciliado|creditado|liquidado|caiu|entrou)\\b", 0.9),
    p("\\b(?:caiu|entrou|compensou|foi compensado|foi identificado|ja caiu|ja entrou)\\b" + GAP + "(?:o |a |aqui o |aqui a )?(?:pix|pagamento|valor|deposito|transferencia|boleto)?", 0.8),
    p("\\b(?:seja bem vindo|sejam bem vindos|bem vindo|bem vinda|bem vindos|bem vindas)\\b" + GAP + "(?:a familia|a nossa familia|ao time|a nossa equipe|ao grupo|aos nossos clientes|ao clube|a equipe|aos clientes)\\b", 0.85),
    p("\\b(?:obrigado|obrigada|agradecemos|agradeco)\\b" + GAP + "(?:pela|pelo|por) (?:compra|confianca|preferencia|contratacao|escolha|parceria|pagamento|negocio)\\b", 0.8),
  ],
};

// Eventos que dependem do que o vendedor acabou de oferecer: "sim", "pode ser", "amanhã às 15h"...
const AFIRMA = /^(?:sim|pode|pode sim|pode ser|pode ser sim|combinado|fechado|fechou|ok|okay|ta bom|ta certo|ta|beleza|perfeito|otimo|show|bora|vamos|vamo|topo|claro|com certeza|certo|isso|isso mesmo|por favor|por gentileza|quero|quero sim|aceito|manda|mande|envia|envie|pode mandar|pode enviar|pode fazer|pode emitir|pode gerar|pode marcar|pode agendar|vamos la|bora la|uhum|aham|positivo|tranquilo|de acordo|com certeza sim|sim por favor|pode sim por favor)(?:\s+\w+){0,3}$/;
const TEM_DIA_OU_HORA = new RegExp("\\b(?:" + DIAS + "|" + HORA + "|dia \\d{1,2}|\\d{1,2} \\d{2})\\b");


// ───────────────────────── conversa que não é de cliente ─────────────────────────
// Só valem quando não há nenhum sinal de venda na conversa (ver decidirEtapa).
const PESSOAL: Padrao[] = [
  p("\\b(?:meu amor|meu bem|amorzinho|mozao|benzinho|princesa|gatinha|gatinho|meu anjo|minha vida|meu lindo|minha linda|minha gata|meu gato)\\b", 0.9, false),
  p("\\b(?:te amo|te adoro|te quero|saudade de voce|to com saudade|estou com saudade|morrendo de saudade|beijo no coracao|beijinho|um beijo|beijos|abraco apertado|bjs|bjo)\\b", 0.85, false),
  p("\\b(?:como foi (?:o |seu )?(?:dia|trabalho|passeio|final de semana|fim de semana)|ja almocou|ja jantou|ja tomou cafe|dormiu bem|acordou bem|chegou bem|chegou em casa|ja chegou|ta em casa|esta em casa|vai sair hoje|vai pra casa|vai para casa)\\b", 0.85, false),
  p("\\b(?:churrasco|rolezinho|role|balada|barzinho|happy hour|cervejinha|pizza hoje|vamos beber|vamos sair|bora sair|vamos tomar uma|bora tomar uma|festinha|festa de aniversario|chá de bebe|cha de bebe|cha de panela|despedida de solteiro|casamento (?:do|da|de|dos)|batizado|formatura do|churras)\\b", 0.8, false),
  p("\\b(?:viu o jogo|o jogo (?:de|foi|ontem)|jogo ontem|(?:flamengo|corinthians|palmeiras|santos|vasco|gremio|cruzeiro|botafogo|fluminense|atletico|inter|sao paulo) (?:jogou|ganhou|perdeu|empatou))\\b", 0.8, false),
  p("^(?:mae|mamae|pai|painho|mainha|vovo|vo|tia|tio|filho|filha|amor|mano|mana)\\s+(?:to|estou|ja|vou|chego|cheguei|saindo|me|cade|liga|vem|vai|quer|precisa)\\b", 0.8, false),
  p("\\b(?:futebol|jogo do (?:flamengo|corinthians|palmeiras|sao paulo|santos|vasco|gremio|inter|cruzeiro|atletico|botafogo|fluminense)|campeonato|brasileirao|copa do mundo|quem ganhou o jogo|resultado do jogo|gol do|escalacao|time do coracao)\\b", 0.8, false),
  p("\\b(?:meu filho|minha filha|meus filhos|meu marido|minha esposa|minha mulher|meu namorado|minha namorada|meu noivo|minha noiva|minha mae|meu pai|minha sogra|meu sogro|meu irmao|minha irma|meu avo|minha avo|meu tio|minha tia|meu primo|minha prima|meu cunhado|minha cunhada|meu sobrinho|minha sobrinha)\\b" + GAP + "(?:esta|ta|foi|vai|passou|ficou|teve|ganhou|nasceu|quebrou|esta doente|ta doente|me ligou|viajou|chegou|fez|faz aniversario|esta gravida|ta gravida|esta internad|ta internad)", 0.8, false),
  p("\\b(?:buscar (?:as criancas|o menino|a menina|o neto|a neta)|levar (?:as criancas|o menino|a menina) (?:na|pra|para) (?:escola|creche|natacao|ingles)|reuniao de pais|boletim do|dever de casa|lição de casa|licao de casa|escolinha|pediatra|consulta (?:medica|no medico|do dentista|no dentista)|fui (?:no|ao) (?:medico|dentista)|exame de sangue|dor de cabeca|dor de barriga|dor nas costas|dor no corpo|estou doente|to doente|estou gripad[oa]|to gripad[oa]|de repouso|estou com febre|to com febre|gripe|covid|dengue)\\b", 0.8, false),
  p("\\b(?:deus (?:te )?abencoe|que deus|gloria a deus|gracas a deus|paz do senhor|culto|missa|igreja|oracao|orando|orar|reze por mim|ore por mim|santa ceia|batismo|retiro espiritual|dizimo)\\b", 0.8, false),
  p("\\b(?:novela|capitulo de ontem|serie|filme|netflix|meme|video engracado|olha essa foto|olha esse video|assiste isso|assista isso|viu o que aconteceu|fofoca|treta|bbb|reality)\\b", 0.8, false),
  p("\\b(?:me da (?:uma )?carona|me empresta|me emprestar|empresta (?:uns|um pouco)|vaquinha|rifa|sorteio entre|amigo secreto|bolao|me paga o que me deve|te devo|me deve|me da uma carona|carona ate|boleia|mudanca do|me ajuda na mudanca)\\b", 0.8, false),
  p("\\b(?:foto (?:da|do) (?:viagem|praia|familia|bebe|neném|nenem)|ferias na praia|viagem pra|viagem para|na praia|no sitio|na chacara|no clube hoje|do clube|no clube|feliz aniversario|parabens pelo aniversario|parabens pelo casamento|parabens pelo bebe|meus pesames|sinto muito pela perda|descanse em paz)\\b", 0.8, false),
  p("^(?:kkk+|rs+|haha+|rsrs+|kk+)\\s+(?:que (?:loucura|absurdo|fofo|lindo|bonito|engracado)|nossa|eita|meu deus)", 0.75, false),
];
const INTERNA: Padrao[] = [
  p("\\b(?:reuniao (?:da|de|do|dos|das) (?:equipe|time|diretoria|gerencia|lideranca)|reuniao (?:interna|de alinhamento interno)|alinhamento (?:interno|do time|da equipe)|reuniao com a diretoria|daily|dailys|retro do time|planning)\\b", 0.85, false),
  p("\\b(?:escala (?:de|do|da|dessa|desta|da proxima)|troca de (?:turno|escala|plantao)|trocar (?:o )?(?:turno|plantao)|cobrir (?:o )?(?:meu )?(?:turno|plantao|horario)|quem cobre|quem vai cobrir|quem (?:vai )?abre (?:a loja|o caixa|o escritorio)|quem vai abrir (?:a loja|o caixa|o escritorio)|quem fecha (?:a loja|o caixa|o escritorio)|abrir a loja amanha|fechar a loja hoje|chave da (?:loja|sala|empresa)|fechar o caixa|abrir o caixa|sangria do caixa)\\b", 0.85, false),
  p("\\b(?:bater o ponto|batida de ponto|esqueci (?:de )?bater o ponto|ajuste de ponto|banco de horas|hora extra|horas extras|folha de ponto|ponto eletronico|justificar (?:a )?falta|atestado|holerite|contracheque|folha de pagamento|vale refeicao|vale transporte|adiantamento salarial|decimo terceiro|rescisao|demissao|admissao|exame admissional|ferias do time|minhas ferias|pedir ferias|folga (?:amanha|hoje|na sexta|no sabado))\\b", 0.85, false),
  p("\\b(?:o chefe|a chefe|o gerente|a gerente|o diretor|a diretora|o supervisor|a supervisora|o coordenador|a coordenadora|o dono|a dona|o patrao|a patroa|o rh|a rh|o pessoal do rh)\\b" + GAP + "(?:pediu|mandou|quer|falou|disse|chamou|ta procurando|esta procurando|cobrou|reclamou|liberou|aprovou|autorizou|chegou|passou aqui)", 0.8, false),
  p("\\b(?:pessoal|equipe|time|galera|turma) (?:do|da|de|dos|das)|(?:setor de|departamento de)\\b" + GAP + "(?:comercial|financeiro|ti|tecnologia|rh|recursos humanos|marketing|logistica|estoque|producao|atendimento|suporte|compras|fiscal|juridico|diretoria|operacao|expedicao|manutencao|limpeza|cozinha|caixa|recepcao)", 0.8, false),
  p("\\b(?:colega de trabalho|colegas de trabalho|meu colega|minha colega|nosso colega|nossa colega|pessoal do trabalho|galera do trabalho|grupo do trabalho|grupo da equipe|grupo do time|grupo do setor|grupo da empresa|almoco da equipe|confraternizacao da empresa|amigo secreto da empresa|festa da empresa)\\b", 0.85, false),
  p("\\b(?:meta (?:do mes|da semana|do time|da equipe|de vendas do time)|bati a meta|batemos a meta|ranking de vendas|comissao (?:do mes|da semana|atrasada)|minha comissao|relatorio (?:do mes|da semana|semanal|mensal|de vendas)|planilha de (?:metas|vendas|controle|escala)|apresentacao interna|treinamento interno|onboarding da equipe)\\b", 0.8, false),
  p("\\b(?:o sistema (?:caiu|travou|esta fora|ta fora|esta fora do ar|ficou lento|nao abre)|a internet (?:caiu|ta ruim|esta ruim)|a impressora|o computador (?:travou|nao liga)|o wifi|a maquininha (?:caiu|nao funciona|ta com problema)|o ar condicionado|a luz acabou|faltou luz|o elevador)\\b", 0.8, false),
  p("\\b(?:cade o|cade a|onde esta o|onde ta o|viu o|viu a)\\b" + GAP + "(?:fulano|ciclano|beltrano|joao|maria|carlos|ana|pedro|marcos|paulo|lucas|rafael|juliana|fernanda|camila|bruno|aline|diego|renata|gerente|chefe|supervisor|motorista|entregador|vendedor novo|estagiario|estagiaria)", 0.8, false),
];
Object.assign(CLIENTE, { conversa_pessoal: PESSOAL, conversa_interna: INTERNA });

// ───────────────────────── detecção ─────────────────────────

const INICIO_CONDICIONAL = /^(?:se|caso|quando|talvez|quem sabe|acho que|pode ser que|imagina|supondo|hipoteticamente|digamos que)\b/;

function negado(norm: string, indice: number): boolean {
  const antes = norm.slice(Math.max(0, indice - 28), indice);
  return /(?:^|\s)(?:nao|nunca|jamais|nem|sem|ainda nao|tambem nao|nao vou|nao vamos|nao quero|nao preciso|nao precisa|nao da)\s+(?:\w+\s+){0,2}$/.test(antes);
}

function acharEm(frase: Frase, defs: Partial<Record<EventoInterno, Padrao[]>>, autor: Autor, indiceMsg: number, out: Sinal[]) {
  for (const [evento, padroes] of Object.entries(defs) as [Evento, Padrao[]][]) {
    let melhor: { peso: number; trecho: string } | null = null;
    for (const pad of padroes) {
      const m = pad.re.exec(frase.norm);
      if (!m) continue;
      if (pad.aceitaNegacao !== false && negado(frase.norm, m.index)) continue;
      // "se tiver desconto eu fecho" é negociação, não fechamento; "vou fechar?" como pergunta de dúvida também não conta
      if (INICIO_CONDICIONAL.test(frase.norm) && (evento === "quer_fechar" || evento === "pagou" || evento === "pagamento_recebido")) continue;
      if (frase.pergunta && (evento === "pagou" || evento === "quer_fechar") && /^(?:voces|voce|vc|vcs|aceita|aceitam|tem)\b/.test(frase.norm) && !/\b(?:contrato|boleto|pix|link)\b/.test(frase.norm)) continue;
      if (!melhor || pad.peso > melhor.peso) melhor = { peso: pad.peso, trecho: m[0].slice(0, 120) };
    }
    if (melhor) out.push({ evento, autor, peso: melhor.peso, trecho: melhor.trecho, indice: indiceMsg });
  }
}

/** Eventos de uma única mensagem (sem contexto das anteriores). */
export function eventosDaMensagem(texto: string, autor: Autor, indice = 0): Sinal[] {
  const out: Sinal[] = [];
  const defs = autor === "cliente" ? CLIENTE : VENDEDOR;
  for (const f of frasesDe(texto)) {
    const daFrase: Sinal[] = [];
    acharEm(f, defs, autor, indice, daFrase);
    // "fechei com outra empresa" é recusa, não fechamento nem negociação
    if (/\b(?:se|caso|desde que)\b/.test(f.norm) && daFrase.some((s) => s.evento === "negociando" && s.peso >= 0.8)) out.push(...daFrase.filter((s) => s.evento !== "quer_fechar"));
    else if (daFrase.some((s) => s.evento === "sem_interesse" && s.peso >= 0.9)) out.push(...daFrase.filter((s) => s.evento === "sem_interesse"));
    else out.push(...daFrase);
  }
  // o vendedor também diz coisas "de cliente" (ex.: "segue o comprovante" não, mas "o cliente quer reunião" não conta): só os eventos do próprio autor valem
  return out;
}

/** Eventos de uma conversa, na ordem. Inclui a leitura de "sim/pode ser" logo depois de uma oferta do vendedor. */
export function detectarEventos(msgs: Mensagem[]): Sinal[] {
  const out: Sinal[] = [];
  for (let i = 0; i < msgs.length; i++) {
    const m = msgs[i];
    const sinais = eventosDaMensagem(m.texto, m.autor, i);
    out.push(...sinais);
    if (m.autor !== "cliente") continue;
    // resposta curta do cliente à oferta anterior do vendedor
    const norm = limpar(normalizar(m.texto));
    if (!norm || norm.split(" ").length > 8) continue;
    const anterior = [...msgs.slice(0, i)].reverse().find((x) => x.autor === "vendedor");
    if (!anterior) continue;
    const oferta = eventosDaMensagem(anterior.texto, "vendedor", i - 1).map((s) => s.evento);
    const aceita = AFIRMA.test(norm) || TEM_DIA_OU_HORA.test(norm);
    if (!aceita || /\b(?:nao|nunca|depois|talvez)\b/.test(norm)) continue;
    if (oferta.includes("oferece_reuniao" as Evento)) out.push({ evento: "reuniao_marcada", autor: "cliente", peso: 0.85, trecho: norm.slice(0, 60), indice: i });
    else if (oferta.includes("oferece_proposta" as Evento) && AFIRMA.test(norm)) out.push({ evento: "pediu_preco", autor: "cliente", peso: 0.85, trecho: norm.slice(0, 60), indice: i });
    else if (oferta.includes("oferece_contrato" as Evento) && AFIRMA.test(norm)) out.push({ evento: "quer_fechar", autor: "cliente", peso: 0.85, trecho: norm.slice(0, 60), indice: i });
  }
  // eventos auxiliares de oferta não viram decisão
  return out.filter((s) => !["oferece_reuniao", "oferece_proposta", "oferece_contrato"].includes(s.evento as string));
}

// ───────────────────────── etapas do funil ─────────────────────────

/** Que tipo de etapa é, pelo nome (cada empresa dá o seu nome). Null quando o nome não diz nada. */
export function tipoDaEtapa(nome: string): TipoEtapa | null {
  const n = normalizar(nome);
  if (!n) return null;
  if (/\b(?:perdid\w*|descart\w*|desqualific\w*|nao qualific\w*|sem interesse|cancelad\w*|lost|churn)\b/.test(n)) return "perdido";
  if (/\b(?:ganh\w*|convertid\w*|fechado|fechada|venda realizada|venda concluida|vendido|cliente ativo|pos venda|onboarding|implantacao)\b/.test(n)) return "ganho";
  if (/\b(?:contrato|assinatura|fechamento|formaliza\w*|documenta\w*|pagamento|cobranca|checkout|aguardando pagamento)\b/.test(n)) return "contrato";
  if (/\b(?:negocia\w*|contraproposta|ajuste|condicoes)\b/.test(n)) return "negociacao";
  if (/\b(?:proposta|orcamento|cotacao|simulacao|precifica\w*|valores)\b/.test(n)) return "proposta";
  if (/\b(?:reuniao|call|visita|demonstracao|apresentacao|agendad\w*|agendamento|entrevista|consulta|avaliacao)\b/.test(n)) return "reuniao";
  if (/\b(?:diagnostico|descoberta|levantamento|mapeamento)\b/.test(n)) return "diagnostico";
  if (/\b(?:follow|retorno|retomar|nutri\w*|recontato|aguardando|pensando|stand by|geladeira|futuro|repescagem|reativa\\w*|resgate)\b/.test(n)) return "followup";
  if (/\b(?:qualifica\w*|diagnostico|sondagem|triagem|interesse|em contato|contato feito|atendimento|conversa|conversando|descoberta)\b/.test(n)) return "qualificacao";
  if (/\b(?:novo|nova|novos|novas|entrada|lead|leads|prospec\w*|inbox|primeiro contato|captacao|a contatar|sem contato|topo)\b/.test(n)) return "entrada";
  return null;
}

const ORDEM: TipoEtapa[] = ["entrada", "qualificacao", "diagnostico", "reuniao", "proposta", "negociacao", "contrato", "ganho"];

const EVENTO_PARA_TIPO: Partial<Record<Evento, TipoEtapa>> = {
  interesse: "qualificacao",
  descreve_necessidade: "diagnostico",
  pedido_item: "proposta",
  cobrou_retorno: "followup",
  pediu_preco: "proposta",
  quer_reuniao: "reuniao",
  reuniao_marcada: "reuniao",
  proposta_enviada: "proposta",
  negociando: "negociacao",
  quer_fechar: "contrato",
  contrato_enviado: "contrato",
  retornar_depois: "followup",
  pagou: "ganho",
  pagamento_recebido: "ganho",
};

const SEM_VENDA: Evento[] = ["sem_interesse", "desqualifica", "conversa_pessoal", "conversa_interna"];

export type Decisao = {
  decisao: "avancar" | "manter" | "duvida" | "sugerir_ganho" | "sugerir_perda" | "sugerir_desqualificar";
  idxNovo?: number;
  tipoAlvo?: TipoEtapa;
  evento?: Evento;
  evidencia?: string;
  confianca: number;
  motivo: string;
  sinais: Sinal[];
};

export type EntradaDecisao = {
  etapas: string[];
  idxAtual: number; // -1 = lead novo
  msgs: Mensagem[]; // da mais antiga para a mais nova; passe só a janela recente (ex.: últimas 8 mensagens ou 2 dias)
  minimoAuto?: number; // confiança mínima para decidir sozinho (padrão 0.8)
};

/** Decide a etapa por regra. "duvida" quer dizer: nenhuma regra bastou, chame a IA. */
export function decidirEtapa(e: EntradaDecisao): Decisao {
  const minimo = e.minimoAuto ?? 0.8;
  const sinais = detectarEventos(e.msgs);
  const tipos = e.etapas.map(tipoDaEtapa);
  const atual = e.idxAtual >= 0 ? tipos[e.idxAtual] : null;
  const base = { sinais } as const;
  if (!sinais.length) return { decisao: "manter", confianca: 0.5, motivo: "nenhum padrao de venda na conversa", ...base };

  const ultimoCliente = [...e.msgs].map((m, i) => ({ m, i })).filter((x) => x.m.autor === "cliente").map((x) => x.i);
  const recentes = new Set(ultimoCliente.slice(-3));
  const fora = sinais.find((s) => (s.evento === "conversa_pessoal" || s.evento === "conversa_interna") && s.autor === "cliente" && recentes.has(s.indice) && s.peso >= 0.8);
  if (fora && atual !== "ganho" && !sinais.some((s) => !SEM_VENDA.includes(s.evento) && s.peso >= 0.8)) {
    return { decisao: "sugerir_desqualificar", evento: fora.evento, evidencia: fora.trecho, confianca: fora.peso, motivo: fora.evento === "conversa_pessoal" ? "conversa pessoal, nao e cliente; so uma pessoa move para desqualificado" : "conversa interna de colegas de trabalho, nao e cliente; so uma pessoa move para desqualificado", ...base };
  }
  const desq = sinais.find((s) => s.evento === "desqualifica" && s.autor === "cliente" && recentes.has(s.indice) && s.peso >= 0.7);
  if (desq) return { decisao: "sugerir_desqualificar", evento: "desqualifica", evidencia: desq.trecho, confianca: desq.peso, motivo: "numero errado, curriculo, fornecedor ou pedido para sair da lista; so uma pessoa move para desqualificado", ...base };
  const negativo = sinais.find((s) => s.evento === "sem_interesse" && s.autor === "cliente" && recentes.has(s.indice) && s.peso >= minimo);
  const positivos = sinais.filter((s) => !SEM_VENDA.includes(s.evento));
  const ultimoPositivo = positivos.reduce((a, s) => Math.max(a, s.indice), -1);

  if (negativo) {
    if (negativo.indice >= ultimoPositivo) return { decisao: "sugerir_perda", evento: "sem_interesse", evidencia: negativo.trecho, confianca: negativo.peso, motivo: "o cliente recusou; so uma pessoa move para perda", ...base };
    return { decisao: "duvida", evento: "sem_interesse", evidencia: negativo.trecho, confianca: 0.5, motivo: "recusa e interesse misturados na mesma conversa", ...base };
  }

  const ganho = positivos.filter((s) => EVENTO_PARA_TIPO[s.evento] === "ganho" && s.peso >= minimo).sort((a, b) => b.indice - a.indice)[0];
  if (ganho && atual !== "ganho") return { decisao: "sugerir_ganho", tipoAlvo: "ganho", evento: ganho.evento, evidencia: ganho.trecho, confianca: ganho.peso, motivo: "pagamento citado; fechar venda e decisao de uma pessoa", ...base };

  const fortes = positivos.filter((s) => s.peso >= minimo);
  const fracos = positivos.filter((s) => s.peso < minimo);

  // retornar_depois só vale se for a última coisa dita
  const retornar = fortes.filter((s) => s.evento === "retornar_depois" || s.evento === "cobrou_retorno").sort((a, b) => b.indice - a.indice)[0];
  const progresso = fortes.filter((s) => s.evento !== "retornar_depois" && s.evento !== "cobrou_retorno" && EVENTO_PARA_TIPO[s.evento] && EVENTO_PARA_TIPO[s.evento] !== "ganho");
  const melhorProgresso = progresso.reduce<Sinal | null>((a, s) => {
    const t = EVENTO_PARA_TIPO[s.evento]!;
    const ta = a ? EVENTO_PARA_TIPO[a.evento]! : null;
    if (!a || ORDEM.indexOf(t) > ORDEM.indexOf(ta!) || (ORDEM.indexOf(t) === ORDEM.indexOf(ta!) && s.indice > a.indice)) return s;
    return a;
  }, null);

  let escolhido: Sinal | null = null;
  if (retornar && (!melhorProgresso || retornar.indice >= melhorProgresso.indice)) escolhido = retornar;
  else if (melhorProgresso) escolhido = melhorProgresso;

  if (!escolhido) {
    if (fracos.length) return { decisao: "duvida", evento: fracos[0].evento, evidencia: fracos[0].trecho, confianca: fracos[0].peso, motivo: "so ha sinais fracos", ...base };
    return { decisao: "manter", confianca: 0.5, motivo: "nenhum sinal de avanco", ...base };
  }

  const tipoAlvo = EVENTO_PARA_TIPO[escolhido.evento]!;
  const idxNovo = e.etapas.findIndex((_, i) => tipos[i] === tipoAlvo);
  // funil sem etapa de qualificação/diagnóstico (ex.: Vendas Rápidas): o lead segue onde está
  if (idxNovo < 0 && (tipoAlvo === "qualificacao" || tipoAlvo === "diagnostico")) return { decisao: "manter", tipoAlvo, evento: escolhido.evento, evidencia: escolhido.trecho, confianca: escolhido.peso, motivo: "o funil nao tem etapa de " + tipoAlvo + "; o lead segue onde esta", ...base };
  if (idxNovo < 0) return { decisao: "duvida", tipoAlvo, evento: escolhido.evento, evidencia: escolhido.trecho, confianca: escolhido.peso, motivo: `o funil nao tem etapa do tipo ${tipoAlvo}`, ...base };
  if (idxNovo <= e.idxAtual) return { decisao: "manter", idxNovo, tipoAlvo, evento: escolhido.evento, evidencia: escolhido.trecho, confianca: escolhido.peso, motivo: "o lead ja esta nessa etapa ou alem", ...base };

  // conflito: sinal forte contrário na mesma janela (ex.: quer fechar e também diz que vai pensar)
  const conflito = fortes.find((s) => s.evento === "retornar_depois") && escolhido.evento !== "retornar_depois" && fortes.some((s) => s.evento === "retornar_depois" && s.indice >= escolhido!.indice);
  if (conflito) return { decisao: "duvida", idxNovo, tipoAlvo, evento: escolhido.evento, evidencia: escolhido.trecho, confianca: 0.5, motivo: "avanco e adiamento na mesma conversa", ...base };

  return { decisao: "avancar", idxNovo, tipoAlvo, evento: escolhido.evento, evidencia: escolhido.trecho, confianca: escolhido.peso, motivo: `evento ${escolhido.evento} indica etapa do tipo ${tipoAlvo}`, ...base };
}

// ───────────────────────── atividades (o que fazer, quem faz e quando) ─────────────────────────
// Lê a conversa e sugere as atividades que o SPY oferece: Ligação, E-mail, Reunião e Outro (com prazo e hora quando a fala traz).

export type TipoAtividade = "Ligação" | "E-mail" | "Reunião" | "Outro";
export type TipoPrazo = "agora" | "hoje" | "mais_tarde" | "amanha" | "depois_de_amanha" | "dia_da_semana" | "semana_que_vem" | "mes_que_vem" | "dia_do_mes" | "em_dias" | "em_semanas" | "em_meses";
export type Prazo = { tipo: TipoPrazo; valor?: string | number; hora?: string };
export type Atividade = { tipo: TipoAtividade; titulo: string; responsavel: "vendedor" | "cliente"; prazo?: Prazo; evidencia: string; indice: number; motivo: string };

const NUM_EXTENSO: Record<string, number> = { um: 1, uma: 1, dois: 2, duas: 2, tres: 3, quatro: 4, cinco: 5, seis: 6, sete: 7, oito: 8, nove: 9, dez: 10, quinze: 15, vinte: 20, trinta: 30 };
const DIAS_SEMANA = ["domingo", "segunda", "terca", "quarta", "quinta", "sexta", "sabado"];

/** Prazo e hora ditos na frase (texto já normalizado). */
export function extrairPrazo(norm: string): Prazo | undefined {
  let hora: string | undefined;
  const h = /\b(\d{1,2})\s?(?:h|horas?)\s?(\d{2})?\b/.exec(norm);
  if (h && Number(h[1]) <= 23) hora = `${String(Number(h[1])).padStart(2, "0")}:${h[2] ?? "00"}`;
  else if (/\bmeio dia\b/.test(norm)) hora = "12:00";
  const com = (p: Prazo): Prazo => (hora ? { ...p, hora } : p);
  if (/\bdepois de amanha\b/.test(norm)) return com({ tipo: "depois_de_amanha" });
  if (/\bamanha\b/.test(norm)) return com({ tipo: "amanha" });
  const dm = /\b(?:em|daqui a|dentro de)\s+(?:uns |umas |mais ou menos )?(\d+|um|uma|dois|duas|tres|quatro|cinco|seis|sete|oito|nove|dez|quinze|vinte|trinta)\s+(dias?|semanas?|meses|mes)\b/.exec(norm);
  if (dm) {
    const n = /^\d+$/.test(dm[1]) ? Number(dm[1]) : NUM_EXTENSO[dm[1]] ?? 1;
    return com({ tipo: dm[2].startsWith("dia") ? "em_dias" : dm[2].startsWith("sem") ? "em_semanas" : "em_meses", valor: n });
  }
  if (/\b(?:semana que vem|proxima semana)\b/.test(norm)) return com({ tipo: "semana_que_vem" });
  if (/\b(?:mes que vem|proximo mes)\b/.test(norm)) return com({ tipo: "mes_que_vem" });
  const dia = /\bdia (\d{1,2})\b/.exec(norm);
  if (dia && Number(dia[1]) >= 1 && Number(dia[1]) <= 31) return com({ tipo: "dia_do_mes", valor: Number(dia[1]) });
  const sem = new RegExp("\\b(" + DIAS_SEMANA.join("|") + ")(?: feira)?\\b").exec(norm);
  if (sem) return com({ tipo: "dia_da_semana", valor: sem[1] });
  if (/\bhoje\b/.test(norm)) return com({ tipo: "hoje" });
  if (/\b(?:agora|neste momento|agora mesmo)\b/.test(norm)) return com({ tipo: "agora" });
  if (/\b(?:mais tarde|daqui a pouco|logo mais|em instantes|mais pra tarde)\b/.test(norm)) return com({ tipo: "mais_tarde" });
  if (hora) return com({ tipo: "hoje" });
  return undefined;
}

type RegraAtividade = { re: RegExp; tipo: TipoAtividade; titulo: string; responsavel: "vendedor" | "cliente"; autor: Autor };
const OBJ_ENVIO = "(?:a |o |uma |um |sua |seu |os |as )?(?:proposta|orcamento|cotacao|simulacao|tabela|catalogo|material|apresentacao|contrato|boleto|pix|link|valores|precos|fatura|nota fiscal|nota|comprovante|dados|informacoes|detalhes|fotos|video|portfolio|cronograma|minuta|termo)";
const REGRAS_ATIVIDADE: RegraAtividade[] = [
  // o cliente pede
  { autor: "cliente", tipo: "Ligação", titulo: "Ligar para o cliente", responsavel: "vendedor", re: /\b(?:me liga|me ligue|me liguem|pode me ligar|podem me ligar|consegue me ligar|liga para mim|ligue para mim|me telefona|me telefone|pode ligar|podem ligar|me chama no telefone|prefiro ligacao|prefiro uma ligacao|quero uma ligacao|queria uma ligacao|retorna a ligacao|retorne a ligacao|me retorna por telefone|me da um toque|me da uma ligada|da uma ligada)\b/ },
  { autor: "cliente", tipo: "E-mail", titulo: "Enviar e-mail ao cliente", responsavel: "vendedor", re: new RegExp("\\b(?:manda|mande|envia|envie|encaminha|encaminhe|pode mandar|pode enviar|podem mandar|podem enviar|me manda|me envie|me envia|me mande|prefiro|preferia|melhor)\\b(?:\\s+\\w+){0,6}\\s+(?:por |no |pelo |via |em )(?:meu |seu |o |nosso )?(?:e mail|email|gmail|outlook|hotmail)\\b") },
  { autor: "cliente", tipo: "Reunião", titulo: "Visita ao cliente", responsavel: "vendedor", re: /\b(?:pode|podem|poderia|poderiam) (?:vir|passar|aparecer|visitar)\b(?:\s+\w+){0,3}\s+(?:aqui|na minha|no meu|na nossa|no nosso|em minha|em nossa|na empresa|na loja|no escritorio)\b/ },
  { autor: "cliente", tipo: "Outro", titulo: "Enviar orçamento/proposta", responsavel: "vendedor", re: new RegExp("\\b(?:me manda|me mande|me envia|me envie|pode me mandar|pode me enviar|podem me enviar|podem me mandar|manda|mande|envia|envie|preciso de|quero|queria|gostaria de)\\b(?:\\s+\\w+){0,3}\\s+(?:um |uma |o |a )?(?:orcamento|proposta|cotacao|simulacao|tabela de precos|lista de precos|valores)\\b") },
  { autor: "cliente", tipo: "Outro", titulo: "Enviar contrato / dados de pagamento", responsavel: "vendedor", re: new RegExp("\\b(?:pode|podem|manda|mande|envia|envie|gera|gere|emite|emita|preciso do|quero o|me passa|me passe)\\b(?:\\s+\\w+){0,3}\\s+(?:o |a |um |uma )?(?:contrato|boleto|pix|chave pix|link de pagamento|dados para pagamento|nota fiscal|fatura|termo)\\b") },
  { autor: "cliente", tipo: "Outro", titulo: "Retomar contato com o cliente", responsavel: "vendedor", re: /\b(?:me chama|me chame|me procura|me procure|me avisa|me aviso|me contata|me contate|retorna|retorne|volta a falar|entra em contato)\b(?:\s+\w+){0,3}\s+(?:depois|mais tarde|amanha|semana que vem|proxima semana|mes que vem|proximo mes|em (?:\d+|uns|uma|um|duas|dois|tres|quatro|cinco|seis|sete|oito|dez|quinze|vinte)|em instantes|daqui a|logo mais|na segunda|na terca|na quarta|na quinta|na sexta|segunda|terca|quarta|quinta|sexta|sabado|domingo|no sabado|no domingo|dia \d+|hoje)/ },
  { autor: "cliente", tipo: "Outro", titulo: "Conferir pagamento do cliente", responsavel: "vendedor", re: /\b(?:vou pagar|vamos pagar|pago|pagamos|faco o pix|fazemos o pix|deposito|depositamos|transfiro|transferimos|quito|quitamos|acerto|acertamos)\b(?:\s+\w+){0,3}\s+(?:amanha|hoje|dia \d+|na segunda|na terca|na quarta|na quinta|na sexta|no sabado|segunda|terca|quarta|quinta|sexta|sabado|domingo|semana que vem|proxima semana|mes que vem|proximo mes|depois de amanha|em (?:\d+|uns|dois|duas|tres|quatro|cinco|seis|sete|oito|dez|quinze|vinte)|daqui a (?:\d+|dois|duas|tres|quatro|cinco|seis|sete|dez|quinze|vinte|uma|um))/ },
  { autor: "cliente", tipo: "Outro", titulo: "Receber retorno do cliente", responsavel: "cliente", re: /\b(?:eu te retorno|te retorno|te falo|eu te falo|te aviso|eu te aviso|te chamo|eu te chamo|te procuro|eu te procuro|dou retorno|eu volto|volto a falar|entro em contato)\b(?:\s+\w+){0,3}\s+(?:depois|mais tarde|amanha|semana que vem|proxima semana|mes que vem|proximo mes|em (?:\d+|uns|uma|um|duas|dois|tres|quatro|cinco|seis|sete|oito|dez|quinze|vinte)|em instantes|daqui a|logo mais|na segunda|na terca|na quarta|na quinta|na sexta|segunda|terca|quarta|quinta|sexta|sabado|domingo|no sabado|no domingo|dia \d+|hoje|agora)/ },
  // o vendedor promete
  { autor: "vendedor", tipo: "Ligação", titulo: "Ligar para o cliente", responsavel: "vendedor", re: /\b(?:te ligo|ligo para voce|ligo pra voce|vou te ligar|vou ligar|te telefono|vou te telefonar|retorno a ligacao|te chamo no telefone|estarei ligando|ligarei|vamos nos falar por telefone|te dou uma ligada|te dou um toque)\b/ },
  { autor: "vendedor", tipo: "E-mail", titulo: "Enviar e-mail ao cliente", responsavel: "vendedor", re: new RegExp("\\b(?:vou|irei|ja vou|vou te|te|estou|estarei|ja estou|ja estarei)\\s*(?:enviando|mandando|enviar|mandar|encaminhar|encaminho|envio|mando|encaminhando|passando|passo)\\b(?:\\s+\\w+){0,6}\\s+(?:por |no |pelo |via |em )(?:meu |seu |o |nosso )?(?:e mail|email|gmail|outlook)\\b") },
  { autor: "vendedor", tipo: "Outro", titulo: "Enviar proposta/orçamento", responsavel: "vendedor", re: new RegExp("\\b(?:vou|irei|ja vou|vou te|te)\\s*(?:enviar|mandar|passar|encaminhar|preparar|montar|fazer|elaborar|gerar|emitir|enviarei|mandarei|envio|mando|passo|encaminho|preparo|monto|faco|elaboro|gero|emito)\\b(?:\\s+\\w+){0,2}\\s+" + OBJ_ENVIO + "\\b") },
  { autor: "vendedor", tipo: "Outro", titulo: "Retornar ao cliente", responsavel: "vendedor", re: /\b(?:te retorno|te dou retorno|volto a falar|retorno para voce|retorno pra voce|vou verificar e te|vou ver e te|vou consultar e te|vou checar e te|te aviso|entro em contato|te procuro|volto a te chamar|te dou um posicionamento|te passo um posicionamento|te trago uma resposta|te respondo)\b/ },
  { autor: "vendedor", tipo: "Outro", titulo: "Verificar internamente e retornar", responsavel: "vendedor", re: /\b(?:vou|vamos|irei) (?:verificar|conferir|checar|consultar|ver|confirmar|alinhar|levantar|apurar)\b(?:\s+\w+){0,3}\s+(?:com|no|na|junto|o setor|a equipe|o time|o estoque|o financeiro|a diretoria|o gerente|a gerencia|o juridico|a producao|a logistica)\b/ },
  { autor: "vendedor", tipo: "Reunião", titulo: "Visita ao cliente", responsavel: "vendedor", re: /\b(?:passo ai|vou ai|vou ate ai|vou visitar|vou passar ai|passarei ai|estarei ai|chego ai|vou na sua|vou na sua empresa|vou ate a sua|faco uma visita|fazemos uma visita|visita (?:agendada|marcada|confirmada))\b/ },
  { autor: "vendedor", tipo: "Outro", titulo: "Cobrar retorno do cliente", responsavel: "vendedor", re: /\b(?:vou cobrar|volto a cobrar|vou retomar|retomo (?:o )?contato|retomo com voce|vou acompanhar|acompanho de perto|volto a te cobrar|cobro um retorno|cobro retorno)\b/ },
];

/** Atividades que a conversa pede (o que fazer, de que tipo, quem faz e com que prazo). */
export function sugerirAtividades(msgs: Mensagem[]): Atividade[] {
  const out: Atividade[] = [];
  const vistas = new Set<string>();
  const add = (a: Atividade) => { const k = a.tipo + "|" + a.titulo + "|" + a.indice; if (!vistas.has(k)) { vistas.add(k); out.push(a); } };
  msgs.forEach((m, indice) => {
    const frases = frasesDe(m.texto);
    const regras = REGRAS_ATIVIDADE.filter((r) => r.autor === m.autor);
    const eventos = eventosDaMensagem(m.texto, m.autor, indice).filter((s) => s.peso >= 0.8).map((s) => s.evento);
    const texto = frases.map((f) => f.norm).join(" . ");
    const prazoMsg = extrairPrazo(texto);
    const prazoFrase = (norm: string) => extrairPrazo(norm) ?? prazoMsg;
    let ligacaoPedida = false;
    for (const f of frases) {
      for (const r of regras) {
        const x = r.re.exec(f.norm);
        if (!x) continue;
        if (r.re.source.includes("me liga") && negado(f.norm, x.index)) continue;
        if (r.tipo === "Ligação") ligacaoPedida = true;
        const retorno = r.titulo === "Receber retorno do cliente";
        add({ tipo: r.tipo, titulo: r.titulo, responsavel: r.responsavel, prazo: prazoFrase(f.norm), evidencia: x[0], indice, motivo: retorno ? "o cliente prometeu voltar a falar" : m.autor === "cliente" ? "o cliente pediu" : "o vendedor prometeu" });
      }
    }
    // eventos de venda que viram atividade
    if (m.autor === "cliente") {
      if (eventos.includes("quer_reuniao") && !ligacaoPedida) add({ tipo: "Reunião", titulo: "Reunião com o cliente", responsavel: "vendedor", prazo: prazoMsg, evidencia: texto.slice(0, 80), indice, motivo: "o cliente pediu reunião" });
      if (eventos.includes("pediu_preco") && !out.some((a) => a.indice === indice && a.titulo === "Enviar orçamento/proposta")) add({ tipo: "Outro", titulo: "Enviar orçamento/proposta", responsavel: "vendedor", prazo: prazoMsg, evidencia: texto.slice(0, 80), indice, motivo: "o cliente pediu preço" });
      if (eventos.includes("pedido_item") && !out.some((a) => a.indice === indice && a.titulo === "Enviar orçamento/proposta")) add({ tipo: "Outro", titulo: "Enviar orçamento/proposta", responsavel: "vendedor", prazo: prazoMsg, evidencia: texto.slice(0, 80), indice, motivo: "o cliente listou o que quer comprar" });
      if (eventos.includes("quer_fechar") && !out.some((a) => a.indice === indice && a.titulo.startsWith("Enviar contrato"))) add({ tipo: "Outro", titulo: "Enviar contrato / dados de pagamento", responsavel: "vendedor", prazo: prazoMsg, evidencia: texto.slice(0, 80), indice, motivo: "o cliente quer fechar" });
      if (eventos.includes("retornar_depois") && prazoMsg && !out.some((a) => a.indice === indice)) add({ tipo: "Outro", titulo: "Retomar contato com o cliente", responsavel: "vendedor", prazo: prazoMsg, evidencia: texto.slice(0, 80), indice, motivo: "o cliente adiou com data" });
    } else {
      if (eventos.includes("reuniao_marcada")) add({ tipo: "Reunião", titulo: "Reunião com o cliente", responsavel: "vendedor", prazo: prazoMsg, evidencia: texto.slice(0, 80), indice, motivo: "o vendedor marcou a reunião" });
      if (eventos.includes("proposta_enviada") && prazoMsg) add({ tipo: "Outro", titulo: "Cobrar retorno da proposta", responsavel: "vendedor", prazo: prazoMsg, evidencia: texto.slice(0, 80), indice, motivo: "a proposta foi enviada; combinar prazo de retorno" });
    }
  });
  return out;
}

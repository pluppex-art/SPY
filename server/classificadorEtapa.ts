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
  | "sem_interesse"; // não quer, já fechou com outro, pediu para parar

type EventoInterno = Evento | "oferece_reuniao" | "oferece_proposta" | "oferece_contrato";

export type TipoEtapa = "entrada" | "qualificacao" | "reuniao" | "proposta" | "negociacao" | "followup" | "contrato" | "ganho" | "perdido";

export type Mensagem = { autor: Autor; texto: string };

export type Sinal = { evento: Evento; autor: Autor; peso: number; trecho: string; indice: number };

// ───────────────────────── normalização ─────────────────────────

const ABREVIACOES: Record<string, string> = {
  vc: "voce", vcs: "voces", voc: "voce", tbm: "tambem", tb: "tambem", pq: "porque", porq: "porque", q: "que", n: "nao", nn: "nao", naum: "nao",
  blz: "beleza", obg: "obrigado", obgd: "obrigado", obrigada: "obrigado", vlw: "valeu", pfv: "por favor", pf: "por favor", plmdds: "por favor", pls: "por favor",
  orc: "orcamento", orcamentos: "orcamento", hrs: "horas", hr: "hora", hs: "horas", amanha: "amanha", dps: "depois", msm: "mesmo", mt: "muito", mto: "muito",
  qdo: "quando", qnd: "quando", qto: "quanto", qnto: "quanto", qual: "qual", cmg: "comigo", td: "tudo", tds: "todos", ctt: "contato", info: "informacao", infos: "informacoes",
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

const SAUDACAO = /^(?:(?:oi+|ola+|opa+|eai|e ai|ei|fala ai|fala|bom dia+|boa tarde|boa noite|tudo bem|tudo certo|eee ai|salve)\s+)+/;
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

const EU_QUERO = "(?:quero|queria|gostaria|gostaria de|preciso|precisava|pretendo|topo|bora|vamos|vamo|podemos|podia|podiamos|poderia|poderiamos|pode|podem|da para|seria possivel|e possivel|tem como|como faco para|como fazemos para|vou querer|vou precisar)";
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
    p("\\b(?:quero|queria|gostaria de|queremos) conhecer\\b"),
    p("\\bfalaram (?:muito )?bem (?:de|do|da)\\b", 0.8),
    p("\\bgostaria de (?:saber|conhecer|entender|informacoes|mais informacoes|ter mais)\\b"),
    p("\\bqueria (?:saber|conhecer|entender|informacoes|mais informacoes|tirar uma duvida|tirar duvida|fazer uma pergunta)\\b"),
    p("\\bcomo funciona(?:m)?\\b"),
    p("\\bquais (?:os |as )?(?:produtos|servicos|planos|opcoes|modelos|formas|tipos|marcas|categorias|cursos|pacotes|cores)\\b"),
    p("\\bvoces (?:tem|trabalham|fazem|vendem|atendem|oferecem|possuem|entregam|instalam|prestam)\\b"),
    p("\\b(?:voce|vc) (?:tem|trabalha|faz|vende|atende|oferece|possui|entrega|instala|presta)\\b", 0.8),
    p("\\b(?:vi|vimos|achei|encontrei|descobri|conheci)\\b" + GAP + "(?:anuncio|post|instagram|insta|facebook|site|perfil|video|pagina|indicacao|google|panfleto|vitrine)", 0.85),
    p("\\b(?:vim|viemos)\\b" + GAP + "(?:pelo|pela|pelo seu|atraves|por causa|indicado|indicada|indicacao)", 0.85),
    p("\\b(?:mais )?informac(?:ao|oes)\\b", 0.7),
    p("\\b(?:pode|poderia|consegue) (?:me )?(?:explicar|detalhar|falar mais|contar mais|passar mais detalhes|mandar detalhes)\\b"),
    p("\\b(?:tem|teria|ha) (?:disponibilidade|estoque|vaga|vagas|pronta entrega)\\b", 0.75),
    p("\\b(?:atende|entrega|instala|trabalha|funciona) (?:em|na|no|aqui|aos|nas)\\b", 0.7),
  ],
  pediu_preco: [
    p("\\bquanto\\b(?:\\s+\\w+){0,2}\\s+(?:cobram|cobra|cobrando|custa|custam|fica|ficam|sai|saem|pagar)\\b"),
    p("^quanto$", 0.75),
    p("\\bquanto (?:custa|custam|fica|ficam|sai|saem|e|vale|valem|cobram|cobra|cobrando|pagaria|vou pagar|seria|ficaria|ficaria o|pago)\\b"),
    p("\\bqual (?:o |e o |seria o |sera o )?(?:valor|preco|investimento|custo|orcamento|mensalidade|taxa)\\b"),
    p("\\bqual (?:a |e a |seria a )?(?:mensalidade|taxa|comissao|parcela|entrada)\\b"),
    p("\\b(?:tabela|lista) de precos?\\b"),
    p("\\bme (?:passa|passe|manda|mande|envia|envie|fala|diz|informa|informe|mostra|mostre)\\b" + GAP + PRODUTO),
    p("\\b(?:pode|poderia|consegue|conseguem|podem|podiam|poderiam) (?:me )?(?:passar|mandar|enviar|fazer|montar|preparar|calcular|informar)\\b" + GAP + PRODUTO),
    p("\\b(?:quero|queria|preciso|precisava|gostaria|gostaria de|necessito|solicito)\\b" + GAP + "(?:um |uma |de |de um |de uma )?(?:orcamento|cotacao|proposta|simulacao|tabela|valores|precos)"),
    p("\\b(?:faz|fazem|fazer|faca|facam|monta|monte|calcula|calcule)\\b" + GAP + "(?:um |uma )?(?:orcamento|cotacao|simulacao|proposta)"),
    p("\\b(?:manda|mande|envia|envie|passa|passe|encaminha|encaminhe)\\b" + GAP + "(?:a |o |uma |um )?(?:proposta|orcamento|cotacao|valores|tabela|catalogo)"),
    p("\\b(?:orcamento|cotacao|proposta|simulacao)\\b" + GAP + "(?:por favor|pfv|para (?:mim|nos|minha empresa|a empresa))", 0.8),
    p("\\bsimular\\b|\\bsimulacao\\b", 0.7),
    p("\\b(?:valor|valores|preco|precos)\\b\\s*$", 0.7),
    p("^(?:valor|valores|preco|precos|orcamento|quanto|tabela)(?:\\s+\\w+){0,2}$", 0.75),
  ],
  quer_reuniao: [
    p("\\b(?:" + EU_QUERO + "|precisamos|precisaremos|temos que|tem que|devemos|deveriamos)" + GAP + MARCAR + GAP + REUNIAO + "\\b"),
    p("\\b" + EU_QUERO + GAP + "(?:uma |um )?" + REUNIAO + "\\b", 0.8),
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
    p("\\b(?:posso|podemos|quero|queria|gostaria de) (?:ir|passar|visitar|conhecer|aparecer)\\b" + GAP + "(?:ai|na loja|ai na|no escritorio|na empresa|a loja|o escritorio|a empresa|o showroom|o espaco|a sede)", 0.85),
  ],
  negociando: [
    p("\\b(?:desconto|descontos|descontinho|abatimento)\\b"),
    p("\\b(?:baixar|baixa|baixe|reduzir|reduz|reduza|abaixar|abaixe|diminuir|melhorar|melhore)\\s+(?:um )?(?:pouco|pouquinho)\\b", 0.85),
    p("\\b(?:se|caso)\\b" + GAP + "(?:incluir|incluisse|baixar|baixasse|reduzir|reduzisse|melhorar|melhorasse|der|desse|tiver|tivesse)\\b" + GAP + "(?:eu |nos |a gente )?(?:fecho|fechamos|levo|levamos|compro|compramos|contrato|contratamos|topo|topamos|aceito|aceitamos|fecha)\\b", 0.85),
    p("\\b(?:concorrencia|concorrentes?)\\b" + GAP + "(?:ta|esta|estao|fez|faz|cobra|oferece|passou)\\b" + GAP + "(?:mais )?(?:barat\\w+|em conta|menor|melhor)", 0.85),
    p("\\bdividir\\b", 0.75),
    p("\\b(?:melhorar|melhora|melhore|baixar|baixa|baixe|reduzir|reduz|reduza|abaixar|abaixa|abaixe|diminuir|diminui|diminua)\\b" + GAP + "(?:o |esse |este |um pouco o |um pouquinho o )?(?:preco|valor|orcamento|proposta|investimento|mensalidade|parcela)"),
    p("\\b(?:esta|ta|ficou|achei|acho|esta meio|ta meio|achamos|considero)\\b" + GAP + "(?:caro|cara|salgado|salgada|puxado|puxada|alto|alta|acima|fora do|pesado|pesada)\\b", 0.85),
    p("\\b(?:muito|bem|meio|bastante|um pouco|um pouquinho)\\s+(?:caro|salgado|puxado|alto|pesado)\\b", 0.85),
    p("\\b(?:consegue|conseguem|pode|podem|da para|tem como|seria possivel|e possivel|topa|topam|aceita|aceitam)\\b" + GAP + "(?:fazer|dar|baixar|melhorar|reduzir|abaixar|dividir|parcelar|incluir|negociar|cobrir|igualar|chegar)\\b" + GAP + "(?:um |uma |o |a |em |ate |por )?(?:desconto|preco|valor|condicao|parcelamento|proposta|oferta|menos|em)", 0.85),
    p("\\bparcel(?:a|as|ar|ado|amento|amentos|o|amos)\\b", 0.8),
    p("\\b(?:em|ate|de)\\s+\\d{1,2}\\s?x\\b", 0.85),
    p("\\b(?:\\d{1,2}|duas|tres|quatro|cinco|seis|dez|doze) (?:vezes|parcelas|x)\\b", 0.75),
    p("\\b(?:entrada de|dar entrada|com entrada|sem entrada|entrada e|a vista|avista|no cartao|no boleto|no pix)\\b" + GAP + "?(?:fica|sai|tem|da|tem desconto|e mais barato|desconto|\\d)", 0.75),
    p("\\b(?:outra|outro|segunda|duas)\\b" + GAP + "(?:proposta|orcamento|cotacao|fornecedor|empresa|opcao|loja|concorrente)\\b", 0.8),
    p("\\bconcorrente(?:s)?\\b", 0.8),
    p("\\b(?:achei|encontrei|vi|me ofereceram|me passaram|me cobraram|recebi)\\b" + GAP + "(?:mais )?(?:barato|em conta|menor|mais em conta|por menos|melhor preco|proposta melhor|orcamento menor)", 0.85),
    p("\\b(?:cobrir|cobre|cobrem|igualar|iguala|igualem)\\b" + GAP + "(?:a |essa |esta |uma )?(?:oferta|proposta|valor|preco|concorrente|orcamento)", 0.85),
    p("\\b(?:condicao|condicoes) (?:melhor|especial|diferenciada|especiais|melhores|de pagamento)\\b", 0.85),
    p("\\b(?:forma|formas|opcao|opcoes) de pagamento\\b", 0.7),
    p("\\b(?:qual|quais) (?:a |as |e a |sao as )?(?:forma|formas|condicao|condicoes) de pagamento\\b", 0.75),
    p("\\b(?:fecha|fechamos|fechar|fecho|levo|levamos|compro|compramos|contrato|contratamos)\\b" + GAP + "(?:se|caso|desde que|mas so se|se voce|se vc)\\b", 0.85),
    p("^(?:se|caso)\\b" + GAP + "(?:tiver|tivesse|fizer|fizesse|der|desse|baixar|baixasse|melhorar|melhorasse|incluir|incluisse|reduzir|reduzisse)\\b", 0.8),
    p("\\b(?:posso|podemos|da para|consigo|conseguimos) pagar\\b" + GAP + "(?:em|no|na|com|ate|depois|so|apenas|dia|mes)", 0.8),
    p("\\b(?:qual|que) (?:e )?(?:o )?(?:menor|ultimo|melhor)\\b" + GAP + "(?:valor|preco|oferta|proposta)", 0.8),
  ],
  quer_fechar: [
    p("\\b(?:vou|vamos|vamo|vai|iremos|irei|quero|queremos|queria|podemos|pode|podem|bora|topo|topamos)\\b" + GAP + "(?:fechar|contratar|comprar|levar|assinar|formalizar|aceitar|seguir|avancar|fechamos|contratamos|pegar|adquirir)\\b" + "(?!" + GAP + "(?:se|caso)\\b)"),
    p("\\b(?:fechamos|fechado entao|fechou entao|fechado combinado|esta fechado|ta fechado|negocio fechado|pode fechar|podem fechar|pode ser fechado|aceito|aceitamos|aceitei|aceitamos a proposta|fechei)\\b", 0.85),
    p("\\b(?:pode|podem|poderia|poderiam|consegue|conseguem)\\b" + GAP + "(?:emitir|gerar|mandar|enviar|fazer|preparar|criar|passar|encaminhar|abrir)\\b" + GAP + "(?:o |a |um |uma )?(?:contrato|boleto|pix|link|nota|pedido|nota fiscal|fatura|cobranca|cadastro|ficha)"),
    p("\\b(?:manda|mande|envia|envie|gera|gere|passa|passe|encaminha|encaminhe)\\b" + GAP + "(?:o |a |um |uma )?(?:contrato|boleto|pix|link de pagamento|chave|chave pix|dados para pagamento|dados bancarios|fatura|ficha de cadastro|termo)"),
    p("\\bcomo (?:faco|fazemos|fazer|eu faco|a gente faz|se faz) (?:para|pra)? ?(?:pagar|contratar|fechar|comprar|assinar|adquirir|garantir|reservar)\\b"),
    p("\\bqual (?:a |e a |seria a )?(?:chave )?(?:pix|conta|chave)\\b", 0.8),
    p("\\b(?:onde|como) (?:eu )?(?:assino|pago|pagamos|assinamos|faco o pagamento|realizo o pagamento)\\b", 0.85),
    p("\\b(?:pode|podem) (?:fazer|gerar|abrir|lancar|registrar) (?:o |a )?(?:pedido|venda|reserva|matricula|inscricao|cadastro)\\b", 0.85),
    p("\\b(?:quero|queremos|vou|vamos) (?:fazer|realizar|efetuar) (?:o |a |meu |minha )?(?:pedido|compra|matricula|inscricao|reserva|pagamento|cadastro)\\b", 0.85),
    p("\\b(?:me |nos )?(?:inscreve|inscreva|matricula|matricule|cadastra|cadastre|reserva|reserve)\\b", 0.75),
    p("\\b(?:vou|vamos) querer\\b", 0.8),
    p("\\b(?:eu )?(?:fico|ficamos|levo|levamos|pego|pegamos) com (?:esse|essa|esta|este|o |a |essa opcao|esse plano|esse modelo)\\b", 0.85),
    p("\\b(?:estou de acordo|estamos de acordo|de acordo com a proposta|concordo com (?:a |as |o |os )?(?:proposta|valor|valores|condicoes|condicao|termos|preco))\\b", 0.85),
    p("\\b(?:levo|levamos|pego|pegamos|quero|queremos|fecho|fechamos) (?:esse|essa|este|esta|o|a) (?:modelo|plano|pacote|produto|servico|opcao|kit|combo)\\b", 0.85),
    p("\\b(?:pode|podem) (?:mandar|enviar|passar) (?:os |as )?(?:dados|informacoes) (?:para|pra) (?:pagamento|deposito|transferencia|pix|pagar)\\b", 0.85),
  ],
  pagou: [
    p("\\b(?:paguei|pagamos|ja paguei|ja pagamos|acabei de pagar|acabamos de pagar|pago|ja ta pago|ja esta pago)\\b", 0.9),
    p("\\b(?:pagamento|pix|transferencia|deposito|boleto)\\b" + GAP + "(?:feito|efetuado|realizado|enviado|concluido|pago|pronto|na conta|confirmado)\\b", 0.85),
    p("\\b(?:fiz|fizemos|realizei|efetuei|mandei|enviei|fazer|acabei de fazer|acabamos de fazer)\\b" + GAP + "(?:o |a |um |uma )?(?:pix|pagamento|transferencia|deposito|ted|doc|boleto)\\b", 0.85),
    p("\\b(?:transferi|depositei|pixei|mandei o pix)\\b", 0.85),
    p("\\b(?:segue|segue o|anexo|em anexo|aqui esta|aqui o|olha o|vai o)\\b" + GAP + "comprovante\\b", 0.9),
    p("\\bcomprovante\\b" + GAP + "(?:do pix|de pagamento|da transferencia|do deposito|em anexo|anexo|do boleto)\\b", 0.9),
    p("^imagem comprovante\\b|\\bimagem comprovante de pagamento\\b", 0.9, false),
  ],
  retornar_depois: [
    p("\\b(?:vou|vamos|preciso|precisamos|deixa eu|deixe eu|deixa a gente|vou so|vamos so)\\b" + GAP + "(?:pensar|analisar|avaliar|ver|verificar|consultar|conversar|falar|alinhar|discutir|olhar|estudar)\\b" + GAP + "(?:com|sobre|melhor|isso|um pouco|bem|e|depois|antes|a respeito|daqui|aqui|em casa|na equipe)", 0.85),
    p("\\b(?:vou|vamos|deixa eu|preciso)\\b" + GAP + "(?:pensar|analisar|avaliar|consultar|estudar)\\b", 0.8),
    p("\\b(?:depois|mais tarde|em breve|amanha|na semana que vem|semana que vem|mes que vem|no proximo mes|ano que vem|mais para frente|daqui a)\\b" + GAP + "(?:eu |nos )?(?:te |lhe |vos |a gente )?(?:falo|retorno|chamo|aviso|procuro|entro em contato|volto|respondo|mando|ligo|dou retorno)\\b", 0.9),
    p("\\b(?:eu |nos |a gente )?(?:te |lhe )?(?:aviso|retorno|falo|chamo|procuro|dou retorno|volto)\\b" + GAP + "(?:depois|mais tarde|em breve|amanha|semana que vem|mes que vem|quando|assim que)", 0.9),
    p("\\b(?:me |nos )?(?:chama|chame|procura|procure|liga|ligue|retorna|retorne|fala|fale|contata|contate)\\b" + GAP + "(?:mais tarde|depois|na semana que vem|semana que vem|no mes que vem|mes que vem|no proximo mes|em uns? \\d+ (?:dias|semanas|meses)|daqui a \\d+|em \\d+ (?:dias|semanas|meses)|em janeiro|em fevereiro|no ano que vem|em breve)", 0.9),
    p("\\b(?:agora nao|nao e (?:o )?momento|nao agora|no momento nao|por enquanto nao|ainda nao e|ainda nao vai|ainda nao estamos|nao e hora|nao tenho como agora|agora estou sem|agora estamos sem)\\b", 0.85, false),
    p("\\b(?:vou|vamos)\\b" + GAP + "(?:falar|ver|conversar|consultar|alinhar)\\b" + GAP + "(?:com (?:meu|minha|o|a|os|as|nosso|nossa) (?:socio|socia|marido|esposa|mulher|chefe|diretor|diretora|contador|contadora|pai|mae|gerente|financeiro|time|equipe|esposo|filho|filha|patrao|conselho|familia))", 0.9),
    p("\\b(?:estou|estamos|to|ta)\\b" + GAP + "(?:viajando|ocupado|ocupada|sem tempo|corrido|corrida|de ferias|no meio de|fechando|aguardando|esperando|sem dinheiro|sem caixa|apertado|apertada)\\b", 0.7),
    p("\\b(?:me da|nos da|deixa eu ter|preciso de) (?:um |uns? |mais )?(?:tempo|dias|prazo|semana|semanas)\\b", 0.85),
    p("\\b(?:apos|depois d[oae]s?|quando passar)\\b" + GAP + "(?:feriado|ferias|carnaval|natal|ano novo|fechamento|mudanca|obra|reforma|viagem|inventario|balanco|eleicao)\\b", 0.8),
  ],
  sem_interesse: [
    p("\\b(?:nao tenho|nao temos|sem|nao ha|nao tem|nao mais|perdi o) interesse\\b", 0.95, false),
    p("\\b(?:nao me interessa|nao nos interessa|nao tem interesse|nao tenho mais interesse|nao temos mais interesse|perdi o interesse|perdemos o interesse|nao me interessei)\\b", 0.95, false),
    p("\\bnao (?:quero|queremos|preciso|precisamos|vou querer|vamos querer|desejo|desejamos)\\b" + GAP + "(?:mais|isso|nada|esse|essa|o servico|o produto|contratar|comprar|obrigado|obrigada|agradeco|por enquanto|no momento|nenhum|nenhuma)?", 0.85, false),
    p("^nao (?:quero|preciso|vou querer|vamos querer|queremos|precisamos)$", 0.85, false),
    p("\\bnao (?:vou|vamos|iremos|irei|pretendo|pretendemos) (?:contratar|comprar|fechar|seguir|continuar|avancar|levar|assinar|adquirir|aceitar|prosseguir)\\b", 0.9, false),
    p("\\b(?:ja )?(?:fechei|fechamos|contratei|contratamos|comprei|compramos|resolvi|resolvemos|peguei|pegamos|adquiri|adquirimos)\\b" + GAP + "(?:com|em|de|na|no)\\b" + GAP + "(?:outr[oa]|outra empresa|outro fornecedor|concorrente|uma empresa|um fornecedor|outro lugar|outra loja|outro profissional|outro escritorio|a concorrencia)", 0.95, false),
    p("\\b(?:ja )?(?:tenho|temos|possuo|possuimos|resolvi|resolvemos|contratei|contratamos|fechamos|fechei)\\b" + GAP + "(?:fornecedor|empresa|alguem|parceiro|profissional|contador|sistema|plano|servico|solucao|seguro|escritorio)\\b", 0.8, false),
    p("\\b(?:desisti|desistimos|desistiu|vou desistir|vamos desistir|cancelei|cancelamos|cancela|cancelem|cancele)\\b", 0.9, false),
    p("\\b(?:pode|podem|favor|por favor)\\s+(?:cancelar|tirar|remover|excluir|apagar|descadastrar|retirar|deletar)\\b", 0.9, false),
    p("\\b(?:me )?(?:remove|remova|tira|tire|exclui|exclua)\\b" + GAP + "(?:da|de) (?:sua |essa |esta )?(?:lista|base)\\b", 0.95, false),
    p("\\b(?:pare|para|parem|parar|chega|chega de)\\b" + GAP + "(?:de )?(?:me )?(?:enviar|mandar|ligar|chamar|mandar mensagem|incomodar|perturbar|insistir|encher|spam|contato)\\b", 0.95, false),
    p("\\bnao (?:me )?(?:chame|chamem|ligue|liguem|mande|mandem|procure|procurem|envie|enviem|incomode|incomodem|perturbe|perturbem|insista|insistam|contate|contatem)\\b", 0.95, false),
    p("\\bdescadastr\\w*|\\bremov(?:a|am|er|e) (?:meu|o meu|nosso) (?:numero|contato|cadastro)\\b|\\bsair da lista\\b|\\bparar de receber\\b", 0.95, false),
    p("\\b(?:numero|contato) errado\\b|\\bengano\\b|\\bnao sou (?:eu|essa pessoa|ele|ela|essa empresa|dessa empresa)\\b|\\bnao conheco\\b", 0.9, false),
    p("\\b(?:muito caro|caro demais|fora do meu orcamento|fora do nosso orcamento|nao cabe no (?:meu|nosso) orcamento|nao tenho (?:esse )?(?:dinheiro|valor|condicoes)|nao tenho como pagar|nao temos como pagar|inviavel|nao compensa)\\b" + GAP + "(?:entao |ai |por isso |portanto )?(?:nao|vou deixar|vou desistir|desisto|fica para outra|deixa para la|deixa pra la)", 0.85, false),
  ],
};

const VENDEDOR: Partial<Record<EventoInterno, Padrao[]>> = {
  proposta_enviada: [
    p("\\bsegue\\b" + GAP + "(?:a |o |em anexo |anexo |aqui )?(?:proposta|orcamento|cotacao|valores|tabela|simulacao|catalogo|apresentacao|material|tabela de precos)\\b"),
    p("\\b(?:proposta|orcamento|cotacao|simulacao)\\b" + GAP + "(?:enviada|enviado|em anexo|anexa|anexo|pronta|pronto|aqui|acima|segue|montada|montado|preparada|preparado)\\b"),
    p("\\b(?:te |lhe |vos )?(?:enviei|mandei|encaminhei|passei|montei|preparei|fiz|elaborei)\\b" + GAP + "(?:a |o |uma |um |sua |seu )?(?:proposta|orcamento|cotacao|simulacao|tabela|valores|catalogo)\\b"),
    p("\\b(?:o |os |seu |sua )?(?:valor|valores|investimento|preco|total|orcamento|mensalidade)\\b" + GAP + "(?:fica|ficou|ficaria|sera|seria|e|sao|totaliza|total|de|por|em)\\b" + GAP + "(?:de |em |por |no total |um total de )?(?:rs|reais|\\d)", 0.85),
    p("\\b(?:fica|ficou|ficaria|sai|saiu|custa|cobramos|cobro|e|seria)\\b" + GAP + "(?:por |em |de |a |apenas |so |somente |ate |um total de )?(?:rs )?\\d{2,}", 0.8),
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
    p("\\b(?:enviei|mandei|encaminhei|gerei|emiti|passei|preparei|te enviei|te mandei)\\b" + GAP + "(?:o |a |um |uma |seu |sua )?(?:contrato|termo|minuta|link|boleto|pix|fatura|cobranca|ficha|checkout|chave)\\b", 0.85),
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
    p("\\b(?:seja bem vindo|sejam bem vindos|bem vindo a|bem vindo ao|bem vinda a|bem vinda ao|bem vindos a|bem vindos ao)\\b" + GAP + "(?:familia|time|equipe|grupo|clientes|nossa|nosso|a |ao )?", 0.75),
    p("\\b(?:obrigado|obrigada|agradecemos|agradeco)\\b" + GAP + "(?:pela|pelo|por) (?:compra|confianca|preferencia|contratacao|escolha|parceria|pagamento|negocio)\\b", 0.8),
  ],
};

// Eventos que dependem do que o vendedor acabou de oferecer: "sim", "pode ser", "amanhã às 15h"...
const AFIRMA = /^(?:sim|pode|pode sim|pode ser|pode ser sim|combinado|fechado|fechou|ok|okay|ta bom|ta certo|ta|beleza|perfeito|otimo|show|bora|vamos|vamo|topo|claro|com certeza|certo|isso|isso mesmo|por favor|por gentileza|quero|quero sim|aceito|manda|mande|envia|envie|pode mandar|pode enviar|pode fazer|pode emitir|pode gerar|pode marcar|pode agendar|vamos la|bora la|uhum|aham|positivo|tranquilo|de acordo|com certeza sim|sim por favor|pode sim por favor)(?:\s+\w+){0,3}$/;
const TEM_DIA_OU_HORA = new RegExp("\\b(?:" + DIAS + "|" + HORA + "|dia \\d{1,2}|\\d{1,2} \\d{2})\\b");

// ───────────────────────── detecção ─────────────────────────

const INICIO_CONDICIONAL = /^(?:se|caso|quando|talvez|quem sabe|acho que|pode ser que|imagina|supondo|hipoteticamente|digamos que)\b/;

function negado(norm: string, indice: number): boolean {
  const antes = norm.slice(Math.max(0, indice - 28), indice);
  return /(?:^|\s)(?:nao|nunca|jamais|nem|sem|ainda nao|tambem nao|nao vou|nao vamos|nao quero|nao preciso|nao precisa|nao da)\s+(?:\w+\s+){0,2}$/.test(antes);
}

function acharEm(frase: Frase, defs: Partial<Record<EventoInterno, Padrao[]>>, autor: Autor, indiceMsg: number, out: Sinal[]) {
  for (const [evento, padroes] of Object.entries(defs) as [Evento, Padrao[]][]) {
    for (const pad of padroes) {
      const m = pad.re.exec(frase.norm);
      if (!m) continue;
      if (pad.aceitaNegacao !== false && negado(frase.norm, m.index)) continue;
      // "se tiver desconto eu fecho" é negociação, não fechamento; "vou fechar?" como pergunta de dúvida também não conta
      if (INICIO_CONDICIONAL.test(frase.norm) && (evento === "quer_fechar" || evento === "pagou" || evento === "pagamento_recebido")) continue;
      if (frase.pergunta && (evento === "pagou" || evento === "quer_fechar") && /^(?:voces|voce|vc|vcs|aceita|aceitam|tem)\b/.test(frase.norm) && !/\b(?:contrato|boleto|pix|link)\b/.test(frase.norm)) continue;
      out.push({ evento, autor, peso: pad.peso, trecho: m[0].slice(0, 120), indice: indiceMsg });
      break; // um padrão por evento por frase
    }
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
    if (daFrase.some((s) => s.evento === "sem_interesse" && s.peso >= 0.9)) out.push(...daFrase.filter((s) => s.evento === "sem_interesse"));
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
    const norm = normalizar(m.texto);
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
  if (/\b(?:follow|retorno|retomar|nutri\w*|recontato|aguardando|pensando|stand by|geladeira|futuro)\b/.test(n)) return "followup";
  if (/\b(?:qualifica\w*|diagnostico|sondagem|triagem|interesse|em contato|contato feito|atendimento|conversa|conversando|descoberta)\b/.test(n)) return "qualificacao";
  if (/\b(?:novo|nova|novos|novas|entrada|lead|leads|prospec\w*|inbox|primeiro contato|captacao|a contatar|sem contato|topo)\b/.test(n)) return "entrada";
  return null;
}

const ORDEM: TipoEtapa[] = ["entrada", "qualificacao", "reuniao", "proposta", "negociacao", "contrato", "ganho"];

const EVENTO_PARA_TIPO: Partial<Record<Evento, TipoEtapa>> = {
  interesse: "qualificacao",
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

export type Decisao = {
  decisao: "avancar" | "manter" | "duvida" | "sugerir_ganho" | "sugerir_perda";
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
  const negativo = sinais.find((s) => s.evento === "sem_interesse" && s.autor === "cliente" && recentes.has(s.indice) && s.peso >= minimo);
  const positivos = sinais.filter((s) => s.evento !== "sem_interesse");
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
  const retornar = fortes.filter((s) => s.evento === "retornar_depois").sort((a, b) => b.indice - a.indice)[0];
  const progresso = fortes.filter((s) => s.evento !== "retornar_depois" && EVENTO_PARA_TIPO[s.evento] && EVENTO_PARA_TIPO[s.evento] !== "ganho");
  const melhorProgresso = progresso.reduce<Sinal | null>((a, s) => {
    const t = EVENTO_PARA_TIPO[s.evento]!;
    const ta = a ? EVENTO_PARA_TIPO[a.evento]! : null;
    if (!a || ORDEM.indexOf(t) > ORDEM.indexOf(ta!) || (ORDEM.indexOf(t) === ORDEM.indexOf(ta!) && s.indice > a.indice)) return s;
    return a;
  }, null);

  let escolhido: Sinal | null = null;
  if (retornar && (!melhorProgresso || retornar.indice > melhorProgresso.indice)) escolhido = retornar;
  else if (melhorProgresso) escolhido = melhorProgresso;

  if (!escolhido) {
    if (fracos.length) return { decisao: "duvida", evento: fracos[0].evento, evidencia: fracos[0].trecho, confianca: fracos[0].peso, motivo: "so ha sinais fracos", ...base };
    return { decisao: "manter", confianca: 0.5, motivo: "nenhum sinal de avanco", ...base };
  }

  const tipoAlvo = EVENTO_PARA_TIPO[escolhido.evento]!;
  const idxNovo = e.etapas.findIndex((_, i) => tipos[i] === tipoAlvo);
  if (idxNovo < 0) return { decisao: "duvida", tipoAlvo, evento: escolhido.evento, evidencia: escolhido.trecho, confianca: escolhido.peso, motivo: `o funil nao tem etapa do tipo ${tipoAlvo}`, ...base };
  if (idxNovo <= e.idxAtual) return { decisao: "manter", idxNovo, tipoAlvo, evento: escolhido.evento, evidencia: escolhido.trecho, confianca: escolhido.peso, motivo: "o lead ja esta nessa etapa ou alem", ...base };

  // conflito: sinal forte contrário na mesma janela (ex.: quer fechar e também diz que vai pensar)
  const conflito = fortes.find((s) => s.evento === "retornar_depois") && escolhido.evento !== "retornar_depois" && fortes.some((s) => s.evento === "retornar_depois" && s.indice >= escolhido!.indice);
  if (conflito) return { decisao: "duvida", idxNovo, tipoAlvo, evento: escolhido.evento, evidencia: escolhido.trecho, confianca: 0.5, motivo: "avanco e adiamento na mesma conversa", ...base };

  return { decisao: "avancar", idxNovo, tipoAlvo, evento: escolhido.evento, evidencia: escolhido.trecho, confianca: escolhido.peso, motivo: `evento ${escolhido.evento} indica etapa do tipo ${tipoAlvo}`, ...base };
}

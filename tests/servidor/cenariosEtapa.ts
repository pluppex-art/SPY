// Gerador de cenários para o classificador de etapa. Cada "núcleo" é uma forma de dizer a coisa; o gerador cruza
// com saudações, despedidas e jeitos de escrever (abreviações, caixa alta, emojis) para formar milhares de mensagens.
// São frases escritas por nós: provam que o classificador faz o que desenhamos, não medem acerto com conversas reais.
import type { Autor, Evento, Mensagem } from "../../server/classificadorEtapa.js";

export type Cenario = { id: string; autor: Autor; texto: string; esperado: Evento | null; proibidos: Evento[]; contexto?: Mensagem[] };

type Eventos = Evento | "oferece_reuniao" | "oferece_proposta" | "oferece_contrato";

// ───────────── núcleos escritos à mão (cliente) ─────────────
const CLI: Partial<Record<Evento, string[]>> = {
  interesse: [
    "tenho interesse no produto", "tenho interesse em saber mais", "me interessa o que voces fazem", "quero saber mais sobre o servico", "gostaria de saber como funciona",
    "gostaria de conhecer os planos", "queria informacoes sobre o produto", "queria tirar uma duvida sobre o servico", "como funciona o servico de voces", "como funciona a entrega",
    "quais produtos voces tem", "quais servicos voces oferecem", "voces trabalham com atacado", "voces atendem em goiania", "voces fazem instalacao", "voces vendem para empresas",
    "vi o anuncio de voces no instagram", "vi seu post sobre isso", "vim pelo instagram", "vim pela indicacao do joao", "achei voces no google", "encontrei o site de voces e gostei",
    "pode me explicar como funciona", "poderia me falar mais sobre o plano", "tem disponibilidade de estoque", "tem pronta entrega", "voce trabalha com parcelamento no cartao", "voce atende fora da cidade",
    "gostei do modelo que vi na vitrine", "me falaram muito bem de voces", "preciso de mais informacoes", "quero conhecer o trabalho de voces",
  ],
  pediu_preco: [
    "quanto custa", "quanto fica o servico completo", "quanto sai o plano", "quanto vale esse modelo", "quanto voces cobram", "qual o valor", "qual o preco do plano", "qual e o investimento", "qual o valor da mensalidade",
    "me passa o valor", "me manda os valores", "me envia a tabela de precos", "pode me passar o orcamento", "podem me enviar uma proposta", "poderia me mandar uma cotacao",
    "quero um orcamento", "queria uma proposta", "preciso de um orcamento para minha empresa", "gostaria de uma cotacao", "faz um orcamento pra mim", "pode fazer uma simulacao",
    "manda a proposta", "envia o orcamento por favor", "me manda o catalogo com precos", "tabela de precos", "valores", "orcamento", "preco", "quanto?",
    "qual o custo de implantacao", "qual a taxa de adesao", "qual a mensalidade", "gostaria de simular o financiamento", "pode simular pra mim",
  ],
  quer_reuniao: [
    "quero marcar uma reuniao", "queria agendar uma conversa", "gostaria de marcar uma call", "podemos marcar uma reuniao", "vamos marcar uma conversa", "vamos agendar uma videochamada",
    "bora marcar um bate papo", "podemos conversar amanha", "podemos falar hoje a tarde", "me liga", "me liga por favor", "pode me ligar", "podem me ligar agora", "liga para mim quando puder",
    "qual o melhor horario para voce", "qual melhor dia para conversarmos", "tem horario amanha", "tem disponibilidade para uma reuniao", "tem horario na sexta",
    "quando podemos conversar", "quando voce pode falar", "que horas voce pode me atender", "prefiro uma ligacao", "prefiro uma chamada de video", "melhor uma call",
    "quero falar com um consultor", "queria falar com alguem por telefone", "gostaria de conversar com o responsavel", "podem vir aqui na empresa", "posso passar ai na loja", "queria visitar o escritorio",
    "podemos fazer uma reuniao online", "precisamos marcar uma conversa", "vamos conversar por video", "pode ser uma call amanha",
  ],
  negociando: [
    "tem desconto", "consegue um desconto", "da para fazer um desconto", "tem como melhorar o preco", "pode baixar o valor", "consegue reduzir um pouco",
    "ta caro", "achei caro", "esta muito caro", "ficou salgado", "achei meio puxado", "ta acima do que eu esperava", "esta fora do meu orcamento",
    "posso parcelar", "parcela em quantas vezes", "da para parcelar em 10x", "em ate 12x", "fica quanto em 6 vezes", "tem parcelamento no boleto", "aceita cartao em 3x",
    "se tiver desconto eu fecho", "se baixar um pouco eu levo", "se incluir a instalacao eu fecho", "outra empresa me passou mais barato", "achei mais barato em outro lugar", "recebi outra proposta menor",
    "a concorrencia ta mais em conta", "consegue cobrir a oferta do concorrente", "tem condicao especial", "quais as formas de pagamento", "qual a condicao de pagamento", "qual o menor valor que voce faz",
    "da para dar entrada e parcelar o resto", "pago a vista com desconto", "fecho no pix se tiver desconto",
  ],
  quer_fechar: [
    "vou fechar", "vamos fechar", "quero fechar", "pode fechar", "fechamos entao", "aceito a proposta", "aceitamos", "vou contratar", "vou levar", "quero contratar",
    "quero comprar", "vamos assinar", "pode emitir o contrato", "podem mandar o contrato", "pode gerar o boleto", "manda o contrato pra mim", "manda o link de pagamento", "me passa a chave pix",
    "qual a chave pix", "como faco para pagar", "como fazemos para contratar", "onde eu assino", "onde faco o pagamento", "pode fazer o pedido", "pode abrir a matricula", "quero fazer a matricula",
    "vou querer", "vamos querer o plano", "fico com esse plano", "levo esse modelo", "pode fazer a reserva", "estamos de acordo com a proposta", "concordo com as condicoes", "pode mandar os dados para pagamento",
  ],
  pagou: [
    "paguei", "ja paguei", "acabei de pagar", "pagamento feito", "pagamento efetuado", "pix feito", "pix enviado", "fiz o pix agora", "fiz a transferencia", "realizei o pagamento",
    "mandei o pix", "transferi agora", "depositei agora", "segue o comprovante", "segue comprovante do pix", "comprovante em anexo", "olha o comprovante", "aqui o comprovante do pagamento",
    "[Imagem] COMPROVANTE DE PAGAMENTO - valor R$ 500,00", "ja ta pago", "efetuei o pagamento do boleto", "acabei de fazer o deposito",
  ],
  retornar_depois: [
    "vou pensar", "vou analisar e te falo", "vou avaliar com calma", "preciso pensar melhor", "deixa eu pensar", "deixa eu ver com meu socio", "vou falar com minha esposa", "vou conversar com meu marido",
    "preciso falar com o financeiro", "vou consultar meu contador", "depois eu te falo", "depois te retorno", "te aviso depois", "eu retorno semana que vem", "semana que vem eu te chamo",
    "me chama mais tarde", "me chama semana que vem", "me procura no mes que vem", "me liga em 15 dias", "me chama daqui a 2 semanas", "agora nao", "nao e o momento", "no momento nao", "por enquanto nao",
    "me da uns dias", "me da um tempo", "preciso de um prazo", "depois do carnaval eu volto", "apos o feriado a gente conversa", "estou viajando, te falo depois", "estamos sem caixa agora, depois falamos",
  ],
  sem_interesse: [
    "nao tenho interesse", "nao temos interesse", "sem interesse", "nao me interessa", "perdi o interesse", "nao quero", "nao preciso", "nao vou querer", "nao vamos querer mais",
    "nao vou contratar", "nao vamos fechar", "nao vou comprar", "ja fechei com outra empresa", "ja contratei outro fornecedor", "fechamos com a concorrencia", "ja comprei em outro lugar",
    "ja tenho fornecedor", "ja temos um contador", "desisti", "desistimos da compra", "pode cancelar", "pode tirar meu numero da lista", "pare de me mandar mensagem", "nao me chame mais",
    "nao me ligue mais", "para de me ligar", "descadastra meu numero", "me remove da lista", "numero errado", "foi engano", "nao sou essa pessoa", "nao conheco essa empresa", "nao me envie mais nada",
  ],
};

// ───────────── núcleos do vendedor ─────────────
const VEN: Partial<Record<Eventos, string[]>> = {
  proposta_enviada: [
    "segue a proposta", "segue o orcamento em anexo", "segue em anexo a cotacao", "segue a tabela de valores", "proposta enviada", "orcamento pronto", "te enviei a proposta", "mandei o orcamento no seu email",
    "montei uma simulacao pra voce", "o valor fica R$ 1.500,00 por mes", "o investimento seria de R$ 3.200", "fica em R$ 890", "o total fica 12 mil no pix", "sai por 2500 reais a vista",
    "o plano completo custa R$ 399 por mes", "encaminhei a proposta comercial", "segue o catalogo com os precos",
  ],
  reuniao_marcada: [
    "reuniao marcada para amanha as 15h", "reuniao agendada para quinta", "agendei para sexta as 10h", "marquei para segunda as 14h", "ficou agendado para amanha de manha", "ficou marcado para dia 15",
    "combinado entao, amanha as 10h", "perfeito, nos vemos na quarta as 9h", "te ligo amanha as 15h", "te espero na terça às 14h", "confirmado para sexta as 16h", "segue o link da reuniao",
    "segue o link do meet", "convite enviado para seu email", "confirmei sua visita para sabado", "visita agendada para quinta as 11h", "estarei esperando voce amanha as 9h",
  ],
  contrato_enviado: [
    "segue o contrato", "segue o contrato para assinatura", "enviei o contrato", "mandei o contrato no seu email", "contrato em anexo", "contrato enviado", "segue o link de pagamento", "segue o boleto",
    "segue o pix", "segue a chave pix", "chave pix e o cnpj 12345678000190", "segue o link para assinatura digital", "gerei o boleto pra voce", "emiti o contrato", "so falta assinar", "basta assinar o contrato",
    "so falta o pagamento", "dados para pagamento abaixo", "segue o checkout", "assinatura eletronica pelo link",
  ],
  pagamento_recebido: [
    "recebi o pagamento", "recebi seu pix", "recebemos o comprovante", "pagamento confirmado", "pix recebido", "pagamento identificado", "ja caiu aqui", "o pix caiu", "compensou aqui", "pagamento aprovado",
    "seja bem vindo a familia", "bem vindo ao time", "obrigado pela compra", "agradecemos pela confianca", "obrigado pela preferencia", "recebemos o pagamento do boleto", "valor creditado",
  ],
  oferece_reuniao: ["podemos marcar uma reuniao?", "vamos agendar uma call?", "que tal uma conversa amanha?", "qual o melhor horario para voce?", "voce tem disponibilidade amanha?", "posso te ligar agora?", "quer marcar uma visita?"],
  oferece_proposta: ["posso te enviar uma proposta?", "quer que eu envie o orcamento?", "posso mandar os valores?", "quer que eu monte uma simulacao?"],
  oferece_contrato: ["posso te enviar o contrato?", "quer que eu gere o boleto?", "vamos fechar? posso mandar o contrato", "posso emitir o pedido?"],
};

// ───────────── variações ─────────────
const PREFIXOS = ["", "oi, ", "bom dia! ", "boa tarde, ", "ola, tudo bem? ", "opa, ", "oii ", "e ai, ", "boa noite, ", "oi tudo bem? ", "bom dia, ", "fala ai, "];
const SUFIXOS = ["", " por favor", " pfv", " obrigado", " 🙏", " 😊", "!", " desde ja agradeco", " kkk", " 👍", ".", " ok?"];

function abreviar(t: string): string {
  return t.replace(/\bvoce\b/g, "vc").replace(/\bvoces\b/g, "vcs").replace(/\bque\b/g, "q").replace(/\bnao\b/g, "n").replace(/\bpara\b/g, "pra").replace(/\bpor favor\b/g, "pfv").replace(/\bobrigado\b/g, "obg").replace(/\borcamento\b/g, "orc").replace(/\btambem\b/g, "tbm");
}
function alongar(t: string): string {
  return t.replace(/\b(\w*?)([aeiou])\b/, "$1$2$2$2");
}
const JEITOS: ((t: string) => string)[] = [
  (t) => t, (t) => t.toUpperCase(), abreviar, (t) => t.replace(/[,.?!]/g, ""), (t) => t.charAt(0).toUpperCase() + t.slice(1), (t) => abreviar(t.toUpperCase()), alongar,
];

function variantes(nucleo: string, n: number, semente: number): string[] {
  const out = new Set<string>();
  for (let i = 0; out.size < n && i < n * 6; i++) {
    const pre = PREFIXOS[(semente + i * 5) % PREFIXOS.length];
    const suf = SUFIXOS[(semente + i * 7) % SUFIXOS.length];
    const jeito = JEITOS[(semente + i * 3) % JEITOS.length];
    out.add(jeito(pre + nucleo + suf));
  }
  return out.size ? [...out] : [nucleo];
}

// ───────────── gramáticas (milhares de formas) ─────────────
const G_QUERO = ["quero", "queria", "gostaria de", "preciso", "podemos", "vamos", "bora", "poderiamos", "e possivel", "seria possivel", "da pra", "pode"];
const G_MARCAR = ["marcar", "agendar", "combinar", "fazer", "ter", "bater", "alinhar"];
const G_OBJ_REUNIAO = ["uma reuniao", "uma call", "uma videochamada", "um bate papo", "uma conversa", "uma apresentacao", "uma demonstracao", "uma visita"];
const G_ASK_PRECO = ["quanto custa", "quanto fica", "quanto sai", "qual o valor", "qual o preco", "me passa o valor", "me manda o valor", "pode me passar o valor", "me fala o preco", "qual o investimento"];
const G_COISA = ["do plano", "do servico", "do produto", "disso", "desse modelo", "da instalacao", "do pacote completo", "da mensalidade", "para 10 pessoas", "para minha empresa"];
const G_DESC = ["tem desconto", "consegue desconto", "da pra fazer um desconto", "pode fazer um desconto", "tem como dar um desconto", "faz um desconto", "tem algum desconto", "seria possivel um desconto"];
const G_DESC_COMPL = ["", " no plano anual", " a vista", " se fechar hoje", " para pagar no pix", " pra fechar agora"];
const G_PARCELA = ["posso parcelar", "da pra parcelar", "tem parcelamento", "parcela em quantas vezes", "aceita parcelado", "da para dividir"];
const G_PARCELA_COMPL = ["", " em 10x", " no cartao", " no boleto", " em ate 12x", " sem juros"];
const G_PENSAR = ["vou pensar", "vou analisar", "preciso avaliar", "deixa eu pensar", "deixa eu analisar", "vou ver", "preciso ver"];
const G_PENSAR_COMPL = [" com calma e te falo", " e depois te retorno", " com meu socio", " com minha esposa", " com o financeiro", " melhor", " essa semana", " e te aviso"];
const G_NAO = ["nao tenho interesse", "nao quero mais", "nao vou contratar", "nao preciso disso", "nao me interessa"];
const G_NAO_COMPL = ["", " obrigado", " no momento", " mais", " por enquanto nao", " agradeco"];

function combinar<T>(...listas: T[][]): T[][] {
  return listas.reduce<T[][]>((acc, l) => acc.flatMap((a) => l.map((x) => [...a, x])), [[]]);
}

const NEUTRAS = [
  "bom dia", "boa tarde", "boa noite", "ok", "obrigado", "valeu", "kkk", "kkkkk", "👍", "blz", "tudo bem?", "tudo certo", "oi", "ola", "beleza", "recebi", "visto", "certo", "entendi", "show de bola",
  "onde fica a loja?", "qual o endereco?", "que horas voces abrem?", "feliz natal", "feliz ano novo", "parabens pelo trabalho", "obrigada pela atencao", "me mande o endereco", "voce e de que cidade?",
  "como vai a familia?", "vi seu story ontem", "o jogo foi bom ontem", "vamos tomar um cafe no domingo?", "preciso de ajuda com a minha senha", "meu pedido ainda nao chegou", "o produto veio com defeito",
  "quero trocar o produto", "qual o prazo de entrega do meu pedido", "como acompanho minha entrega", "ja recebi, muito obrigado", "o suporte nao responde", "estou sem internet aqui",
];
// frases que citam a palavra mas negam: o evento positivo NÃO pode aparecer
const NEGADAS: [string, Evento][] = [
  ["nao quero marcar reuniao", "quer_reuniao"], ["nao quero uma reuniao agora", "quer_reuniao"], ["nao preciso de orcamento", "pediu_preco"], ["nao quero orcamento nenhum", "pediu_preco"],
  ["nao vou fechar agora", "quer_fechar"], ["nao quero fechar", "quer_fechar"], ["nunca paguei isso", "pagou"], ["nao paguei ainda", "pagou"], ["ainda nao paguei", "pagou"],
  ["nao quero desconto, quero o produto", "negociando"], ["nao preciso parcelar", "negociando"], ["nao tenho interesse em reuniao", "quer_reuniao"], ["nao vou querer proposta", "pediu_preco"],
  ["nao quero contrato nenhum", "quer_fechar"], ["nao preciso de ligacao", "quer_reuniao"], ["nao me liga", "quer_reuniao"],
];

export function gerarCenarios(): Cenario[] {
  const out: Cenario[] = [];
  let seq = 0;
  const add = (autor: Autor, texto: string, esperado: Evento | null, proibidos: Evento[] = [], contexto?: Mensagem[]) => out.push({ id: `c${++seq}`, autor, texto, esperado, proibidos, contexto });

  // 1) núcleos do cliente × variações
  for (const [ev, nucleos] of Object.entries(CLI) as [Evento, string[]][]) {
    nucleos.forEach((n, i) => {
      const proibidos: Evento[] = ev === "sem_interesse" ? ["quer_fechar", "pagou"] : ev === "retornar_depois" ? ["quer_fechar", "sem_interesse"] : ev === "negociando" ? ["sem_interesse"] : ["sem_interesse"];
      for (const t of variantes(n, 14, i + ev.length)) add("cliente", t, ev, proibidos);
    });
  }
  // 2) núcleos do vendedor × variações
  for (const [ev, nucleos] of Object.entries(VEN) as [Eventos, string[]][]) {
    if (ev.startsWith("oferece")) continue; // as ofertas são testadas junto com a resposta do cliente (abaixo)
    nucleos.forEach((n, i) => { for (const t of variantes(n, 12, i + ev.length)) add("vendedor", t, ev as Evento); });
  }
  // 3) gramáticas
  for (const [q, m, o] of combinar(G_QUERO, G_MARCAR, G_OBJ_REUNIAO) as [string, string, string][]) add("cliente", `${q} ${m} ${o}`, "quer_reuniao", ["sem_interesse"]);
  for (const [a, c] of combinar(G_ASK_PRECO, G_COISA) as [string, string][]) add("cliente", `${a} ${c}`, "pediu_preco", ["sem_interesse"]);
  for (const [d, c] of combinar(G_DESC, G_DESC_COMPL) as [string, string][]) add("cliente", `${d}${c}`, "negociando", ["sem_interesse"]);
  for (const [d, c] of combinar(G_PARCELA, G_PARCELA_COMPL) as [string, string][]) add("cliente", `${d}${c}`, "negociando", ["sem_interesse"]);
  for (const [a, c] of combinar(G_PENSAR, G_PENSAR_COMPL) as [string, string][]) add("cliente", `${a}${c}`, "retornar_depois", ["quer_fechar", "sem_interesse"]);
  for (const [a, c] of combinar(G_NAO, G_NAO_COMPL) as [string, string][]) add("cliente", `${a}${c}`, "sem_interesse", ["quer_fechar"]);
  // 4) resposta curta do cliente depois da oferta do vendedor (precisa do contexto)
  const respostasSim = ["sim", "pode ser", "pode sim", "combinado", "fechado", "beleza", "perfeito", "otimo", "claro", "bora", "topo", "pode mandar", "ok", "show", "quero sim", "tudo bem", "tá bom", "aham"];
  for (const o of VEN.oferece_reuniao!) for (const r of respostasSim.slice(0, 12)) add("cliente", r, "reuniao_marcada", [], [{ autor: "vendedor", texto: o }]);
  for (const o of VEN.oferece_reuniao!) for (const r of ["amanha as 15h", "pode ser amanha", "hoje a tarde", "sexta de manha", "segunda as 10h", "quinta as 14h30", "pode ser as 9h", "terca de tarde", "dia 20 as 10h", "amanha de manha"]) add("cliente", r, "reuniao_marcada", [], [{ autor: "vendedor", texto: o }]);
  for (const o of VEN.oferece_proposta!) for (const r of respostasSim.slice(0, 10)) add("cliente", r, "pediu_preco", [], [{ autor: "vendedor", texto: o }]);
  for (const o of VEN.oferece_contrato!) for (const r of respostasSim.slice(0, 10)) add("cliente", r, "quer_fechar", [], [{ autor: "vendedor", texto: o }]);
  // 5) negativos: nada deve ser reconhecido
  for (const n of NEUTRAS) for (const t of variantes(n, 6, n.length)) add("cliente", t, null, ["quer_reuniao", "pediu_preco", "negociando", "quer_fechar", "pagou", "retornar_depois", "sem_interesse", "interesse"]);
  for (const n of NEUTRAS) for (const t of variantes(n, 4, n.length + 3)) add("vendedor", t, null, ["proposta_enviada", "reuniao_marcada", "contrato_enviado", "pagamento_recebido"]);
  for (const [t0, ev] of NEGADAS) for (const t of variantes(t0, 6, t0.length)) add("cliente", t, null, [ev]);
  return out;
}

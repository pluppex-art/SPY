// Leitor de produto e valor por regra (sem IA). Lê a conversa de WhatsApp, acha os produtos do catálogo da empresa e os valores falados,
// separa quem falou (preço do vendedor x orçamento do cliente) e diz o que gravar no lead sem zerar o card.
// Só usa tipos do classificador de etapa: pode ser testado sozinho e copiado para o n8n sem mudanças.
// Regras de ouro: nunca grava 0; nunca passa por cima de valor que já existe (só sugere); produto que não está no catálogo só vira sugestão.
import type { Autor, Mensagem } from "./classificadorEtapa.js";

export type ProdutoCatalogo = { id: string; nome: string; preco?: number | null; apelidos?: string[] };
export type TipoValor = "preco" | "orcamento" | "parcela" | "entrada" | "desconto" | "frete" | "pago" | "citado" | "unitario";
export type ValorAchado = {
  valor: number; tipo: TipoValor; autor: Autor; indice: number; trecho: string;
  recorrente: boolean; parcelas?: number; produtoId?: string; total: boolean;
};
export type ProdutoAchado = { id: string; nome: string; autor: Autor; indice: number; evidencia: string };
export type Leitura = {
  produtosInteresse: ProdutoAchado[];
  produtosOfertados: ProdutoAchado[];
  produtosNegados: ProdutoAchado[];
  valores: ValorAchado[];
  valorNegocio: { valor: number; origem: "vendedor"; produtoId?: string; recorrente: boolean; confirmado: boolean; indice: number; evidencia: string } | null;
  orcamentoCliente: { valor: number; indice: number; evidencia: string } | null;
  valorCatalogo: number;
  sugestoesNovas: { nome: string; evidencia: string }[];
  avisos: string[];
};

// ---------- números e valores ----------

function base(t: string): string {
  return String(t ?? "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "")
    .replace(/r\s*\$\s*/g, "rs ").replace(/\s+/g, " ");
}

const NUM = "\\d{1,3}(?:\\.\\d{3})+(?:,\\d{1,2})?|\\d+(?:[.,]\\d{1,2})?";
function parseNum(s: string): number {
  if (/^\d{1,3}(?:\.\d{3})+(?:,\d{1,2})?$/.test(s)) return Number(s.replace(/\./g, "").replace(",", "."));
  return Number(s.replace(",", "."));
}

const UNIDADE_NUM: Record<string, number> = {
  um: 1, uma: 1, dois: 2, duas: 2, tres: 3, quatro: 4, cinco: 5, seis: 6, sete: 7, oito: 8, nove: 9, dez: 10, onze: 11, doze: 12, treze: 13, catorze: 14, quatorze: 14, quinze: 15,
  dezesseis: 16, dezessete: 17, dezoito: 18, dezenove: 19, vinte: 20, trinta: 30, quarenta: 40, cinquenta: 50, sessenta: 60, setenta: 70, oitenta: 80, noventa: 90,
  cem: 100, cento: 100, duzentos: 200, duzentas: 200, trezentos: 300, trezentas: 300, quatrocentos: 400, quatrocentas: 400, quinhentos: 500, quinhentas: 500,
  seiscentos: 600, seiscentas: 600, setecentos: 700, setecentas: 700, oitocentos: 800, oitocentas: 800, novecentos: 900, novecentas: 900,
};
const MOEDA = "(?:reais|real|contos?|pilas?|paus?|mangos?|pratas?)";
const MOEDA_RE = new RegExp("^" + MOEDA + "$");
const APOS_UNIDADE = new Set(["pessoas", "seguidores", "leads", "clientes", "curtidas", "visualizacoes", "habitantes", "km", "metros", "unidades", "alunos", "funcionarios", "colaboradores", "usuarios"]);
const APOS_MIL_NAO_PRECO = new Set([...APOS_UNIDADE, "vezes", "perdoes", "coisas", "motivos"]);

type Cand = { ini: number; fim: number; valor: number; prio: number; moeda: boolean; parcelas?: number; precisaContexto?: boolean };

const CTX_PRECO = /\b(?:valor|valores|preco|precos|custa|custar|custando|custam|custou|fica|ficou|ficando|sai|saindo|saiu|orcamento|verba|investimento|investir|pagar|pago|paguei|total|cobro|cobramos|cobra|mensalidade|parcela|entrada|desconto|pix|cartao|boleto|a vista|vista|proposta|plano|mensal)\b/;

function fimTexto(v: string, pos: number, n = 30) { return v.slice(pos, pos + n); }
function iniTexto(v: string, pos: number, n = 34) { return v.slice(Math.max(0, pos - n), pos); }

const UNIDADE_DEPOIS = /^\s*(?:kg|kgs|km|m2|m²|metros?|cm|mm|litros?|l\b|unidades?|un\b|pecas?|dias?|anos?|meses|mes|semanas?|horas?|h\b|hrs|min\b|minutos?|pessoas?|funcionarios?|colaboradores?|usuarios?|leads?|clientes?|alunos?|lojas?|%|por cento|x\b|vezes|parcelas?|andares?|quartos?|comodos?|lugares?|vagas?|mesas?|cadeiras?|carros?|veiculos?|caminhoes?)/;

export type Bruto = { ini: number; fim: number; valor: number; moeda: boolean; parcelas?: number; trecho: string };

export function acharValores(texto: string): Bruto[] {
  const v = base(texto);
  const cands: Cand[] = [];
  const add = (c: Cand) => cands.push(c);
  let m: RegExpExecArray | null;

  // parcelas: "12x de 150", "em 10 vezes de R$ 200"
  const rParcela = new RegExp("\\b(\\d{1,2})\\s*(?:x|vezes|parcelas?)\\s*(?:sem juros\\s*)?(?:de|no valor de)?\\s*(?:rs\\s*)?(" + NUM + ")(?![\\d])", "g");
  while ((m = rParcela.exec(v))) {
    const n = Number(m[1]); const p = parseNum(m[2]);
    if (n >= 2 && n <= 60 && p > 0) add({ ini: m.index, fim: m.index + m[0].length, valor: Math.round(n * p * 100) / 100, prio: 1, moeda: true, parcelas: n });
  }
  // "rs 1500", "rs 2 mil", "rs 1.500 e 50"
  const rRs = new RegExp("\\brs\\s*(" + NUM + ")(?:\\s*(mil|k)\\b)?(?:\\s*e\\s*(\\d{1,3})\\b(?!\\s*(?:reais|x)))?", "g");
  while ((m = rRs.exec(v))) {
    let val = parseNum(m[1]); if (m[2]) val *= 1000;
    if (m[2] && m[3]) val += Number(m[3]);
    if (val > 0) add({ ini: m.index, fim: m.index + m[0].length, valor: val, prio: 2, moeda: true });
  }
  // "1500 reais", "2 mil reais", "800 conto"
  const rUn = new RegExp("\\b(" + NUM + ")\\s*(?:(mil|k)\\s*)?" + MOEDA + "\\b", "g");
  while ((m = rUn.exec(v))) {
    let val = parseNum(m[1]); if (m[2]) val *= 1000;
    if (val > 0) add({ ini: m.index, fim: m.index + m[0].length, valor: val, prio: 3, moeda: true });
  }
  // "2 mil", "1,5 mil", "2k", "2 mil e 500"
  const rMil = new RegExp("\\b(" + NUM + ")\\s*(mil|k)\\b(?:\\s*e\\s*(\\d{1,3})\\b)?", "g");
  while ((m = rMil.exec(v))) {
    let val = parseNum(m[1]) * 1000; if (m[3]) val += Number(m[3]);
    const depois = v.slice(m.index + m[0].length).trim().split(" ")[0];
    if (APOS_UNIDADE.has(depois)) continue;
    if (val > 0) add({ ini: m.index, fim: m.index + m[0].length, valor: val, prio: 4, moeda: false });
  }
  // mensagem só com o número: "2.500", "1500" (resposta a "qual o valor?")
  const rSo = new RegExp("^\\s*(?:rs\\s*)?(" + NUM + ")\\s*(?:reais|real)?\\s*$");
  if ((m = rSo.exec(v))) { const val = parseNum(m[1]); if (val >= 100) add({ ini: m.index + m[0].indexOf(m[1]), fim: m.index + m[0].indexOf(m[1]) + m[1].length, valor: val, prio: 5, moeda: true }); }
  // resposta curta que termina no número: "faço sim, 350", "pode ser: 1200"
  const rFim = new RegExp("(?:[,:;]|\\bsim|\\bpode ser|\\bfaco|\\bfazemos)\\s+(?:rs\\s*)?(" + NUM + ")\\s*(?:reais|real)?\\s*[.!]*$");
  if ((m = rFim.exec(v)) && !/\b(?:rua|avenida|av|travessa|alameda|rodovia|estrada|quadra|qd|lote|lt|cep|numero|sala|bloco|apto|apartamento|casa|setor|bairro|km)\b/.test(v)) { const val = parseNum(m[1]); const ini = m.index + m[0].lastIndexOf(m[1]); if (val >= 50) add({ ini, fim: ini + m[1].length, valor: val, prio: 5, moeda: false }); }
  // número solto com palavra de preço antes: "sai por 1500", "valor de 800", "ate 5000"
  const rBare = new RegExp("\\b(fechamos|fechado|chegar|chego|deixo|deixar|fecho|fechar|faco|fazer|baixo|baixar|valor|valores|preco|custa|custam|custando|custou|fica|ficou|ficando|sai|saindo|saiu|orcamento|verba|investimento|investir|total|cobro|cobramos|cobra|por|ate|uns|umas|cerca de|aproximadamente|em torno de|mais ou menos|pago|paguei|pagar|pix|mensalidade|entrada|desconto|limite|maximo)\\s+(?:de\\s+|em\\s+|e\\s+|a\\s+|por\\s+|para\\s+)?(?:uns\\s+)?(" + NUM + ")(?![\\d,.]*\\d)", "g");
  while ((m = rBare.exec(v))) {
    const val = parseNum(m[2]);
    const ini = m.index + m[0].length - m[2].length;
    const fraco = /^(ate|uns|umas|cerca de|aproximadamente|em torno de|mais ou menos|por|limite|maximo)$/.test(m[1]);
    if (val < (fraco ? 100 : 10)) continue;
    add({ ini, fim: ini + m[2].length, valor: val, prio: 5, moeda: false });
  }
  // número solto com palavra de preço depois: "1500 no total", "800 cada", "300 de entrada", "200 por mes"
  const rPos = new RegExp("\\b(" + NUM + ")\\s*(?:no total|cada|por mes|ao mes|mensais?|a vista|de entrada|de sinal|de desconto|no pix|no cartao|de frete|por pessoa|por usuario|o mes)\\b", "g");
  while ((m = rPos.exec(v))) {
    const val = parseNum(m[1]); if (val < 10) continue;
    add({ ini: m.index, fim: m.index + m[1].length, valor: val, prio: 5, moeda: false });
  }
  // por extenso: "mil e quinhentos reais", "duzentos e cinquenta reais", "dois mil"
  const palavras: { w: string; ini: number; fim: number }[] = [];
  const rW = /[a-z0-9]+/g;
  while ((m = rW.exec(v))) palavras.push({ w: m[0], ini: m.index, fim: m.index + m[0].length });
  for (let i = 0; i < palavras.length; i++) {
    const ehNum = (w: string) => w in UNIDADE_NUM || w === "mil" || w === "milhao" || w === "milhoes";
    if (!ehNum(palavras[i].w)) continue;
    let j = i, total = 0, cur = 0, temMil = false;
    const consumir = (w: string) => { if (w === "mil") { total += (cur || 1) * 1000; cur = 0; temMil = true; } else if (w === "milhao" || w === "milhoes") { total += (cur || 1) * 1000000; cur = 0; temMil = true; } else cur += UNIDADE_NUM[w]; };
    consumir(palavras[i].w);
    while (j + 1 < palavras.length) {
      const prox = palavras[j + 1];
      if (ehNum(prox.w)) { consumir(prox.w); j++; continue; }
      if (prox.w === "e" && j + 2 < palavras.length && ehNum(palavras[j + 2].w)) { j++; continue; }
      break;
    }
    const soma = total + cur;
    const seguinte = palavras[j + 1]?.w || "";
    const moeda = MOEDA_RE.test(seguinte);
    const fim = moeda ? palavras[j + 1].fim : palavras[j].fim;
    const unico = j === i;
    if (moeda && soma > 0) add({ ini: palavras[i].ini, fim, valor: soma, prio: 3, moeda: true });
    else if (temMil && soma >= 1000 && !APOS_MIL_NAO_PRECO.has(seguinte) && !(soma >= 1990 && soma <= 2035 && /\b(?:em|no ano|ano|desde)\s*$/.test(v.slice(0, palavras[i].ini))) && (palavras.length <= 5 || true) && !(unico && palavras[i].w === "mil" && !/\b(?:uns|umas|cerca de|por|de|ate|total|fica|sai|custa|valor|e|so|apenas)\s*$/.test(v.slice(0, palavras[i].ini)))) add({ ini: palavras[i].ini, fim, valor: soma, prio: 4, moeda: false, precisaContexto: true });
    i = j;
  }

  cands.sort((a, b) => a.prio - b.prio || a.ini - b.ini);
  const aceitos: Cand[] = [];
  for (const c of cands) {
    if (aceitos.some((a) => c.ini < a.fim && a.ini < c.fim)) continue;
    // telefone, data, hora, porcentagem, quantidade
    const antes = iniTexto(v, c.ini, 3), depois = v.slice(c.fim, c.fim + 14);
    if (/\d[\/:]$/.test(antes) || /^[\/:]\d/.test(depois)) continue;
    if (/^\s*(?:%|por cento)/.test(depois)) continue;
    if (!c.moeda && UNIDADE_DEPOIS.test(depois)) continue;
    if (/\d{9,}/.test(v.slice(c.ini, c.fim).replace(/[.,\s]/g, ""))) continue;
    if (c.valor <= 0) continue;
    aceitos.push(c);
  }
  return aceitos.sort((a, b) => a.ini - b.ini).map((c) => ({ ini: c.ini, fim: c.fim, valor: c.valor, moeda: c.moeda, parcelas: c.parcelas, trecho: v.slice(Math.max(0, c.ini - 12), c.fim + 12).trim() }));
}

function classificarValor(v: string, b: Bruto, autor: Autor): { tipo: TipoValor; recorrente: boolean } {
  const antes = iniTexto(v, b.ini, 34), depois = fimTexto(v, b.fim, 26);
  const recorrente = /(?:\bpor mes|\bao mes|\ba mes|\/ ?mes|\bmensal|\bmensalidade|\bmensais|\bcada mes|\btodo mes|\bpor mes)/.test(depois) || /\b(?:mensalidade|mensal|por mes)\b[^0-9]{0,18}$/.test(antes);
  if (b.parcelas) return { tipo: "parcela", recorrente: false };
  if (/\b(?:de |a )?(?:entrada|sinal)\b[^0-9]{0,14}$/.test(antes) || /^\s*(?:reais |real )?(?:de |como |na |a titulo de )?(?:entrada|sinal)\b/.test(depois)) return { tipo: "entrada", recorrente: false };
  if (/\b(?:desconto|abatimento|abater|off|cashback|brinde)\b[^0-9]{0,16}$/.test(antes) || /^\s*(?:reais |real )?(?:de |em |no )?(?:desconto|off\b|a menos|menos)/.test(depois)) return { tipo: "desconto", recorrente: false };
  if (/\b(?:frete|taxa de entrega|entrega)\b[^0-9]{0,14}$/.test(antes) || /^\s*(?:reais |real )?(?:de |do )?frete/.test(depois)) return { tipo: "frete", recorrente: false };
  if (autor === "cliente" && (/\b(?:paguei|pagou|transferi|depositei|enviei|mandei|comprovante|pix (?:de|no valor de|feito de))\b[^0-9]{0,22}$/.test(antes))) return { tipo: "pago", recorrente: false };
  if (/^\s*(?:reais |real )?(?:cada|a unidade|por unidade|por sessao|a sessao|por pessoa|por usuario|por aula|por hora|por dia)\b/.test(depois)) return { tipo: "unitario", recorrente };
  if (autor === "cliente" && /\b(?:vi no|vi o|vi a|vi na|vi aqui|vi um|vi uma|vi por|li no|me falaram|me disseram|disseram|falaram|no concorrente|outro lugar|la na|la no|no site|no anuncio|anuncio|ouvi|soube que|segundo)\b/.test(v.slice(0, b.ini)) && !/\b(?:tenho|posso|disponho|verba|ate|maximo|limite|consigo|invest|gastar)\b/.test(antes)) return { tipo: "citado", recorrente };
  if (autor === "cliente" && (/\b(?:custa|custou|custava|era|saiu|sai por|esta|ta|anuncio|site|vi|vi no|li|disseram|me falaram|falaram|cobram|cobraram|concorrente|outro lugar|la na)\b[^0-9]{0,22}$/.test(antes) && !/\b(?:tenho|posso|disponho|verba|ate|maximo|limite|consigo|invest)/.test(antes))) return { tipo: "citado", recorrente };
  return { tipo: autor === "vendedor" ? "preco" : "orcamento", recorrente };
}

// ---------- produtos ----------

const STOP = new Set(["de", "da", "do", "das", "dos", "o", "a", "os", "as", "um", "uma", "uns", "umas", "para", "com", "e", "em", "no", "na", "nos", "nas", "por", "ao", "aos", "pra", "ai", "la"]);
const GENERICAS = new Set(["orcamento", "valor", "preco", "valores", "precos", "informacao", "informacoes", "reuniao", "proposta", "ajuda", "saber", "conversar", "falar", "atendimento", "contato", "desconto", "ver", "conhecer", "detalhes", "catalogo", "tabela", "cotacao", "visita", "demonstracao", "ligacao", "mais", "algo", "alguma", "coisa", "isso", "esse", "essa", "aquilo", "voces", "vc", "voce", "mim", "gente", "produto", "produtos", "servico", "servicos", "comprar", "contratar", "fazer", "uma", "ideia", "duvida", "duvidas", "esclarecer", "entender", "mais informacoes", "conta", "pessoa", "alguem", "humano", "atendente"]);
const VERBOS_NAO_PRODUTO = new Set(["saber", "ver", "falar", "entender", "conhecer", "marcar", "agendar", "receber", "pagar", "cancelar", "trocar", "conversar", "tirar", "pedir", "mandar", "enviar", "passar", "ter", "estar", "ser", "ir", "vir", "dar", "fazer", "comprar", "contratar", "parar", "voltar", "esperar", "pensar", "decidir", "resolver", "organizar", "melhorar", "aumentar", "diminuir", "usar", "testar", "experimentar", "baixar", "ligar", "chamar", "visitar", "passar", "cotar", "orcar", "negociar", "fechar", "assinar", "renovar", "migrar"]);

/** Minúsculas, sem acento, sem pontuação (não usa o normalizar do classificador porque ele troca "pro" por "para"). */
function tok(texto: string): string {
  return String(texto ?? "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9]+/g, " ").trim();
}
function tokensDe(texto: string): string[] {
  return tok(texto).split(" ").filter((w) => w && !STOP.has(w));
}
const COMUNS = new Set(["mesmo", "antes", "depois", "ainda", "sobre", "assim", "quando", "quanto", "quanta", "quero", "queria", "preciso", "gostaria", "ontem", "hoje", "amanha", "semana", "tambem", "porque", "entao", "agora", "pessoa", "pessoas", "empresa", "cliente", "clientes", "valor", "preco", "pedido", "mensal", "anual", "basico", "basica", "padrao", "simples", "completo", "completa", "premium", "master", "plus", "mini", "maxi", "super", "grande", "pequeno", "pequena", "novo", "nova", "curso", "cursos", "kit", "plano", "seguro", "servico", "servicos", "consultoria", "mentoria", "treinamento", "workshop", "projeto", "manutencao", "instalacao", "pacote", "combo", "produto", "linha", "sessao", "aula", "aulas", "ebook", "planilha", "bateria", "vendas", "venda", "marketing", "financeira", "financeiro", "estrategica", "estrategico", "geral", "completo", "completa", "presencial", "online", "digital", "residencial", "empresarial", "familiar", "social", "reserva", "inox"]);
function igualTok(a: string, b: string): boolean {
  if (a === b) return true;
  if (a + "s" === b || b + "s" === a) return true;
  if (a.length >= 6 && b.length >= 6 && Math.abs(a.length - b.length) <= 1 && !(a in UNIDADE_NUM) && !(b in UNIDADE_NUM)) return lev1(a, b);
  return false;
}
function lev1(a: string, b: string): boolean {
  if (a === b) return true;
  const la = a.length, lb = b.length;
  if (Math.abs(la - lb) > 1) return false;
  let i = 0; while (i < la && i < lb && a[i] === b[i]) i++;
  if (la === lb) { return (i < la - 1 && a.slice(i + 1) === b.slice(i + 1)) || (a[i] === b[i + 1] && a[i + 1] === b[i] && a.slice(i + 2) === b.slice(i + 2)); }
  if (la > lb) return a.slice(i + 1) === b.slice(i);
  return b.slice(i + 1) === a.slice(i);
}

type ProdutoPronto = { p: ProdutoCatalogo; frases: string[][]; distintivos: string[] };
export type CatalogoPronto = { itens: ProdutoPronto[] };

export function prepararCatalogo(catalogo: ProdutoCatalogo[]): CatalogoPronto {
  const df = new Map<string, number>();
  const tokensPorProduto = catalogo.map((p) => [...new Set(tokensDe(p.nome))]);
  for (const ts of tokensPorProduto) for (const t of ts) df.set(t, (df.get(t) || 0) + 1);
  const itens = catalogo.map((p, i) => {
    const frases = [tokensDe(p.nome), ...(p.apelidos || []).map(tokensDe)].filter((f) => f.length > 0);
    const distintivos = tokensPorProduto[i].filter((t) => df.get(t) === 1 && t.length >= 4 && !/^\d+$/.test(t) && !COMUNS.has(t) && !GENERICAS.has(t));
    return { p, frases, distintivos };
  });
  itens.sort((a, b) => Math.max(...b.frases.map((f) => f.length)) - Math.max(...a.frases.map((f) => f.length)));
  return { itens };
}

type Casou = { id: string; nome: string; evidencia: string; pos: number; negado: boolean; jaTem: boolean; fimIdx: number };

function acharProdutosNaMensagem(norm: string, cat: CatalogoPronto): Casou[] {
  const palavras = norm.split(" ").filter(Boolean);
  const usadas = new Set<number>();
  const idx: number[] = []; // posição (na lista completa) de cada palavra que não é stopword
  const toks: string[] = [];
  palavras.forEach((w, i) => { if (!STOP.has(w)) { idx.push(i); toks.push(w); } });
  const out: Casou[] = [];
  const achados: { it: ProdutoPronto; de: number; ate: number }[] = [];
  for (const it of cat.itens) {
    let achou: { de: number; ate: number } | null = null;
    for (const frase of it.frases) {
      for (let i = 0; i + frase.length <= toks.length && !achou; i++) {
        let ok = true;
        for (let k = 0; k < frase.length; k++) { if (usadas.has(i + k) || !igualTok(frase[k], toks[i + k])) { ok = false; break; } }
        if (ok) achou = { de: i, ate: i + frase.length - 1 };
      }
      if (achou) break;
    }
    if (!achou && it.distintivos.length) {
      const pos: number[] = [];
      const fortes: number[] = [];
      for (const d of it.distintivos) { const k = toks.findIndex((t, i) => !usadas.has(i) && igualTok(d, t)); if (k >= 0) { pos.push(k); if (d.length >= 6) fortes.push(k); } }
      // basta um pedaço forte e único do nome ("drenagem" para "Drenagem Linfática"); pedaço curto só vale se vier tudo
      if (pos.length > 0) achou = { de: Math.min(...pos), ate: Math.max(...pos) };
    }
    if (!achou) continue;
    for (let k = achou.de; k <= achou.ate; k++) usadas.add(k);
    achados.push({ it, de: achou.de, ate: achou.ate });
  }
  achados.sort((x, y) => x.de - y.de);
  achados.forEach((a, n) => {
    // a negação vale só para o pedaço da frase onde o produto está: para em "mas", "só", "agora"... e no produto citado antes dele
    const ini = Math.max(0, idx[a.de] - 6);
    let janela = palavras.slice(ini, idx[a.de]);
    const quebra = janela.map((w, i) => (/^(?:mas|so|somente|apenas|porem|agora|entao|tambem)$/.test(w) ? i : -1)).filter((i) => i >= 0).pop();
    if (quebra !== undefined) janela = janela.slice(quebra + 1);
    if (n > 0) { const anterior = idx[achados[n - 1].ate]; if (anterior >= ini) janela = palavras.slice(Math.max(anterior + 1, ini), idx[a.de]); }
    const antes = janela.join(" ");
    const mNeg = [...antes.matchAll(/\b(?:nao|nem|sem|dispenso|descarta|descartei|desisti d[oae]|cancelar|cancela)\b/g)].pop();
    let negado = false;
    if (mNeg && !/^nao (?:so|apenas)\b/.test(antes.slice(mNeg.index!))) {
      const dep = antes.slice(mNeg.index! + mNeg[0].length).trim().split(" ").filter(Boolean);
      const vi = dep.findIndex((w) => /^(?:quero|queria|gostaria|preciso|levo|comprar|fechar|contratar|querer)$/.test(w));
      negado = vi < 0 || vi === 0 || (vi === 1 && /^(?:vou|to|estou|tenho|posso|gostaria)$/.test(dep[0]));
    }
    const jaTem = /\b(?:ja tenho|ja comprei|ja uso|ja tem|ja tinha|ja possuo|ja temos|ja usamos|ja fiz|ja fizemos|ja usei|ja tomei|ja realizei|ja instalei|ja contratei|ja assinei|ja fez)\b/.test(antes);
    out.push({ id: a.it.p.id, nome: a.it.p.nome, evidencia: toks.slice(a.de, a.ate + 1).join(" "), pos: idx[a.de], negado, jaTem, fimIdx: idx[a.ate] });
  });
  return out;
}

const POSITIVO = /\b(?:quero|vou querer|pode ser|fechado|fechou|topo|aceito|gostei|me interessa|manda|mande|vamos|fecha|fecho|combinado|beleza|isso mesmo|perfeito|otimo|show|bora|vou levar|levo|pode mandar|sim)\b/;

// ---------- leitura da conversa ----------

export function lerProdutoValor(msgs: Mensagem[], catalogo: ProdutoCatalogo[] | CatalogoPronto): Leitura {
  const cat = "itens" in catalogo ? catalogo : prepararCatalogo(catalogo);
  const precoPorId = new Map(cat.itens.map((i) => [i.p.id, Number(i.p.preco) || 0]));
  const nomePorId = new Map(cat.itens.map((i) => [i.p.id, i.p.nome]));
  const interesse = new Map<string, ProdutoAchado>(), ofertados = new Map<string, ProdutoAchado>(), negados = new Map<string, ProdutoAchado>();
  const valores: ValorAchado[] = [];
  const avisos: string[] = [];
  const recentes: { id: string; indice: number }[] = [];
  const confirmaApos = new Map<number, boolean>();
  const porMsg = msgs.map((m) => ({ m, norm: tok(m.texto), v: base(m.texto) }));

  porMsg.forEach(({ m, norm, v }, indice) => {
    const prods = acharProdutosNaMensagem(tok(m.texto), cat);
    for (const c of prods) {
      const a: ProdutoAchado = { id: c.id, nome: c.nome, autor: m.autor, indice, evidencia: c.evidencia };
      if (c.negado || c.jaTem) { negados.set(c.id, a); interesse.delete(c.id); ofertados.delete(c.id); continue; }
      if (m.autor === "cliente") { if (!negados.has(c.id)) interesse.set(c.id, a); ofertados.delete(c.id); }
      else if (!interesse.has(c.id) && !negados.has(c.id)) ofertados.set(c.id, a);
      recentes.push({ id: c.id, indice });
    }
    if (m.autor === "cliente" && POSITIVO.test(norm)) {
      confirmaApos.set(indice, true);
      for (const [id, a] of ofertados) if (a.indice < indice && !negados.has(id)) { interesse.set(id, { ...a }); ofertados.delete(id); }
    }
    const brutos = acharValores(m.texto);
    brutos.forEach((b) => {
      const { tipo, recorrente } = classificarValor(v, b, m.autor);
      let produtoId: string | undefined;
      const aqui = prods.filter((p) => !p.negado && !p.jaTem);
      if (aqui.length === 1) produtoId = aqui[0].id;
      else if (aqui.length > 1) {
        const palavraDoValor = tok(v.slice(0, b.ini)).split(" ").filter(Boolean).length;
        const dist = (x: Casou) => (palavraDoValor < x.pos ? x.pos - palavraDoValor : palavraDoValor > x.fimIdx ? palavraDoValor - x.fimIdx : 0);
        produtoId = [...aqui].sort((x, y) => dist(x) - dist(y) || (y.fimIdx < palavraDoValor ? 1 : 0) - (x.fimIdx < palavraDoValor ? 1 : 0))[0].id;
      } else {
        const ult = recentes.filter((r) => indice - r.indice <= 3 && indice >= r.indice);
        const ids = [...new Set(ult.map((r) => r.id))];
        if (ids.length === 1) produtoId = ids[0];
      }
      const total = /\b(?:no total|total|ao todo|tudo junto|juntos|no pacote|pacote|os dois|as duas|geral)\b/.test(iniTexto(v, b.ini, 20) + " " + fimTexto(v, b.fim, 22));
      valores.push({ valor: b.valor, tipo, autor: m.autor, indice, trecho: b.trecho, recorrente, parcelas: b.parcelas, produtoId, total });
    });
  });

  // valor do negócio: último preço do vendedor (preço, parcelado ou mensal), nunca entrada, desconto, frete ou valor citado
  let valorNegocio: Leitura["valorNegocio"] = null;
  const precosTodos = valores.filter((x) => x.autor === "vendedor" && (x.tipo === "preco" || x.tipo === "parcela" || x.tipo === "unitario"));
  const precos = precosTodos.length ? precosTodos : [];
  if (precos.length) {
    const ultimoIdx = Math.max(...precos.map((x) => x.indice));
    let dessa = precos.filter((x) => x.indice === ultimoIdx);
    if (dessa.some((x) => x.tipo !== "unitario")) dessa = dessa.filter((x) => x.tipo !== "unitario"); // "pacote por 500 (100 cada)": vale o pacote
    const comTotal = dessa.filter((x) => x.total);
    let escolhido: ValorAchado | undefined;
    if (comTotal.length) escolhido = comTotal[comTotal.length - 1];
    else if (dessa.length === 1) escolhido = dessa[0];
    else if (dessa.every((x) => x.produtoId === dessa[0].produtoId) && dessa.some((x) => x.tipo === "preco")) { const so = dessa.filter((x) => x.tipo === "preco"); escolhido = so[so.length - 1]; } // à vista/promoção (último preço) vale mais que o parcelado
    else {
      const ids = new Set(dessa.map((x) => x.produtoId || ""));
      if (ids.size === 1) escolhido = dessa[dessa.length - 1];
      else {
        const interessados = dessa.filter((x) => x.produtoId && interesse.has(x.produtoId));
        if (interessados.length === 1) escolhido = interessados[0];
        else avisos.push("varios_precos_sem_total");
      }
    }
    if (escolhido) {
      // parcelado com entrada na mesma mensagem: o total é entrada + parcelas
      if (escolhido.tipo === "parcela") { const ent = valores.find((x) => x.indice === escolhido!.indice && x.tipo === "entrada"); if (ent) escolhido = { ...escolhido, valor: Math.round((escolhido.valor + ent.valor) * 100) / 100 }; }
      const confirmado = [...confirmaApos.keys()].some((i) => i > escolhido!.indice);
      valorNegocio = { valor: escolhido.valor, origem: "vendedor", produtoId: escolhido.produtoId, recorrente: escolhido.recorrente, confirmado, indice: escolhido.indice, evidencia: escolhido.trecho };
    }
  }
  const orc = valores.filter((x) => x.autor === "cliente" && x.tipo === "orcamento");
  const ultOrc = orc[orc.length - 1];
  const orcamentoCliente = ultOrc ? { valor: ultOrc.valor, indice: ultOrc.indice, evidencia: ultOrc.trecho } : null;

  // produto novo (fora do catálogo): só sugestão
  const sugestoesNovas: Leitura["sugestoesNovas"] = [];
  const conhecidos = new Set(cat.itens.flatMap((i) => i.frases.flat()));
  const rNovo = /\b(?:quero|queria|gostaria de|gostariamos de|preciso de|precisamos de|procuro|to procurando|estou procurando|tenho interesse (?:em|no|na|nos|nas)|orcamento (?:de|do|da|dos|das|para)|cotacao (?:de|do|da|dos|das|para))\s+(?:comprar\s+|contratar\s+|fazer\s+|um orcamento (?:de|do|da)\s+)?(?:(?:um|uma|uns|umas|o|a|os|as)\s+)?([a-z0-9]+(?:\s+[a-z0-9]+){0,3}?)(?=$|\s(?:para|pra|que|mas|com|ate|e|hoje|amanha|urgente|por favor|pf|pfv)\b|[,.;!?])/g;
  porMsg.forEach(({ m, norm: n0 }) => {
    if (m.autor !== "cliente") return;
    let norm = n0; for (let i = 0; i < 3; i++) norm = norm.replace(/\s(?:rs|ok|obrigado|obrigada|pfv|pf|por favor|valeu|kk+|tmj)$/, "");
    let k: RegExpExecArray | null; rNovo.lastIndex = 0;
    while ((k = rNovo.exec(norm))) {
      const ts = k[1].split(" ").filter((w) => !STOP.has(w));
      if (!ts.length || ts.some((w) => GENERICAS.has(w) || VERBOS_NAO_PRODUTO.has(w) || /^\d+$/.test(w)) || ts.every((w) => conhecidos.has(w))) continue;
      if (ts.every((w) => w.length <= 2)) continue;
      if (ts.some((w) => /^(?:r|rs|reais|real|mil|dia|dias|hora|horas|pessoa|pessoas)$/.test(w))) continue;
      const nome = ts.join(" ");
      if (!sugestoesNovas.some((s) => s.nome === nome)) sugestoesNovas.push({ nome, evidencia: k[0].trim() });
    }
  });

  const valorCatalogo = Math.round([...interesse.keys()].reduce((s, id) => s + (precoPorId.get(id) || 0), 0) * 100) / 100;
  void nomePorId;
  return { produtosInteresse: [...interesse.values()], produtosOfertados: [...ofertados.values()], produtosNegados: [...negados.values()], valores, valorNegocio, orcamentoCliente, valorCatalogo, sugestoesNovas, avisos };
}

// ---------- o que gravar no lead ----------

export type LeadAtual = { value?: unknown; status?: string | null; productIds?: string[] | null; interesseIds?: string[] | null; closed_at?: string | null };
export type Gravacao = {
  /** ids que devem entrar em "produtos de interesse" (só os que ainda não estão lá). */
  adicionarInteresse: string[];
  /** valor a gravar no lead; null = não mexer. Nunca é 0. */
  value: number | null;
  /** orçamento do cliente, para guardar à parte (não vira valor do negócio). */
  orcamento: number | null;
  /** sugestões que uma pessoa confirma: valor diferente do que já está, produto novo. */
  sugestoes: { tipo: "valor" | "produto_novo"; texto: string }[];
  motivo: string;
};

const numPositivo = (x: unknown): number => { const n = typeof x === "number" ? x : Number(String(x ?? "").replace(/[^\d.,-]/g, "").replace(/\.(?=\d{3}(?:\D|$))/g, "").replace(",", ".")); return Number.isFinite(n) && n > 0 ? n : 0; };

export function decidirGravacao(l: Leitura, lead: LeadAtual): Gravacao {
  const jaInteresse = new Set([...(lead.interesseIds || [])].map(String));
  const adicionarInteresse = l.produtosInteresse.map((p) => p.id).filter((id) => !jaInteresse.has(id));
  const atual = numPositivo(lead.value);
  const ganho = /^(?:fechado|ganho|ganha)$/i.test(String(lead.status || "")) || !!lead.closed_at;
  const sugestoes: Gravacao["sugestoes"] = [];
  let value: number | null = null;
  let motivo = "sem valor claro na conversa";
  const novo = l.valorNegocio && l.valorNegocio.valor > 0 ? l.valorNegocio : null;
  if (novo) {
    if (ganho) { motivo = "lead ganho: valor não é mexido"; if (novo.valor !== atual) sugestoes.push({ tipo: "valor", texto: `Valor falado na conversa: R$ ${novo.valor} (lead ganho, não alterado)` }); }
    else if (atual === 0) { value = novo.valor; motivo = "lead sem valor: gravou o preço dito pelo vendedor"; }
    else if (atual === novo.valor) motivo = "valor já é esse";
    else { motivo = "lead já tem outro valor: só sugere"; sugestoes.push({ tipo: "valor", texto: `Vendedor falou R$ ${novo.valor}, o lead está com R$ ${atual}` }); }
  } else if (l.avisos.includes("varios_precos_sem_total")) motivo = "vários preços sem total: não escolheu";
  for (const s of l.sugestoesNovas) sugestoes.push({ tipo: "produto_novo", texto: `Cliente falou de "${s.nome}", que não está no catálogo` });
  return { adicionarInteresse, value, orcamento: l.orcamentoCliente ? l.orcamentoCliente.valor : null, sugestoes, motivo };
}

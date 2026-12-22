// Cenários do leitor de produto e valor: catálogos de empresas de mentira, jeitos de dizer valor e produto, e o que o leitor deve achar.
import type { Autor, Mensagem } from "../../server/classificadorEtapa.js";
import type { Gravacao, Leitura, ProdutoCatalogo } from "../../server/leitorProdutoValor.js";

export type Cenario = { tipo: string; msgs: Mensagem[]; lead?: { value?: number; status?: string }; confere: (l: Leitura, g: Gravacao) => string | null };

function rng(semente: number) { let a = semente >>> 0; return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

export const CATALOGOS: { empresa: string; produtos: ProdutoCatalogo[] }[] = [
  { empresa: "moda", produtos: [
    { id: "m1", nome: "Vestido Floral", preco: 189.9 }, { id: "m2", nome: "Calça Jeans Slim", preco: 159, apelidos: ["jeans slim"] }, { id: "m3", nome: "Camiseta Básica", preco: 59.9 },
    { id: "m4", nome: "Jaqueta Couro", preco: 499 }, { id: "m5", nome: "Tênis Runner", preco: 329 }, { id: "m6", nome: "Bolsa Tiracolo", preco: 219 }, { id: "m7", nome: "Cinto Social", preco: 89 }, { id: "m8", nome: "Blusa Cropped", preco: 79 }] },
  { empresa: "solar", produtos: [
    { id: "s1", nome: "Kit Solar 3kWp", preco: 14900, apelidos: ["kit 3kwp"] }, { id: "s2", nome: "Kit Solar 5kWp", preco: 21900, apelidos: ["kit 5kwp"] }, { id: "s3", nome: "Inversor Híbrido", preco: 6800 }, { id: "s4", nome: "Bateria Lítio", preco: 9500 },
    { id: "s5", nome: "Manutenção Preventiva", preco: 450 }, { id: "s6", nome: "Projeto Fotovoltaico", preco: 2500 }, { id: "s7", nome: "Monitoramento Remoto", preco: 120 }, { id: "s8", nome: "Instalação Residencial", preco: 3800 }] },
  { empresa: "curso", produtos: [
    { id: "c1", nome: "Mentoria Vendas Premium", preco: 2997, apelidos: ["mentoria premium"] }, { id: "c2", nome: "Curso Tráfego Pago", preco: 997 }, { id: "c3", nome: "Workshop Copywriting", preco: 497 }, { id: "c4", nome: "Comunidade Elite", preco: 197 },
    { id: "c5", nome: "Planilha Financeira", preco: 47 }, { id: "c6", nome: "Consultoria Estratégica", preco: 5000 }, { id: "c7", nome: "Ebook Instagram", preco: 27 }, { id: "c8", nome: "Imersão Presencial", preco: 3500 }] },
  { empresa: "seguros", produtos: [
    { id: "g1", nome: "Seguro Auto Completo", preco: 2400 }, { id: "g2", nome: "Seguro Residencial", preco: 600 }, { id: "g3", nome: "Plano Saúde Familiar", preco: 1800 }, { id: "g4", nome: "Seguro Vida Premium", preco: 900 },
    { id: "g5", nome: "Seguro Viagem", preco: 150 }, { id: "g6", nome: "Previdência Privada", preco: 500 }, { id: "g7", nome: "Seguro Empresarial", preco: 3200 }, { id: "g8", nome: "Seguro Moto", preco: 1200 }] },
  { empresa: "agro", produtos: [
    { id: "a1", nome: "Drone Agrícola T40", preco: 128000, apelidos: ["t40"] }, { id: "a2", nome: "Curso Piloto Drone", preco: 3900 }, { id: "a3", nome: "Pulverização por Hectare", preco: 85, apelidos: ["pulverizacao"] }, { id: "a4", nome: "Mapeamento Aéreo", preco: 1200 },
    { id: "a5", nome: "Bateria Intelligent", preco: 5400 }, { id: "a6", nome: "Hélice Reserva", preco: 350 }, { id: "a7", nome: "Treinamento IATF", preco: 2800, apelidos: ["iatf"] }, { id: "a8", nome: "Manutenção Drone", preco: 900 }] },
  { empresa: "eletros", produtos: [
    { id: "e1", nome: "Geladeira Frost Free", preco: 3599 }, { id: "e2", nome: "Fogão Cooktop", preco: 1899 }, { id: "e3", nome: "Micro-ondas Inox", preco: 699 }, { id: "e4", nome: "Lava Louças", preco: 3299 },
    { id: "e5", nome: "Coifa Parede", preco: 1290 }, { id: "e6", nome: "Forno Elétrico", preco: 1499 }, { id: "e7", nome: "Adega Climatizada", preco: 2990 }, { id: "e8", nome: "Purificador Água", preco: 599 }] },
];

const sa = (s: string) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "");
const U = ["", "um", "dois", "tres", "quatro", "cinco", "seis", "sete", "oito", "nove", "dez", "onze", "doze", "treze", "quatorze", "quinze", "dezesseis", "dezessete", "dezoito", "dezenove"];
const D = ["", "", "vinte", "trinta", "quarenta", "cinquenta", "sessenta", "setenta", "oitenta", "noventa"];
const C = ["", "cento", "duzentos", "trezentos", "quatrocentos", "quinhentos", "seiscentos", "setecentos", "oitocentos", "novecentos"];
function ate999(n: number): string {
  if (n === 100) return "cem";
  const c = Math.floor(n / 100), r = n % 100, partes: string[] = [];
  if (c) partes.push(C[c]);
  if (r) partes.push(r < 20 ? U[r] : D[Math.floor(r / 10)] + (r % 10 ? " e " + U[r % 10] : ""));
  return partes.join(" e ");
}
export function porExtenso(n: number): string {
  if (n < 1000) return ate999(n);
  const m = Math.floor(n / 1000), r = n % 1000;
  const milTxt = m === 1 ? "mil" : ate999(m) + " mil";
  if (!r) return milTxt;
  return milTxt + (r < 100 || r % 100 === 0 ? " e " : " ") + ate999(r);
}
const milhar = (n: number) => String(n).replace(/\B(?=(\d{3})+(?!\d))/g, ".");

/** Jeitos de dizer um valor inteiro V. Todos devem ser lidos como V. */
export function jeitosDeDizer(V: number, r: () => number): string {
  const f: (() => string)[] = [
    () => `R$ ${milhar(V)}`, () => `R$ ${milhar(V)},00`, () => `R$${V}`, () => `r$ ${V},00`, () => `${V} reais`, () => `${milhar(V)} reais`, () => `rs ${V}`, () => `${V} conto`.replace("conto", V > 1 ? "contos" : "conto"),
    ...(V >= 1000 && V % 100 === 0 ? [() => `${(V / 1000).toString().replace(".", ",")} mil`, () => `${V / 1000}k`.replace(".", ","), () => `R$ ${(V / 1000).toString().replace(".", ",")} mil`] : []),
    ...(V >= 1000 && V % 1000 === 0 ? [() => `${V / 1000} mil reais`] : []),
    ...(V % 50 === 0 && V <= 99950 ? [() => `${porExtenso(V)} reais`] : []),
    ...(V >= 1000 && V % 50 === 0 && V <= 99950 ? [() => porExtenso(V)] : []),
  ];
  return f[Math.floor(r() * f.length)]();
}

function mencao(p: ProdutoCatalogo, r: () => number): string {
  const nome = p.nome;
  const tokens = nome.split(" ");
  const opcoes = [() => nome, () => nome.toLowerCase(), () => sa(nome).toLowerCase(), () => sa(nome).toUpperCase(), () => "o " + nome.toLowerCase(), () => "um " + sa(nome).toLowerCase()];
  if (p.apelidos?.length) opcoes.push(() => p.apelidos![0], () => "o " + p.apelidos![0]);
  const longo = tokens.findIndex((t) => t.length >= 6 && /^[A-Za-zÀ-ÿ]+$/.test(t));
  if (longo >= 0) opcoes.push(() => { const t = tokens[longo]; const i = 2 + Math.floor(r() * (t.length - 4)); const err = t.slice(0, i) + t[i + 1] + t[i] + t.slice(i + 2); if (err === t) return nome; const c = [...tokens]; c[longo] = err; return sa(c.join(" ")).toLowerCase(); });
  return opcoes[Math.floor(r() * opcoes.length)]();
}
const pick = <T,>(a: readonly T[], r: () => number): T => a[Math.floor(r() * a.length)];
const NOVOS = ["cortina blackout", "tapete persa", "mesa de jantar", "ar condicionado", "notebook gamer", "bicicleta ergometrica", "colchao ortopedico", "piscina de fibra", "portao automatico", "camera de seguranca", "sofa retratil", "impressora 3d", "churrasqueira a gas", "curso de ingles", "excursao para orlando"];
const ABRE = ["", "", "", "Oi! ", "Bom dia, ", "Boa tarde! ", "Olá, ", "oi tudo bem? ", "Opa, ", "Boa noite! "];
const FECHA = ["", "", "", "", " 😊", " obrigado", " pfv", " 🙏", " ok?", " rs"];
const caixa = (t: string, r: () => number) => { const x = r(); return x < 0.12 ? t.toUpperCase() : x < 0.3 ? sa(t) : x < 0.38 ? t.toLowerCase() : t; };
const ruido = (t: string, r: () => number) => caixa(pick(ABRE, r) + t + pick(FECHA, r), r);

const precoMsg = ["{p} sai por {v}", "O valor do {p} e {v}", "{p}: {v}", "Fica {v} o {p}", "O {p} custa {v}", "Hoje o {p} esta {v}", "O investimento no {p} e de {v}", "Consigo o {p} por {v}", "{p} por apenas {v}", "O {p} sai {v} pra voce", "Para o {p} o valor fica {v}", "Posso fazer o {p} por {v}"];
const perguntaProduto = ["Quanto custa o {p}?", "Queria saber o valor do {p}", "Tenho interesse no {p}", "Me fala do {p}", "Vocês têm {p}?", "Quero comprar o {p}", "Como funciona o {p}?", "Gostaria de um orçamento do {p}", "Pode me passar o preço do {p}?", "To de olho no {p}, ainda tem?"];
const orcamentoMsg = ["Tenho {v} pra investir", "Meu orçamento é {v}", "Posso gastar até {v}", "Minha verba é de {v}", "Consigo pagar {v}", "Meu limite é {v}", "Dá pra fazer por {v}?", "Tenho disponível {v}", "Consigo investir até {v}"];
const citadoMsg = ["Vi no site que o {p} custa {v}", "Me falaram que o {p} saiu {v}", "No concorrente o {p} custa {v}", "Vi no anúncio o {p} por {v}", "Outro lugar cobra {v} no {p}"];
const pagoMsg = ["Paguei {v}", "Acabei de fazer o pix de {v}", "Transferi {v} agora", "Já paguei os {v}", "Mandei o comprovante de {v}"];
const semValor = ["Meu telefone é 11 98877-6655", "Reunião dia 15/12 às 15:30", "Quero 10 unidades", "Tenho 3 lojas e 25 funcionários", "Pode ser às 14h30?", "Ganhamos 20% de desconto na compra", "Meu CNPJ é 12.345.678/0001-90", "Moro na rua 7 de setembro, 1500", "O CEP é 74000-000", "Tenho 2 mil seguidores", "Mil vezes obrigado!", "São 3 quartos e 2 banheiros", "Nasci em 1985", "Preciso para 50 pessoas", "A reunião dura 45 minutos", "Estamos no 12º andar", "Me liga 62 99999-1234", "Já tenho 5 anos de experiência", "Chega em 3 dias úteis", "Pode ser dia 20?", "Fiz 30% do projeto", "Sala 1500, bloco B", "Pedido número 20458", "Codigo 998877", "Somos 120 colaboradores"];

type Gerador = (r: () => number, i: number) => Cenario;
const subs = (t: string, o: Record<string, string>) => t.replace(/\{(\w+)\}/g, (_, k) => o[k]);
const catalogoDe = (i: number) => CATALOGOS[i % CATALOGOS.length];
const valorDe = (r: () => number, p?: ProdutoCatalogo) => { const base = p && r() < 0.5 ? Math.round(Number(p.preco)) : [50, 90, 150, 199, 250, 300, 450, 500, 650, 800, 997, 1200, 1500, 1800, 2000, 2400, 2500, 3000, 3500, 4900, 5000, 7500, 9800, 12000, 15000, 21900, 35000][Math.floor(r() * 27)]; return Math.max(10, base); };

export const GERADORES: Record<string, Gerador> = {
  "vendedor diz o preço do produto": (r, i) => { const c = catalogoDe(i), p = pick(c.produtos, r), V = valorDe(r, p); const t = subs(pick(precoMsg, r), { p: mencao(p, r), v: jeitosDeDizer(V, r) });
    return { tipo: "preco", msgs: [{ autor: "vendedor", texto: ruido(t, r) }], confere: (l) => l.valorNegocio?.valor === V && l.valorNegocio.produtoId === p.id ? null : `esperava ${V} de ${p.id}, veio ${JSON.stringify(l.valorNegocio)}` }; },
  "cliente pergunta do produto": (r, i) => { const c = catalogoDe(i), p = pick(c.produtos, r); const t = subs(pick(perguntaProduto, r), { p: mencao(p, r) });
    return { tipo: "pergunta", msgs: [{ autor: "cliente", texto: ruido(t, r) }], confere: (l) => l.produtosInteresse.length === 1 && l.produtosInteresse[0].id === p.id && !l.valorNegocio ? null : `interesse ${JSON.stringify(l.produtosInteresse.map((x) => x.id))} valor ${JSON.stringify(l.valorNegocio)}` }; },
  "pergunta, preço e aceite": (r, i) => { const c = catalogoDe(i), p = pick(c.produtos, r), V = valorDe(r, p);
    const aceite = pick(["Fechado!", "Pode ser, quero sim", "Vamos fechar", "Combinado, pode mandar", "Gostei, vou querer", "Topo"], r);
    return { tipo: "aceite", msgs: [{ autor: "cliente", texto: ruido(subs(pick(perguntaProduto, r), { p: mencao(p, r) }), r) }, { autor: "vendedor", texto: ruido(subs(pick(precoMsg, r), { p: mencao(p, r), v: jeitosDeDizer(V, r) }), r) }, { autor: "cliente", texto: aceite }],
      confere: (l) => l.valorNegocio?.valor === V && l.valorNegocio.confirmado && l.valorNegocio.produtoId === p.id && l.produtosInteresse.some((x) => x.id === p.id) ? null : `valor ${JSON.stringify(l.valorNegocio)} interesse ${JSON.stringify(l.produtosInteresse.map((x) => x.id))}` }; },
  "preço sem dizer o produto (liga ao produto da conversa)": (r, i) => { const c = catalogoDe(i), p = pick(c.produtos, r), V = valorDe(r, p);
    return { tipo: "liga", msgs: [{ autor: "cliente", texto: ruido(subs(pick(perguntaProduto, r), { p: mencao(p, r) }), r) }, { autor: "vendedor", texto: pick(["Fica {v}", "Sai por {v}", "O valor é {v}", "É {v} no total", "Hoje está {v}"], r).replace("{v}", jeitosDeDizer(V, r)) }],
      confere: (l) => l.valorNegocio?.valor === V && l.valorNegocio.produtoId === p.id ? null : `valor ${JSON.stringify(l.valorNegocio)}` }; },
  "orçamento do cliente não vira valor do negócio": (r, i) => { const V = valorDe(r); const t = subs(pick(orcamentoMsg, r), { v: jeitosDeDizer(V, r) });
    return { tipo: "orcamento", msgs: [{ autor: "cliente", texto: ruido(t, r) }], confere: (l, g) => l.orcamentoCliente?.valor === V && !l.valorNegocio && g.value === null && g.orcamento === V ? null : `orc ${JSON.stringify(l.orcamentoCliente)} neg ${JSON.stringify(l.valorNegocio)} g.value ${g.value}` }; },
  "parcelado": (r, i) => { const c = catalogoDe(i), p = pick(c.produtos, r); const n = pick([2, 3, 4, 5, 6, 10, 12, 18, 24], r), par = pick([50, 80, 99, 120, 150, 200, 250, 300, 497], r);
    const t = subs(pick(["O {p} sai em {n}x de {pv}", "{p} em {n} vezes de R$ {pv}", "Dá pra fazer o {p} em {n}x de R$ {pv} no cartão", "Fica {n}x de {pv} o {p}"], r), { p: mencao(p, r), n: String(n), pv: String(par) });
    return { tipo: "parcela", msgs: [{ autor: "vendedor", texto: ruido(t, r) }], confere: (l) => l.valorNegocio?.valor === n * par ? null : `esperava ${n * par}, veio ${JSON.stringify(l.valorNegocio)}` }; },
  "entrada mais parcelas": (r, i) => { const c = catalogoDe(i), p = pick(c.produtos, r); const n = pick([3, 5, 6, 10, 12], r), par = pick([100, 150, 200, 300], r), e = pick([200, 300, 500, 1000], r);
    const t = `O ${mencao(p, r)} fica ${e} de entrada e ${n}x de ${par}`;
    return { tipo: "entrada", msgs: [{ autor: "vendedor", texto: ruido(t, r) }], confere: (l) => l.valorNegocio?.valor === e + n * par ? null : `esperava ${e + n * par}, veio ${JSON.stringify(l.valorNegocio)}` }; },
  "desconto e frete não são o valor": (r, i) => { const c = catalogoDe(i), p = pick(c.produtos, r), V = valorDe(r, p); const d = pick([20, 50, 100, 150], r), fr = pick([30, 45, 60], r);
    const t = pick([`O ${mencao(p, r)} sai ${V} reais, com ${d} reais de desconto`, `${V} reais o ${mencao(p, r)} e o frete e ${fr} reais`, `O ${mencao(p, r)} custa ${V} reais. Tenho desconto de ${d} reais se fechar hoje`], r);
    return { tipo: "desconto", msgs: [{ autor: "vendedor", texto: ruido(t, r) }], confere: (l) => l.valorNegocio?.valor === V ? null : `esperava ${V}, veio ${JSON.stringify(l.valorNegocio)}` }; },
  "valor que o cliente só citou ou pagou não é preço": (r, i) => { const c = catalogoDe(i), p = pick(c.produtos, r), V = valorDe(r, p);
    const t = r() < 0.5 ? subs(pick(citadoMsg, r), { p: mencao(p, r), v: jeitosDeDizer(V, r) }) : subs(pick(pagoMsg, r), { v: jeitosDeDizer(V, r) });
    return { tipo: "citado", msgs: [{ autor: "cliente", texto: ruido(t, r) }], confere: (l, g) => !l.valorNegocio && g.value === null && !l.orcamentoCliente ? null : `neg ${JSON.stringify(l.valorNegocio)} orc ${JSON.stringify(l.orcamentoCliente)}` }; },
  "números que não são dinheiro": (r) => { const t = pick(semValor, r);
    return { tipo: "numeros", msgs: [{ autor: r() < 0.5 ? "cliente" : "vendedor", texto: ruido(t, r) }], confere: (l) => l.valores.length === 0 ? null : `achou ${JSON.stringify(l.valores.map((v) => [v.valor, v.tipo]))}` }; },
  "produto negado ou que o cliente já tem": (r, i) => { const c = catalogoDe(i), p = pick(c.produtos, r);
    const t = subs(pick(["Não quero o {p}", "Já tenho o {p}", "Não tenho interesse no {p}", "Dispenso o {p}", "Já comprei o {p} semana passada", "Sem o {p}, por favor"], r), { p: mencao(p, r) });
    return { tipo: "negado", msgs: [{ autor: "cliente", texto: ruido(t, r) }], confere: (l) => l.produtosInteresse.length === 0 ? null : `marcou ${JSON.stringify(l.produtosInteresse.map((x) => x.id))}` }; },
  "dois produtos na conversa": (r, i) => { const c = catalogoDe(i); const a = pick(c.produtos, r); let b = pick(c.produtos, r); while (b.id === a.id) b = pick(c.produtos, r);
    const t = subs(pick(["Quero o {a} e o {b}", "Me interessa o {a} e também o {b}", "Preciso do {a}, do {b}", "Queria saber do {a} e do {b}"], r), { a: mencao(a, r), b: mencao(b, r) });
    return { tipo: "dois", msgs: [{ autor: "cliente", texto: ruido(t, r) }], confere: (l) => { const ids = l.produtosInteresse.map((x) => x.id).sort().join(","); return ids === [a.id, b.id].sort().join(",") ? null : `marcou ${ids}`; } }; },
  "vendedor lista dois preços": (r, i) => { const c = catalogoDe(i); const a = pick(c.produtos, r); let b = pick(c.produtos, r); while (b.id === a.id) b = pick(c.produtos, r);
    const va = valorDe(r); let vb = valorDe(r); while (vb === va) vb = valorDe(r); const comTotal = r() < 0.5; const tot = va + vb;
    const t = `${mencao(a, r)} ${jeitosDeDizer(va, r)} e ${mencao(b, r)} ${jeitosDeDizer(vb, r)}` + (comTotal ? `, no total ${jeitosDeDizer(tot, r)}` : "");
    return { tipo: "dois_precos", msgs: [{ autor: "vendedor", texto: ruido(t, r) }], confere: (l) => comTotal ? (l.valorNegocio?.valor === tot ? null : `esperava total ${tot}, veio ${JSON.stringify(l.valorNegocio)}`) : (!l.valorNegocio ? null : `não devia escolher: ${JSON.stringify(l.valorNegocio)}`) }; },
  "produto fora do catálogo vira sugestão": (r) => { const n = pick(NOVOS, r); const t = subs(pick(["Quero {n}", "Queria um orçamento de {n}", "Gostaria de {n}", "Preciso de {n}", "Tenho interesse em {n}"], r), { n });
    return { tipo: "novo", msgs: [{ autor: "cliente", texto: ruido(t, r) }], confere: (l) => l.produtosInteresse.length === 0 && l.sugestoesNovas.some((s) => s.nome.includes(n.split(" ")[0])) ? null : `interesse ${l.produtosInteresse.length} sugestoes ${JSON.stringify(l.sugestoesNovas.map((s) => s.nome))}` }; },
  "pedidos genéricos não viram produto novo": (r) => { const t = pick(["Quero saber o valor", "Queria um orçamento", "Gostaria de mais informações", "Preciso de ajuda", "Quero conversar com alguém", "Queria agendar uma reunião", "Gostaria de saber como funciona", "Quero ver o catálogo", "Preciso de uma proposta", "Quero uma cotação", "Queria entender melhor", "Gostaria de falar com o vendedor"], r);
    return { tipo: "generico", msgs: [{ autor: "cliente", texto: ruido(t, r) }], confere: (l) => l.sugestoesNovas.length === 0 && l.produtosInteresse.length === 0 ? null : `sugeriu ${JSON.stringify(l.sugestoesNovas.map((s) => s.nome))}` }; },
  "nome genérico entre dois produtos parecidos não escolhe": (r, i) => { const c = catalogoDe(i); const palavras = new Map<string, number>(); for (const p of c.produtos) for (const w of sa(p.nome).toLowerCase().split(" ")) palavras.set(w, (palavras.get(w) || 0) + 1); const comum = [...palavras.entries()].find(([w, n]) => n >= 2 && w.length >= 4);
    if (!comum) return { tipo: "ambiguo", msgs: [{ autor: "cliente", texto: "Oi" }], confere: () => null };
    const t = subs(pick(["Quanto custa o {w}?", "Quero o {w}", "Me fala do {w}", "Tenho interesse no {w}"], r), { w: comum[0] });
    return { tipo: "ambiguo", msgs: [{ autor: "cliente", texto: ruido(t, r) }], confere: (l) => l.produtosInteresse.length === 0 ? null : `escolheu ${JSON.stringify(l.produtosInteresse.map((x) => x.id))} para "${comum[0]}"` }; },
  "gravação: nunca zera, nunca passa por cima": (r, i) => { const c = catalogoDe(i), p = pick(c.produtos, r), V = valorDe(r, p); const atual = r() < 0.4 ? 0 : valorDe(r); const ganho = r() < 0.2;
    const t = subs(pick(precoMsg, r), { p: mencao(p, r), v: jeitosDeDizer(V, r) });
    return { tipo: "gravacao", lead: { value: atual, status: ganho ? "Fechado" : "Aberto" }, msgs: [{ autor: "vendedor", texto: t }],
      confere: (_l, g) => { if (g.value === 0) return "gravou zero"; if (atual > 0 && g.value !== null) return `passou por cima de ${atual}`; if (ganho && g.value !== null) return "mexeu em lead ganho"; if (atual === 0 && !ganho && g.value !== V) return `devia gravar ${V}, gravou ${g.value}`; return null; } }; },
};

export function gerar(nome: string, quantidade: number, semente: number): Cenario[] {
  const g = GERADORES[nome]; const r = rng(semente + nome.length * 7919);
  const out: Cenario[] = [];
  for (let i = 0; i < quantidade; i++) { const c = g(r, i); (c as Cenario & { catalogo?: number }).catalogo = i % CATALOGOS.length; out.push(c); }
  return out;
}
export const catalogoDoCenario = (c: Cenario, i: number) => CATALOGOS[i % CATALOGOS.length].produtos;
export type { Autor };

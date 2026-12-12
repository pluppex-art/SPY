// Valores do contrato de licença do SPY: os campos da tela entram no texto do jurídico (total e extenso calculados).
// Usado pela tela e pelo servidor. Com os valores padrão o texto sai idêntico ao original.

export type ValoresContrato = { usuarios: number; meses: number; mensalidade: number; implementacao: number; vencimento: number };
export const VALORES_PADRAO: ValoresContrato = { usuarios: 10, meses: 12, mensalidade: 1997, implementacao: 3000, vencimento: 10 };

const UNIDADES = ["zero", "um", "dois", "três", "quatro", "cinco", "seis", "sete", "oito", "nove", "dez", "onze", "doze", "treze", "quatorze", "quinze", "dezesseis", "dezessete", "dezoito", "dezenove"];
const DEZENAS = ["", "", "vinte", "trinta", "quarenta", "cinquenta", "sessenta", "setenta", "oitenta", "noventa"];
const CENTENAS = ["", "cento", "duzentos", "trezentos", "quatrocentos", "quinhentos", "seiscentos", "setecentos", "oitocentos", "novecentos"];

const ateMil = (n: number): string => {
  if (n < 20) return UNIDADES[n];
  if (n === 100) return "cem";
  const [base, resto] = n < 100 ? [DEZENAS[Math.floor(n / 10)], n % 10] : [CENTENAS[Math.floor(n / 100)], n % 100];
  return resto ? `${base} e ${ateMil(resto)}` : base;
};

/** Inteiro por extenso, até 999.999.999. */
export function porExtenso(n: number): string {
  if (n < 1000) return ateMil(n);
  const [divisor, nome] = n < 1_000_000 ? [1000, "mil"] : [1_000_000, n < 2_000_000 ? "milhão" : "milhões"];
  const alto = Math.floor(n / divisor);
  const resto = n % divisor;
  const cabeca = divisor === 1000 && alto === 1 ? "mil" : `${porExtenso(alto)} ${nome}`;
  if (!resto) return cabeca;
  return `${cabeca}${resto < 100 || resto % 100 === 0 ? " e " : ", "}${porExtenso(resto)}`;
}

export function reais(valor: number): string {
  const centavosTotais = Math.round(valor * 100);
  const inteiro = Math.floor(centavosTotais / 100);
  const centavos = centavosTotais % 100;
  const de = inteiro >= 1_000_000 && inteiro % 1_000_000 === 0 ? " de" : "";
  const extenso = `${porExtenso(inteiro)}${de} ${inteiro === 1 ? "real" : "reais"}${centavos ? ` e ${porExtenso(centavos)} ${centavos === 1 ? "centavo" : "centavos"}` : ""}`;
  const numero = (centavosTotais / 100).toFixed(2).replace(".", ",").replace(/\B(?=(\d{3})+(?!\d))/g, ".");
  return `R$ ${numero} (${extenso})`;
}

/** Corrige o que vier vazio ou fora do limite para o padrão. */
export function lerValores(bruto: any): ValoresContrato {
  const n = (v: unknown, padrao: number, min: number, max: number) => {
    const x = Number(v);
    return v !== "" && v != null && Number.isFinite(x) && x >= min && x <= max ? x : padrao;
  };
  const p = VALORES_PADRAO;
  return {
    usuarios: Math.round(n(bruto?.usuarios, p.usuarios, 1, 10000)),
    meses: Math.round(n(bruto?.meses, p.meses, 1, 120)),
    mensalidade: n(bruto?.mensalidade, p.mensalidade, 0.01, 999999),
    implementacao: n(bruto?.implementacao, p.implementacao, 0, 999999),
    vencimento: Math.round(n(bruto?.vencimento, p.vencimento, 1, 31)),
  };
}

export function aplicarValores(clausula: string, texto: string, bruto: unknown): string {
  const v = lerValores(bruto);
  const um = v.usuarios === 1;
  if (clausula === "1") return texto.replace("até 10 (dez) usuários nomeados", `até ${v.usuarios} (${porExtenso(v.usuarios)}) ${um ? "usuário nomeado" : "usuários nomeados"}`);
  if (clausula === "2") return texto.replace("cadastro de até 10 usuários", `cadastro de até ${v.usuarios} ${um ? "usuário" : "usuários"}`);
  if (clausula === "3")
    return texto
      .replace("R$ 23.964,00 (vinte e três mil, novecentos e sessenta e quatro reais)", reais(Math.round(v.mensalidade * 100) * v.meses / 100))
      .replace("12 (doze) parcelas mensais", `${v.meses} (${porExtenso(v.meses)}) parcelas mensais`)
      .replace("R$ 1.997,00 (mil, novecentos e noventa e sete reais)", reais(v.mensalidade))
      .replace("R$ 3.000,00 (três mil reais)", reais(v.implementacao))
      .replace("no dia 10 de cada mês", `no dia ${v.vencimento} de cada mês`);
  if (clausula === "9") return texto.replace("por 12 meses a contar", `por ${v.meses} meses a contar`);
  return texto;
}

// Frases de produto e valor escritas "do zero", do jeito que gente de verdade escreve, SEM sair dos geradores.
// Servem para medir o que os geradores não preveem. Duas empresas de mentira: clínica de estética e loja de móveis.
import type { ProdutoCatalogo } from "../../server/leitorProdutoValor.js";
import type { Mensagem } from "../../server/classificadorEtapa.js";

export const CLINICA: ProdutoCatalogo[] = [
  { id: "k1", nome: "Botox", preco: 1200 }, { id: "k2", nome: "Preenchimento Labial", preco: 1500, apelidos: ["preenchimento", "labios"] }, { id: "k3", nome: "Limpeza de Pele", preco: 180 },
  { id: "k4", nome: "Peeling Químico", preco: 350 }, { id: "k5", nome: "Depilação a Laser", preco: 90, apelidos: ["laser"] }, { id: "k6", nome: "Harmonização Facial", preco: 3500 }, { id: "k7", nome: "Drenagem Linfática", preco: 120 },
];
export const MOVEIS: ProdutoCatalogo[] = [
  { id: "v1", nome: "Sofá Retrátil", preco: 2890 }, { id: "v2", nome: "Mesa de Jantar 6 Lugares", preco: 1750, apelidos: ["mesa de jantar"] }, { id: "v3", nome: "Guarda-Roupa Casal", preco: 2100 },
  { id: "v4", nome: "Colchão Queen", preco: 1490 }, { id: "v5", nome: "Rack para TV", preco: 690 },
];
export type Livre = { catalogo: "clinica" | "moveis"; msgs: Mensagem[]; interesse?: string[]; valor?: number | null; orcamento?: number | null; novos?: boolean; nada?: boolean };
const c = (texto: string): Mensagem => ({ autor: "cliente", texto });
const v = (texto: string): Mensagem => ({ autor: "vendedor", texto });

export const LIVRES_PV: Livre[] = [
  { catalogo: "clinica", msgs: [c("Oi, quanto ta o botox?")], interesse: ["k1"], valor: null },
  { catalogo: "clinica", msgs: [c("queria saber do preenchimento labial"), v("O preenchimento fica R$ 1.500 a sessão")], interesse: ["k2"], valor: 1500 },
  { catalogo: "clinica", msgs: [c("tem limpeza de pele?"), v("temos sim! sai por 180 reais")], interesse: ["k3"], valor: 180 },
  { catalogo: "clinica", msgs: [v("A harmonização facial é 3.500, posso parcelar em 10x de 350")], valor: 3500 },
  { catalogo: "clinica", msgs: [c("Vcs fazem laser? Quero depilar a perna toda"), v("fazemos! a sessão de perna inteira é 90 reais")], interesse: ["k5"], valor: 90 },
  { catalogo: "clinica", msgs: [c("meu orçamento é até 500 reais"), v("Para esse valor consigo a limpeza de pele e o peeling")], orcamento: 500 },
  { catalogo: "clinica", msgs: [c("vi um anuncio de botox por 400 reais, é isso mesmo?")], interesse: ["k1"], valor: null, orcamento: null },
  { catalogo: "clinica", msgs: [c("Quero marcar drenagem"), v("Claro! A drenagem linfática custa R$ 120 por sessão")], interesse: ["k7"], valor: 120 },
  { catalogo: "clinica", msgs: [c("não quero o botox, só o peeling"), v("Perfeito, o peeling químico sai 350")], interesse: ["k4"], valor: 350 },
  { catalogo: "clinica", msgs: [c("Já fiz botox mês passado, agora quero ver o preenchimento")], interesse: ["k2"] },
  { catalogo: "clinica", msgs: [v("Combo botox + preenchimento: de 2.700 por 2.400 se fechar hoje")], valor: 2400 },
  { catalogo: "clinica", msgs: [c("tenho uns 2 mil pra gastar"), v("Dá pra fazer o botox e uma limpeza de pele")], orcamento: 2000 },
  { catalogo: "clinica", msgs: [c("Quanto é o peeling?"), v("350 reais"), c("pode ser, quero agendar")], interesse: ["k4"], valor: 350 },
  { catalogo: "clinica", msgs: [c("Oi, queria um orçamento de lipo lad")], novos: true, interesse: [] },
  { catalogo: "clinica", msgs: [c("Meu cel é 62 98877-6655, pode me ligar?")], nada: true },
  { catalogo: "clinica", msgs: [c("Posso ir dia 15 às 14h30?")], nada: true },
  { catalogo: "clinica", msgs: [v("O pagamento pode ser em até 12x sem juros no cartão")], nada: true },
  { catalogo: "clinica", msgs: [v("Hoje temos 20% off na limpeza de pele")], valor: null },
  { catalogo: "clinica", msgs: [c("Fiz o pix de 200 reais pra reservar"), v("Recebido! Obrigada")], valor: null },
  { catalogo: "clinica", msgs: [c("preenchimento de labios quanto custa"), v("1500"), c("hmm vou pensar")], interesse: ["k2"], valor: 1500 },
  { catalogo: "clinica", msgs: [v("Botox: R$1.200 | Preenchimento: R$1.500 | Limpeza: R$180")], valor: null },
  { catalogo: "clinica", msgs: [c("Oi gente, boa tarde! Gostaria de informações sobre harmonização facial")], interesse: ["k6"] },
  { catalogo: "clinica", msgs: [c("e a drenagem, quanto?"), v("R$ 120,00")], interesse: ["k7"], valor: 120 },
  { catalogo: "clinica", msgs: [v("O botox sai por mil e duzentos reais")], valor: 1200 },
  { catalogo: "clinica", msgs: [v("fica 2 mil e 500 o pacote completo")], valor: 2500 },
  { catalogo: "moveis", msgs: [c("Quanto custa o sofa retratil?")], interesse: ["k_nao"].slice(1).concat(["v1"]), valor: null },
  { catalogo: "moveis", msgs: [c("Vi a mesa de jantar no instagram, qual o valor?"), v("A mesa de jantar de 6 lugares sai por R$ 1.750 à vista")], interesse: ["v2"], valor: 1750 },
  { catalogo: "moveis", msgs: [c("tem guarda roupa casal?"), v("tem sim, 2100 no pix ou 10x de 230 no cartão")], interesse: ["v3"], valor: 2100 },
  { catalogo: "moveis", msgs: [c("Preciso de um colchao queen e um rack"), v("O colchão queen é 1.490 e o rack 690. Os dois por 2.000 fechado")], interesse: ["v4", "v5"], valor: 2000 },
  { catalogo: "moveis", msgs: [c("Posso pagar até 3 mil no sofá"), v("Consigo fazer o sofá retrátil por 2.890")], interesse: ["v1"], valor: 2890, orcamento: 3000 },
  { catalogo: "moveis", msgs: [c("Quero um sofa de 3 lugares azul"), v("Qual seu orçamento?")], novos: false, nada: false },
  { catalogo: "moveis", msgs: [c("Gostaria de um orçamento de cadeira gamer")], novos: true, interesse: [] },
  { catalogo: "moveis", msgs: [c("Meu apartamento tem 3 quartos e 2 banheiros")], nada: true },
  { catalogo: "moveis", msgs: [c("O frete pra Goiânia sai quanto?"), v("O frete fica R$ 150")], valor: null },
  { catalogo: "moveis", msgs: [c("Fechado! Pode mandar o rack para TV"), v("Show! O rack para TV é R$ 690, manda o endereço")], interesse: ["v5"], valor: 690 },
  { catalogo: "moveis", msgs: [v("Desconto de 100 reais no colchão queen se pagar no pix")], valor: null },
  { catalogo: "moveis", msgs: [c("Sofá retrátil por 2890 é o menor preço que vcs fazem?"), v("Posso chegar em 2.690")], interesse: ["v1"], valor: 2690 },
];

// Segundo lote, escrito depois do primeiro ter sido ajustado: mediu 22 de 25 antes dos ajustes seguintes.
export const LIVRES_PV2: Livre[] = [
  { catalogo: "clinica", msgs: [c("boa noite, qual o valor da harmonizacao?"), v("Boa noite! A harmonização facial está R$ 3.500,00")], interesse: ["k6"], valor: 3500 },
  { catalogo: "clinica", msgs: [c("faz peeling quimico? quanto?"), v("faço sim, 350")], interesse: ["k4"], valor: 350 },
  { catalogo: "clinica", msgs: [c("quero depilacao a laser nas axilas"), v("Cada sessão de axila é 60 reais")], interesse: ["k5"], valor: 60 },
  { catalogo: "clinica", msgs: [c("tenho 800 reais, o que consigo fazer?")], orcamento: 800, valor: null },
  { catalogo: "clinica", msgs: [v("Pacote de 5 sessões de drenagem por 500 reais (sai 100 cada)")], valor: 500 },
  { catalogo: "clinica", msgs: [c("Minha amiga pagou 1000 no botox, vcs cobram quanto?")], interesse: ["k1"], valor: null, orcamento: null },
  { catalogo: "clinica", msgs: [c("limpeza de pele e peeling, quanto fica os dois?"), v("Os dois juntos ficam 450 reais")], interesse: ["k3", "k4"], valor: 450 },
  { catalogo: "clinica", msgs: [c("pode parcelar o preenchimento?"), v("Pode sim, em 3x de 500 sem juros")], interesse: ["k2"], valor: 1500 },
  { catalogo: "clinica", msgs: [c("preciso de uma massagem relaxante")], novos: true, interesse: [] },
  { catalogo: "clinica", msgs: [c("Vou na quinta às 16h, pode ser?")], nada: true },
  { catalogo: "clinica", msgs: [v("Seu protocolo é 458921, guarde esse número")], nada: true },
  { catalogo: "clinica", msgs: [c("olha, achei caro. na outra clinica o botox é 900"), v("Entendo! Consigo fazer por 1.000 pra você")], interesse: ["k1"], valor: 1000 },
  { catalogo: "moveis", msgs: [c("vcs tem colchão queen? preciso de um pra semana que vem"), v("Temos! Colchão Queen por R$ 1.490")], interesse: ["v4"], valor: 1490 },
  { catalogo: "moveis", msgs: [c("o guarda-roupa casal tem desconto à vista?"), v("Tem sim, 5% de desconto à vista")], interesse: ["v3"], valor: null },
  { catalogo: "moveis", msgs: [c("rack pra tv de 50 polegadas tem?"), v("Temos o rack por 690 reais")], interesse: ["v5"], valor: 690 },
  { catalogo: "moveis", msgs: [c("quero a mesa de jantar"), v("Perfeito! São R$ 1.750 em até 6x"), c("fechado")], interesse: ["v2"], valor: 1750 },
  { catalogo: "moveis", msgs: [c("meu limite é 2 mil")], orcamento: 2000, valor: null },
  { catalogo: "moveis", msgs: [c("estou de mudanca, preciso de mesa, sofa e cama"), v("Qual seu orçamento?")], novos: false },
  { catalogo: "moveis", msgs: [v("O sofá retrátil de 3 lugares sai por 2.890, entrega grátis")], valor: 2890 },
  { catalogo: "moveis", msgs: [c("pago 2 mil no sofa retratil, fecha?"), v("Fechamos em 2.500, topa?")], interesse: ["v1"], valor: 2500, orcamento: 2000 },
  { catalogo: "moveis", msgs: [c("Sou o João, moro na Rua 10, número 250")], nada: true },
  { catalogo: "moveis", msgs: [c("preciso de uma estante de livros")], novos: true, interesse: [] },
  { catalogo: "moveis", msgs: [v("A entrega leva 15 dias úteis")], nada: true },
  { catalogo: "moveis", msgs: [c("sem o rack, só o sofá retrátil"), v("Ok! O sofá retrátil sai 2890")], interesse: ["v1"], valor: 2890 },
  { catalogo: "moveis", msgs: [v("Hoje o colchão queen está em promoção: de 1.490 por 1.290")], valor: 1290 },
];

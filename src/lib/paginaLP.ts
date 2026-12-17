/** Conteúdo de uma landing page criada dentro do sistema (guardado em marketing_landing_pages.conteudo). */
import { CAMPOS_PADRAO, normalizarCampos, type CampoForm } from "./formularioCampos.js";

export interface ConteudoLP {
  titulo: string;
  subtitulo: string;
  bullets: string[];
  imagem: string;
  cta: string;
  cor: string;
  campos: CampoForm[];
  mensagemSucesso: string;
  rodape: string;
  /** Página feita em HTML próprio (gerada pela IA ou importada). Quando preenchido, substitui o modelo padrão. */
  html: string;
  /** Página mostrada depois do envio do formulário (opcional). */
  htmlObrigado: string;
  /** Endereço próprio: <slug>.lp.spycrm.com.br (vazio = só o link /p/<id>). */
  slug: string;
  /** Nome da empresa no endereço (o mesmo em todas as páginas dela). */
  empresaSlug: string;
  /** O formulário da página é controlado pelo sistema (campos e formato editados em Marketing › Formulários), no lugar do que veio no HTML. */
  formSistema: boolean;
  /** Botão do formulário controlado pelo sistema. Vazio = o mesmo texto e a mesma cor do botão que veio na página. */
  botaoTexto: string;
  botaoCor: string;
  /** Texto abaixo do botão. Vazio = o que a página já tinha. */
  botaoNota: string;
  /** Ícone da aba do navegador (a logo do cliente). Vazio = o ícone declarado no próprio HTML da página. */
  favicon: string;
  /** Link do vídeo (YouTube, Vimeo ou .mp4) que entra no espaço de vídeo da página. */
  videoUrl: string;
  /** Link do PDF/arquivo que o botão de download da página de obrigado entrega. */
  pdfUrl: string;
  /** WhatsApp de contato da empresa (só dígitos, com DDD): entra em todos os botões "Falar no WhatsApp" da página. */
  whatsapp: string;
  /** Página de apoio (obrigado, garantia, inscrição…): funciona no endereço dela, mas não aparece na lista de páginas. */
  oculta: boolean;
  /** Endereço (slug) de outra página da empresa de onde vem o WhatsApp quando esta não tem o dela. */
  whatsappDe: string;
  /** Endereço (https) para onde a pessoa vai depois do envio, como o checkout: leva nome, e-mail, telefone e a campanha. */
  irAposEnvio: string;
  /** Funil do CRM em que os leads desta página entram (vazio = o funil comercial padrão da empresa). */
  funilId: string;
  /** Posição (0 = primeira) da etapa do funil em que o lead entra. */
  funilEtapa: number;
  /** Chave secreta do endereço de webhook da página (plataforma de pagamento → SPY). */
  webhookToken: string;
  /** O que fazer com o lead a cada aviso da plataforma de pagamento: funil e etapa para onde ele vai. */
  eventos: Partial<Record<EventoPagamento, { funilId: string; etapa: number; /** Só em "semPagar": depois de quantas horas sem pagar o lead muda de etapa. */ horas?: number }>>;
}

export const EVENTOS_PAGAMENTO = [
  { id: "abandonou", nome: "Entrou no checkout e não pagou (carrinho abandonado)" },
  { id: "aguardando", nome: "Gerou Pix ou boleto e ainda não pagou" },
  { id: "pagou", nome: "Pagou (compra aprovada)" },
  { id: "reembolsou", nome: "Pediu reembolso ou cancelou" },
  { id: "semPagar", nome: "Passou o prazo e não pagou (ex.: Repescagem)" },
] as const;
export type EventoPagamento = (typeof EVENTOS_PAGAMENTO)[number]["id"];

/** Tamanho máximo de uma página em HTML guardada no banco. */
export const HTML_LP_MAX = 300_000;

export const CONTEUDO_LP_PADRAO: ConteudoLP = {
  titulo: "Receba uma proposta sem compromisso",
  subtitulo: "Deixe seus dados e retornamos o mais rápido possível.",
  bullets: ["Atendimento rápido e personalizado", "Sem compromisso", "Resposta em até 1 dia útil"],
  imagem: "",
  cta: "Quero receber contato",
  cor: "#2563EB",
  campos: CAMPOS_PADRAO,
  mensagemSucesso: "Recebemos suas informações! Em breve entraremos em contato.",
  rodape: "",
  html: "",
  htmlObrigado: "",
  slug: "",
  empresaSlug: "",
  favicon: "",
  formSistema: false,
  botaoTexto: "",
  botaoCor: "",
  botaoNota: "",
  videoUrl: "",
  pdfUrl: "",
  whatsapp: "",
  oculta: false,
  whatsappDe: "",
  irAposEnvio: "",
  funilId: "",
  funilEtapa: 0,
  webhookToken: "",
  eventos: {},
};

/** Endereço de destino depois do envio, já com os dados de quem preencheu (o checkout não pergunta de novo). */
export function urlDepoisDoEnvio(destino: string, dados: Record<string, unknown>, busca: string): string {
  const u = new URL(destino);
  const por = (chave: string, ...nomes: string[]) => { const v = nomes.map((n) => String(dados?.[n] ?? "").trim()).find(Boolean); if (v) u.searchParams.set(chave, v.slice(0, 200)); };
  por("name", "nome", "name");
  por("email", "email");
  por("phone", "whatsapp", "telefone", "phone");
  new URLSearchParams(busca).forEach((v, k) => { if (k !== "previa" && !u.searchParams.has(k)) u.searchParams.set(k, v); });
  return u.toString();
}

/** Só dígitos, com DDD (e DDI 55 se faltar); vazio quando não parece um telefone brasileiro. */
export function whatsappValido(v: unknown): string {
  let d = String(v ?? "").replace(/\D/g, "");
  if (d.length === 10 || d.length === 11) d = "55" + d;
  return /^55\d{10,11}$/.test(d) ? d : "";
}

const texto = (v: unknown, max: number) => String(v ?? "").replace(/[\u0000-\u001f\u007f]/g, " ").trim().slice(0, max);

/** Lê o conteúdo vindo do banco/editor com limites e valores seguros (cor só em #RRGGBB, imagem só https). */
export function normalizarConteudoLP(raw: any): ConteudoLP {
  const base = CONTEUDO_LP_PADRAO;
  const campos = normalizarCampos(raw?.campos);
  const imagem = texto(raw?.imagem, 600);
  const cor = texto(raw?.cor, 7);
  return {
    titulo: texto(raw?.titulo, 140) || base.titulo,
    subtitulo: texto(raw?.subtitulo, 300),
    bullets: Array.isArray(raw?.bullets) ? raw.bullets.map((b: unknown) => texto(b, 120)).filter(Boolean).slice(0, 8) : base.bullets,
    imagem: /^https:\/\//i.test(imagem) ? imagem : "",
    cta: texto(raw?.cta, 40) || base.cta,
    cor: /^#[0-9a-fA-F]{6}$/.test(cor) ? cor : base.cor,
    campos: campos.length ? campos : base.campos,
    mensagemSucesso: texto(raw?.mensagemSucesso, 300) || base.mensagemSucesso,
    rodape: texto(raw?.rodape, 300),
    html: typeof raw?.html === "string" ? raw.html.slice(0, HTML_LP_MAX) : "",
    htmlObrigado: typeof raw?.htmlObrigado === "string" ? raw.htmlObrigado.slice(0, HTML_LP_MAX) : "",
    slug: /^[a-z0-9][a-z0-9-]{1,38}[a-z0-9]$/.test(String(raw?.slug ?? "")) ? String(raw.slug) : "",
    empresaSlug: /^[a-z0-9][a-z0-9-]{1,38}[a-z0-9]$/.test(String(raw?.empresaSlug ?? "")) ? String(raw.empresaSlug) : "",
    formSistema: raw?.formSistema === true,
    botaoTexto: texto(raw?.botaoTexto, 60),
    botaoCor: /^#[0-9a-fA-F]{6}$/.test(String(raw?.botaoCor ?? "")) ? String(raw.botaoCor) : "",
    botaoNota: texto(raw?.botaoNota, 200),
    favicon: /^https:\/\//i.test(texto(raw?.favicon, 600)) ? texto(raw.favicon, 600) : "",
    videoUrl: /^https:\/\//i.test(texto(raw?.videoUrl, 600)) ? texto(raw.videoUrl, 600) : "",
    pdfUrl: /^https:\/\//i.test(texto(raw?.pdfUrl, 600)) ? texto(raw.pdfUrl, 600) : "",
    whatsapp: whatsappValido(raw?.whatsapp),
    oculta: raw?.oculta === true,
    whatsappDe: /^[a-z0-9][a-z0-9-]{1,38}[a-z0-9]$/.test(String(raw?.whatsappDe ?? "")) ? String(raw.whatsappDe) : "",
    irAposEnvio: /^https:\/\/[^\s"'<>]+$/i.test(texto(raw?.irAposEnvio, 600)) ? texto(raw.irAposEnvio, 600) : "",
    funilId: /^[A-Za-z0-9_-]{1,80}$/.test(String(raw?.funilId ?? "")) ? String(raw.funilId) : "",
    webhookToken: /^[A-Za-z0-9]{16,64}$/.test(String(raw?.webhookToken ?? "")) ? String(raw.webhookToken) : "",
    eventos: Object.fromEntries(EVENTOS_PAGAMENTO.flatMap(({ id }) => {
      const r = raw?.eventos?.[id];
      const f = String(r?.funilId ?? "");
      if (!/^[A-Za-z0-9_-]{1,80}$/.test(f)) return [];
      const n = Number(r?.etapa);
      const h = Number(r?.horas);
      return [[id, { funilId: f, etapa: Number.isInteger(n) && n >= 0 && n <= 60 ? n : 0, ...(id === "semPagar" ? { horas: Number.isInteger(h) && h >= 1 && h <= 720 ? h : 24 } : {}) }]];
    })),
    funilEtapa: Number.isInteger(Number(raw?.funilEtapa)) && Number(raw?.funilEtapa) >= 0 && Number(raw?.funilEtapa) <= 60 ? Number(raw.funilEtapa) : 0,
  };
}

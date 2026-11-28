// Cronograma da implantação: o que instalar em cada dia, de qual área, quem cuida e o que já está pronto.
// As datas saem do dia de início em DIAS ÚTEIS (sábado e domingo não contam; feriados não são considerados).
// O que a equipe ajusta (datas, responsáveis, conclusões, tarefas criadas) fica em `implementations.data._cronograma`,
// chave que não é campo do formulário: o link público, o chatbot e a Aurora não leem nem sobrescrevem.
// Sem dependências do navegador: o servidor também usa (ESM no Node).

export const CRONOGRAMA_KEY = "_cronograma";
/** app_settings da empresa que implanta: { [área]: users.id } — quem recebe as tarefas de cada área. */
export const RESPONSAVEIS_KEY = "implantacao_responsaveis";

export const AREAS = ["Implantação", "Comercial", "Marketing", "Financeiro", "Integrações", "Pós-venda"] as const;
export type Area = (typeof AREAS)[number];

type Dados = Record<string, any>;
interface Contexto { ambienteCriado?: boolean }

export interface PassoDef {
  id: string; titulo: string; area: Area;
  /** Dias úteis depois do início (0 = o próprio dia). */
  dia: number;
  descricao: string;
  /** Sem esta regra o passo vale sempre. Resposta ainda em branco mantém o passo, salvo quando diz o contrário. */
  aplica?: (d: Dados) => boolean;
  /** Pronto pelo que o formulário já mostra. A equipe também pode marcar à mão. */
  pronto?: (d: Dados, c: Contexto) => boolean;
}

const feito = (v: unknown) => v === "Concluída" || v === "Não se aplica";
const naoRecusou = (v: unknown) => v !== false;
const temTexto = (v: unknown) => typeof v === "string" && v.trim() !== "";

export const PASSOS: PassoDef[] = [
  { id: "diagnostico", dia: 0, area: "Implantação", titulo: "Diagnóstico: dados do cliente", descricao: "Conferir as respostas do chatbot ou do link do cliente e completar o que faltar.",
    pronto: (d) => ["razao_social", "cnpj", "resp_nome", "resp_email", "resp_whatsapp", "etapas_funil"].every((c) => temTexto(d[c])) },
  { id: "ambiente", dia: 1, area: "Implantação", titulo: "Ambiente e usuários", descricao: "Criar o ambiente, enviar o acesso ao responsável e cadastrar os usuários com o perfil de cada um.",
    pronto: (d, c) => !!c.ambienteCriado && d.chk_usuarios === true },
  { id: "funil", dia: 2, area: "Comercial", titulo: "Funil, permissões e produtos", descricao: "Ajustar as etapas do funil, permissões de cada perfil, produtos e meta mensal.",
    pronto: (d) => d.chk_funil === true },
  { id: "base", dia: 3, area: "Implantação", titulo: "Importar a base de clientes", descricao: "Importar clientes e leads da origem informada e conferir duplicados.",
    aplica: (d) => d.importar_base === true, pronto: (d) => d.chk_base === true },
  { id: "whatsapp", dia: 4, area: "Implantação", titulo: "WhatsApp e agentes", descricao: "Conectar o WhatsApp de cada pessoa (QR code) e conferir se o Agente Secreto está registrando as conversas.",
    aplica: (d) => naoRecusou(d.whats_usa), pronto: (d) => feito(d.whats_status) },
  { id: "marketing_marca", dia: 5, area: "Marketing", titulo: "Marketing: marca, público e ofertas", descricao: "Preencher a seção Marketing: perfis, público, região, identidade visual, ofertas, objetivo e quem aprova.",
    aplica: (d) => d.mkt_usa === true, pronto: (d) => ["mkt_redes", "mkt_publico", "mkt_objetivo", "mkt_ofertas", "mkt_aprovador"].every((c) => temTexto(d[c])) },
  { id: "marketing_anuncios", dia: 6, area: "Marketing", titulo: "Marketing: contas de anúncio e pixel", descricao: "Pedir acesso no Business Manager e no Google Ads, instalar pixel e GA4 e testar a chegada dos leads.",
    aplica: (d) => d.meta_usa === true || d.google_usa === true,
    pronto: (d) => (d.meta_usa !== true || feito(d.meta_status)) && (d.google_usa !== true || feito(d.google_status)) },
  { id: "marketing_calendario", dia: 7, area: "Marketing", titulo: "Marketing: calendário e primeira campanha", descricao: "Montar o calendário de conteúdo, aprovar com o cliente e publicar a primeira campanha.",
    aplica: (d) => d.mkt_usa === true, pronto: (d) => d.mkt_status === "Concluída" },
  { id: "financeiro", dia: 8, area: "Financeiro", titulo: "Financeiro", descricao: "Configurar formas de recebimento, cobrança automática e importar lançamentos.",
    pronto: (d) => feito(d.fin_status) },
  { id: "aurora", dia: 9, area: "Implantação", titulo: "Aurora (IA)", descricao: "Configurar tom de voz, horário, perguntas frequentes, produtos e quando passar para uma pessoa.",
    aplica: (d) => naoRecusou(d.ia_usar), pronto: (d) => feito(d.ia_status) },
  { id: "integracoes", dia: 10, area: "Integrações", titulo: "Integrações e testes", descricao: "Pagamentos, e-mail, domínio, agenda e Max Data. Testar tudo de ponta a ponta.",
    pronto: (d) => d.chk_integracoes === true },
  { id: "treinamento", dia: 11, area: "Implantação", titulo: "Treinamento da equipe do cliente", descricao: "Treinar cada perfil no que vai usar no dia a dia.",
    pronto: (d) => d.chk_treinamento === true },
  { id: "golive", dia: 13, area: "Implantação", titulo: "Entrega (go-live)", descricao: "Validar a entrega com o cliente e começar o acompanhamento.",
    pronto: (d) => d.chk_validacao === true },
  { id: "acompanhamento", dia: 35, area: "Pós-venda", titulo: "Fim do acompanhamento de 30 dias", descricao: "Revisar uso, dúvidas e resultados dos primeiros 30 dias com o cliente." },
];

export interface AjusteDoPasso { data?: string; responsavel?: string; concluido?: boolean; tarefaId?: string }
export interface CronogramaSalvo { inicio?: string; passos?: Record<string, AjusteDoPasso> }

export interface Passo extends Omit<PassoDef, "aplica" | "pronto" | "dia"> {
  /** Número do dia no plano: "Dia 1" é o início. */
  diaDoPlano: number;
  data: string;
  responsavel: string;
  concluido: boolean;
  /** Concluído pelo que o formulário mostra (não dá para desmarcar na mão). */
  automatico: boolean;
  atrasado: boolean;
  tarefaId?: string;
}

const ISO = /^\d{4}-\d{2}-\d{2}$/;

/** Hoje no horário de Brasília (AAAA-MM-DD). */
export const hojeEmBrasilia = (agora = new Date()) => agora.toLocaleDateString("en-CA", { timeZone: "America/Sao_Paulo" });

export function somarDiasUteis(inicio: string, dias: number): string {
  const d = new Date(`${inicio}T12:00:00Z`);
  const fimDeSemana = () => d.getUTCDay() === 0 || d.getUTCDay() === 6;
  while (fimDeSemana()) d.setUTCDate(d.getUTCDate() + 1);
  for (let falta = Math.max(0, dias); falta > 0;) {
    d.setUTCDate(d.getUTCDate() + 1);
    if (!fimDeSemana()) falta--;
  }
  return d.toISOString().slice(0, 10);
}

export const cronogramaSalvo = (dados: Dados | null | undefined): CronogramaSalvo => {
  const c = dados?.[CRONOGRAMA_KEY];
  return c && typeof c === "object" && !Array.isArray(c) ? c : {};
};

export interface MontarOpcoes {
  /** Dia de início quando a equipe ainda não escolheu (normalmente `started_at`). */
  iniciadaEm?: string | null;
  ambienteCriado?: boolean;
  responsaveis?: Partial<Record<Area, string>> | null;
  hoje?: string;
}

export function montarCronograma(dados: Dados | null | undefined, o: MontarOpcoes = {}): { inicio: string; passos: Passo[] } {
  const d = dados || {};
  const salvo = cronogramaSalvo(d);
  const hoje = o.hoje ?? hojeEmBrasilia();
  const doCadastro = o.iniciadaEm ? hojeEmBrasilia(new Date(o.iniciadaEm)) : hoje;
  const inicio = salvo.inicio && ISO.test(salvo.inicio) ? salvo.inicio : doCadastro;

  const passos = PASSOS.filter((p) => !p.aplica || p.aplica(d)).map((p, i): Passo => {
    const ajuste = salvo.passos?.[p.id] ?? {};
    const data = ajuste.data && ISO.test(ajuste.data) ? ajuste.data : somarDiasUteis(inicio, p.dia);
    const automatico = !!p.pronto?.(d, { ambienteCriado: o.ambienteCriado });
    const concluido = automatico || ajuste.concluido === true;
    return {
      id: p.id, titulo: p.titulo, area: p.area, descricao: p.descricao, diaDoPlano: p.dia + 1, data,
      responsavel: ajuste.responsavel ?? o.responsaveis?.[p.area] ?? "",
      concluido, automatico, atrasado: !concluido && data < hoje, tarefaId: ajuste.tarefaId,
    };
  });
  // Ordem de execução: pela data; no mesmo dia, a ordem do plano.
  return { inicio, passos: passos.sort((a, b) => a.data.localeCompare(b.data)) };
}

export function ajustarPasso(dados: Dados | null | undefined, id: string, ajuste: AjusteDoPasso): CronogramaSalvo {
  const salvo = cronogramaSalvo(dados);
  return { ...salvo, passos: { ...salvo.passos, [id]: { ...salvo.passos?.[id], ...ajuste } } };
}

export interface TarefaDoPasso {
  passoId: string; title: string; description: string; departamento: Area; due_date: string; assigned_to: string | null; status: "A Fazer"; priority: "Média";
}

/** Tarefas que faltam criar: passos em aberto que ainda não viraram tarefa. */
export function tarefasPendentes(passos: readonly Passo[], cliente: string, implementacaoId: string): TarefaDoPasso[] {
  return passos.filter((p) => !p.concluido && !p.tarefaId).map((p) => ({
    passoId: p.id,
    title: `Implantação ${cliente}: ${p.titulo}`,
    description: `Dia ${p.diaDoPlano} do plano.\n${p.descricao}\nFicha: /app/crm/implementacoes/${implementacaoId}`,
    departamento: p.area,
    due_date: `${p.data}T18:00:00-03:00`,
    assigned_to: p.responsavel || null,
    status: "A Fazer", priority: "Média",
  }));
}

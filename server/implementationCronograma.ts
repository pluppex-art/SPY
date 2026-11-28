/**
 * O que acontece logo depois que o ambiente do cliente é criado pelo chatbot:
 *  1) o funil do ambiente novo nasce com as etapas que o cliente informou;
 *  2) a equipe que implanta recebe uma tarefa por passo do cronograma, com data e responsável da área.
 * Os dois são "se ainda não existe": rodar de novo não duplica funil nem tarefa.
 */
import { randomUUID } from "node:crypto";
import {
  CRONOGRAMA_KEY, RESPONSAVEIS_KEY, ajustarPasso, cronogramaSalvo, montarCronograma, tarefasPendentes,
} from "../src/lib/implementationSchedule.js";

type Db = any;

const MAX_ETAPAS = 15;
const SISTEMA = [{ nome: "Ganho", re: /ganh[oa]/i }, { nome: "Perdido", re: /perdid[oa]/i }, { nome: "Desqualificado", re: /desqualific/i }];

/** "Novo lead → Proposta → Fechado" vira a lista de etapas, com Ganho, Perdido e Desqualificado no fim. Vazio se não der para entender. */
export function etapasDoTexto(texto: unknown): string[] {
  if (typeof texto !== "string") return [];
  const bruto = texto.trim().replace(/^ex\.?:\s*/i, "");
  // Setas, ponto e vírgula e linhas separam sempre; vírgula e " - " só quando não há outro separador.
  const forte = /\s*(?:→|➡️?|=>|->|>|;|\n|\|)\s*/;
  const partes = bruto.split(forte.test(bruto) ? forte : /\s*,\s*|\s+[-–—]\s+/);
  const etapas: string[] = [];
  for (const p of partes) {
    let nome = p.replace(/^\s*(?:\d{1,2}\s*[.)º°-]|[-•*])\s*/, "").replace(/[.\s]+$/, "").trim();
    if (!nome) continue;
    if (nome.length > 40) return []; // virou uma frase: não é uma lista de etapas
    if (/^(venda )?fechad[oa]$|^venda realizada$/i.test(nome)) nome = "Ganho";
    nome = nome[0].toUpperCase() + nome.slice(1);
    if (!etapas.some((e) => e.toLowerCase() === nome.toLowerCase())) etapas.push(nome);
  }
  if (etapas.filter((e) => !SISTEMA.some((s) => s.re.test(e))).length < 2 || etapas.length > MAX_ETAPAS) return [];
  // As etapas de encerramento vão sempre para o fim, na ordem do sistema.
  const comuns = etapas.filter((e) => !SISTEMA.some((s) => s.re.test(e)));
  return [...comuns, ...SISTEMA.map((s) => etapas.find((e) => s.re.test(e)) ?? s.nome)];
}

export async function criarFunilDoCliente(db: Db, tenantId: string, textoEtapas: unknown): Promise<"criado" | "ja_existe" | "sem_etapas" | "falhou"> {
  const etapas = etapasDoTexto(textoEtapas);
  if (!etapas.length) return "sem_etapas";
  const { data: atual, error: lErr } = await db.from("crm_funis").select("id").eq("tenant_id", tenantId).limit(1);
  if (lErr) return "falhou";
  if (atual?.length) return "ja_existe";
  const { error } = await db.from("crm_funis").insert({ id: `funil-${randomUUID().slice(0, 12)}`, tenant_id: tenantId, nome: "Comercial", tipo: "comercial", etapas, ativo: true });
  return error ? "falhou" : "criado";
}

/** Cria as tarefas que faltam na empresa que implanta. Devolve quantas criou. */
export async function criarTarefasDaImplementacao(db: Db, implementationId: string, ownerTenantId: string): Promise<{ criadas: number; falhas: number }> {
  const ler = async () => (await db.from("implementations").select("id, data, started_at, linked_tenant_id, cliente_id, go_live_date").eq("id", implementationId).eq("tenant_id", ownerTenantId).maybeSingle()).data;
  const impl = await ler();
  if (!impl) return { criadas: 0, falhas: 0 };
  const [{ data: cliente }, { data: config }] = await Promise.all([
    db.from("clientes").select("name").eq("id", impl.cliente_id).maybeSingle(),
    db.from("app_settings").select("value").eq("tenant_id", ownerTenantId).eq("key", RESPONSAVEIS_KEY).maybeSingle(),
  ]);
  const plano = montarCronograma(impl.data, { iniciadaEm: impl.started_at, ambienteCriado: !!impl.linked_tenant_id, responsaveis: config?.value });
  const nome = String(cliente?.name || impl.data?.nome_fantasia || "cliente").trim();

  const novas: Record<string, string> = {};
  let falhas = 0;
  for (const { passoId, ...tarefa } of tarefasPendentes(plano.passos, nome, impl.id)) {
    const id = randomUUID();
    const { error } = await db.from("tasks").insert({ id, tenant_id: ownerTenantId, ...tarefa });
    if (error) falhas++; else novas[passoId] = id;
  }
  const criadas = Object.keys(novas).length;
  if (criadas === 0) return { criadas, falhas };

  // Relê antes de gravar: o chatbot ou a equipe podem ter mudado respostas enquanto as tarefas eram criadas.
  const agora = (await ler()) ?? impl;
  let dados = { ...(agora.data || {}) };
  dados[CRONOGRAMA_KEY] = { ...cronogramaSalvo(dados), inicio: plano.inicio };
  for (const [passo, tarefaId] of Object.entries(novas)) dados = { ...dados, [CRONOGRAMA_KEY]: ajustarPasso(dados, passo, { tarefaId }) };
  const entrega = plano.passos.find((p) => p.id === "golive")?.data;
  const { error } = await db.from("implementations").update({ data: dados, ...(!agora.go_live_date && entrega ? { go_live_date: entrega } : {}) }).eq("id", impl.id).eq("tenant_id", ownerTenantId);
  if (error) falhas++;
  return { criadas, falhas };
}

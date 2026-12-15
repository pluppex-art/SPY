// Projeto da OpenAI de cada empresa: criado e ajustado pelo n8n (fluxo "OpenAI - Projeto e limite do cliente"),
// que guarda a chave só na credencial do n8n. Aqui ficam apenas os identificadores e o limite, em app_settings
// (chave "openai_projeto"): nenhuma chave da OpenAI passa por este servidor nem é gravada no banco do SPY.

export const LIMITE_PADRAO_USD = 51;
export const CHAVE_PROJETO = "openai_projeto";
const BASE_N8N = "https://n8n.spycrm.com.br/webhook";

export type ProjetoOpenAI = {
  project_id: string;
  service_account_id: string | null;
  key_id: string | null;
  credential_id: string | null;
  credential_name: string | null;
  limite_usd: number;
  criado_em: string;
  limite_alterado_em?: string;
};

type Banco = { from: (t: string) => any };
type Deps = { fetchImpl?: typeof fetch; segredo?: string | undefined; agora?: () => Date };

/** Limite mensal em dólar: de 1 a 10.000, com no máximo dois decimais. Devolve null se não servir. */
export function limiteValido(v: unknown): number | null {
  const n = typeof v === "string" ? Number(v.replace(",", ".")) : Number(v);
  if (!Number.isFinite(n) || n < 1 || n > 10000) return null;
  return Math.round(n * 100) / 100;
}

async function chamarN8n(caminho: string, corpo: Record<string, unknown>, deps: Deps): Promise<any> {
  const segredo = deps.segredo ?? process.env.SPY_IMPLEMENTACAO_WEBHOOK_SECRET;
  if (!segredo) throw new Error("SPY_IMPLEMENTACAO_WEBHOOK_SECRET não configurada no servidor.");
  const f = deps.fetchImpl ?? fetch;
  const r = await f(`${BASE_N8N}/${caminho}`, {
    method: "POST",
    headers: { "Content-Type": "application/json", "X-Webhook-Secret": segredo },
    body: JSON.stringify(corpo),
    signal: AbortSignal.timeout(60_000),
  });
  const texto = await r.text();
  let json: any = null;
  try { json = JSON.parse(texto); } catch { /* resposta sem JSON */ }
  if (!r.ok || !json || json.ok !== true) {
    const motivo = json?.message || json?.error?.message || `HTTP ${r.status}`;
    throw new Error(`O n8n não concluiu: ${String(motivo).slice(0, 200)}`);
  }
  return json;
}

export async function lerProjeto(db: Banco, tenantId: string): Promise<ProjetoOpenAI | null> {
  const { data } = await db.from("app_settings").select("value").eq("tenant_id", tenantId).eq("key", CHAVE_PROJETO).maybeSingle();
  return (data?.value as ProjetoOpenAI) ?? null;
}

async function gravar(db: Banco, tenantId: string, valor: ProjetoOpenAI) {
  const { error } = await db.from("app_settings").upsert({ tenant_id: tenantId, key: CHAVE_PROJETO, value: valor }, { onConflict: "tenant_id,key" });
  if (error) throw new Error(`Não consegui gravar o projeto da OpenAI: ${error.message}`);
}

/** Cria o projeto, a conta de serviço (com o limite) e a credencial no n8n. Se a empresa já tem projeto, não cria outro. */
export async function criarProjeto(db: Banco, a: { tenantId: string; empresa: string; limiteUsd?: unknown }, deps: Deps = {}): Promise<{ criado: boolean; projeto: ProjetoOpenAI }> {
  const existente = await lerProjeto(db, a.tenantId);
  if (existente) return { criado: false, projeto: existente };
  const limite = limiteValido(a.limiteUsd ?? LIMITE_PADRAO_USD);
  if (limite === null) throw new Error("O limite precisa ficar entre US$ 1 e US$ 10.000.");
  const r = await chamarN8n("spy-openai-projeto-criar", { tenant_id: a.tenantId, company: a.empresa, limite_usd: limite }, deps);
  const projeto: ProjetoOpenAI = {
    project_id: String(r.project_id),
    service_account_id: r.service_account_id ?? null,
    key_id: r.key_id ?? null,
    credential_id: r.credential_id ?? null,
    credential_name: r.credential_name ?? null,
    limite_usd: limite,
    criado_em: (deps.agora?.() ?? new Date()).toISOString(),
  };
  await gravar(db, a.tenantId, projeto);
  return { criado: true, projeto };
}

/** Muda o limite mensal da empresa na OpenAI e no cadastro. */
export async function mudarLimite(db: Banco, a: { tenantId: string; limiteUsd: unknown }, deps: Deps = {}): Promise<ProjetoOpenAI> {
  const limite = limiteValido(a.limiteUsd);
  if (limite === null) throw new Error("O limite precisa ficar entre US$ 1 e US$ 10.000.");
  const atual = await lerProjeto(db, a.tenantId);
  if (!atual) throw new Error("Esta empresa ainda não tem projeto na OpenAI.");
  if (!atual.key_id) throw new Error("O projeto não tem chave registrada para aplicar o limite.");
  await chamarN8n("spy-openai-projeto-limite", { project_id: atual.project_id, key_id: atual.key_id, limite_usd: limite }, deps);
  const novo = { ...atual, limite_usd: limite, limite_alterado_em: (deps.agora?.() ?? new Date()).toISOString() };
  await gravar(db, a.tenantId, novo);
  return novo;
}

/** O que o agente de implantação recebe (sem a chave): a credencial OpenAI do n8n da empresa. Garante o projeto; se falhar, devolve null e o resto segue. */
export async function openaiParaAgente(db: Banco, tenantId: string, empresa: string, deps: Deps = {}): Promise<Pick<ProjetoOpenAI, "project_id" | "credential_id" | "credential_name" | "limite_usd"> | null> {
  try {
    const { projeto } = await criarProjeto(db, { tenantId, empresa }, deps);
    return { project_id: projeto.project_id, credential_id: projeto.credential_id, credential_name: projeto.credential_name, limite_usd: projeto.limite_usd };
  } catch (e: any) {
    console.warn("[openai-projeto] não criado para", tenantId, "-", e?.message);
    return null;
  }
}

/** Liga a credencial da empresa na Aurora dela (empresas que já existem). Sem "aplicar", só mostra qual fluxo seria alterado. */
export async function ligarNaAurora(db: Banco, a: { tenantId: string; empresa: string; aplicar: boolean }, deps: Deps = {}): Promise<{ aplicado: boolean; encontrados: string[]; motivo?: string }> {
  const p = await lerProjeto(db, a.tenantId);
  if (!p?.credential_id) throw new Error("Esta empresa ainda não tem credencial da OpenAI no n8n. Crie o projeto primeiro.");
  const r = await chamarN8n("spy-openai-ligar-aurora", { company: a.empresa, credential_id: p.credential_id, credential_name: p.credential_name, aplicar: a.aplicar }, deps);
  return { aplicado: r.aplicado === true, encontrados: Array.isArray(r.encontrados) ? r.encontrados.map(String) : [], motivo: r.motivo ? String(r.motivo) : undefined };
}

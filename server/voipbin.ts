/**
 * Telefonia (VoIPBin) ↔ SPY.
 *
 * O VoIPBin é um servidor de telefonia à parte; o SPY só conversa com a API dele (contrato lido de
 * https://api.voipbin.net/openapi.json). Nada aqui instala ou altera servidor.
 *
 *  GET/POST /api/integrations/voipbin/config   (admin)  endereço do servidor, chave, número de origem, fluxo
 *  POST     /api/integrations/voipbin/ligar    (usuário) liga para o telefone de um lead
 *  POST     /api/public/voipbin-webhook/:tenantId/:token  (público; o token da empresa é a credencial)
 *           recebe o fim da chamada e anota "Ligação" no histórico do lead (sem criar lead novo)
 *
 * Configuração em app_settings["integracoes_voipbin"]: a chave "integracoes_%" só admin lê pelo app
 * (política app_settings_secrets_admin_only); o servidor lê com a chave de serviço. A rota de configuração
 * nunca devolve a chave de acesso (só "temChave"); como nas demais integrações, o administrador da empresa
 * a enxerga pelas configurações do app.
 * O webhook do VoIPBin NÃO é assinado (documentação não descreve assinatura): por isso o token fica na
 * própria URL, aleatório e por empresa, e a rota só grava anotação em lead que já existe.
 */
import type { Express } from "express";
import { randomBytes, timingSafeEqual } from "crypto";
import { isIP } from "net";
import { phoneKey } from "../src/lib/funnelIds.js";
import { normalizePhoneBR } from "./kommoMap.js";

type Db = any;
interface Deps {
  requireUser: any;
  resolveRequestedTenantId: (req: any, res: any) => Promise<string | null>;
  supabaseService: any;
  limiter: any;
  fetchImpl?: typeof fetch;
}

export const VOIPBIN_SETTING_KEY = "integracoes_voipbin";
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export interface VoipbinConfig {
  baseUrl: string;      // ex.: https://api.voipbin.net/v1.0
  accessKey: string;    // nunca devolvida ao navegador
  sourceNumber: string; // número da empresa na operadora, E.164 (+5511...)
  flowId: string;       // fluxo (roteiro da chamada) criado no VoIPBin
  webhookToken: string;
}

// ── Peças puras (testadas) ─────────────────────────────────────────────────────────────────────

/** Só https e nunca endereço interno: o servidor do SPY não pode ser usado para alcançar a rede local. */
export function urlDoServidorSegura(raw: string): string | null {
  let u: URL;
  try { u = new URL(String(raw || "").trim()); } catch { return null; }
  if (u.protocol !== "https:" || u.username || u.password) return null;
  const h = u.hostname.toLowerCase().replace(/^\[|\]$/g, "");
  if (!h || h === "localhost" || h.endsWith(".local") || h.endsWith(".internal")) return null;
  if (isIP(h)) {
    if (h.includes(":")) return null; // IPv6 literal: não aceitamos
    const [a, b] = h.split(".").map(Number);
    if (a === 10 || a === 127 || a === 0 || (a === 169 && b === 254) || (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168) || (a === 100 && b >= 64 && b <= 127)) return null;
  }
  return u.toString().replace(/\/+$/, "");
}

/** Telefone do lead → E.164 (+55...). Vazio se não parecer um telefone brasileiro válido. */
export function paraE164(raw: unknown): string {
  const d = normalizePhoneBR(String(raw ?? ""));
  return /^55\d{10,11}$/.test(d) ? `+${d}` : "";
}

export interface ChamadaNormalizada {
  id: string;
  evento: string;
  direcao: "entrada" | "saida" | "";
  status: string;
  motivoDoFim: string;
  numeroDeFora: string; // o outro lado da chamada (quem ligou, ou quem foi chamado)
  falouSegundos: number;
  tocouSegundos: number;
  inicio: string; // ISO ou ""
}

const seg = (a?: string, b?: string): number => {
  const x = Date.parse(a || ""), y = Date.parse(b || "");
  return Number.isFinite(x) && Number.isFinite(y) && y > x ? Math.round((y - x) / 1000) : 0;
};

/** Lê o envelope { type, data } do webhook. Devolve null se não for evento de chamada. */
export function interpretarEventoDeChamada(body: any): ChamadaNormalizada | null {
  const type = String(body?.type ?? "");
  const d = body?.data;
  if (!type.startsWith("call_") || !d || typeof d !== "object" || !d.id) return null;
  const direcao = d.direction === "incoming" ? "entrada" : d.direction === "outgoing" ? "saida" : "";
  const fora = direcao === "entrada" ? d.source?.target : d.destination?.target;
  return {
    id: String(d.id),
    evento: type,
    direcao,
    status: String(d.status ?? ""),
    motivoDoFim: String(d.hangup_reason ?? ""),
    numeroDeFora: String(fora ?? ""),
    falouSegundos: seg(d.tm_progressing, d.tm_hangup),
    tocouSegundos: seg(d.tm_ringing, d.tm_progressing || d.tm_hangup),
    inicio: Number.isFinite(Date.parse(d.tm_create || "")) ? new Date(d.tm_create).toISOString() : "",
  };
}

export function duracaoLegivel(s: number): string {
  const m = Math.floor(s / 60), r = s % 60;
  return m > 0 ? `${m}min ${String(r).padStart(2, "0")}s` : `${r}s`;
}

const MOTIVOS: Record<string, string> = {
  busy: "ocupado", noanswer: "não atendeu", timeout: "tempo esgotado", cancel: "cancelada antes de atender",
  failed: "falhou", dialout: "não completou", amd: "caixa postal",
};

/** Texto da anotação no histórico do lead. Só para chamada encerrada. */
export function atividadeDaChamada(c: ChamadaNormalizada): { title: string; description: string } {
  const atendida = c.falouSegundos > 0;
  const quem = c.direcao === "entrada" ? "recebida" : "realizada";
  if (atendida) {
    return { title: `Ligação ${quem} — conversa de ${duracaoLegivel(c.falouSegundos)}`, description: `Ligação ${quem} pelo telefone da empresa. Duração da conversa: ${duracaoLegivel(c.falouSegundos)}.` };
  }
  const motivo = MOTIVOS[c.motivoDoFim] || "sem conversa";
  return { title: `Ligação ${quem} — sem conversa (${motivo})`, description: `Ligação ${quem} pelo telefone da empresa, sem conversa: ${motivo}.` };
}

/** Corpo do POST /calls do VoIPBin (campos conferidos no OpenAPI: source, destinations, flow_id). */
export function corpoDaLigacao(cfg: Pick<VoipbinConfig, "sourceNumber" | "flowId">, destinoE164: string, extra: Record<string, string> = {}) {
  return {
    source: { type: "tel", target: cfg.sourceNumber },
    destinations: [{ type: "tel", target: destinoE164 }],
    flow_id: cfg.flowId,
    anonymous: "no",
    variables: extra,
  };
}

export interface ResultadoDoTeste { ok: boolean; etapa: "servidor" | "chave" | "numero" | "tudo"; mensagem: string }

/** Lê a resposta de GET /numbers (só leitura) e diz, em português, o que está certo ou errado. */
export function avaliarTesteDeConexao(status: number, corpo: any, numeroDaEmpresa: string): ResultadoDoTeste {
  if (status === 401 || status === 403) return { ok: false, etapa: "chave", mensagem: "O servidor respondeu, mas recusou a chave de acesso. Confira a chave." };
  if (status < 200 || status >= 300) return { ok: false, etapa: "servidor", mensagem: `O servidor respondeu com erro (${status}). Confira o endereço.` };
  const numeros: string[] = Array.isArray(corpo?.result) ? corpo.result.map((n: any) => String(n?.number ?? "")) : [];
  if (!Array.isArray(corpo?.result)) return { ok: false, etapa: "servidor", mensagem: "O endereço respondeu, mas não parece ser a API do VoIPBin." };
  if (!numeros.includes(numeroDaEmpresa)) return { ok: false, etapa: "numero", mensagem: "Conectou e a chave vale, mas o número da empresa não está nesta conta do VoIPBin." };
  return { ok: true, etapa: "tudo", mensagem: "Tudo certo: o servidor respondeu, a chave vale e o número da empresa existe." };
}

const safeEqual = (a: string, b: string) => {
  const x = Buffer.from(a), y = Buffer.from(b);
  return x.length === y.length && timingSafeEqual(x, y);
};

/** Acha o lead da empresa pelo telefone (mesma chave usada nas outras rotinas do SPY). */
export async function leadPorTelefone(db: Db, tenantId: string, telefone: string): Promise<string | null> {
  const key = phoneKey(telefone);
  if (key.length < 8) return null;
  const { data } = await db.from("leads").select("id, phone, phone_digits").eq("tenant_id", tenantId).is("deleted_at", null)
    .ilike("phone_digits", `%${key.slice(-8)}`).order("created_at", { ascending: false }).limit(20);
  return (data || []).find((l: any) => phoneKey(l.phone_digits || l.phone) === key)?.id ?? null;
}

/** Grava a ligação encerrada no histórico do lead. Mesmo id = mesma ligação (reenvio do webhook não duplica). */
export async function registrarChamadaEncerrada(db: Db, tenantId: string, c: ChamadaNormalizada): Promise<"gravada" | "sem-lead" | "ignorada"> {
  if (c.status !== "hangup") return "ignorada";
  const leadId = await leadPorTelefone(db, tenantId, c.numeroDeFora);
  if (!leadId) return "sem-lead";
  const { title, description } = atividadeDaChamada(c);
  const quando = c.inicio ? new Date(c.inicio) : new Date();
  const { error } = await db.from("lead_activities").upsert({
    id: `voipbin-${c.id}`, tenant_id: tenantId, lead_id: leadId, type: "Ligação", title, description,
    date: quando.toLocaleString("pt-BR", { timeZone: "America/Sao_Paulo", day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" }),
    seller: "Telefonia",
  });
  if (error) throw new Error(error.message);
  return "gravada";
}

// ── Rotas ──────────────────────────────────────────────────────────────────────────────────────

async function lerConfig(sb: Db, tenantId: string): Promise<Partial<VoipbinConfig>> {
  const { data } = await sb.from("app_settings").select("value").eq("tenant_id", tenantId).eq("key", VOIPBIN_SETTING_KEY).maybeSingle();
  return (data?.value as Partial<VoipbinConfig>) || {};
}

const aoNavegador = (cfg: Partial<VoipbinConfig>, base: string, tenantId: string) => ({
  configurado: !!(cfg.baseUrl && cfg.accessKey && cfg.sourceNumber && cfg.flowId),
  baseUrl: cfg.baseUrl || "", sourceNumber: cfg.sourceNumber || "", flowId: cfg.flowId || "",
  temChave: !!cfg.accessKey,
  webhookUrl: cfg.webhookToken ? `${base}/api/public/voipbin-webhook/${tenantId}/${cfg.webhookToken}` : "",
});

export function registerVoipbinRoutes(app: Express, { requireUser, resolveRequestedTenantId, supabaseService, limiter, fetchImpl }: Deps) {
  const sb = supabaseService;
  const doFetch = fetchImpl || fetch;
  const baseDoApp = (req: any) => (process.env.PUBLIC_APP_URL || `${req.protocol}://${req.get("host")}`).replace(/\/+$/, "");

  const soAdmin = async (req: any, res: any): Promise<string | null> => {
    const tenantId = await resolveRequestedTenantId(req, res);
    if (!tenantId) return null;
    if (!sb) { res.status(503).json({ error: "SUPABASE_SERVICE_ROLE_KEY não configurada no servidor." }); return null; }
    const { data: caller } = await req.supabase.from("users").select("is_master, is_tenant_admin").eq("id", req.user.id).maybeSingle();
    if (!caller?.is_master && !caller?.is_tenant_admin) { res.status(403).json({ error: "Apenas administradores da empresa podem configurar a telefonia." }); return null; }
    return tenantId;
  };

  app.get("/api/integrations/voipbin/config", requireUser, async (req: any, res) => {
    const tenantId = await soAdmin(req, res);
    if (!tenantId) return;
    res.json(aoNavegador(await lerConfig(sb, tenantId), baseDoApp(req), tenantId));
  });

  app.post("/api/integrations/voipbin/config", requireUser, async (req: any, res) => {
    const tenantId = await soAdmin(req, res);
    if (!tenantId) return;
    const atual = await lerConfig(sb, tenantId);
    const baseUrl = urlDoServidorSegura(req.body?.baseUrl ?? atual.baseUrl ?? "");
    if (!baseUrl) return res.status(400).json({ error: "Endereço do servidor inválido: use https e um endereço público." });
    const sourceNumber = String(req.body?.sourceNumber ?? atual.sourceNumber ?? "").trim();
    if (!/^\+\d{10,15}$/.test(sourceNumber)) return res.status(400).json({ error: "Número da empresa deve estar no formato internacional, ex.: +5511999999999." });
    const flowId = String(req.body?.flowId ?? atual.flowId ?? "").trim();
    if (!UUID_RE.test(flowId)) return res.status(400).json({ error: "Informe o identificador do fluxo criado no VoIPBin." });
    const novaChave = String(req.body?.accessKey ?? "").trim();
    const accessKey = novaChave || atual.accessKey || "";
    if (!accessKey) return res.status(400).json({ error: "Informe a chave de acesso do VoIPBin." });
    const value: VoipbinConfig = { baseUrl, accessKey, sourceNumber, flowId, webhookToken: atual.webhookToken || randomBytes(24).toString("hex") };
    const { error } = await sb.from("app_settings").upsert({ tenant_id: tenantId, key: VOIPBIN_SETTING_KEY, value }, { onConflict: "tenant_id,key" });
    if (error) return res.status(500).json({ error: "Não foi possível salvar a configuração." });
    res.json(aoNavegador(value, baseDoApp(req), tenantId));
  });

  app.post("/api/integrations/voipbin/testar", requireUser, limiter, async (req: any, res) => {
    const tenantId = await soAdmin(req, res);
    if (!tenantId) return;
    const cfg = await lerConfig(sb, tenantId);
    const base = urlDoServidorSegura(cfg.baseUrl || "");
    if (!base || !cfg.accessKey || !cfg.sourceNumber) return res.status(409).json({ ok: false, etapa: "servidor", mensagem: "Salve o endereço, a chave e o número da empresa antes de testar." });
    try {
      // Só leitura: lista os números da conta. Não liga nem altera nada no VoIPBin.
      const r = await doFetch(`${base}/numbers?accesskey=${encodeURIComponent(cfg.accessKey)}&page_size=100`, { signal: AbortSignal.timeout(15_000) });
      const j: any = await r.json().catch(() => null);
      res.json(avaliarTesteDeConexao(r.status, j, cfg.sourceNumber));
    } catch {
      res.json({ ok: false, etapa: "servidor", mensagem: "Não consegui falar com o servidor. Confira o endereço e se ele está no ar." } satisfies ResultadoDoTeste);
    }
  });

  app.post("/api/integrations/voipbin/ligar", requireUser, limiter, async (req: any, res) => {
    const tenantId = await resolveRequestedTenantId(req, res);
    if (!tenantId) return;
    if (!sb) return res.status(503).json({ error: "SUPABASE_SERVICE_ROLE_KEY não configurada no servidor." });
    const leadId = String(req.body?.leadId ?? "");
    if (!leadId) return res.status(400).json({ error: "Informe o lead." });
    const cfg = await lerConfig(sb, tenantId);
    if (!cfg.baseUrl || !cfg.accessKey || !cfg.sourceNumber || !cfg.flowId) return res.status(409).json({ error: "A telefonia ainda não está conectada nesta empresa.", codigo: "telefonia_nao_conectada" });
    // Lê o lead pelo cliente do usuário: a regra de quem pode ver cada lead (vendedor restrito) vale aqui também.
    const { data: lead } = await req.supabase.from("leads").select("id, name, phone").eq("id", leadId).eq("tenant_id", tenantId).maybeSingle();
    if (!lead) return res.status(404).json({ error: "Lead não encontrado." });
    const destino = paraE164(lead.phone);
    if (!destino) return res.status(400).json({ error: "O telefone deste lead não parece um número brasileiro válido." });
    const base = urlDoServidorSegura(cfg.baseUrl);
    if (!base) return res.status(409).json({ error: "O endereço do servidor de telefonia salvo não é mais aceito. Reconfigure." });
    try {
      const r = await doFetch(`${base}/calls?accesskey=${encodeURIComponent(cfg.accessKey)}`, {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify(corpoDaLigacao(cfg as VoipbinConfig, destino, { spy_lead_id: String(lead.id) })),
        signal: AbortSignal.timeout(15_000),
      });
      if (!r.ok) {
        console.error("[voipbin] ligar falhou, HTTP", r.status);
        return res.status(502).json({ error: "O servidor de telefonia recusou a ligação.", status: r.status });
      }
      const j: any = await r.json().catch(() => ({}));
      res.json({ ok: true, chamadaId: j?.calls?.[0]?.id ?? null });
    } catch (e: any) {
      console.error("[voipbin] ligar erro:", e?.name);
      res.status(504).json({ error: "Não consegui falar com o servidor de telefonia." });
    }
  });

  app.post("/api/public/voipbin-webhook/:tenantId/:token", limiter, async (req: any, res) => {
    const { tenantId, token } = req.params;
    if (!sb) return res.status(503).end();
    if (!UUID_RE.test(String(tenantId))) return res.status(404).end();
    const cfg = await lerConfig(sb, tenantId);
    if (!cfg.webhookToken || !safeEqual(String(token), cfg.webhookToken)) return res.status(403).end();
    try {
      const c = interpretarEventoDeChamada(req.body);
      if (!c) return res.status(200).json({ ok: true, ignorado: true });
      res.status(200).json({ ok: true, resultado: await registrarChamadaEncerrada(sb, tenantId, c) });
    } catch (e: any) {
      console.error("[voipbin-webhook]", e?.message);
      res.status(500).json({ ok: false }); // o VoIPBin tenta de novo em 5xx (até 3 vezes)
    }
  });
}

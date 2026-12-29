import { modulosDoCargo } from "../src/lib/cargosUsuario.js";
import { cronAutorizado } from "./cronAuth.js";
import crypto from "node:crypto";
import { canalDoLead } from "../src/lib/canalAquisicao.js";
import { conferirCorpo, ehHtml, htmlParaTexto, lerOpcaoDeLogo, sanitizarHtml, trocarLinks, MARCA_DESCADASTRO } from "../src/lib/emailHtml.js";
import type { Express } from "express";
import { sendTenantEmail, checkTenantSender } from "./mailer.js";
import { lerPorHora, novaTentativa, somarNaHora } from "./emailRitmo.js";
import { TIPOS_PARA_IA, MAX_BASE64, PEDIDO_A_IA, contatosDaResposta } from "./contatosDeArquivo.js";
import { semMarcaDeCartoes } from "../src/lib/emailCartoes.js";
import { registrarSequencias, processarSequencias, inscreverAutomaticos } from "./emailSequences.js";

// Disparo de e-mail em massa por empresa (genérico, qualquer tenant). Regras:
//  - público = leads DA EMPRESA com e-mail válido, filtrados por origem/status; sem repetidos e sem descadastrados;
//  - sai pelo SMTP da empresa (Integrações → SMTP) ou, sem ele, pelo da plataforma;
//  - envio em lotes curtos (cabe no limite da função) que o navegador vai pedindo; retomável e sem envio duplicado;
//  - todo e-mail leva link de descadastro (LGPD) + cabeçalho List-Unsubscribe, e quem sai nunca mais recebe.

const MAX_RECIPIENTS = 10_000;
const BATCH_SIZE = 40;
const CONCURRENCY = 2;
/** Respiro entre um envio e outro de cada conexão: sem rajada no servidor de e-mail. */
const PAUSA_ENTRE_ENVIOS_MS = Number(process.env.EMAIL_PAUSA_MS ?? 600);
const TIME_BUDGET_MS = 40_000;
const STALE_CLAIM_MS = 3 * 60_000;
/** Teto de envios por empresa nas últimas 24h: com SMTP próprio a reputação é dela; sem ele, o servidor é da plataforma e o teto é bem menor. */
const COTA_DIARIA_SMTP_PROPRIO = 5_000;
const COTA_DIARIA_SMTP_PLATAFORMA = 300;
const PAGE = 1000;
const CLIQUE_MIN_MS = 10_000;
const EMAIL_RE = /^[^\s@,;<>]+@[^\s@,;<>]+\.[^\s@,;<>]+$/;
const UUID = /^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$/;

export interface Audience {
  /** Filtros aplicados só aos leads. */
  sources?: string[]; statuses?: string[];
  /** Canal de aquisição (Meta, Google, E-mail…) e campanha (utm_campaign) do primeiro contato. */
  canais?: string[]; campanhas?: string[];
  /** Quais cadastros entram. Leads entra por padrão (false para desligar). */
  leads?: boolean; clientes?: boolean; contatos?: boolean; equipe?: boolean;
  /** Lista própria: pessoas que podem nem estar no sistema (inscritos de um formulário, etc.). */
  manual?: { email: string; name?: string; company?: string }[];
  /** E-mails que o usuário tirou da lista na prévia. */
  excluir?: string[];
}
interface Candidate { id: string; email: unknown; name?: string | null; company?: string | null }

const secret = () => process.env.EMAIL_OPTOUT_SECRET || process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.SUPABASE_SERVICE_KEY || "";
const sign = (tenantId: string, email: string) => crypto.createHmac("sha256", secret()).update(`${tenantId}|${email}`).digest("hex").slice(0, 32);

/** Assinatura dos links de rastreio (abertura e clique): ninguém consegue montar um link que redireciona para onde quiser. */
const sigRastreio = (rid: string, alvo = "") => crypto.createHmac("sha256", secret()).update(`track|${rid}|${alvo}`).digest("hex").slice(0, 32);
export const urlAbertura = (base: string, rid: string) => `${base}/api/email/o/${rid}.gif?s=${sigRastreio(rid)}`;
export const urlClique = (base: string, rid: string, destino: string) => `${base}/api/email/c/${rid}?u=${Buffer.from(destino, "utf8").toString("base64url")}&s=${sigRastreio(rid, destino)}`;

export function optoutUrl(base: string, tenantId: string, email: string): string {
  const e = Buffer.from(email, "utf8").toString("base64url");
  return `${base}/api/email/optout?t=${tenantId}&e=${e}&s=${sign(tenantId, email)}`;
}

// Endereços que nunca são de uma pessoa real: domínios reservados para exemplo/teste (RFC 2606) e erros de digitação
// muito comuns (gmai.com, hotmail.con...). Enviar para eles só gera devolução e piora a reputação do remetente.
const RESERVED_DOMAIN = /(^|\.)(example\.(com|net|org)|invalid|test|localhost|local)$/;
const TYPO_DOMAINS = new Set([
  "gmai.com", "gmial.com", "gmil.com", "gmail.con", "gmail.co", "gmail.cm", "gmaill.com", "gamil.com", "gnail.com",
  "hotmai.com", "hotmial.com", "hotmail.con", "hotmal.com", "hotamil.com", "outlok.com", "outloock.com", "outlook.con",
  "yaho.com", "yahoo.con", "yahho.com", "yahoo.com.b", "icloud.con", "bol.com.b",
]);
export const cleanEmail = (raw: unknown): string => {
  const e = String(raw ?? "").trim().toLowerCase();
  if (e.length > 254 || !EMAIL_RE.test(e)) return "";
  const domain = e.split("@")[1];
  return RESERVED_DOMAIN.test(domain) || TYPO_DOMAINS.has(domain) ? "" : e;
};

const escapeHtml = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

/** Troca {{nome}}, {{primeiro_nome}}, {{empresa}} (valor ausente vira vazio). */
export function renderVars(text: string, v: { name?: string | null; company?: string | null }, escapar: (x: string) => string = (x) => x): string {
  // Nome e empresa vêm de quem preencheu um formulário: sem colchetes nem endereços, para não virarem botão/link de outra pessoa.
  const limpa = (x: string) => x.replace(/[\[\]\u0000\u0001]/g, "").replace(/https?:\/\/\S*/gi, "");
  const name = limpa((v.name || "").trim());
  const first = escapar(name.split(/\s+/)[0] || "");
  const nome = escapar(name);
  const empresa = escapar(limpa((v.company || "").trim()));
  // Sem nome cadastrado, "Olá, {{nome}}!" vira "Olá!" (e não "Olá, !").
  const marcaNome = "(?:\\{\\{\\s*(?:primeiro[_ ]nome|nome)\\s*\\}\\}|\\*\\|FNAME\\|\\*)";
  const base = name ? text : text
    .replace(new RegExp(`(^|[\\n>])[ \\t]*${marcaNome}[ \\t]*,[ \\t]*`, "gi"), "$1")
    .replace(new RegExp(`,?[ \\t]*${marcaNome}(?=[ \\t]*[!,.:?])`, "gi"), "");
  return base
    .replace(/\{\{\s*primeiro[_ ]nome\s*\}\}|\*\|FNAME\|\*/gi, () => first)
    .replace(/\{\{\s*nome\s*\}\}/gi, () => nome)
    .replace(/\{\{\s*empresa\s*\}\}/gi, () => empresa);
}

/** Roxo padrão do SPY; a empresa com cor própria (tenants.primary_color) usa a dela. */
const DEFAULT_LINK_COLOR = "#7C3AED";
const safeColor = (c?: string | null) => (c && /^#[0-9a-fA-F]{6}$/.test(c) ? c : DEFAULT_LINK_COLOR);

/** Texto simples → HTML seguro: parágrafos, quebras de linha e links http(s). `rastrear` troca o destino do link (contagem de cliques). */
export function textToHtml(text: string, color = DEFAULT_LINK_COLOR, rastrear?: (urlOriginal: string) => string, utmCampanha?: string): string {
  const paras = escapeHtml(text.replace(/\u0000/g, "").replace(/\r\n/g, "\n").trim()).split(/\n{2,}/);
  const href = (m: string) => { const real = m.replace(/&amp;/g, "&"); const marcado = utmCampanha ? comUtmEmail(real, utmCampanha) : real; return rastrear ? rastrear(marcado) : escapeHtml(marcado); };
  return paras
    .map((p) => {
      const guardados: string[] = [];
      const guardar = (html: string) => `\u0000${guardados.push(html) - 1}\u0000`;
      // Formatação simples: [[Texto do botão|https://...]] vira botão e [texto](https://...) vira link com o texto escolhido.
      // Imagem: ![descrição](https://…); com link ao clicar: [![descrição](https://…)](https://…).
      const imagem = (alt: string, src: string) => `<img src="${src}" alt="${alt}" style="display:block;max-width:100%;height:auto;margin:0 auto;border:0;border-radius:8px">`;
      let t = p
        .replace(/\[!\[([^\]]{0,120})\]\((https?:\/\/[^\s)<]+)\)\]\((https?:\/\/[^\s)<]+)\)/g, (_m, alt, src, u) => guardar(`<a href="${href(u)}">${imagem(alt, src)}</a>`))
        .replace(/!\[([^\]]{0,120})\]\((https?:\/\/[^\s)<]+)\)/g, (_m, alt, src) => guardar(imagem(alt, src)))
        .replace(/\[\[([^\]|]{1,80})\|(https?:\/\/[^\s\]<]+)\]\]/g, (_m, l, u) => guardar(`<a href="${href(u)}" style="display:inline-block;background:${color};color:#ffffff;padding:12px 22px;border-radius:8px;text-decoration:none;font-weight:700">${l}</a>`))
        .replace(/\[([^\]]{1,120})\]\((https?:\/\/[^\s)<]+)\)/g, (_m, l, u) => guardar(`<a href="${href(u)}" style="color:${color}">${l}</a>`));
      t = t.replace(/(https?:\/\/[^\s<\u0000]+)/g, (m) => guardar(`<a href="${href(m)}" style="color:${color}">${m}</a>`));
      t = t.replace(/\*\*([^*\n]{1,200})\*\*/g, "<strong>$1</strong>").replace(/\n/g, "<br>");
      t = t.replace(/\u0000(\d+)\u0000/g, (_m, i) => guardados[Number(i)] ?? "");
      return `<p style="margin:0 0 14px;line-height:1.55">${t}</p>`;
    })
    .join("");
}

/** Versão em texto puro do e-mail: tira a marcação de botão, link e negrito (mostra o endereço ao lado do texto). */
export function textoSimples(text: string): string {
  return text
    .replace(/\[!\[([^\]]{0,120})\]\(https?:\/\/[^\s)]+\)\]\((https?:\/\/[^\s)]+)\)/g, (_m, alt, u) => `${alt || "Imagem"}: ${u}`)
    .replace(/!\[([^\]]{0,120})\]\(https?:\/\/[^\s)]+\)/g, "$1")
    .replace(/\[\[([^\]|]{1,80})\|(https?:\/\/[^\s\]]+)\]\]/g, "$1: $2")
    .replace(/\[([^\]]{1,120})\]\((https?:\/\/[^\s)]+)\)/g, "$1 ($2)")
    .replace(/\*\*([^*\n]{1,200})\*\*/g, "$1");
}

/**
 * Marca os links do e-mail com UTM (utm_source=email, utm_medium=email, utm_campaign=<nome>) para o lead que vier do clique
 * entrar no painel de canais como "E-mail" e com a campanha certa. Links que já têm utm_source não são mexidos.
 */
export function comUtmEmail(url: string, campanha: string): string {
  try {
    const u = new URL(url);
    if (u.searchParams.has("utm_source")) return url;
    const slug = campanha.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/^\[sequencia\]\s*/, "sequencia_").replace(/[^a-z0-9]+/g, "_").replace(/^_+|_+$/g, "").slice(0, 60);
    u.searchParams.set("utm_source", "email");
    u.searchParams.set("utm_medium", "email");
    if (slug) u.searchParams.set("utm_campaign", slug);
    return u.toString();
  } catch { return url; }
}

/** Só endereço https de imagem serve em e-mail (imagem embutida/local não aparece nos apps de e-mail). */
export const logoSegura = (u: unknown): string | null => { const t = String(u ?? "").trim(); return /^https:\/\/[^\s"'<>]{4,500}$/i.test(t) ? t : null; };
const logoHtml = (logo: string | null | undefined, nome: string) => { const u = logoSegura(logo); return u ? `<p style="margin:0 0 18px"><img src="${escapeHtml(u)}" alt="${escapeHtml(nome)}" style="max-height:48px;max-width:200px;border:0"></p>` : ""; };

export function buildMail(opts: { subject: string; body: string; name?: string | null; company?: string | null; tenantName: string; tenantColor?: string | null; tenantLogo?: string | null; utmCampanha?: string; unsubUrl: string; track?: { base: string; rid: string } }) {
  const subject = renderVars(opts.subject, opts).replace(/[\r\n]+/g, " ").trim().slice(0, 200);
  const { conteudo, mostrar } = lerOpcaoDeLogo(opts.body);
  const logo = mostrar ? opts.tenantLogo : null;
  if (ehHtml(conteudo)) return { subject, ...montarHtmlProprio({ ...opts, body: conteudo, tenantLogo: logo }) };
  const text = renderVars(conteudo, opts);
  const footerTxt = `\n\n—\nVocê recebeu este e-mail de ${opts.tenantName}. Para não receber mais, acesse: ${opts.unsubUrl}`;
  const html = `<!doctype html><html><body style="margin:0;padding:24px;background:#f5f5f7;font-family:Arial,Helvetica,sans-serif;color:#1f2937">
<div style="max-width:600px;margin:0 auto;background:#fff;border-radius:12px;padding:28px;font-size:15px">${logoHtml(logo, opts.tenantName)}${textToHtml(text, safeColor(opts.tenantColor), opts.track ? (u) => urlClique(opts.track!.base, opts.track!.rid, u) : undefined, opts.utmCampanha)}</div>
<p style="max-width:600px;margin:14px auto 0;font-size:11px;color:#6b7280;text-align:center">Você recebeu este e-mail de ${escapeHtml(opts.tenantName)}.<br><a href="${opts.unsubUrl}" style="color:#6b7280">Não quero mais receber</a></p>
${opts.track ? `<img src="${urlAbertura(opts.track.base, opts.track.rid)}" width="1" height="1" alt="" style="display:none;border:0">` : ""}</body></html>`;
  return { subject, text: textoSimples(text) + footerTxt, html };
}

/**
 * HTML do cliente: sai como ele fez, com os dados de cada pessoa, contagem de cliques e aberturas e o link para sair da
 * lista (no lugar de {{descadastro}}, se estiver no endereço de um link; senão num rodapé).
 */
function montarHtmlProprio(opts: Parameters<typeof buildMail>[0]) {
  const SAIR = "\u0001sair\u0001";
  const preparado = renderVars(sanitizarHtml(semMarcaDeCartoes(opts.body)).replace(/\u0001/g, "").replace(MARCA_DESCADASTRO, SAIR), opts, escapeHtml);
  const temLinkDeSair = /<a(?=[\s/])(?:"[^"]*"|'[^']*'|[^'">])*?\shref\s*=\s*["']?\s*\u0001sair\u0001/i.test(preparado);
  const text = `${htmlParaTexto(preparado.split(SAIR).join(opts.unsubUrl))}\n\n—\nVocê recebeu este e-mail de ${opts.tenantName}. Para não receber mais, acesse: ${opts.unsubUrl}`;
  const marcar = (url: string) => {
    const comUtm = opts.utmCampanha ? comUtmEmail(url, opts.utmCampanha) : url;
    return opts.track ? urlClique(opts.track.base, opts.track.rid, comUtm) : comUtm;
  };
  let html = trocarLinks(preparado, marcar).split(SAIR).join(escapeHtml(opts.unsubUrl));
  const rodape = temLinkDeSair ? "" : `<p style="max-width:600px;margin:14px auto;padding:0 12px;font-family:Arial,Helvetica,sans-serif;font-size:11px;color:#6b7280;text-align:center">Você recebeu este e-mail de ${escapeHtml(opts.tenantName)}.<br><a href="${escapeHtml(opts.unsubUrl)}" style="color:#6b7280">Não quero mais receber</a></p>`;
  const pixel = opts.track ? `<img src="${urlAbertura(opts.track.base, opts.track.rid)}" width="1" height="1" alt="" style="display:none;border:0">` : "";
  const fim = `${rodape}${pixel}`;
  if (!/<(?:!doctype|html|body)(?=[\s/>])/i.test(html)) html = `<!doctype html><html><head><meta charset="utf-8"></head><body style="margin:0;padding:0">${html}${fim}</body></html>`;
  else { const i = html.toLowerCase().lastIndexOf("</body>"); html = i >= 0 ? html.slice(0, i) + fim + html.slice(i) : html + fim; }
  const topo = logoHtml(opts.tenantLogo, opts.tenantName); // só chega aqui com logo quando a pessoa pediu
  if (topo) html = html.replace(/<body(?=[\s/>])(?:"[^"]*"|'[^']*'|[^'">])*>/i, (tag) => `${tag}<div style="padding:16px 12px 0;text-align:center;background:#ffffff">${topo.replace('style="margin:0 0 18px"', 'style="margin:0 0 16px"')}</div>`);
  return { text, html };
}

/** Teste do servidor próprio: sai com o nome, a cor e a logo da empresa, como os e-mails que os clientes dela recebem. */
export function mailDeTeste(empresa: { nome: string; cor?: string | null; logo?: string | null }) {
  const texto = `Este é um teste do servidor de e-mail da ${empresa.nome}.\n\nSe você recebeu esta mensagem, as campanhas e sequências da ${empresa.nome} já podem sair pelo servidor próprio.`;
  const html = `<!doctype html><html><body style="margin:0;padding:24px;background:#f5f5f7;font-family:Arial,Helvetica,sans-serif;color:#1f2937">
<div style="max-width:600px;margin:0 auto;background:#fff;border-radius:12px;padding:28px;font-size:15px">${logoHtml(empresa.logo, empresa.nome)}${textToHtml(texto, safeColor(empresa.cor))}</div>
<p style="max-width:600px;margin:14px auto 0;font-size:11px;color:#6b7280;text-align:center">E-mail de teste enviado por ${escapeHtml(empresa.nome)}.</p></body></html>`;
  return { subject: `Teste de envio — ${empresa.nome}`.replace(/[\r\n]+/g, " "), text: texto, html };
}

/** Nome, cor e logo (só endereço seguro) da empresa, para montar o e-mail de teste dela. */
export async function marcaDaEmpresa(db: any, tenantId: string): Promise<{ nome: string; cor: string | null; logo: string | null }> {
  const { data } = await db.from("tenants").select("name, primary_color").eq("id", tenantId).maybeSingle();
  const { data: emp } = await db.from("app_settings").select("value").eq("tenant_id", tenantId).eq("key", "empresa_dados").maybeSingle();
  return { nome: String(data?.name || "sua empresa"), cor: data?.primary_color ?? null, logo: logoSegura(emp?.value?.logoUrl) };
}

interface Deps {
  requireUser: any; resolveRequestedTenantId: (req: any, res: any) => Promise<string | null>; limiter: any; previewLimiter?: any; supabaseService: any;
  /** Leitura por IA de foto/PDF digitalizado: devolve o texto JSON da IA; null = IA indisponível; "sem_saldo" = teto da empresa. */
  lerArquivoComIA?: (tenantId: string, mimeType: string, base64: string, pedido: string) => Promise<string | null | "sem_saldo">;
}

async function pagedLeads(db: any, tenantId: string) {
  const out: any[] = [];
  for (let from = 0; from < 60_000; from += PAGE) {
    const consulta = (cols: string) => db.from("leads").select(cols)
      .eq("tenant_id", tenantId).is("deleted_at", null).not("email", "is", null).neq("email", "")
      .order("created_at", { ascending: true }).range(from, from + PAGE - 1);
    let { data, error } = await consulta("id, name, email, company, source, status, customFields");
    if (error && /customFields/i.test(error.message)) ({ data, error } = await consulta("id, name, email, company, source, status"));
    if (error) throw new Error(error.message);
    out.push(...(data || []));
    if (!data || data.length < PAGE) break;
  }
  return out;
}

export async function optoutSet(db: any, tenantId: string): Promise<Set<string>> {
  const s = new Set<string>();
  for (let from = 0; ; from += PAGE) {
    const { data } = await db.from("email_optouts").select("email").eq("tenant_id", tenantId).range(from, from + PAGE - 1);
    (data || []).forEach((r: any) => s.add(String(r.email)));
    if (!data || data.length < PAGE) break;
  }
  return s;
}

function filterLeads(leads: any[], aud: Audience): Candidate[] {
  const sources = new Set((aud.sources || []).map(String));
  const statuses = new Set((aud.statuses || []).map(String));
  const canais = new Set((aud.canais || []).map(String));
  const campanhas = new Set((aud.campanhas || []).map(String));
  return leads.filter((l) => (!sources.size || sources.has(String(l.source ?? ""))) && (!statuses.size || statuses.has(String(l.status ?? "")))
    && (!canais.size || canais.has(canalDoLead(l))) && (!campanhas.size || campanhas.has(String(l.customFields?.utm_campaign ?? ""))))
    .map((l) => ({ id: `lead:${l.id}`, email: l.email, name: l.name, company: l.company }));
}

/**
 * Erro de envio que mostra que o ENDEREÇO não existe (caixa inexistente): insistir só piora a reputação do remetente.
 * Bloqueios por spam, política, limite ou erro temporário NÃO entram (esses não dizem nada sobre o endereço).
 */
export function ehEnderecoInexistente(msg: unknown): boolean {
  const t = String(msg ?? "").toLowerCase();
  if (/5\.7\.|spam|blocked|blacklist|policy|reputation|rate limit|too many|quota|try again|temporar|greylist|4\d\d[ -]/.test(t)) return false;
  if (/sender|remetente|\bfrom\b|domain of/.test(t)) return false; // recusa por causa do REMETENTE (ex.: "domain of sender address does not exist") não diz nada sobre o destinatário
  return /5\.1\.[1-2]|user unknown|unknown user|no such user|no such recipient|mailbox (not found|unavailable|does not exist)|user not found/.test(t);
}

/** Guarda o e-mail como inexistente para as próximas campanhas e sequências o pularem. Silencioso se a coluna `motivo` ainda não existir. */
export async function bloquearEnderecoInexistente(db: any, tenantId: string, email: string) {
  try { await db.from("email_optouts").upsert({ tenant_id: tenantId, email, motivo: "invalido" }, { onConflict: "tenant_id,email", ignoreDuplicates: true }); } catch { /* sem a coluna: só não bloqueia */ }
}

/** Tira inválidos, descadastrados e repetidos (o mesmo e-mail entra uma vez só, venha de onde vier). */
export function dedupeCandidates(cands: Candidate[], optouts: Set<string>, excluir: Set<string> = new Set()) {
  const seen = new Set<string>(), retirados = new Set<string>();
  const rows: { lead_id: string; email: string; name: string; company: string | null }[] = [];
  let semEmail = 0, descadastrados = 0, repetidos = 0, excluidos = 0;
  for (const c of cands) {
    const email = cleanEmail(c.email);
    if (!email) { semEmail++; continue; }
    // Um e-mail retirado que aparece em dois cadastros conta como uma pessoa retirada (a segunda vez é repetição).
    if (excluir.has(email)) { if (retirados.has(email)) repetidos++; else { retirados.add(email); excluidos++; } continue; }
    if (optouts.has(email)) { descadastrados++; continue; }
    if (seen.has(email)) { repetidos++; continue; }
    seen.add(email);
    rows.push({ lead_id: c.id, email, name: String(c.name || "").trim().slice(0, 120), company: c.company ? String(c.company).slice(0, 120) : null });
  }
  return { rows, semEmail, descadastrados, repetidos, excluidos };
}

/**
 * Envia uma mensagem (já aprovada por uma pessoa) para leads da empresa por e-mail: usado pelos Gatilhos de mensagem.
 * Mesmas proteções das campanhas: só leads da empresa com e-mail válido, sem repetidos, sem descadastrados, com link de
 * descadastro e dentro da cota diária.
 */
export async function enviarEmailParaLeads(db: any, tenantId: string, base: string, leadIds: string[], texto: string): Promise<{ enviados: number; falhas: number; semEmail: number; descadastrados: number; bloqueadosPelaCota: number }> {
  const ids = Array.from(new Set(leadIds.map(String))).slice(0, 500);
  const { data: leads } = await db.from("leads").select("id, name, email, company").eq("tenant_id", tenantId).is("deleted_at", null).in("id", ids);
  const { data: tn } = await db.from("tenants").select("name, primary_color").eq("id", tenantId).maybeSingle();
  const { data: smtp } = await db.from("app_settings").select("value").eq("tenant_id", tenantId).eq("key", "integracoes_smtp").maybeSingle();
  const { data: emp } = await db.from("app_settings").select("value").eq("tenant_id", tenantId).eq("key", "empresa_dados").maybeSingle();
  const t = smtp?.value;
  const proprio = !!(t?.smtpServer && t?.smtpUser && t?.smtpPass && String(t?.fromEmail || "").trim());
  const { count } = await db.from("email_campaign_recipients").select("id", { count: "exact", head: true }).eq("tenant_id", tenantId).eq("status", "sent").gte("sent_at", new Date(Date.now() - 24 * 3600_000).toISOString());
  let restante = Math.max(0, (proprio ? COTA_DIARIA_SMTP_PROPRIO : COTA_DIARIA_SMTP_PLATAFORMA) - (count || 0));
  const { rows, semEmail, descadastrados } = dedupeCandidates((leads || []).map((l: any) => ({ id: `lead:${l.id}`, email: l.email, name: l.name, company: l.company })), await optoutSet(db, tenantId));
  const tenantName = String(tn?.name || "nossa equipe");
  let enviados = 0, falhas = 0, bloqueadosPelaCota = 0;
  for (const r of rows) {
    if (restante <= 0) { bloqueadosPelaCota++; continue; }
    const unsub = optoutUrl(base, tenantId, r.email);
    const mail = buildMail({ subject: `Uma mensagem de ${tenantName}`, body: texto, name: r.name, company: r.company, tenantName, tenantColor: tn?.primary_color ?? null, tenantLogo: emp?.value?.logoUrl, unsubUrl: unsub });
    try {
      await sendTenantEmail(db, tenantId, { to: r.email, ...mail, replyToEmpresa: true, deParte: tenantName, headers: { "List-Unsubscribe": `<${unsub}>`, "List-Unsubscribe-Post": "List-Unsubscribe=One-Click" } });
      enviados++; restante--;
    } catch { falhas++; }
  }
  return { enviados, falhas, semEmail, descadastrados, bloqueadosPelaCota };
}

/** Teste A/B: metade recebe o assunto A e metade o B, alternando pela posição (a lista já vem sem repetidos). */
export const varianteDaPosicao = (i: number): "a" | "b" => (i % 2 === 0 ? "a" : "b");

/** Quem recebeu e não abriu nem clicou (e não saiu da lista): base do reenvio. */
/** Quem recebeu e clicou em algum link: base do follow-up para os mais interessados. */
export function selecionarClicaram(rows: any[], optouts: Set<string>) {
  return rows.filter((r) => r.status === "sent" && r.click_count > 0 && !optouts.has(String(r.email)))
    .map((r) => ({ lead_id: r.lead_id, email: r.email, name: r.name, company: r.company }));
}

export function selecionarNaoAbriram(rows: any[], optouts: Set<string>) {
  return rows.filter((r) => r.status === "sent" && !(r.open_count > 0) && !(r.click_count > 0) && !optouts.has(String(r.email)))
    .map((r) => ({ lead_id: r.lead_id, email: r.email, name: r.name, company: r.company }));
}

export function resumoAB(rows: { variant?: string | null; status?: string; open_count?: number; click_count?: number }[]) {
  const z = () => ({ enviados: 0, abriram: 0, clicaram: 0 });
  const out = { a: z(), b: z() };
  for (const r of rows) {
    const v = r.variant === "b" ? out.b : r.variant === "a" ? out.a : null;
    if (!v || r.status !== "sent") continue;
    v.enviados++; if ((r.open_count || 0) > 0) v.abriram++; if ((r.click_count || 0) > 0) v.clicaram++;
  }
  return out;
}

export type QuemReenviar = "todos" | "nao_abriram" | "clicaram" | "falhas" | "selecionados";
export const QUEM_REENVIAR: QuemReenviar[] = ["todos", "nao_abriram", "clicaram", "falhas", "selecionados"];

/** Quem volta para a fila num reenvio da própria campanha. Descadastrado nunca volta; quem está na fila já vai receber. */
export function selecionarParaReenvio<T extends { email: string; status: string; open_count?: number; click_count?: number }>(rows: T[], quem: QuemReenviar, emails: string[], optouts: Set<string>): T[] {
  const marcados = new Set(emails.map((e) => String(e).trim().toLowerCase()));
  return rows.filter((r) => {
    if (r.status === "pending" || r.status === "sending" || optouts.has(r.email)) return false;
    if (quem === "todos") return true;
    if (quem === "falhas") return r.status === "failed";
    if (quem === "clicaram") return r.status === "sent" && (r.click_count || 0) > 0;
    if (quem === "nao_abriram") return r.status === "sent" && !(r.open_count || 0) && !(r.click_count || 0);
    return marcados.has(String(r.email).toLowerCase());
  });
}

/** Envios das últimas 24h que um reenvio tirou da contagem (a linha volta para a fila): continuam contando no limite diário. */
export function somarReenvios(audiences: unknown[], agora: number = Date.now()): number {
  let n = 0;
  for (const a of audiences) {
    const lista = (a as any)?.reenvios;
    if (Array.isArray(lista)) for (const r of lista) if (agora - Date.parse(r?.quando) < 24 * 3600_000) n += Number(r?.qtd) || 0;
  }
  return n;
}

/**
 * Data (AAAA-MM-DD) e hora (HH:MM) do envio, no horário de Brasília: de agora até 90 dias à frente. Sem hora, 9h.
 * A rotina automática dispara em até 5 minutos depois do horário.
 */
export function parseAgendamento(raw: unknown, agora: Date = new Date(), hora?: unknown): { ok: true; quando: string | null } | { ok: false; erro: string } {
  if (raw === undefined || raw === null || raw === "") return { ok: true, quando: null };
  const d = String(raw);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(d) || Number.isNaN(Date.parse(d))) return { ok: false, erro: "Data de agendamento inválida." };
  const hojeBR = new Date(agora.getTime() - 3 * 3600_000).toISOString().slice(0, 10);
  if (d < hojeBR) return { ok: false, erro: "A data do agendamento já passou." };
  if (Date.parse(d) - Date.parse(hojeBR) > 90 * 86400_000) return { ok: false, erro: "Agende no máximo 90 dias à frente." };
  const informada = hora !== undefined && hora !== null && hora !== "";
  const h = informada ? String(hora) : "09:00";
  if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(h)) return { ok: false, erro: "Horário de agendamento inválido." };
  const quando = `${d}T${h}:00-03:00`;
  if (informada && Date.parse(quando) < agora.getTime() - 5 * 60_000) return { ok: false, erro: "Esse horário já passou." };
  return { ok: true, quando };
}

export function selectAudience(leads: any[], aud: Audience, optouts: Set<string>) {
  return dedupeCandidates(filterLeads(leads, aud), optouts);
}

export async function pagedTable(db: any, table: string, columns: string, tenantId: string, extra?: (q: any) => any): Promise<any[]> {
  const out: any[] = [];
  for (let from = 0; from < 60_000; from += PAGE) {
    let q = db.from(table).select(columns).eq("tenant_id", tenantId);
    if (extra) q = extra(q);
    const { data, error } = await q.range(from, from + PAGE - 1);
    if (error) throw new Error(error.message);
    out.push(...(data || []));
    if (!data || data.length < PAGE) break;
  }
  return out;
}

/** Junta todas as fontes escolhidas (leads, clientes, contatos, equipe e lista própria) já sem repetidos/descadastrados. */
export async function resolveAudience(db: any, tenantId: string, aud: Audience) {
  const cands: Candidate[] = [];
  if (aud.leads !== false) cands.push(...filterLeads(await pagedLeads(db, tenantId), aud));
  if (aud.clientes) cands.push(...(await pagedTable(db, "clientes", "id, name, email", tenantId, (q) => q.not("email", "is", null).neq("email", ""))).map((r) => ({ id: `cliente:${r.id}`, email: r.email, name: r.name, company: r.name })));
  if (aud.contatos) cands.push(...(await pagedTable(db, "cliente_contatos", "id, nome, email", tenantId, (q) => q.not("email", "is", null).neq("email", ""))).map((r) => ({ id: `contato:${r.id}`, email: r.email, name: r.nome })));
  if (aud.equipe) cands.push(...(await pagedTable(db, "users", "id, name, email, active", tenantId)).filter((r) => r.active !== false).map((r) => ({ id: `usuario:${r.id}`, email: r.email, name: r.name })));
  if (Array.isArray(aud.manual)) cands.push(...aud.manual.slice(0, MAX_RECIPIENTS + 1).map((m, i) => ({ id: "manual", email: m?.email, name: m?.name, company: m?.company })));
  return dedupeCandidates(cands, await optoutSet(db, tenantId), new Set((aud.excluir || []).map((e) => String(e).trim().toLowerCase())));
}

/** Separa quem ainda não está na campanha: o mesmo e-mail nunca entra duas vezes (para mandar de novo existe o reenvio). */
export function separarNovos<T extends { email: string }>(rows: T[], naCampanha: { email: string }[]) {
  const ja = new Set(naCampanha.map((r) => String(r.email).toLowerCase()));
  const novos = rows.filter((r) => !ja.has(r.email.toLowerCase()));
  return { novos, jaNaCampanha: rows.length - novos.length };
}

/** Corpo da requisição → público (só campos conhecidos, com limites). */
export function parseAudience(raw: any): Audience {
  const arr = (v: any) => (Array.isArray(v) ? v.map(String).slice(0, 100) : []);
  return {
    sources: arr(raw?.sources), statuses: arr(raw?.statuses), canais: arr(raw?.canais), campanhas: arr(raw?.campanhas),
    leads: raw?.leads !== false, clientes: raw?.clientes === true, contatos: raw?.contatos === true, equipe: raw?.equipe === true,
    excluir: Array.isArray(raw?.excluir) ? raw.excluir.map((e: any) => String(e).slice(0, 254)).slice(0, 20_000) : [],
    manual: Array.isArray(raw?.manual) ? raw.manual.slice(0, MAX_RECIPIENTS + 1).map((m: any) => ({ email: String(m?.email ?? "").slice(0, 254), name: String(m?.name ?? "").slice(0, 120), ...(m?.company ? { company: String(m.company).slice(0, 120) } : {}) })) : [],
  };
}

const baseUrl = (req: any) => (process.env.PUBLIC_APP_URL || `https://${req.get("host")}`).replace(/\/+$/, "");

export function registerEmailCampaignRoutes(app: Express, { requireUser, resolveRequestedTenantId, limiter, previewLimiter, supabaseService, lerArquivoComIA }: Deps) {
  const noDb = (res: any) => res.status(503).json({ error: "Servidor sem acesso ao banco." });

  /** Só quem tem o módulo Marketing (na empresa e no cargo) cria e dispara campanhas: o menu já escondia isso, agora o servidor também confere. */
  const liberarMarketing = async (req: any, res: any, tenantId: string): Promise<boolean> => {
    try {
      const { data: t } = await supabaseService.from("tenants").select("modules").eq("id", tenantId).is("deleted_at", null).maybeSingle();
      const { data: u } = await supabaseService.from("users").select("role, is_master, is_tenant_admin, tenant_id").eq("id", req.user.id).maybeSingle();
      const admin = !!u && (u.is_master === true || (u.is_tenant_admin === true && u.tenant_id === tenantId));
      if (u?.is_master !== true && t?.modules?.marketing !== true) { res.status(403).json({ error: "O módulo Marketing não está ativo nesta empresa." }); return false; }
      if (admin) return true;
      const { data: cargos } = await supabaseService.from("cargos").select("nome, modulos, restringir_aos_proprios_dados").eq("tenant_id", tenantId);
      const mods = modulosDoCargo({ role: u?.role }, cargos || []);
      if (mods && !mods.includes("marketing")) { res.status(403).json({ error: "Seu perfil não tem acesso ao Marketing." }); return false; }
      return true;
    } catch { res.status(500).json({ error: "Não foi possível conferir a permissão." }); return false; }
  };

  // Opções para montar o público: origens e status existentes (só leads com e-mail válido).
  app.get("/api/email-campaigns/audience-options", requireUser, limiter, async (req: any, res: any) => {
    if (!supabaseService) return noDb(res);
    const tenantId = await resolveRequestedTenantId(req, res); if (!tenantId) return;
    try {
      const leads = await pagedLeads(supabaseService, tenantId);
      const count = (key: "source" | "status") => {
        const m = new Map<string, number>();
        for (const l of leads) if (cleanEmail(l.email)) m.set(String(l[key] ?? ""), (m.get(String(l[key] ?? "")) || 0) + 1);
        return [...m.entries()].sort((a, b) => b[1] - a[1]).map(([value, n]) => ({ value, count: n }));
      };
      const { data: smtp } = await supabaseService.from("app_settings").select("value").eq("tenant_id", tenantId).eq("key", "integracoes_smtp").maybeSingle();
      const t = smtp?.value;
      const own = !!(t?.smtpServer && t?.smtpUser && t?.smtpPass && String(t?.fromEmail || "").trim());
      const contar = (f: (l: any) => string) => { const m = new Map<string, number>(); for (const l of leads) if (cleanEmail(l.email)) { const k = f(l); if (k) m.set(k, (m.get(k) || 0) + 1); } return [...m.entries()].sort((a, b) => b[1] - a[1]).map(([value, n]) => ({ value, count: n })); };
      res.json({ sources: count("source"), statuses: count("status"), canais: contar((l) => canalDoLead(l)), campanhas: contar((l) => String(l.customFields?.utm_campaign ?? "")), sender: own ? { kind: "tenant", from: String(t.fromEmail) } : { kind: "platform" } });
    } catch (e: any) { res.status(500).json({ error: e?.message || "Falha ao ler os leads." }); }
  });

  // Pré-visualização: mostra como o e-mail fica (com nome de exemplo), sem enviar nada nem rastrear.
  app.post("/api/email-campaigns/preview", requireUser, previewLimiter ?? limiter, async (req: any, res: any) => {
    if (!supabaseService) return noDb(res);
    const tenantId = await resolveRequestedTenantId(req, res); if (!tenantId) return;
    if (!(await liberarMarketing(req, res, tenantId))) return;
    const subject = String(req.body?.subject || "").replace(/[\r\n]+/g, " ").trim().slice(0, 200);
    const conferido = conferirCorpo(req.body?.body);
    if (conferido.ok === false) return res.status(400).json({ error: conferido.erro });
    const body = conferido.corpo;
    const t = await tenantNameOf(tenantId);
    const mail = buildMail({ subject, body, name: "Maria da Silva", company: "Empresa Exemplo", tenantName: t.name, tenantColor: t.color, tenantLogo: t.logo, unsubUrl: "#" });
    res.json({ subject: mail.subject, html: mail.html });
  });

  // Confere o remetente (login no SMTP, sem enviar e-mail). Só dados não secretos.
  app.get("/api/email-campaigns/sender-check", requireUser, limiter, async (req: any, res: any) => {
    if (!supabaseService) return noDb(res);
    const tenantId = await resolveRequestedTenantId(req, res); if (!tenantId) return;
    res.json(await checkTenantSender(supabaseService, tenantId));
  });

  // Contatos de uma foto ou PDF digitalizado (o resto é lido no próprio navegador). Nada é gravado: só devolve a lista.
  app.post("/api/email-campaigns/ler-contatos", requireUser, limiter, async (req: any, res: any) => {
    if (!supabaseService) return noDb(res);
    const tenantId = await resolveRequestedTenantId(req, res); if (!tenantId) return;
    if (!(await liberarMarketing(req, res, tenantId))) return;
    const { mimeType, base64 } = req.body || {};
    if (typeof base64 !== "string" || !base64 || !TIPOS_PARA_IA.has(mimeType)) return res.status(400).json({ error: "Envie uma foto (JPG, PNG, WebP, HEIC) ou um PDF." });
    if (base64.length > MAX_BASE64) return res.status(413).json({ error: "Arquivo grande demais para a leitura por IA (máximo de 3 MB)." });
    try {
      const texto = lerArquivoComIA ? await lerArquivoComIA(tenantId, mimeType, base64, PEDIDO_A_IA) : null;
      if (texto === "sem_saldo") return res.status(402).json({ error: "Sem saldo de IA nesta empresa para ler a imagem." });
      if (texto === null) return res.status(503).json({ error: "A leitura de foto e PDF digitalizado precisa da IA, que não está disponível agora." });
      res.json({ contatos: contatosDaResposta(texto) });
    } catch (e: any) {
      console.error("[email-campaigns/ler-contatos]", e?.message);
      res.status(502).json({ error: "Não consegui ler esse arquivo agora. Tente de novo." });
    }
  });

  app.post("/api/email-campaigns/audience-preview", requireUser, limiter, async (req: any, res: any) => {
    if (!supabaseService) return noDb(res);
    const tenantId = await resolveRequestedTenantId(req, res); if (!tenantId) return;
    // Acrescentando pessoas a uma campanha: a conta mostra só quem ainda não está nela.
    const campanhaId = String(req.body?.campanhaId || "");
    if (campanhaId && !UUID.test(campanhaId)) return res.status(400).json({ error: "Campanha inválida." });
    try {
      const sel = await resolveAudience(supabaseService, tenantId, parseAudience(req.body?.audience));
      const { novos, jaNaCampanha } = separarNovos(sel.rows, campanhaId ? await destinatariosDe(tenantId, campanhaId) : []);
      res.json({ total: novos.length, jaNaCampanha, semEmail: sel.semEmail, descadastrados: sel.descadastrados, repetidos: sel.repetidos, excluidos: sel.excluidos, sample: novos.slice(0, 200).map((r) => ({ name: r.name, email: r.email })) });
    } catch (e: any) { res.status(500).json({ error: e?.message || "Falha ao calcular o público." }); }
  });

  const destinatariosDe = (tenantId: string, campanhaId: string) =>
    pagedTable(supabaseService, "email_campaign_recipients", "email", tenantId, (q) => q.eq("campaign_id", campanhaId).order("id", { ascending: true }));

  app.get("/api/email-campaigns", requireUser, limiter, async (req: any, res: any) => {
    if (!supabaseService) return noDb(res);
    const tenantId = await resolveRequestedTenantId(req, res); if (!tenantId) return;
    const colunas = "id, name, subject, status, total, sent, failed, sender, created_at, started_at, finished_at, sem_rastreio:audience->semRastreio, reaberta:audience->reaberta";
    // Colunas novas (métricas e agendamento) podem ainda não existir no banco: tenta com tudo e vai tirando.
    let data: any[] | null = null; let error: any = null;
    for (const extra of [", opened, clicked, agendada_para, subject_b", ", opened, clicked, agendada_para", ", opened, clicked", ""]) {
      ({ data, error } = await supabaseService.from("email_campaigns").select(`${colunas}${extra}`).eq("tenant_id", tenantId).neq("status", "deleted").not("name", "like", "[Sequência] %").order("created_at", { ascending: false }).limit(50));
      if (!error || !/opened|clicked|agendada_para|subject_b/i.test(error.message)) break;
    }
    if (error) return res.status(500).json({ error: error.message });
    res.json({ campaigns: data || [] });
  });

  // Cria a campanha e congela a lista de destinatários.
  app.post("/api/email-campaigns", requireUser, limiter, async (req: any, res: any) => {
    if (!supabaseService) return noDb(res);
    const tenantId = await resolveRequestedTenantId(req, res); if (!tenantId) return;
    if (!(await liberarMarketing(req, res, tenantId))) return;
    const name = String(req.body?.name || "").trim().slice(0, 120);
    const subject = String(req.body?.subject || "").replace(/[\r\n]+/g, " ").trim().slice(0, 200);
    const conferido = conferirCorpo(req.body?.body);
    if (conferido.ok === false) return res.status(400).json({ error: conferido.erro });
    const body = conferido.corpo;
    if (!name || !subject || !body) return res.status(400).json({ error: "Informe nome, assunto e mensagem." });
    const subjectB = String(req.body?.subjectB || "").replace(/[\r\n]+/g, " ").trim().slice(0, 200);
    const ab = !!subjectB && subjectB !== subject;
    const agendamento = parseAgendamento(req.body?.agendarPara, new Date(), req.body?.agendarHora);
    if (agendamento.ok === false) return res.status(400).json({ error: agendamento.erro });
    try {
      const aud = parseAudience(req.body?.audience);
      const sel = await resolveAudience(supabaseService, tenantId, aud);
      if (sel.rows.length === 0) return res.status(400).json({ error: "Nenhum destinatário com e-mail válido nesse público." });
      if (sel.rows.length > MAX_RECIPIENTS) return res.status(400).json({ error: `Público com ${sel.rows.length} pessoas; o máximo por campanha é ${MAX_RECIPIENTS}. Filtre por origem ou status.` });
      // a lista própria fica nos destinatários, não duplicada aqui; "semRastreio" = enviar sem contar aberturas e cliques
      const audience = { ...aud, manual: undefined, manualCount: aud.manual?.length || 0, ...(req.body?.rastrear === false ? { semRastreio: true } : {}) };
      const { data: camp, error } = await supabaseService.from("email_campaigns")
        .insert({ tenant_id: tenantId, name, subject, body, audience, total: sel.rows.length, status: "ready", created_by: req.user.id, ...(agendamento.quando ? { agendada_para: agendamento.quando } : {}), ...(ab ? { subject_b: subjectB } : {}) }).select("id").single();
      if (error && ab && /subject_b/i.test(error.message)) throw new Error("O teste A/B ainda não foi liberado no banco de dados (migração 20261130). Peça para a equipe técnica aplicar ou use um assunto só.");
      if (error) throw new Error(agendamento.quando && /agendada_para/i.test(error.message) ? "O agendamento ainda não foi liberado no banco de dados (migração 20261129). Peça para a equipe técnica aplicar ou envie agora." : error.message);
      for (let i = 0; i < sel.rows.length; i += 500) {
        const { error: e2 } = await supabaseService.from("email_campaign_recipients")
          .insert(sel.rows.slice(i, i + 500).map((r, j) => ({ ...r, campaign_id: camp.id, tenant_id: tenantId, ...(ab ? { variant: varianteDaPosicao(i + j) } : {}) })));
        if (e2) { await supabaseService.from("email_campaigns").delete().eq("id", camp.id); throw new Error(e2.message); }
      }
      res.json({ id: camp.id, total: sel.rows.length });
    } catch (e: any) { res.status(500).json({ error: e?.message || "Não foi possível criar a campanha." }); }
  });

  const loadCampaign = async (req: any, res: any, tenantId: string) => {
    const id = String(req.params.id || "");
    if (!UUID.test(id)) { res.status(400).json({ error: "Campanha inválida." }); return null; }
    const { data } = await supabaseService.from("email_campaigns").select("*").eq("id", id).eq("tenant_id", tenantId).maybeSingle();
    if (!data || data.status === "deleted") { res.status(404).json({ error: "Campanha não encontrada." }); return null; }
    return data;
  };

  const mailFor = async (camp: any, tenant: { name: string; color: string | null; logo?: string | null }, base: string, r: { id?: string; variant?: string | null; name?: string | null; company?: string | null; email: string }) =>
    ({ to: r.email, ...buildMail({ subject: r.variant === "b" && camp.subject_b ? camp.subject_b : camp.subject, body: camp.body, name: r.name, company: r.company, tenantName: tenant.name, tenantColor: tenant.color, tenantLogo: tenant.logo, utmCampanha: camp.name, unsubUrl: optoutUrl(base, camp.tenant_id, r.email) , track: r.id && !camp.audience?.semRastreio ? { base, rid: r.id } : undefined }),
      headers: { "List-Unsubscribe": `<${optoutUrl(base, camp.tenant_id, r.email)}>`, "List-Unsubscribe-Post": "List-Unsubscribe=One-Click" }, replyToEmpresa: true, deParte: tenant.name });

  const tenantNameOf = async (tenantId: string) => {
    const { data } = await supabaseService.from("tenants").select("name, primary_color").eq("id", tenantId).maybeSingle();
    let logo: string | null = null;
    try { const { data: emp } = await supabaseService.from("app_settings").select("value").eq("tenant_id", tenantId).eq("key", "empresa_dados").maybeSingle(); logo = logoSegura(emp?.value?.logoUrl); } catch { /* sem logo */ }
    return { name: String(data?.name || "nossa equipe"), color: (data?.primary_color as string | null) || null, logo };
  };

  // Teste: manda UM e-mail só para quem está logado (nunca para outra pessoa).
  app.post("/api/email-campaigns/:id/test", requireUser, limiter, async (req: any, res: any) => {
    if (!supabaseService) return noDb(res);
    const tenantId = await resolveRequestedTenantId(req, res); if (!tenantId) return;
    if (!(await liberarMarketing(req, res, tenantId))) return;
    const camp = await loadCampaign(req, res, tenantId); if (!camp) return;
    const to = cleanEmail(req.user?.email);
    if (!to) return res.status(400).json({ error: "Sua conta não tem e-mail válido para receber o teste." });
    try {
      // O teste é a mesma mensagem do disparo (links e contagem iguais), para o que chegar no teste valer para o envio.
      // O identificador é inventado: nada é contado.
      const mail = await mailFor(camp, await tenantNameOf(tenantId), baseUrl(req), { id: crypto.randomUUID(), name: "Nome de Teste", company: "Empresa de Teste", email: to });
      mail.subject = `[TESTE] ${mail.subject}`;
      const r = await sendTenantEmail(supabaseService, tenantId, mail);
      res.json({ ok: true, to, via: r.via, resposta: r.response });
    } catch (e: any) { res.status(502).json({ error: `Não foi possível enviar: ${String(e?.message || e).slice(0, 200)}` }); }
  });

  /**
   * Quantos e-mails a empresa ainda pode enviar agora: teto das últimas 24h e, no SMTP próprio, ritmo por hora (protege a
   * reputação do remetente e da plataforma). `porHora` vem preenchido quando quem segurou foi o ritmo.
   */
  const cotaRestante = async (db: any, tenantId: string): Promise<{ restante: number; limite: number; proprio: boolean; porHora?: number }> => {
    const { data: smtp } = await db.from("app_settings").select("value").eq("tenant_id", tenantId).eq("key", "integracoes_smtp").maybeSingle();
    const t = smtp?.value;
    const proprio = !!(t?.smtpServer && t?.smtpUser && t?.smtpPass && String(t?.fromEmail || "").trim());
    const limite = proprio ? COTA_DIARIA_SMTP_PROPRIO : COTA_DIARIA_SMTP_PLATAFORMA;
    const { count } = await db.from("email_campaign_recipients").select("id", { count: "exact", head: true }).eq("tenant_id", tenantId).eq("status", "sent").gte("sent_at", new Date(Date.now() - 24 * 3600_000).toISOString());
    let audiencias: unknown[] = [];
    try {
      const { data } = await db.from("email_campaigns").select("audience").eq("tenant_id", tenantId).not("audience->reenvios", "is", null).limit(500);
      audiencias = (data || []).map((c: any) => c.audience);
    } catch (e: any) { console.warn("[email cota] reenvios:", e?.message); }
    const noDia = Math.max(0, limite - (count || 0) - somarReenvios(audiencias));
    if (!proprio) return { restante: noDia, limite, proprio };
    const porHora = lerPorHora(t.porHora);
    const { count: ultimaHora } = await db.from("email_campaign_recipients").select("id", { count: "exact", head: true }).eq("tenant_id", tenantId).eq("status", "sent").gte("sent_at", new Date(Date.now() - 3600_000).toISOString());
    const naHora = Math.max(0, porHora - (ultimaHora || 0) - somarNaHora(audiencias));
    return { restante: Math.min(noDia, naHora), limite, proprio, ...(naHora === 0 && noDia > 0 ? { porHora } : {}) };
  };

  registrarSequencias(app, { requireUser, resolveRequestedTenantId, limiter, supabaseService }, { liberarMarketing, cotaRestante, tenantNameOf, baseUrl });

  type ResultadoLote = { done: boolean; status: string; pending: number; sent: number; failed: number; total: number; cota?: { limite: number; proprio: boolean; porHora?: number }; aguardando?: boolean };

  /** Envia o próximo lote de uma campanha (usado pelo navegador e pela rotina automática). */
  const processarLote = async (camp: any, tenantId: string, base: string): Promise<ResultadoLote> => {
    if (camp.status === "cancelled" || camp.status === "deleted") return { done: true, status: camp.status, pending: 0, sent: camp.sent, failed: camp.failed, total: camp.total };
    const started = Date.now();
    const db = supabaseService;
    // Lotes que travaram (função interrompida) voltam para a fila.
    await db.from("email_campaign_recipients").update({ status: "pending", claimed_at: null })
      .eq("campaign_id", camp.id).eq("status", "sending").lt("claimed_at", new Date(Date.now() - STALE_CLAIM_MS).toISOString());
    const cota = await cotaRestante(db, tenantId);
    const tamanho = Math.min(BATCH_SIZE, cota.restante);
    let claimed: any[] = [];
    if (tamanho > 0) {
      // Quem espera nova tentativa fica com `claimed_at` no futuro até chegar a hora.
      const { data: cand } = await db.from("email_campaign_recipients").select("id").eq("campaign_id", camp.id).eq("status", "pending").or(`claimed_at.is.null,claimed_at.lt.${new Date().toISOString()}`).limit(tamanho);
      const ids = (cand || []).map((r: any) => r.id);
      if (ids.length) {
        const { data } = await db.from("email_campaign_recipients").update({ status: "sending", claimed_at: new Date().toISOString() })
          .in("id", ids).eq("status", "pending").select("id, email, name, company, variant, error");
        claimed = data || [];
      }
    }
    if (camp.status === "ready") await db.from("email_campaigns").update({ status: "sending", started_at: new Date().toISOString() }).eq("id", camp.id);

    const [tenant, optouts] = await Promise.all([tenantNameOf(tenantId), optoutSet(db, tenantId)]);
    let via: string | null = null;
    const queue = [...claimed];
    let adiarAte: string | null = null; // o servidor avisou que passou do limite: a campanha inteira espera
    const worker = async () => {
      for (let r = queue.shift(); r; r = queue.shift()) {
        if (adiarAte || Date.now() - started > TIME_BUDGET_MS) { // sem tempo ou no limite: devolve para a fila
          await db.from("email_campaign_recipients").update({ status: "pending", claimed_at: null }).eq("id", r.id);
          continue;
        }
        if (optouts.has(r.email)) { await db.from("email_campaign_recipients").update({ status: "skipped", error: "descadastrado" }).eq("id", r.id); continue; }
        try {
          const out = await sendTenantEmail(db, tenantId, await mailFor(camp, tenant, base, r));
          via = out.via;
          await db.from("email_campaign_recipients").update({ status: "sent", sent_at: new Date().toISOString(), error: null }).eq("id", r.id);
        } catch (e: any) {
          const outra = ehEnderecoInexistente(e?.message || e) ? null : novaTentativa(e, r.error);
          if (outra) {
            if (outra.tipo === "limite") adiarAte = outra.depois;
            await db.from("email_campaign_recipients").update({ status: "pending", error: outra.texto, claimed_at: outra.depois }).eq("id", r.id);
          } else {
            await db.from("email_campaign_recipients").update({ status: "failed", error: String(e?.message || e).slice(0, 300) }).eq("id", r.id);
            if (ehEnderecoInexistente(e?.message || e)) await bloquearEnderecoInexistente(db, tenantId, r.email);
          }
        }
        if (queue.length && !adiarAte && PAUSA_ENTRE_ENVIOS_MS > 0) await new Promise((ok) => setTimeout(ok, PAUSA_ENTRE_ENVIOS_MS));
      }
    };
    await Promise.all(Array.from({ length: CONCURRENCY }, worker));
    if (adiarAte) await db.from("email_campaign_recipients").update({ claimed_at: adiarAte }).eq("campaign_id", camp.id).eq("status", "pending");

    const count = async (status: string) => (await db.from("email_campaign_recipients").select("id", { count: "exact", head: true }).eq("campaign_id", camp.id).eq("status", status)).count || 0;
    const [sent, failed, pending, sending] = await Promise.all([count("sent"), count("failed"), count("pending"), count("sending")]);
    const done = pending === 0 && sending === 0;
    // Nada para pegar agora (esperando nova tentativa ou outra rotina está enviando): o navegador para de pedir.
    const prontos = done ? 0 : (await db.from("email_campaign_recipients").select("id", { count: "exact", head: true }).eq("campaign_id", camp.id).eq("status", "pending").or(`claimed_at.is.null,claimed_at.lt.${new Date().toISOString()}`)).count || 0;
    await db.from("email_campaigns").update({
      sent, failed, ...(via ? { sender: via } : {}), ...(done ? { status: "done", finished_at: new Date().toISOString() } : {}),
    }).eq("id", camp.id).neq("status", "cancelled").neq("status", "deleted");
    return { done, status: done ? "done" : "sending", pending: pending + sending, sent, failed, total: camp.total, ...(tamanho === 0 && !done ? { cota: { limite: cota.limite, proprio: cota.proprio, ...(cota.porHora ? { porHora: cota.porHora } : {}) } } : {}), ...(!done && prontos === 0 ? { aguardando: true } : {}) };
  };

  // Envia o próximo lote. O navegador chama de novo até `pending` chegar a 0 (pode fechar e retomar depois).
  app.post("/api/email-campaigns/:id/send-batch", requireUser, limiter, async (req: any, res: any) => {
    if (!supabaseService) return noDb(res);
    const tenantId = await resolveRequestedTenantId(req, res); if (!tenantId) return;
    if (!(await liberarMarketing(req, res, tenantId))) return;
    const camp = await loadCampaign(req, res, tenantId); if (!camp) return;
    if (camp.audience?.pausada) { // pedir o envio é retomar
      const { pausada: _, ...resto } = camp.audience;
      camp.audience = resto;
      await supabaseService.from("email_campaigns").update({ audience: resto }).eq("id", camp.id);
    }
    try { res.json(await processarLote(camp, tenantId, baseUrl(req))); }
    catch (e: any) { res.status(500).json({ error: e?.message || "Falha no envio." }); }
  });

  /** Aceita o CRON_SECRET (Vercel Cron) ou o segredo que o próprio banco gerou para o agendamento dele (cron_segredos). */
  /**
   * Rotina automática (agendamento do banco a cada 5 minutos e Vercel Cron diário): continua sozinha as campanhas que
   * ficaram "enviando" — aba fechada, nova tentativa, ritmo por hora ou cota liberada — e envia as agendadas e sequências.
   */
  app.get("/api/email-campaigns/cron/continuar", async (req: any, res: any) => {
    if (!supabaseService || !(await cronAutorizado(req, supabaseService))) return res.status(401).json({ error: "Não autorizado." });
    const inicio = Date.now();
    const { data: emAndamento } = await supabaseService.from("email_campaigns").select("*").eq("status", "sending").order("started_at", { ascending: true }).limit(100);
    // Agendadas cuja data chegou também saem aqui.
    const { data: agendadas } = await supabaseService.from("email_campaigns").select("*").eq("status", "ready").not("agendada_para", "is", null).lte("agendada_para", new Date().toISOString()).order("agendada_para", { ascending: true }).limit(20);
    const campanhas = [...(emAndamento || []).filter((c: any) => !c.audience?.pausada).slice(0, 20), ...(agendadas || [])];
    let lotes = 0;
    for (const camp of campanhas || []) {
      if (Date.now() - inicio > 45_000) break;
      try { await processarLote(camp, camp.tenant_id, (process.env.PUBLIC_APP_URL || `https://${req.get("host")}`).replace(/\/+$/, "")); lotes++; } catch (e: any) { console.warn("[email cron]", camp.id, e?.message); }
    }
    let sequencias: any = null;
    try { await inscreverAutomaticos(supabaseService); } catch (e: any) { console.warn("[sequências auto]", e?.message); }
    // Sequências só em horário comercial ampliado (8h às 20h de Brasília); só o que é marcado em minutos sai a qualquer hora.
    const horaBR = (new Date().getUTCHours() + 21) % 24;
    try { sequencias = await processarSequencias(supabaseService, (process.env.PUBLIC_APP_URL || `https://${req.get("host")}`).replace(/\/+$/, ""), { cotaRestante, tenantNameOf }, { orcamentoMs: Math.max(5_000, 50_000 - (Date.now() - inicio)), foraDoHorario: horaBR < 8 || horaBR >= 20 }); } catch (e: any) { console.warn("[sequências cron]", e?.message); }
    res.json({ campanhas: (campanhas || []).length, lotes, sequencias });
  });

  // Pausar vale também para a rotina automática; volta ao pedir o envio de novo (Retomar).
  app.post("/api/email-campaigns/:id/pausar", requireUser, limiter, async (req: any, res: any) => {
    if (!supabaseService) return noDb(res);
    const tenantId = await resolveRequestedTenantId(req, res); if (!tenantId) return;
    if (!(await liberarMarketing(req, res, tenantId))) return;
    const camp = await loadCampaign(req, res, tenantId); if (!camp) return;
    if (camp.status !== "sending" && camp.status !== "ready") return res.status(409).json({ error: "Não há envio em andamento." });
    const { error } = await supabaseService.from("email_campaigns").update({ audience: { ...(camp.audience || {}), pausada: true } }).eq("id", camp.id);
    if (error) return res.status(500).json({ error: error.message });
    res.json({ ok: true });
  });

  app.post("/api/email-campaigns/:id/cancel", requireUser, limiter, async (req: any, res: any) => {
    if (!supabaseService) return noDb(res);
    const tenantId = await resolveRequestedTenantId(req, res); if (!tenantId) return;
    if (!(await liberarMarketing(req, res, tenantId))) return;
    const camp = await loadCampaign(req, res, tenantId); if (!camp) return;
    await supabaseService.from("email_campaign_recipients").update({ status: "skipped", error: "campanha cancelada" }).eq("campaign_id", camp.id).in("status", ["pending", "sending"]);
    await supabaseService.from("email_campaigns").update({ status: "cancelled", finished_at: new Date().toISOString() }).eq("id", camp.id);
    res.json({ ok: true });
  });

  /** Põe os envios que falharam de volta na fila (para tentar de novo) e reabre a campanha. */
  app.post("/api/email-campaigns/:id/retry-failed", requireUser, limiter, async (req: any, res: any) => {
    if (!supabaseService) return noDb(res);
    const tenantId = await resolveRequestedTenantId(req, res); if (!tenantId) return;
    if (!(await liberarMarketing(req, res, tenantId))) return;
    const camp = await loadCampaign(req, res, tenantId); if (!camp) return;
    if (camp.status === "cancelled") return res.status(409).json({ error: "Campanha cancelada." });
    const { data } = await supabaseService.from("email_campaign_recipients").update({ status: "pending", error: null, claimed_at: null }).eq("campaign_id", camp.id).eq("status", "failed").select("id");
    const n = data?.length || 0;
    if (n > 0) await supabaseService.from("email_campaigns").update({ status: "sending", failed: 0 }).eq("id", camp.id);
    res.json({ requeued: n });
  });

  /** Lista de quem pediu para não receber e-mails (descadastrados), mais recentes primeiro. */
  app.get("/api/email-campaigns/descadastros", requireUser, limiter, async (req: any, res: any) => {
    if (!supabaseService) return noDb(res);
    const tenantId = await resolveRequestedTenantId(req, res); if (!tenantId) return;
    try { // em páginas: o banco devolve no máximo 1000 linhas por consulta
      const ler = (cols: string) => pagedTable(supabaseService, "email_optouts", cols, tenantId, (q) => q.order("created_at", { ascending: false }).order("email", { ascending: true }));
      let itens: any[];
      try { itens = await ler("email, created_at, motivo"); } catch (e: any) { if (!/motivo/i.test(String(e?.message))) throw e; itens = await ler("email, created_at"); }
      res.json({ itens });
    } catch (e: any) { res.status(500).json({ error: e?.message || "Falha ao ler os descadastrados." }); }
  });

  /** Bloqueia um e-mail à mão (ex.: alguém reclamou por outro canal). Não existe "desbloquear": quem saiu da lista só volta se pedir ao próprio remetente. */
  app.post("/api/email-campaigns/descadastros", requireUser, limiter, async (req: any, res: any) => {
    if (!supabaseService) return noDb(res);
    const tenantId = await resolveRequestedTenantId(req, res); if (!tenantId) return;
    if (!(await liberarMarketing(req, res, tenantId))) return;
    const email = cleanEmail(req.body?.email);
    if (!email) return res.status(400).json({ error: "Informe um e-mail válido." });
    const { error } = await supabaseService.from("email_optouts").upsert({ tenant_id: tenantId, email }, { onConflict: "tenant_id,email", ignoreDuplicates: true });
    if (error) return res.status(500).json({ error: error.message });
    res.json({ ok: true, email });
  });

  /** Texto de uma campanha já criada (para duplicar). */
  // Reenvio para quem não abriu nem clicou: cria uma campanha nova (pronta para disparar) com esse grupo, e assunto opcionalmente novo.
  app.post(["/api/email-campaigns/:id/reenviar-nao-abriram", "/api/email-campaigns/:id/reenviar-clicaram"], requireUser, limiter, async (req: any, res: any) => {
    if (!supabaseService) return noDb(res);
    const tenantId = await resolveRequestedTenantId(req, res); if (!tenantId) return;
    if (!(await liberarMarketing(req, res, tenantId))) return;
    const camp = await loadCampaign(req, res, tenantId); if (!camp) return;
    if (camp.status !== "done") return res.status(400).json({ error: "Só dá para reenviar depois que a campanha terminar." });
    const subject = String(req.body?.subject || "").replace(/[\r\n]+/g, " ").trim().slice(0, 200) || camp.subject;
    const conferido = conferirCorpo(req.body?.body);
    if (conferido.ok === false) return res.status(400).json({ error: conferido.erro });
    const corpo = conferido.corpo || camp.body;
    try {
      const todos = await pagedTable(supabaseService, "email_campaign_recipients", "lead_id, email, name, company, status, open_count, click_count", tenantId, (q) => q.eq("campaign_id", camp.id).eq("status", "sent"));
      const optouts = await optoutSet(supabaseService, tenantId);
      const clicaram = String(req.path).endsWith("/reenviar-clicaram");
      const rows = clicaram ? selecionarClicaram(todos, optouts) : selecionarNaoAbriram(todos, optouts);
      if (rows.length === 0) return res.status(400).json({ error: clicaram ? "Ninguém clicou em links dessa campanha ainda." : "Todo mundo que recebeu já abriu ou clicou (ou saiu da lista)." });
      const { data: nova, error } = await supabaseService.from("email_campaigns")
        .insert({ tenant_id: tenantId, name: `${camp.name} (${clicaram ? "follow-up" : "reenvio"})`.slice(0, 120), subject, body: corpo, audience: { reenvioDe: camp.id, grupo: clicaram ? "clicaram" : "nao_abriram" }, total: rows.length, status: "ready", created_by: req.user.id }).select("id").single();
      if (error) throw new Error(error.message);
      for (let i = 0; i < rows.length; i += 500) {
        const { error: e2 } = await supabaseService.from("email_campaign_recipients").insert(rows.slice(i, i + 500).map((r) => ({ ...r, campaign_id: nova.id, tenant_id: tenantId })));
        if (e2) { await supabaseService.from("email_campaigns").delete().eq("id", nova.id); throw new Error(e2.message); }
      }
      res.json({ id: nova.id, total: rows.length });
    } catch (e: any) { res.status(500).json({ error: e?.message || "Não foi possível criar o reenvio." }); }
  });

  // Resultado do teste A/B: enviados, aberturas e cliques de cada assunto.
  app.get("/api/email-campaigns/:id/ab", requireUser, limiter, async (req: any, res: any) => {
    if (!supabaseService) return noDb(res);
    const tenantId = await resolveRequestedTenantId(req, res); if (!tenantId) return;
    const camp = await loadCampaign(req, res, tenantId); if (!camp) return;
    if (!camp.subject_b) return res.json({ ab: false });
    try {
      const rows = await pagedTable(supabaseService, "email_campaign_recipients", "variant, status, open_count, click_count", tenantId, (q) => q.eq("campaign_id", camp.id));
      res.json({ ab: true, ...resumoAB(rows), assuntoA: camp.subject, assuntoB: camp.subject_b });
    } catch (e: any) { res.status(500).json({ error: e?.message || "Falha ao ler o resultado." }); }
  });

  app.get("/api/email-campaigns/:id", requireUser, limiter, async (req: any, res: any) => {
    if (!supabaseService) return noDb(res);
    const tenantId = await resolveRequestedTenantId(req, res); if (!tenantId) return;
    const camp = await loadCampaign(req, res, tenantId); if (!camp) return;
    res.json({ name: camp.name, subject: camp.subject, body: camp.body, ...(camp.subject_b ? { subjectB: camp.subject_b } : {}), ...(camp.audience?.semRastreio ? { rastrear: false } : {}) });
  });

  const ehDeSequencia = (camp: any) => String(camp.name).startsWith("[Sequência] ");

  // Editar a própria campanha (nome, assunto e conteúdo). Vale para o próximo envio ou reenvio; pessoas entram pela rota abaixo.
  app.put("/api/email-campaigns/:id", requireUser, limiter, async (req: any, res: any) => {
    if (!supabaseService) return noDb(res);
    const tenantId = await resolveRequestedTenantId(req, res); if (!tenantId) return;
    if (!(await liberarMarketing(req, res, tenantId))) return;
    const camp = await loadCampaign(req, res, tenantId); if (!camp) return;
    if (ehDeSequencia(camp)) return res.status(409).json({ error: "Edite os e-mails dessa sequência em Sequências." });
    if (camp.status === "sending") return res.status(409).json({ error: "A campanha está sendo enviada. Pause ou espere terminar para editar." });
    const name = String(req.body?.name || "").trim().slice(0, 120);
    const subject = String(req.body?.subject || "").replace(/[\r\n]+/g, " ").trim().slice(0, 200);
    const conferido = conferirCorpo(req.body?.body);
    if (conferido.ok === false) return res.status(400).json({ error: conferido.erro });
    if (!name || !subject || !conferido.corpo) return res.status(400).json({ error: "Informe nome, assunto e mensagem." });
    const mudancas: Record<string, unknown> = { name, subject, body: conferido.corpo };
    if (camp.subject_b !== undefined && req.body?.subjectB !== undefined) {
      const b = String(req.body.subjectB || "").replace(/[\r\n]+/g, " ").trim().slice(0, 200);
      mudancas.subject_b = b && b !== subject ? b : null;
    }
    if (typeof req.body?.rastrear === "boolean") mudancas.audience = { ...(camp.audience || {}), semRastreio: !req.body.rastrear };
    const { error } = await supabaseService.from("email_campaigns").update(mudancas).eq("id", camp.id).neq("status", "sending");
    if (error) return res.status(500).json({ error: error.message });
    res.json({ ok: true });
  });

  // Acrescentar pessoas a uma campanha que já existe. Nada é enviado aqui: elas entram na fila. Campanha já enviada (ou
  // cancelada) volta a "pronta" sem agendamento, e o disparo seguinte sai só para quem está na fila.
  app.post("/api/email-campaigns/:id/destinatarios", requireUser, limiter, async (req: any, res: any) => {
    if (!supabaseService) return noDb(res);
    const tenantId = await resolveRequestedTenantId(req, res); if (!tenantId) return;
    if (!(await liberarMarketing(req, res, tenantId))) return;
    const camp = await loadCampaign(req, res, tenantId); if (!camp) return;
    if (ehDeSequencia(camp)) return res.status(409).json({ error: "Inclua pessoas dessa sequência em Sequências." });
    if (camp.status === "sending") return res.status(409).json({ error: "A campanha está sendo enviada. Espere terminar para acrescentar pessoas." });
    try {
      const sel = await resolveAudience(supabaseService, tenantId, parseAudience(req.body?.audience));
      const atuais = await destinatariosDe(tenantId, camp.id);
      const { novos, jaNaCampanha } = separarNovos(sel.rows, atuais);
      if (!novos.length) return res.status(400).json({ error: jaNaCampanha ? "Todas essas pessoas já estão na campanha. Para mandar de novo, use Reenviar." : "Nenhum destinatário novo com e-mail válido." });
      const total = atuais.length + novos.length;
      if (total > MAX_RECIPIENTS) return res.status(400).json({ error: `A campanha ficaria com ${total} pessoas; o máximo é ${MAX_RECIPIENTS}.` });
      const inseridos: string[] = [];
      for (let i = 0; i < novos.length; i += 500) {
        const { data, error } = await supabaseService.from("email_campaign_recipients")
          .insert(novos.slice(i, i + 500).map((r, j) => ({ ...r, campaign_id: camp.id, tenant_id: tenantId, status: "pending", ...(camp.subject_b ? { variant: varianteDaPosicao(atuais.length + i + j) } : {}) }))).select("id");
        if (error) { // tudo ou nada
          for (let k = 0; k < inseridos.length; k += 200) await supabaseService.from("email_campaign_recipients").delete().in("id", inseridos.slice(k, k + 200));
          throw new Error(error.message);
        }
        inseridos.push(...(data || []).map((r: any) => r.id));
      }
      const { error: e1 } = await supabaseService.from("email_campaigns").update({ total }).eq("id", camp.id);
      if (e1) throw new Error(e1.message);
      // Só reabre quem já tinha terminado (confere no banco: a rotina automática pode ter terminado agora há pouco).
      // O agendamento antigo sai: com a data no passado, a rotina dispararia sozinha.
      const { error: e2 } = await supabaseService.from("email_campaigns")
        .update({ status: "ready", finished_at: null, audience: { ...(camp.audience || {}), pausada: false, reaberta: true }, ...(camp.agendada_para !== undefined ? { agendada_para: null } : {}) })
        .eq("id", camp.id).in("status", ["done", "cancelled"]);
      if (e2) throw new Error(e2.message);
      res.json({ adicionados: novos.length, jaNaCampanha, total });
    } catch (e: any) { res.status(500).json({ error: e?.message || "Não foi possível acrescentar as pessoas." }); }
  });

  // Excluir: sai da lista e o que não foi enviado não sai. O histórico fica guardado (limite diário e descadastros).
  app.delete("/api/email-campaigns/:id", requireUser, limiter, async (req: any, res: any) => {
    if (!supabaseService) return noDb(res);
    const tenantId = await resolveRequestedTenantId(req, res); if (!tenantId) return;
    if (!(await liberarMarketing(req, res, tenantId))) return;
    const camp = await loadCampaign(req, res, tenantId); if (!camp) return;
    if (ehDeSequencia(camp)) return res.status(409).json({ error: "Exclua a sequência em Sequências." });
    const { error } = await supabaseService.from("email_campaigns").update({ status: "deleted", finished_at: camp.finished_at ?? new Date().toISOString() }).eq("id", camp.id);
    if (error) return res.status(500).json({ error: error.message });
    await supabaseService.from("email_campaign_recipients").update({ status: "skipped", error: "campanha excluída" }).eq("campaign_id", camp.id).in("status", ["pending", "sending"]);
    res.json({ ok: true });
  });

  // Reenviar a própria campanha, sem criar outra: as pessoas escolhidas voltam para a fila.
  app.post("/api/email-campaigns/:id/reenviar", requireUser, limiter, async (req: any, res: any) => {
    if (!supabaseService) return noDb(res);
    const tenantId = await resolveRequestedTenantId(req, res); if (!tenantId) return;
    if (!(await liberarMarketing(req, res, tenantId))) return;
    const camp = await loadCampaign(req, res, tenantId); if (!camp) return;
    if (ehDeSequencia(camp)) return res.status(409).json({ error: "E-mails de sequência são enviados em Sequências." });
    const quem = String(req.body?.quem || "") as QuemReenviar;
    if (!QUEM_REENVIAR.includes(quem)) return res.status(400).json({ error: "Escolha para quem reenviar." });
    if (camp.status === "ready") return res.status(409).json({ error: "Esta campanha ainda não foi enviada: use Disparar." });
    if (camp.status === "sending") return res.status(409).json({ error: "A campanha ainda está sendo enviada. Espere terminar ou retome o envio." });
    const emails = Array.isArray(req.body?.emails) ? req.body.emails.slice(0, MAX_RECIPIENTS).map(String) : [];
    try {
      const todos = await pagedTable(supabaseService, "email_campaign_recipients", "id, email, status, sent_at, open_count, click_count", tenantId, (q) => q.eq("campaign_id", camp.id).order("id", { ascending: true }));
      const rows = selecionarParaReenvio(todos, quem, emails, await optoutSet(supabaseService, tenantId));
      if (!rows.length) return res.status(400).json({ error: "Ninguém desse grupo pode receber de novo (ou saiu da lista)." });
      const agora = Date.now();
      const jaContavam = rows.filter((r: any) => r.status === "sent" && agora - Date.parse(r.sent_at) < 24 * 3600_000).length;
      const reenvios = [...(Array.isArray(camp.audience?.reenvios) ? camp.audience.reenvios : []).filter((r: any) => agora - Date.parse(r?.quando) < 24 * 3600_000),
        ...(jaContavam ? [{ quando: new Date(agora).toISOString(), qtd: jaContavam, naHora: rows.filter((r: any) => r.status === "sent" && agora - Date.parse(r.sent_at) < 3600_000).length }] : [])];
      // Primeiro registra o que continua contando no limite; só depois devolve para a fila.
      const rastreio = typeof req.body?.rastrear === "boolean" ? { semRastreio: !req.body.rastrear } : {};
      const { error: e1 } = await supabaseService.from("email_campaigns").update({ audience: { ...(camp.audience || {}), reenvios, pausada: false, ...rastreio } }).eq("id", camp.id);
      if (e1) throw new Error(e1.message);
      for (let i = 0; i < rows.length; i += 200) {
        const { error: e2 } = await supabaseService.from("email_campaign_recipients").update({ status: "pending", error: null, claimed_at: null }).in("id", rows.slice(i, i + 200).map((r: any) => r.id));
        if (e2) throw new Error(e2.message);
      }
      const contar = async (status: string) => (await supabaseService.from("email_campaign_recipients").select("id", { count: "exact", head: true }).eq("campaign_id", camp.id).eq("status", status)).count || 0;
      const [sent, failed] = await Promise.all([contar("sent"), contar("failed")]);
      // Assunto trocado no reenvio vale para todos (e encerra o teste A/B, que tinha dois).
      const novo = String(req.body?.subject || "").replace(/[\r\n]+/g, " ").trim().slice(0, 200);
      const troca = novo && novo !== camp.subject ? { subject: novo, ...(camp.subject_b ? { subject_b: null } : {}) } : {};
      const { error: e3 } = await supabaseService.from("email_campaigns").update({ status: "sending", sent, failed, finished_at: null, ...(camp.agendada_para ? { agendada_para: null } : {}), ...troca }).eq("id", camp.id);
      if (e3) throw new Error(e3.message);
      res.json({ requeued: rows.length });
    } catch (e: any) { res.status(500).json({ error: e?.message || "Não foi possível reenviar." }); }
  });

  // Quem recebeu e o que fez (abriu/clicou): base da planilha para o time comercial ligar para quem se interessou.
  app.get("/api/email-campaigns/:id/engajamento", requireUser, limiter, async (req: any, res: any) => {
    if (!supabaseService) return noDb(res);
    const tenantId = await resolveRequestedTenantId(req, res); if (!tenantId) return;
    const camp = await loadCampaign(req, res, tenantId); if (!camp) return;
    try {
      let linhas: any[];
      try { linhas = await pagedTable(supabaseService, "email_campaign_recipients", "email, name, status, error, sent_at, open_count, click_count, opened_at, clicked_at", tenantId, (q) => q.eq("campaign_id", camp.id)); }
      catch (e: any) { if (!/open_count|click_count|opened_at|clicked_at/i.test(String(e?.message))) throw e; linhas = await pagedTable(supabaseService, "email_campaign_recipients", "email, name, status", tenantId, (q) => q.eq("campaign_id", camp.id)); }
      res.json({ linhas });
    } catch (e: any) { res.status(500).json({ error: e?.message || "Falha ao ler os destinatários." }); }
  });

  app.get("/api/email-campaigns/:id/failures", requireUser, limiter, async (req: any, res: any) => {
    if (!supabaseService) return noDb(res);
    const tenantId = await resolveRequestedTenantId(req, res); if (!tenantId) return;
    const camp = await loadCampaign(req, res, tenantId); if (!camp) return;
    const { data } = await supabaseService.from("email_campaign_recipients").select("email, error").eq("campaign_id", camp.id).eq("status", "failed").limit(50);
    res.json({ failures: data || [] });
  });

  // Descadastro público (link do e-mail e clique único do provedor de e-mail). Só grava o e-mail assinado pelo servidor.
  const optout = async (req: any, res: any) => {
    const t = String(req.query.t || ""), s = String(req.query.s || "");
    let email = "";
    try { email = cleanEmail(Buffer.from(String(req.query.e || ""), "base64url").toString("utf8")); } catch { /* inválido */ }
    const ok = !!supabaseService && UUID.test(t) && !!email && !!secret() && s.length === 32
      && crypto.timingSafeEqual(Buffer.from(s), Buffer.from(sign(t, email)));
    // GET só mostra a confirmação (antivírus/leitores de e-mail abrem links sozinhos e não podem descadastrar ninguém).
    if (ok && req.method === "GET") {
      const { data: tn } = await supabaseService!.from("tenants").select("primary_color").eq("id", t).maybeSingle();
      const btnColor = tn?.primary_color as string | null;
      return res.status(200).type("html").send(`<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Descadastro</title>
<body style="font-family:Arial,sans-serif;display:flex;min-height:100vh;align-items:center;justify-content:center;background:#f5f5f7;margin:0"><form method="post" style="background:#fff;padding:32px;border-radius:14px;max-width:420px;text-align:center">
<h2 style="margin:0 0 8px">Deixar de receber e-mails?</h2><p style="color:#6b7280;margin:0 0 18px">Confirme para sair desta lista.</p><button style="background:${safeColor(btnColor)};color:#fff;border:0;padding:12px 22px;border-radius:10px;font-weight:700;font-size:15px;cursor:pointer">Confirmar saída</button></form></body>`);
    }
    if (ok) await supabaseService.from("email_optouts").upsert({ tenant_id: t, email }, { onConflict: "tenant_id,email", ignoreDuplicates: true });
    res.status(ok ? 200 : 400).type("html").send(`<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Descadastro</title>
<body style="font-family:Arial,sans-serif;display:flex;min-height:100vh;align-items:center;justify-content:center;background:#f5f5f7;margin:0"><div style="background:#fff;padding:32px;border-radius:14px;max-width:420px;text-align:center">
<h2 style="margin:0 0 8px">${ok ? "Pronto, você saiu da lista" : "Link inválido"}</h2><p style="color:#6b7280;margin:0">${ok ? "Você não receberá mais e-mails desta empresa." : "Não foi possível confirmar este pedido. Responda o e-mail recebido pedindo para sair da lista."}</p></div></body>`);
  };
  /**
   * Rastreio de abertura (imagem de 1 pixel) e de clique (redirecionamento assinado). Só grava se a assinatura confere e
   * conta uma pessoa uma vez por campanha (aberturas/cliques repetidos só aumentam o contador do destinatário).
   * Aberturas são estimativas: alguns apps de e-mail baixam as imagens sozinhos e outros bloqueiam.
   */
  const registrar = async (rid: string, tipo: "open" | "click") => {
    if (!supabaseService || !UUID.test(rid)) return;
    try {
      const { data: r } = await supabaseService.from("email_campaign_recipients").select("campaign_id, sent_at, opened_at, clicked_at, open_count, click_count").eq("id", rid).maybeSingle();
      if (!r) return;
      // Antivírus e leitores de e-mail clicam em todos os links no instante em que o e-mail chega: clique em menos de 10 segundos do envio não é de uma pessoa.
      if (tipo === "click" && r.sent_at && Date.now() - Date.parse(r.sent_at) < CLIQUE_MIN_MS) return;
      const agora = new Date().toISOString();
      const primeiro = tipo === "open" ? !r.opened_at : !r.clicked_at;
      await supabaseService.from("email_campaign_recipients").update(tipo === "open"
        ? { open_count: (r.open_count || 0) + 1, ...(primeiro ? { opened_at: agora } : {}) }
        : { click_count: (r.click_count || 0) + 1, ...(primeiro ? { clicked_at: agora } : {}), ...(!r.opened_at ? { opened_at: agora, open_count: (r.open_count || 0) + 1 } : {}) }).eq("id", rid);
      const campo = tipo === "open" ? "opened" : "clicked";
      const abriuAgora = tipo === "click" && !r.opened_at;
      for (const [col, deve] of [[campo, primeiro], ["opened", abriuAgora]] as const) {
        if (!deve) continue;
        for (let i = 0; i < 4; i++) { // soma sem perder contagem quando duas pessoas abrem juntas
          const { data: c } = await supabaseService.from("email_campaigns").select(col).eq("id", r.campaign_id).maybeSingle();
          if (!c) break;
          const atual = (c as any)[col] || 0;
          const { data: ok } = await supabaseService.from("email_campaigns").update({ [col]: atual + 1 }).eq("id", r.campaign_id).eq(col, atual).select("id");
          if (ok && ok.length) break;
        }
      }
    } catch (e: any) { console.warn("[email rastreio]", e?.message); }
  };
  const igual = (a: string, b: string) => a.length === b.length && crypto.timingSafeEqual(Buffer.from(a), Buffer.from(b));

  app.get("/api/email/o/:rid.gif", async (req: any, res: any) => {
    const rid = String(req.params.rid || "");
    if (UUID.test(rid) && !!secret() && igual(String(req.query.s || ""), sigRastreio(rid))) await registrar(rid, "open");
    res.setHeader("Content-Type", "image/gif");
    res.setHeader("Cache-Control", "no-store, max-age=0");
    res.end(Buffer.from("R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7", "base64"));
  });

  app.get("/api/email/c/:rid", async (req: any, res: any) => {
    const rid = String(req.params.rid || "");
    let destino = "";
    try { destino = Buffer.from(String(req.query.u || ""), "base64url").toString("utf8"); } catch { /* inválido */ }
    const ok = UUID.test(rid) && /^https?:\/\//i.test(destino) && !!secret() && igual(String(req.query.s || ""), sigRastreio(rid, destino));
    if (!ok) return res.status(400).send("Link inválido.");
    await registrar(rid, "click");
    res.redirect(302, destino);
  });

  app.get("/api/email/optout", limiter, optout);
  app.post("/api/email/optout", limiter, optout);
}

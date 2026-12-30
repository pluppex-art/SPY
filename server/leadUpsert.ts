// Entrada de leads vinda de fora (checkout, formulario do site): NUNCA duplica e SEMPRE cai na etapa certa.
//  * se o telefone (ou e-mail) ja existe no sistema, o lead existente e so ATUALIZADO (campos vazios preenchidos,
//    nota nova, e a etapa so avanca — nunca volta);
//  * lead novo entra na etapa que combina com o momento (entrada / proposta enviada / ganho), nao tudo em "Novo Lead".
// Etapas vem do funil comercial ativo da empresa (crm_funis), reconhecidas pelo NOME; ids seguem getStageId.

import { randomUUID } from "crypto";
import type { SupabaseClient } from "@supabase/supabase-js";
import { getStageId } from "../src/lib/funnelIds.js";

export type Papel = "entrada" | "proposta" | "ganho";

export type Etapa = { stageId: string; pipelineId: "comercial" | "sdr"; status: string; funilId: string; indice: number; nome: string };

/** Todas as formas de escrever o mesmo numero: com/sem 55 e com/sem o 9 depois do DDD. */
export function phoneVariants(raw: unknown): string[] {
  let d = String(raw ?? "").replace(/\D/g, "");
  if (d.length >= 12 && d.startsWith("55")) d = d.slice(2);
  if (d.length < 10) return d.length >= 8 ? [d] : [];
  const out = new Set<string>([d]);
  if (d.length === 11 && d[2] === "9") out.add(d.slice(0, 2) + d.slice(3));
  if (d.length === 10) out.add(d.slice(0, 2) + "9" + d.slice(2));
  for (const v of [...out]) out.add("55" + v);
  return [...out];
}

const REGEX: Record<Papel, RegExp[]> = {
  entrada: [/novo/i],
  proposta: [/proposta/i, /negocia/i, /follow/i],
  ganho: [/ganh[oa]/i, /fechad/i],
};

function statusDaEtapa(nome: string): string {
  const n = nome.toLowerCase();
  if (n.includes("ganh") || n.includes("fechad")) return "Fechado";
  if (n.includes("desqualific")) return "Desqualificado";
  if (n.includes("perdid")) return "Perdido";
  return /novo/.test(n) ? "Novo" : "Em Aberto";
}

async function funilComercial(db: SupabaseClient, tenantId: string, funilId?: string): Promise<{ id: string; nomes: string[] } | null> {
  const { data } = await db.from("crm_funis").select("id,tipo,etapas,etapas_config,ativo,created_at")
    .eq("tenant_id", tenantId).like("tipo", "comercial%").order("created_at", { ascending: true }).limit(10);
  const f = (data || []).find((x: any) => (!funilId || x.id === funilId) && x.ativo !== false && !String(x.tipo).includes("arquivado")) as any;
  if (!f) return null;
  const nomes: string[] = Array.isArray(f.etapas_config) && f.etapas_config.length > 0 ? f.etapas_config.map((e: any) => String(e.nome)) : (Array.isArray(f.etapas) ? f.etapas.map(String) : []);
  return nomes.length ? { id: f.id, nomes } : null;
}

/** Etapa do funil comercial da empresa que combina com o papel; sem funil, cai no padrao (status sem etapa). */
export async function etapaPorPapel(db: SupabaseClient, tenantId: string, papel: Papel, funilId?: string): Promise<Etapa | null> {
  const f = await funilComercial(db, tenantId, funilId);
  if (!f) return null;
  let indice = -1;
  for (const re of REGEX[papel]) { indice = f.nomes.findIndex((n) => re.test(n)); if (indice >= 0) break; }
  if (indice < 0) indice = papel === "ganho" ? -1 : 0;
  if (indice < 0) return null;
  return { stageId: getStageId(f.id, indice), pipelineId: "comercial", status: statusDaEtapa(f.nomes[indice]), funilId: f.id, indice, nome: f.nomes[indice] };
}

/**
 * Etapa de um funil ESCOLHIDO (pela página ou formulário), na posição pedida. Só vale funil da própria empresa, ativo e não arquivado;
 * posição que não existe mais cai na primeira etapa. Sem funil válido devolve null (quem chama usa o padrão da empresa).
 */
export async function etapaDoFunil(db: SupabaseClient, tenantId: string, funilId: string, posicao = 0): Promise<Etapa | null> {
  if (!funilId) return null;
  const { data: f } = await db.from("crm_funis").select("id,tipo,etapas,etapas_config,ativo").eq("id", funilId).eq("tenant_id", tenantId).maybeSingle();
  if (!f || (f as any).ativo === false || String((f as any).tipo ?? "").includes("arquivado")) return null;
  const nomes: string[] = Array.isArray((f as any).etapas_config) && (f as any).etapas_config.length > 0 ? (f as any).etapas_config.map((e: any) => String(e.nome)) : (Array.isArray((f as any).etapas) ? (f as any).etapas.map(String) : []);
  if (!nomes.length) return null;
  const indice = Number.isInteger(posicao) && posicao >= 0 && posicao < nomes.length ? posicao : 0;
  return { stageId: getStageId(String((f as any).id), indice), pipelineId: (f as any).tipo === "sdr_ia" ? "sdr" : "comercial", status: statusDaEtapa(nomes[indice]), funilId: String((f as any).id), indice, nome: nomes[indice] };
}

/** Acrescenta uma nota na lista de notas do lead (o app guarda as notas como JSON; texto antigo vira a primeira nota). */
export function comNota(atual: unknown, texto: string, autor = "Sistema"): string {
  let lista: any[] = [];
  const s = typeof atual === "string" ? atual.trim() : "";
  if (s) {
    try { const j = JSON.parse(s); lista = Array.isArray(j) ? j : []; if (!Array.isArray(j)) throw new Error(); }
    catch { lista = [{ id: randomUUID(), text: s, author: "Sistema", createdAt: new Date().toISOString(), category: "geral" }]; }
  }
  lista.unshift({ id: randomUUID(), text: texto, author: autor, createdAt: new Date().toISOString(), category: "geral" });
  return JSON.stringify(lista);
}

/** O lead so avanca no funil: nunca volta de uma etapa mais adiantada (reabre os que estavam perdidos/desqualificados). */
function devePassar(lead: any, alvo: Etapa): boolean {
  if (lead.status === "Fechado") return false;
  if (lead.status === "Perdido" || lead.status === "Desqualificado") return true;
  if (!lead.stageId) return true;
  const prefixo = `${alvo.funilId}-`;
  if (!String(lead.stageId).startsWith(prefixo)) return alvo.status === "Fechado";
  const atual = Number(String(lead.stageId).slice(prefixo.length));
  return Number.isFinite(atual) ? atual < alvo.indice : true;
}

export type EntradaLead = {
  name: string; email?: string; phone?: string; company?: string; cnpj?: string; source: string;
  value?: number; nota: string; papel: Papel; priority?: string; scoreIA?: number;
  city?: string; state?: string;
  /** Dados extras do lead (ex.: parâmetros UTM da campanha). Em lead que já existe, o que já estava gravado vence (primeiro contato). */
  customFields?: Record<string, string>;
  /** Origem pública (formulário/página aberta a qualquer pessoa): em lead que já existe só soma a nota e completa campos vazios; nunca reabre nem muda de etapa. */
  publico?: boolean;
  /** Funil e etapa escolhidos para onde o lead entra (página/formulário). Sem isso (ou se o funil sumiu), vale o funil comercial padrão. */
  funil?: { id: string; etapa: number };
  /** Funil que a integração escolheu: a etapa sai do papel (venda paga = Ganho) e vale mais que o funil onde a pessoa está. */
  funilPreferido?: string;
};

const COLS = "id,name,email,phone,company,cnpj,city,state,status,stageId,pipelineId,notes,value,deleted_at,customFields";

/** Acha o lead da empresa pelo telefone (qualquer escrita do numero, inclusive pessoa extra do card) e, se nao, pelo e-mail. */
export async function acharLead(db: SupabaseClient, tenantId: string, phone?: string, email?: string): Promise<any | null> {
  const vs = phoneVariants(phone);
  if (vs.length) {
    const { data } = await db.from("leads").select(COLS).eq("tenant_id", tenantId).is("deleted_at", null).in("phone_digits", vs).order("created_at", { ascending: true }).limit(10);
    // Cliente com negócio novo aberto (recompra): o aberto vale mais que o ganho antigo, que não se mexe.
    const aberto = (data || []).find((l: any) => !["Fechado", "Ganho", "Ganhou"].includes(String(l.status)));
    if (aberto) return aberto;
    if (data?.[0]) return data[0];
    const { data: c } = await db.from("lead_contatos").select("lead_id").eq("tenant_id", tenantId).in("phone_digits", vs).limit(1);
    if (c?.[0]?.lead_id) {
      const { data: l } = await db.from("leads").select(COLS).eq("id", c[0].lead_id).is("deleted_at", null).maybeSingle();
      if (l) return l;
    }
  }
  const mail = String(email || "").trim().toLowerCase();
  if (mail) {
    const { data } = await db.from("leads").select(COLS).eq("tenant_id", tenantId).is("deleted_at", null).ilike("email", mail.replace(/[\\%_]/g, "\\$&")).order("created_at", { ascending: true }).limit(1);
    if (data?.[0]) return data[0];
  }
  return null;
}

/**
 * Lead que já está em andamento em OUTRO funil e se inscreveu numa página com funil escolhido: o card original não sai do lugar;
 * entra uma cópia visual dele na primeira etapa do funil da página (uma só por funil). A cópia leva `copia_de` e uma origem
 * própria ("Cópia visual"), para não contar como lead a mais nas páginas e formulários nem ser achada no lugar do original.
 */
async function copiaVisualNoFunil(db: SupabaseClient, tenantId: string, original: any, etapa: Etapa, e: EntradaLead): Promise<void> {
  try {
    if (original.status === "Fechado" || original.customFields?.copia_de) return;
    if (String(original.stageId || "").startsWith(`${etapa.funilId}-`)) return;
    const { data: ja } = await db.from("leads").select("id").eq("tenant_id", tenantId).is("deleted_at", null).eq("customFields->>copia_de", original.id).like("stageId", `${etapa.funilId}-%`).limit(1);
    if (ja?.length) return;
    await db.from("leads").insert({
      id: randomUUID(), tenant_id: tenantId, name: String(original.name || e.name || "").slice(0, 200), email: original.email || e.email || "", phone: original.phone || e.phone || "",
      company: original.company || "", cnpj: original.cnpj || "", city: original.city || null, state: original.state || null,
      source: `Cópia visual · ${e.source}`.slice(0, 200), status: etapa.status, stageId: etapa.stageId, pipelineId: etapa.pipelineId,
      priority: "Média", value: 0, scoreIA: 50, notes: comNota("", `Cópia do card original (${original.stageId}) para acompanhar a inscrição em ${etapa.nome}.`),
      date: new Date().toISOString().split("T")[0], customFields: { copia_de: original.id, copia_visual: true },
    });
  } catch { /* a cópia é só visual: se não der para criar (ex.: índice de telefone da empresa), o original segue como está */ }
}

/** Cria o lead ou atualiza o que ja existe. Devolve o id e se foi criado agora. */
export async function upsertLead(db: SupabaseClient, tenantId: string, e: EntradaLead): Promise<{ id: string; criado: boolean }> {
  const preferida = !e.funil?.id && e.funilPreferido ? await etapaPorPapel(db, tenantId, e.papel, e.funilPreferido) : null;
  const etapa = preferida ?? (e.funil?.id ? await etapaDoFunil(db, tenantId, e.funil.id, e.funil.etapa) : null) ?? await etapaPorPapel(db, tenantId, e.papel);

  // Mesmo telefone OU e-mail (da empresa) = a mesma pessoa: atualiza o lead que já existe, nunca cria outro.
  const atualizar = async (existente: any) => {
    // Quem já era cliente em outro funil fica lá; a venda nova entra como cópia visual no funil escolhido.
    if (preferida && e.papel === "ganho" && existente.status === "Fechado" && !String(existente.stageId ?? "").startsWith(`${preferida.funilId}-`)) {
      await moverLeadParaEtapa(db, tenantId, { name: e.name, email: e.email, phone: e.phone, source: e.source, nota: e.nota, value: e.value, funil: { id: preferida.funilId, etapa: preferida.indice } });
      return { id: existente.id as string, criado: false };
    }
    const upd: Record<string, any> = { notes: comNota(existente.notes, e.nota), updated_at: new Date().toISOString() };
    const nomeVazio = !String(existente.name ?? "").trim() || /^[\d\s()+-]+$/.test(String(existente.name));
    if (nomeVazio && e.name) upd.name = e.name.slice(0, 200);
    if (!existente.email && e.email) upd.email = e.email;
    if (!existente.company && e.company) upd.company = e.company;
    if (!existente.cnpj && e.cnpj) upd.cnpj = e.cnpj;
    if (!existente.phone && e.phone) upd.phone = e.phone;
    if (!existente.city && e.city) upd.city = e.city;
    if (!existente.state && e.state) upd.state = e.state;
    if (e.value && (!existente.value || e.papel === "ganho")) upd.value = e.value;
    if (e.customFields && Object.keys(e.customFields).length) upd.customFields = { ...e.customFields, ...(existente.customFields && typeof existente.customFields === "object" ? existente.customFields : {}) };
    // Envio público nunca mexe no lead em andamento; só reabre quem estava Perdido/Desqualificado e se inscreveu de novo numa página com funil escolhido.
    const reabre = !!e.publico && !!e.funil?.id && (existente.status === "Perdido" || existente.status === "Desqualificado");
    // Sem funil escolhido, quem já está num funil comercial avança DENTRO dele (a venda não leva o card para o funil padrão).
    const doCard = /^(.+)-\d+$/.exec(String(existente.stageId ?? ""))?.[1];
    const alvo = (!e.funil?.id && !preferida && doCard ? await etapaPorPapel(db, tenantId, e.papel, doCard) : null) ?? etapa;
    if ((!e.publico || reabre) && alvo && devePassar(existente, alvo)) { upd.stageId = alvo.stageId; upd.pipelineId = alvo.pipelineId; upd.status = alvo.status; }
    else if (!e.publico && !etapa && e.papel === "ganho") upd.status = "Fechado";
    await db.from("leads").update(upd).eq("id", existente.id);
    if (e.publico && e.funil?.id && etapa && !reabre) await copiaVisualNoFunil(db, tenantId, existente, etapa, e);
    return { id: existente.id as string, criado: false };
  };

  const existente = await acharLead(db, tenantId, e.phone, e.email);
  if (existente) return atualizar(existente);

  // Empresa sem funil gravado: o lead entra na 1ª etapa do funil padrão da tela ("1"), como o cadastro manual. Com stageId vazio ele sumia do Kanban e da Lista.
  const id = randomUUID();
  const { error } = await db.from("leads").insert({
    id, tenant_id: tenantId, name: e.name.slice(0, 200), email: e.email || "", phone: e.phone || "", company: e.company || "", cnpj: e.cnpj || "",
    city: e.city || null, state: e.state || null,
    source: e.source, status: etapa?.status ?? (e.papel === "ganho" ? "Fechado" : "Novo"), stageId: etapa?.stageId ?? (e.papel === "ganho" ? "" : "1"), pipelineId: etapa?.pipelineId ?? "comercial",
    priority: e.priority ?? "Média", value: e.value ?? 0, scoreIA: e.scoreIA ?? 50,
    notes: comNota("", e.nota), date: new Date().toISOString().split("T")[0],
    ...(e.customFields && Object.keys(e.customFields).length ? { customFields: e.customFields } : {}),
  });
  if (error) {
    // Dois envios do mesmo formulário ao mesmo tempo: o outro criou primeiro (índice único de telefone). Atualiza o que ele criou.
    if ((error as any).code === "23505") {
      const criado = await acharLead(db, tenantId, e.phone, e.email);
      if (criado) return atualizar(criado);
    }
    throw new Error(error.message);
  }
  return { id, criado: true };
}

/**
 * Move o lead para a etapa de um funil escolhido (regra de webhook de pagamento). Se o lead não existe, cria já nessa etapa.
 * Diferente do formulário público, aqui a mudança de etapa é intencional e vale mesmo que o lead esteja em outra.
 */
export async function moverLeadParaEtapa(db: SupabaseClient, tenantId: string, e: { name: string; email?: string; phone?: string; source: string; nota: string; value?: number; funil: { id: string; etapa: number }; marcas?: Record<string, string>; /** Só avança: não mexe em quem já está nesta etapa ou além, nem em quem não tem card neste funil. */ soAvanca?: boolean }): Promise<{ id: string; criado: boolean; movido: boolean } | null> {
  const etapa = await etapaDoFunil(db, tenantId, e.funil.id, e.funil.etapa);
  if (!etapa) return null;
  const existente = await acharLead(db, tenantId, e.phone, e.email);
  if (!existente && e.soAvanca) return null;
  if (!existente) {
    const r = await upsertLead(db, tenantId, { name: e.name || "Sem nome", email: e.email, phone: e.phone, source: e.source, nota: e.nota, papel: "entrada", value: e.value, funil: e.funil, customFields: e.marcas });
    return { ...r, movido: true };
  }
  const agora = new Date().toISOString();
  const marcas = e.marcas ? { ...(existente.customFields && typeof existente.customFields === "object" ? existente.customFields : {}), ...e.marcas } : undefined;
  // Qual card anda: o que já está neste funil (o próprio lead ou a cópia visual dele). Se o lead só existe em OUTRO funil, o original fica
  // onde está e a cópia visual entra/anda no funil da página.
  const doFunil = String(existente.stageId || "").startsWith(`${etapa.funilId}-`) ? existente : (await db.from("leads").select(COLS).eq("tenant_id", tenantId).is("deleted_at", null).eq("customFields->>copia_de", existente.id).like("stageId", `${etapa.funilId}-%`).limit(1)).data?.[0];
  const alvo = { stageId: etapa.stageId, pipelineId: etapa.pipelineId, status: etapa.status };
  if (e.soAvanca) {
    const atual = doFunil ? Number(String(doFunil.stageId).slice(etapa.funilId.length + 1)) : NaN;
    if (!doFunil || doFunil.status === "Fechado" || (Number.isFinite(atual) && atual >= etapa.indice)) return { id: existente.id as string, criado: false, movido: false };
  }
  if (doFunil) {
    await db.from("leads").update({ ...alvo, notes: comNota(doFunil.notes, e.nota), updated_at: agora, ...(e.value ? { value: e.value } : {}) }).eq("id", doFunil.id);
    if (doFunil.id !== existente.id) await db.from("leads").update({ notes: comNota(existente.notes, e.nota), updated_at: agora, ...(marcas ? { customFields: marcas } : {}) }).eq("id", existente.id);
    else if (marcas) await db.from("leads").update({ customFields: marcas }).eq("id", existente.id);
    return { id: existente.id as string, criado: false, movido: true };
  }
  await db.from("leads").update({ notes: comNota(existente.notes, e.nota), updated_at: agora, ...(marcas ? { customFields: marcas } : {}) }).eq("id", existente.id);
  try {
    await db.from("leads").insert({
      id: randomUUID(), tenant_id: tenantId, name: String(existente.name || e.name || "").slice(0, 200), email: existente.email || e.email || "", phone: existente.phone || e.phone || "",
      company: existente.company || "", cnpj: existente.cnpj || "", city: existente.city || null, state: existente.state || null,
      source: `Cópia visual · ${e.source}`.slice(0, 200), ...alvo, priority: "Média", value: e.value ?? 0, scoreIA: 50, notes: comNota("", e.nota),
      date: agora.split("T")[0], customFields: { copia_de: existente.id, copia_visual: true },
    });
  } catch { /* sem como criar a cópia (ex.: índice de telefone da empresa): o original segue como está */ }
  return { id: existente.id as string, criado: false, movido: true };
}

/** Atualiza um lead ja conhecido (pelo id): nota + avanco de etapa. */
export async function atualizarLeadPorId(db: SupabaseClient, tenantId: string, leadId: string, papel: Papel, nota: string, value?: number): Promise<void> {
  const { data: l } = await db.from("leads").select(COLS).eq("id", leadId).maybeSingle();
  if (!l) return;
  const etapa = await etapaPorPapel(db, tenantId, papel);
  const upd: Record<string, any> = { notes: comNota(l.notes, nota), updated_at: new Date().toISOString() };
  if (value) upd.value = value;
  if (etapa && devePassar(l, etapa)) { upd.stageId = etapa.stageId; upd.pipelineId = etapa.pipelineId; upd.status = etapa.status; }
  else if (!etapa && papel === "ganho") upd.status = "Fechado";
  await db.from("leads").update(upd).eq("id", leadId);
}

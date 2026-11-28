/**
 * Ao terminar a implantação, anota no histórico do cliente o que poderia ser vendido a ele depois. É só um registro
 * para a equipe: nenhum alerta e nenhuma mensagem ao cliente.
 *
 * Onde fica: no histórico do negócio do cliente (o cartão que abre ao clicar nele). Cliente que ainda não tem negócio
 * não ganha um só por isso (contaria como venda nos painéis): a anotação vai para as notas da implementação.
 */
import { randomUUID } from "node:crypto";
import { phoneKey } from "../src/lib/funnelIds.js";
import { oportunidadesDaImplantacao } from "../src/lib/oportunidadeImplantacao.js";

type Db = any;
const MARCA = "_oportunidade_em";

async function negocioDoCliente(db: Db, tenantId: string, impl: any, phone: string): Promise<string | null> {
  if (impl.lead_id) return impl.lead_id;
  const { data: doCliente } = await db.from("leads").select("id").eq("tenant_id", tenantId).eq("clientId", impl.cliente_id).order("created_at", { ascending: false }).limit(1);
  if (doCliente?.[0]) return doCliente[0].id;
  const key = phoneKey(phone);
  if (key.length < 8) return null;
  const { data } = await db.from("leads").select("id, phone, phone_digits").eq("tenant_id", tenantId).ilike("phone_digits", `%${key.slice(-8)}`).order("created_at", { ascending: false }).limit(20);
  return (data || []).find((l: any) => phoneKey(l.phone_digits || l.phone) === key)?.id ?? null;
}

export async function anotarOportunidade(db: Db, a: { tenantId: string; implementationId: string; phone: string }, agora = new Date()): Promise<"historico" | "notas" | "nada"> {
  const ler = async () => (await db.from("implementations").select("id, cliente_id, lead_id, linked_tenant_id, data, internal_notes").eq("id", a.implementationId).eq("tenant_id", a.tenantId).maybeSingle()).data;
  const impl = await ler();
  if (!impl || impl.data?.[MARCA]) return "nada"; // uma vez por implantação
  const modulos = impl.linked_tenant_id ? (await db.from("tenants").select("modules").eq("id", impl.linked_tenant_id).maybeSingle()).data?.modules ?? null : null;
  const lista = oportunidadesDaImplantacao({ pessoas: impl.data?.qtd_colaboradores, usuarios: impl.data?.qtd_usuarios, modulos });
  if (!lista.length) return "nada";

  const titulo = `Pode ser vendido: ${lista.map((o) => o.titulo).join(", ")}`;
  const detalhe = lista.map((o) => `${o.titulo}: ${o.porque}`).join("\n");
  const dia = agora.toLocaleDateString("pt-BR", { timeZone: "America/Sao_Paulo" });
  const leadId = await negocioDoCliente(db, a.tenantId, impl, a.phone);
  let onde: "historico" | "notas" = "notas";
  if (leadId) {
    // Tipo "Sistema": não conta como contato com o cliente. O histórico mostra o título.
    const { error } = await db.from("lead_activities").insert({
      id: randomUUID(), tenant_id: a.tenantId, lead_id: leadId, type: "Sistema", seller: "Implantação",
      title: `${titulo} (${lista.map((o) => o.porque).join(" ")})`, description: detalhe, date: dia,
    });
    if (!error) onde = "historico";
  }
  const fresca = (await ler()) ?? impl;
  const notas = String(fresca.internal_notes || "");
  await db.from("implementations").update({
    data: { ...(fresca.data || {}), [MARCA]: agora.toISOString() },
    ...(onde === "notas" ? { internal_notes: `${notas}${notas ? "\n" : ""}[${dia}] ${titulo}\n${detalhe}` } : {}),
  }).eq("id", impl.id).eq("tenant_id", a.tenantId);
  return onde;
}

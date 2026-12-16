/**
 * Liga o lead à página/formulário que ele preencheu. A origem do lead não muda quando a pessoa já era contato
 * (ex.: chegou antes pelo WhatsApp), então cada envio também marca esta chave no lead — é por ela que a página e o
 * formulário listam quem preencheu.
 */
const limpo = (id: string) => String(id).replace(/[^a-zA-Z0-9]/g, "");

/** Chave em `leads.customFields`. Formulário de landing page (id `lp_<página>`) usa a mesma chave da página. */
export function chaveDeOrigem(formOuPagina: { pagina?: string; form?: string }): string {
  if (formOuPagina.pagina) return `origem_lp_${limpo(formOuPagina.pagina)}`;
  const f = String(formOuPagina.form || "");
  return f.startsWith("lp_") ? `origem_lp_${limpo(f.slice(3))}` : `origem_form_${limpo(f)}`;
}

export interface LeadDaOrigem { id: string; name: string; phone: string; email: string; seller: string; status: string; quando: string; entrada: string }

/** A origem de uma landing page: a chave marcada no lead e o nome de origem gravado. Página e formulário dela usam a MESMA, para os números baterem. */
export const origemDaPagina = (id: string, nome: string) => ({ chave: chaveDeOrigem({ pagina: id }), source: `Landing page: ${nome}` });

const aspas = (v: string) => `"${v.replace(/\\/g, "\\\\").replace(/"/g, '\\"')}"`;

/**
 * Leads que preencheram cada origem (uma ou várias de uma vez): os marcados com a chave e os que nasceram com aquela origem (envios antigos).
 * É a única regra de contagem: o cartão da landing page, o formulário e a lista de pessoas usam esta função. Mais recentes primeiro.
 */
export async function leadsDeOrigens(db: any, tenantId: string, origens: { chave: string; source: string }[]): Promise<Map<string, LeadDaOrigem[]>> {
  const out = new Map<string, LeadDaOrigem[]>(origens.map((o) => [o.chave, []]));
  if (!origens.length) return out;
  const filtros = origens.flatMap((o) => [`customFields->>${o.chave}.not.is.null`, `source.eq.${aspas(o.source)}`]).join(",");
  const { data } = await db.from("leads").select("id,name,phone,email,seller,status,created_at,customFields,source").eq("tenant_id", tenantId).is("deleted_at", null).or(filtros).order("created_at", { ascending: false }).limit(5000);
  for (const l of data || []) {
    for (const o of origens) {
      if (l.customFields?.[o.chave] == null && l.source !== o.source) continue;
      out.get(o.chave)!.push({ id: l.id, name: l.name || "", phone: l.phone || "", email: l.email || "", seller: l.seller || "", status: l.status || "", quando: l.customFields?.[o.chave] || l.created_at, entrada: l.customFields?.pagina_entrada || "" });
    }
  }
  for (const lista of out.values()) lista.sort((a, b) => (a.quando < b.quando ? 1 : -1));
  return out;
}

export async function leadsDaOrigem(db: any, tenantId: string, chave: string, source: string): Promise<LeadDaOrigem[]> {
  return (await leadsDeOrigens(db, tenantId, [{ chave, source }])).get(chave) ?? [];
}

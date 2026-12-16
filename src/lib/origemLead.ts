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

/** Leads que preencheram: os marcados com a chave e os que nasceram com aquela origem (envios antigos). Mais recentes primeiro. */
export async function leadsDaOrigem(db: any, tenantId: string, chave: string, source: string): Promise<LeadDaOrigem[]> {
  const base = () => db.from("leads").select("id,name,phone,email,seller,status,created_at,customFields").eq("tenant_id", tenantId).is("deleted_at", null).order("created_at", { ascending: false }).limit(1000);
  const [marcados, daOrigem] = await Promise.all([base().not(`customFields->>${chave}`, "is", null), base().eq("source", source)]);
  const vistos = new Map<string, LeadDaOrigem>();
  for (const l of [...(marcados.data || []), ...(daOrigem.data || [])]) {
    if (!vistos.has(l.id)) vistos.set(l.id, { id: l.id, name: l.name || "", phone: l.phone || "", email: l.email || "", seller: l.seller || "", status: l.status || "", quando: l.customFields?.[chave] || l.created_at, entrada: l.customFields?.pagina_entrada || "" });
  }
  return [...vistos.values()].sort((a, b) => (a.quando < b.quando ? 1 : -1));
}

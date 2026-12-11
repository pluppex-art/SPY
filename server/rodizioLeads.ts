// Distribui o lead que chega por formulário/landing page: SDRs em rodízio; sem SDR, os vendedores.
// Quem fica fora é escolhido em Marketing › Formulários › Rodízio. Lead que já tem responsável não troca de dono.
import { equipeDoRodizio } from "../src/lib/rodizio.js";

export async function distribuirLead(db: any, tenantId: string, formId: string, leadId: string): Promise<string | null> {
  try {
    const { data: lead } = await db.from("leads").select("seller").eq("id", leadId).eq("tenant_id", tenantId).maybeSingle();
    if (!lead || String(lead.seller || "").trim()) return null;
    const { data: colabs } = await db.from("colaboradores").select("id,nome,cargo,cargos,departamento,status").eq("tenant_id", tenantId);
    const chave = `form_rodizio_${formId}`;
    const { data: cfg } = await db.from("app_settings").select("value").eq("tenant_id", tenantId).eq("key", chave).maybeSingle();
    const ligados: string[] | null = cfg?.value?.active_sdr_ids ?? null;
    const pool = equipeDoRodizio(colabs || []).pessoas.filter((p) => !ligados || ligados.includes(p.id));
    if (!pool.length) return null;
    const vez = Number(cfg?.value?.current_index) || 0;
    const nome = String(pool[vez % pool.length].nome);
    await db.from("leads").update({ seller: nome }).eq("id", leadId).eq("tenant_id", tenantId);
    await db.from("app_settings").upsert({ id: `${tenantId}_${chave}`, tenant_id: tenantId, key: chave, value: { active_sdr_ids: ligados, current_index: vez + 1 }, updated_at: new Date().toISOString() }, { onConflict: "id" });
    return nome;
  } catch (e: any) {
    console.warn("[rodizio]", e?.message); // o lead já está salvo: falha aqui não derruba o envio
    return null;
  }
}

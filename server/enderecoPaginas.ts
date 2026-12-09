// Endereço das landing pages: <empresa>.<domínio>/<página>. O nome da empresa é um só para todas as páginas dela
// (o que já está nas páginas da empresa, ou gerado do nome da empresa) e não pode repetir entre empresas.
import { gerarSlug, slugValido } from "../src/lib/slugLP.js";

export interface RespostaEndereco { empresa: string; livre: boolean; motivo: string }

export async function conferirEndereco(db: any, tenantId: string, pagina: string, daPagina: string): Promise<RespostaEndereco> {
  // 1) nome da empresa: o que as páginas dela já usam
  const { data: minhas } = await db.from("marketing_landing_pages").select("conteudo").eq("tenant_id", tenantId).eq("hospedada", true).is("deleted_at", null).limit(200);
  let empresa = (minhas ?? []).map((p: any) => String(p.conteudo?.empresaSlug ?? "")).find(Boolean) || "";
  if (!empresa) {
    const { data: tn } = await db.from("tenants").select("name").eq("id", tenantId).maybeSingle();
    const base = gerarSlug(tn?.name || "empresa").padEnd(3, "x");
    for (let i = 0; i < 20 && !empresa; i++) {
      const cand = i === 0 ? base : `${base.slice(0, 36)}-${i + 1}`;
      if (!slugValido(cand)) continue;
      const { data: dono } = await db.from("marketing_landing_pages").select("id").eq("conteudo->>empresaSlug", cand).neq("tenant_id", tenantId).is("deleted_at", null).limit(1);
      if (!dono?.length) empresa = cand;
    }
    if (!empresa) return { empresa: "", livre: false, motivo: "Não foi possível definir o nome da empresa no endereço." };
  }
  if (!pagina) return { empresa, livre: true, motivo: "" };
  if (!slugValido(pagina)) return { empresa, livre: false, motivo: "Use de 3 a 40 letras minúsculas, números ou hífen." };
  // 2) nome da página: único dentro da empresa
  const { data } = await db.from("marketing_landing_pages").select("id").eq("tenant_id", tenantId).eq("conteudo->>slug", pagina).is("deleted_at", null).limit(5);
  const ocupada = (data ?? []).some((p: any) => p.id !== daPagina);
  return { empresa, livre: !ocupada, motivo: ocupada ? "Você já tem uma página com este nome." : "" };
}

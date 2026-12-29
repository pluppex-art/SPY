// Endereço das landing pages: <empresa>.<domínio>/<página>. O nome da empresa é um só para todas as páginas dela
// (o que já está nas páginas da empresa, ou gerado do nome da empresa) e não pode repetir entre empresas.
import { promises as dns } from "node:dns";
import { DOMINIO_LP, gerarSlug, slugValido } from "../src/lib/slugLP.js";

export interface RespostaEndereco { empresa: string; livre: boolean; motivo: string; /** O endereço <empresa>.<domínio> já existe na internet (DNS configurado). */ ativo?: boolean }

/** O endereço da empresa só abre se o domínio dela foi liberado no provedor (DNS + Vercel). Confere se o DNS responde, sem derrubar nada se falhar. */
export async function enderecoAtivo(empresa: string): Promise<boolean> {
  if (!empresa) return false;
  const host = `${empresa}.${DOMINIO_LP}`;
  const limite = new Promise<boolean>((r) => setTimeout(() => r(false), 3000));
  const consulta = (async () => {
    try { if ((await dns.resolve4(host)).length) return true; } catch { /* tenta CNAME */ }
    try { return (await dns.resolveCname(host)).length > 0; } catch { return false; }
  })();
  return Promise.race([consulta, limite]);
}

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
  const ativo = await enderecoAtivo(empresa);
  if (!pagina) return { empresa, livre: true, motivo: "", ativo };
  if (!slugValido(pagina)) return { empresa, livre: false, motivo: "Use de 3 a 40 letras minúsculas, números ou hífen.", ativo };
  // 2) nome da página: único dentro da empresa
  const { data } = await db.from("marketing_landing_pages").select("id").eq("tenant_id", tenantId).eq("conteudo->>slug", pagina).is("deleted_at", null).limit(5);
  const ocupada = (data ?? []).some((p: any) => p.id !== daPagina);
  return { empresa, livre: !ocupada, motivo: ocupada ? "Você já tem uma página com este nome." : "", ativo };
}

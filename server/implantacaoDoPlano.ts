import type { SupabaseClient } from "@supabase/supabase-js";

/**
 * O banco recalcula `setup_price_cents` do plano a partir do produto de categoria "Implantação" ligado ao produto
 * dele (trigger trg_sync_plan_setup_from_implementation). Mudar a implantação só no plano volta atrás: o valor
 * precisa mudar nesse produto. Usado pela tela do checkout e pelo cadastro do produto.
 * Devolve a recusa (para responder à tela) ou null quando está tudo certo.
 */
export async function aplicarImplantacao(db: SupabaseClient, planoId: string | null, produtoDoPlano: string, centavos: number): Promise<{ status: number; error: string } | null> {
  const { data: produto } = await db.from("products").select("linked_product_ids").eq("id", produtoDoPlano).maybeSingle();
  const ligados: string[] = (produto as any)?.linked_product_ids || [];
  if (!ligados.length) return null;
  const { data: vinculados } = await db.from("products").select("id,category,price,deleted_at").in("id", ligados);
  const mudam = (vinculados || []).filter((p: any) => p.category === "Implantação" && !p.deleted_at && Math.round(Number(p.price) * 100) !== centavos);
  if (!mudam.length) return null;

  const { data: planos } = await db.from("subscription_plans").select("id,name,product_id");
  const outros = (planos || []).filter((p: any) => p.id !== planoId && p.product_id && p.product_id !== produtoDoPlano);
  const { data: seusProdutos } = outros.length ? await db.from("products").select("id,linked_product_ids").in("id", outros.map((p: any) => p.product_id)) : { data: [] as any[] };
  const dividido = (seusProdutos || []).find((p: any) => (p.linked_product_ids || []).some((id: string) => mudam.some((m: any) => m.id === id)));
  if (dividido) {
    const nome = outros.find((p: any) => p.product_id === (dividido as any).id)?.name;
    return { status: 409, error: `Esta implantação é a mesma do plano ${nome}. Separe os produtos no cadastro antes de mudar o valor.` };
  }
  for (const p of mudam as any[]) {
    const { error } = await db.from("products").update({ price: centavos / 100, updated_at: new Date().toISOString() }).eq("id", p.id);
    if (error) { console.error("[planos] implantação:", error.message); return { status: 400, error: "Não foi possível mudar o valor no produto de implantação." }; }
  }
  return null;
}

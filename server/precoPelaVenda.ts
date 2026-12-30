// Preço do produto acompanha a HeroSpark: cada venda paga traz o preço da oferta, e o produto correspondente do SPY é atualizado.
// Nunca cria produto; só mexe quando há exatamente um que corresponde.
import type { SupabaseClient } from "@supabase/supabase-js";

const simples = (s: unknown) => String(s ?? "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/\s+/g, " ").trim();

export async function atualizarPrecoPelaVenda(db: SupabaseClient, tenantId: string, v: { produtoId: string; produto: string; ofertaCents: number }): Promise<boolean> {
  if (v.ofertaCents <= 0) return false;
  try {
    const { data } = await db.from("products").select("id,name,price,externo_sistema,externo_id").eq("tenant_id", tenantId).is("deleted_at", null).limit(2000);
    const lista = (data || []) as any[];
    // Primeiro pelo código da HeroSpark já ligado; na primeira venda, pelo nome (o da HeroSpark contém o do SPY).
    let achados = v.produtoId ? lista.filter((p) => p.externo_sistema === "herospark" && p.externo_id === v.produtoId) : [];
    if (!achados.length) {
      const nome = simples(v.produto);
      achados = lista.filter((p) => simples(p.name).length >= 6 && nome.includes(simples(p.name)) && !(p.externo_sistema === "herospark" && p.externo_id));
    }
    if (achados.length !== 1) return false;
    const p = achados[0], preco = v.ofertaCents / 100;
    const ligar = v.produtoId && p.externo_id !== v.produtoId && (!p.externo_sistema || p.externo_sistema === "herospark");
    if (Number(p.price) === preco && !ligar) return false;
    const { error } = await db.from("products").update({ price: preco, updated_at: new Date().toISOString(), ...(ligar ? { externo_sistema: "herospark", externo_id: v.produtoId } : {}) }).eq("id", p.id);
    if (error) { console.error("[herospark] preço:", error.message); return false; }
    return true;
  } catch (e: any) {
    console.error("[herospark] preço:", e?.message);
    return false;
  }
}

// Rastro dos avisos de pagamento recebidos (HeroSpark da empresa e webhook de cada landing page).
// Nunca derruba o aviso: se o registro falhar, só escreve no log do servidor.
import type { SupabaseClient } from "@supabase/supabase-js";

export interface AvisoRecebido {
  tenantId: string;
  origem: "herospark" | "pagina";
  paginaId?: string | null;
  evento?: string | null;
  resultado: string;
  detalhe?: string | null;
  email?: string | null;
  telefone?: string | null;
}

/** "ana.souza@gmail.com" -> "an***@gmail.com"; sem e-mail, só os 4 últimos dígitos do telefone. */
export function mascararContato(email?: string | null, telefone?: string | null): string | null {
  const e = String(email || "").trim();
  if (e.includes("@")) {
    const [u, d] = e.split("@");
    return `${u.slice(0, 2)}***@${d}`.slice(0, 80);
  }
  const t = String(telefone || "").replace(/\D/g, "");
  return t.length >= 4 ? `***${t.slice(-4)}` : null;
}

export async function registrarAviso(db: SupabaseClient | null, a: AvisoRecebido): Promise<void> {
  if (!db) return;
  try {
    const { error } = await db.from("avisos_pagamento").insert({
      tenant_id: a.tenantId,
      origem: a.origem,
      pagina_id: a.paginaId ?? null,
      evento: a.evento ? String(a.evento).slice(0, 60) : null,
      resultado: a.resultado.slice(0, 60),
      detalhe: a.detalhe ? String(a.detalhe).slice(0, 300) : null,
      contato: mascararContato(a.email, a.telefone),
    });
    if (error) console.error("[avisos_pagamento]", error.message);
  } catch (e: any) {
    console.error("[avisos_pagamento]", e?.message);
  }
}

/** Chave errada pode ser repetida à vontade por qualquer um: grava no máximo uma por página a cada 10 minutos. */
export async function registrarChaveInvalida(db: SupabaseClient | null, tenantId: string, paginaId: string): Promise<void> {
  if (!db) return;
  try {
    const desde = new Date(Date.now() - 10 * 60_000).toISOString();
    const { data } = await db.from("avisos_pagamento").select("id").eq("pagina_id", paginaId).eq("resultado", "chave inválida").gte("created_at", desde).limit(1);
    if (data && data.length) return;
    await registrarAviso(db, { tenantId, origem: "pagina", paginaId, resultado: "chave inválida", detalhe: "O aviso chegou com a chave errada (confira o endereço colado na plataforma)." });
  } catch (e: any) {
    console.error("[avisos_pagamento]", e?.message);
  }
}

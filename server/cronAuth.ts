import crypto from "node:crypto";

/** Rotinas chamadas por agendador: aceita a CRON_SECRET (Vercel/GitHub) ou o segredo guardado no banco (pg_cron). */
export async function cronAutorizado(req: any, db: any): Promise<boolean> {
  const auth = String(req.headers.authorization || "");
  const confere = (segredo: string) => { const a = Buffer.from(auth), b = Buffer.from(`Bearer ${segredo}`); return a.length === b.length && crypto.timingSafeEqual(a, b); };
  if (process.env.CRON_SECRET && confere(process.env.CRON_SECRET)) return true;
  if (!db || !/^Bearer [0-9a-f]{64}$/.test(auth)) return false; // formato do segredo do banco: nem consulta se for outra coisa
  const { data } = await db.from("cron_segredos").select("segredo").eq("nome", "email_continuar").maybeSingle();
  return !!data?.segredo && confere(String(data.segredo));
}

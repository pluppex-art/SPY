// E-mail "venda recebida" da própria SPY: toda vez que um negócio vira Ganho, os administradores da empresa e o vendedor
// do negócio recebem um e-mail. Vale só para a empresa dona do SPY (as empresas clientes têm o aviso normal de venda).
// Roda a cada minuto na rotina do banco (/api/push/cron); a trava em notification_email_log garante um e-mail por venda.
import { sendPlatformEmail } from "./mailer.js";
import { notificationEmail } from "./emailTemplates.js";
import { getTenantBrand } from "./emailBrand.js";
import { WON_LEAD_STATUSES } from "../src/lib/leadStatus.js";

export const TENANT_SPY = process.env.SPY_TENANT_ID || "27ef95ee-84dd-499e-9f25-cd9baecb5fe4";
/** Venda mais velha que isso não é notícia (evita e-mail de venda antiga que só foi editada). */
export const JANELA_VENDA_MIN = 30;

const reais = (v: unknown) => Number(v || 0).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
const semAcento = (s: unknown) => String(s || "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().trim();

/** Administradores ativos (inclusive master) + o vendedor do negócio, sem repetir e-mail. */
export function destinatariosDaVenda(usuarios: any[], lead: { seller?: string | null; seller_id?: string | null }): { email: string; name: string }[] {
  const ativos = usuarios.filter((u) => u.active !== false && typeof u.email === "string" && u.email.includes("@"));
  const vendedor = ativos.filter((u) => (lead.seller_id && u.id === lead.seller_id) || (lead.seller && semAcento(u.name) === semAcento(lead.seller)));
  const vistos = new Set<string>();
  return [...ativos.filter((u) => u.is_tenant_admin), ...vendedor]
    .filter((u) => { const k = u.email.toLowerCase(); if (vistos.has(k)) return false; vistos.add(k); return true; })
    .map((u) => ({ email: u.email, name: u.name }));
}

export async function emailDeVendasRecebidas(db: any, baseUrl: string, agora = Date.now(), enviar: typeof sendPlatformEmail = sendPlatformEmail): Promise<{ vendas: number; emails: number }> {
  const saida = { vendas: 0, emails: 0 };
  const desde = new Date(agora - JANELA_VENDA_MIN * 60_000).toISOString();
  const { data: leads, error } = await db.from("leads")
    .select("id, name, title, value, seller, seller_id, status, closed_at, updated_at")
    .eq("tenant_id", TENANT_SPY).in("status", [...WON_LEAD_STATUSES]).is("deleted_at", null)
    .gte("updated_at", desde).order("updated_at", { ascending: true }).limit(20);
  if (error) { console.error("[venda-por-email]", error.message); return saida; }
  if (!leads?.length) return saida;

  const { data: usuarios } = await db.from("users").select("id, name, email, active, is_tenant_admin").eq("tenant_id", TENANT_SPY).limit(200);
  const brand = await getTenantBrand(db, TENANT_SPY);

  for (const l of leads) {
    // negócio que já estava fechado há dias e só foi editado não é venda nova
    if (l.closed_at && agora - new Date(l.closed_at).getTime() > 2 * 86_400_000) continue;
    // Reserva antes de enviar: se outra rodada já pegou esta venda, a chave repetida dá erro e pulamos.
    const { error: jaFoi } = await db.from("notification_email_log").insert({ tenant_id: TENANT_SPY, dedupe_key: `venda_email:${l.id}` });
    if (jaFoi) continue;
    saida.vendas++;
    const quem = String(l.name || l.title || "Cliente");
    const vendedor = String(l.seller || "").trim();
    for (const d of destinatariosDaVenda(usuarios || [], l)) {
      try {
        const mail = notificationEmail({
          kind: "success", copyKey: "venda_fechada",
          title: `Venda recebida: ${quem}`.slice(0, 140),
          description: `${vendedor || "A equipe"} fechou uma venda de ${reais(l.value)} com ${quem}.`,
          details: [
            { label: "Cliente", value: quem.slice(0, 120) },
            { label: "Valor", value: reais(l.value) },
            ...(vendedor ? [{ label: "Vendedor", value: vendedor.slice(0, 120) }] : []),
          ],
          linkUrl: `${baseUrl}/app/crm/pipeline`,
          settingsUrl: `${baseUrl}/app/configuracoes/usuario/notificacoes`,
          name: d.name, brand,
        });
        await enviar({ to: d.email, ...mail });
        saida.emails++;
      } catch (err: any) { console.error("[venda-por-email]", err?.message); }
    }
  }
  return saida;
}

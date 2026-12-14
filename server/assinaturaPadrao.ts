// Padrões de assinatura de cada empresa: mensagem ao cliente, tela de agradecimento e a assinatura
// salva de quem assina pela empresa. Fica em app_settings com chave "integracoes_*", que no banco
// só administrador lê e grava (a imagem da assinatura não pode ficar aberta para a equipe toda).
import type { SupabaseClient } from "@supabase/supabase-js";

export const CHAVE_PADRAO = "integracoes_assinatura_padrao";
export const AGRADECIMENTO_PADRAO = "Recebemos a sua assinatura. Em breve você recebe a cópia do documento e os próximos passos.";

export type PadraoAssinatura = {
  agradecimento: string;
  mensagem: string;
  nome: string;
  email: string;
  /** PNG em data URL; vazio = a empresa assina pelo link, como qualquer pessoa. */
  assinatura: string;
  /** Vendedor que não é administrador também pode enviar já assinado. */
  vendedoresTambem: boolean;
};

export function lerPadrao(bruto: any): PadraoAssinatura {
  const t = (v: unknown, max: number) => String(v ?? "").trim().slice(0, max);
  const assinatura = String(bruto?.assinatura ?? "");
  return {
    agradecimento: t(bruto?.agradecimento, 600),
    mensagem: t(bruto?.mensagem, 1000),
    nome: t(bruto?.nome, 120),
    email: t(bruto?.email, 254).toLowerCase(),
    assinatura: assinatura.length <= 300_000 && /^data:image\/png;base64,[A-Za-z0-9+/=]+$/.test(assinatura) ? assinatura : "",
    vendedoresTambem: bruto?.vendedoresTambem === true,
  };
}

export async function buscarPadrao(sb: SupabaseClient, tenantId: string): Promise<PadraoAssinatura> {
  const { data } = await sb.from("app_settings").select("value").eq("tenant_id", tenantId).eq("key", CHAVE_PADRAO).maybeSingle();
  return lerPadrao((data as any)?.value);
}

/** A empresa só assina sozinha quando há assinatura, nome e e-mail salvos. */
export const empresaPodeAssinar = (p: PadraoAssinatura) => !!(p.assinatura && p.nome && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(p.email));

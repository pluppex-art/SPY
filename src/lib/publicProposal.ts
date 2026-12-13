import { supabase } from "./supabase";

export interface PublicProposalItem {
  productName: string;
  quantidade: number;
  precoUnitario: number;
  billingType?: string | null;
  contractMonths?: number | null;
}

export interface PublicProposalEmpresaDados {
  razaoSocial?: string;
  nomeFantasia?: string;
  cnpj?: string;
  inscricaoEstadual?: string;
  endereco?: string;
  emailContato?: string;
  telefoneContato?: string;
  website?: string;
  logoUrl?: string;
}

export interface PublicProposal {
  id?: string;
  titulo: string;
  cliente: string | null;
  valor: number | null;
  status: string | null;
  validade: string | null;
  tipo: string;
  conteudoTexto: string | null;
  criadaEm: string;
  vendedor?: string | null;
  tenantId?: string | null;
  tenantName?: string | null;
  tenantPrimaryColor?: string | null;
  tenantNiche?: string | null;
  empresaDados?: PublicProposalEmpresaDados | null;
  /** Forma de pagamento da proposta (parcelas, entrada, recorrência). */
  pagamento?: Record<string, any> | null;
  itens: PublicProposalItem[];
}

// Busca uma proposta pelo view_token público.
// 1º Tenta via endpoint de backend (/api/public-proposal/:token) que traz o branding completo do Tenant.
// 2º Fallback para RPC RPC SECURITY DEFINER (get_public_proposal) se a API não estiver respondendo.
export async function fetchPublicProposal(token: string): Promise<PublicProposal | null> {
  if (!token) return null;

  try {
    // Se quem abre está logado, manda a sessão: o servidor então não conta como visualização do cliente
    // (a equipe conferindo o link não pode inflar o "visualizado Nx" nem marcar "Aberta").
    const headers: Record<string, string> = { Accept: "application/json" };
    try {
      const { data: sess } = (await supabase?.auth.getSession()) ?? { data: null };
      if (sess?.session?.access_token) headers.Authorization = `Bearer ${sess.session.access_token}`;
    } catch { /* sem sessão: visitante externo */ }
    const res = await fetch(`/api/public-proposal/${token}`, { headers });
    if (res.ok) {
      const data = await res.json();
      if (data && data.titulo) {
        return data as PublicProposal;
      }
    }
  } catch (err) {
    console.warn("[publicProposal] API route indisponível, tentando RPC direto...", err);
  }

  // Fallback via RPC Supabase
  if (!supabase) return null;
  try {
    const { data, error } = await supabase.rpc("get_public_proposal", { p_token: token });
    if (error) {
      console.error("[publicProposal] erro ao buscar proposta via RPC:", error.message);
      return null;
    }
    return (data as PublicProposal) ?? null;
  } catch (rpcErr) {
    console.error("[publicProposal] RPC falhou:", rpcErr);
    return null;
  }
}

/** Devolve `null` quando o aceite foi registrado; senão, o motivo para mostrar ao cliente. */
export async function acceptPublicProposal(token: string, dados: Record<string, string>): Promise<string | null> {
  const generico = "Não foi possível registrar o aceite agora. Tente de novo em instantes.";
  if (!token) return generico;
  try {
    const res = await fetch(`/api/public-proposal/${token}/accept`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(dados),
    });
    if (res.ok) return null;
    return (await res.json().catch(() => null))?.error || generico;
  } catch (err) {
    console.warn("[publicProposal] Falha ao enviar aceite via API:", err);
  }
  return generico;
}

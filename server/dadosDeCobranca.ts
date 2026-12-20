// Dados de cobrança da empresa (quem aparece nos recibos e faturas) e pedido de cancelamento feito pelo próprio cliente.
// Tudo fica em app_settings e billing_events: não precisa de tabela nova.
import type { SupabaseClient } from "@supabase/supabase-js";

export interface DadosDeCobranca { nome: string; documento: string; email: string; telefone: string; cep: string; endereco: string; numero: string; complemento: string; bairro: string; cidade: string; uf: string }
export const CHAVE_DADOS = "dados_de_cobranca";
export const MOTIVOS_DE_CANCELAMENTO = ["preco", "nao_uso", "faltou_recurso", "troquei_de_ferramenta", "empresa_encerrou", "outro"] as const;
export type MotivoDeCancelamento = (typeof MOTIVOS_DE_CANCELAMENTO)[number];

const digitos = (v: unknown) => String(v ?? "").replace(/\D/g, "");
const limpo = (v: unknown, max: number) => String(v ?? "").replace(/[\u0000-\u001f<>]/g, " ").replace(/\s+/g, " ").trim().slice(0, max);

export function cpfValido(v: string): boolean {
  const d = digitos(v);
  if (d.length !== 11 || /^(\d)\1+$/.test(d)) return false;
  const dv = (n: number) => { let s = 0; for (let i = 0; i < n; i++) s += Number(d[i]) * (n + 1 - i); const r = (s * 10) % 11; return r === 10 ? 0 : r; };
  return dv(9) === Number(d[9]) && dv(10) === Number(d[10]);
}
export function cnpjValido(v: string): boolean {
  const d = digitos(v);
  if (d.length !== 14 || /^(\d)\1+$/.test(d)) return false;
  const dv = (n: number) => { const pesos = n === 12 ? [5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2] : [6, 5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2]; let s = 0; for (let i = 0; i < n; i++) s += Number(d[i]) * pesos[i]; const r = s % 11; return r < 2 ? 0 : 11 - r; };
  return dv(12) === Number(d[12]) && dv(13) === Number(d[13]);
}

/** Confere e limpa o que o cliente digitou. Devolve o primeiro erro em português, ou os dados prontos para guardar. */
export function conferirDados(corpo: any): { erro: string } | { dados: DadosDeCobranca } {
  const doc = digitos(corpo?.documento);
  const dados: DadosDeCobranca = {
    nome: limpo(corpo?.nome, 160), documento: doc, email: limpo(corpo?.email, 160).toLowerCase(), telefone: digitos(corpo?.telefone).slice(0, 13),
    cep: digitos(corpo?.cep).slice(0, 8), endereco: limpo(corpo?.endereco, 160), numero: limpo(corpo?.numero, 20), complemento: limpo(corpo?.complemento, 80),
    bairro: limpo(corpo?.bairro, 80), cidade: limpo(corpo?.cidade, 80), uf: limpo(corpo?.uf, 2).toUpperCase(),
  };
  if (dados.nome.length < 3) return { erro: "Informe o nome ou a razão social." };
  if (!(doc.length === 11 ? cpfValido(doc) : doc.length === 14 ? cnpjValido(doc) : false)) return { erro: "CPF ou CNPJ inválido. Confira os números." };
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(dados.email)) return { erro: "Informe um e-mail de cobrança válido." };
  if (dados.cep && dados.cep.length !== 8) return { erro: "CEP inválido." };
  if (dados.uf && !/^[A-Z]{2}$/.test(dados.uf)) return { erro: "Use a sigla do estado, como TO ou SP." };
  return { dados };
}

export async function lerDados(db: SupabaseClient, tenantId: string): Promise<DadosDeCobranca | null> {
  const { data } = await db.from("app_settings").select("value").eq("tenant_id", tenantId).eq("key", CHAVE_DADOS).maybeSingle();
  const v: any = (data as any)?.value;
  return v && typeof v === "object" && v.nome ? (v as DadosDeCobranca) : null;
}
export async function gravarDados(db: SupabaseClient, tenantId: string, dados: DadosDeCobranca): Promise<boolean> {
  const { error } = await db.from("app_settings").upsert({ tenant_id: tenantId, key: CHAVE_DADOS, value: dados }, { onConflict: "tenant_id,key" });
  return !error;
}

/** O pedido mais recente de cancelamento que ainda vale (não foi desfeito). */
export async function cancelamentoPedido(db: SupabaseClient, tenantId: string): Promise<{ id: string; em: string; motivo: string; fim: string | null } | null> {
  const { data } = await db.from("billing_events").select("id,created_at,gateway_ref,payload").eq("tenant_id", tenantId).eq("type", "gateway_webhook").order("created_at", { ascending: false }).limit(40);
  const ev: any = ((data as any[]) || []).find((e) => ["cancelamento_pedido", "cancelamento_desfeito"].includes(String(e.payload?.action)));
  if (!ev || ev.payload?.action !== "cancelamento_pedido") return null;
  return { id: String(ev.id), em: String(ev.created_at), motivo: String(ev.payload?.motivo || "outro"), fim: ev.payload?.fim ? String(ev.payload.fim) : null };
}

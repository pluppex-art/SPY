/**
 * Ponte entre o motor de Reels (roteiro.json) e o quadro de conteúdo do SPY.
 * Cada vídeo do roteiro vira um cartão em marketing_content. Funções puras: quem grava é scripts/importarReels.ts.
 */
import { camposParaGravar } from "./esteiraConteudo";

/** Uma fala no roteiro.json: [quem, texto com *destaques*, texto como será falado]. */
export type FalaReel = [string, string, string?];
export interface RoteiroReel { arquivo: string; falas: FalaReel[] }

export interface CartaoReel {
  id: string;
  title: string;
  description: string;
  platform: "Instagram";
  status: "roteiro" | "revisao";
  extras: Record<string, any>;
}

export const SEM_DESTAQUE = (t: string) => t.replace(/\*/g, "").replace(/\s+/g, " ").trim();

/** "10-spy-o-time" -> { numero: "10", nome: "spy o time" } */
export function partesDoArquivo(arquivo: string): { numero: string; nome: string } {
  const m = String(arquivo).match(/^(\d+)-(.*)$/);
  const numero = m ? m[1] : "";
  const nome = (m ? m[2] : String(arquivo)).replace(/[-_]+/g, " ").trim();
  return { numero, nome };
}

/** Id fixo por empresa e vídeo: rodar de novo nunca duplica. */
export const idDoCartao = (tenantId: string, arquivo: string) => `reel-${tenantId}-${arquivo}`;

export function textoDoRoteiro(falas: FalaReel[]): string {
  return falas.map((f) => SEM_DESTAQUE(String(f?.[1] ?? ""))).filter(Boolean).join("\n\n");
}

export interface OpcoesCartao { tenantId: string; renderizado?: boolean; paraQuem?: "pessoal" | "spy" | "cliente"; pastaDosVideos?: string }

/** Devolve o cartão, ou null se o roteiro não tem texto aproveitável. */
export function cartaoDoReel(roteiro: RoteiroReel, op: OpcoesCartao): CartaoReel | null {
  const falas = Array.isArray(roteiro?.falas) ? roteiro.falas : [];
  const texto = textoDoRoteiro(falas);
  if (!roteiro?.arquivo || !texto) return null;
  const { numero, nome } = partesDoArquivo(roteiro.arquivo);
  const titulo = `Reel${numero ? ` ${numero}` : ""} — ${nome.charAt(0).toUpperCase()}${nome.slice(1)}`;
  const primeira = SEM_DESTAQUE(String(falas.find((f) => SEM_DESTAQUE(String(f?.[1] ?? "")))?.[1] ?? ""));
  const campos = camposParaGravar({ paraQuem: op.paraQuem ?? "pessoal", gancho: primeira });
  return {
    id: idDoCartao(op.tenantId, roteiro.arquivo),
    title: titulo.slice(0, 200),
    description: `Vídeo ${roteiro.arquivo}.mp4${op.pastaDosVideos ? ` (pasta ${op.pastaDosVideos})` : ""}. Roteiro vindo do motor de Reels.`,
    platform: "Instagram",
    status: op.renderizado ? "revisao" : "roteiro",
    extras: { ...campos, formato: "Reels / Vídeo curto", script: texto.slice(0, 20000), origem: `reels:${roteiro.arquivo}`, value: 0, responsavel: "", clienteId: "", notas: [], hashtags: [], refs: [], anexos: [] },
  };
}

/** Separa os que já têm cartão (por id) dos novos. Nunca sobrescreve cartão existente. */
export function separarNovos(cartoes: CartaoReel[], idsExistentes: Set<string>) {
  return { novos: cartoes.filter((c) => !idsExistentes.has(c.id)), jaExistem: cartoes.filter((c) => idsExistentes.has(c.id)) };
}

/**
 * Gestor (administrador, direção, gerência) também pode vender: escolhe ver "Só os meus" (padrão) ou "Todos".
 * É preferência de tela, não permissão: quem é restrito pelo cargo continua vendo só o próprio.
 */
import { cargosDoUsuario, restritoAosProprios } from "./cargosUsuario.js";

export const PREF_VISAO = "visao_dados";
export type Visao = "meus" | "todos";

/** Financeiro, configurações e administração sempre mostram a empresa inteira. */
const SEM_FILTRO = ["/app/financeiro", "/app/configuracoes", "/app/admin", "/app/parceiros"];
export const rotaSempreCompleta = (pathname: string) => SEM_FILTRO.some((p) => pathname === p || pathname.startsWith(p + "/"));

export function ehGestor(user: any, cargos: any[], empresaAtiva?: string): boolean {
  if (!user) return false;
  // Operador da plataforma dando suporte dentro de um cliente vê tudo.
  if (user.isMaster) return !empresaAtiva || empresaAtiva === user.tenantId;
  if (user.isTenantAdmin) return true;
  if (restritoAosProprios(user, cargos)) return false;
  return cargosDoUsuario(user, cargos).some((c: any) => c.nivel === "Estratégico" || c.nivel === "Tático");
}

export const visaoDe = (user: any): Visao => (user?.preferences?.[PREF_VISAO] === "todos" ? "todos" : "meus");

import { Users } from "lucide-react";

/**
 * Módulos que, mesmo sem a empresa ter, continuam no menu no lugar deles, com cadeado: a tela abre com o pop-up.
 * O chat e Equipe e RH ficam de fora porque não trancam sozinhos; os segmentos, para o menu não encher de ramos alheios.
 */
export const CADEADO_NO_MENU = ["financeiro", "marketing", "agendamento", "bi"];

/** O cadastro de usuários faz parte de todo plano, mesmo sem o módulo de RH (que é onde a tela aparece no menu). */
export function secoesExtras({ admin, ligado }: { admin: boolean; ligado: (modulo: string) => boolean }) {
  return admin && !ligado("rh") ? [{ title: "Equipe", items: [{ name: "Usuários da Equipe", path: "/app/equipe", icon: Users }] }] : [];
}

import { useAuth } from "../contexts/AuthContext";

/**
 * Os bloqueios da empresa aberta valem para quem está vendo? Sempre para o cliente. Para o administrador do SPY
 * e o parceiro, só quando estão olhando OUTRA empresa (assim conferem o que o cliente vê sem se trancar fora).
 */
export function useBloqueios() {
  const { user, allTenantModules, activeTenantName } = useAuth();
  const propria = (user?.tenantName || "").toLowerCase();
  const aberta = (activeTenantName || user?.tenantName || "").toLowerCase();
  const daCasa = !!(user?.isMaster || user?.partnerId);
  const chave = Object.keys(allTenantModules).find((k) => k.toLowerCase() === aberta);
  return {
    valem: !daCasa || aberta !== propria,
    /** verdadeiro quando é a equipe do SPY (ou parceiro) vendo como o cliente */
    comoCliente: daCasa && aberta !== propria,
    empresa: chave,
    modulos: chave ? (allTenantModules[chave] as Record<string, any>) : null,
  };
}

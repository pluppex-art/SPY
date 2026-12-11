import { useState } from "react";
import { PageContainer } from "../../../components/PageContainer";
import { useAuth } from "../../../contexts/AuthContext";
import { useBillingStatus } from "../../../hooks/useBillingStatus";
import { ConsumoIA, ultimosMeses } from "./ConsumoIA";
import { ConsumoDosClientes } from "./ConsumoDosClientes";

/** Único lugar do consumo de IA: cada empresa vê o seu; o master vê o de todas apenas com o SPY selecionado. */
export default function ConfigConsumoIA() {
  const { user, activeTenantId } = useAuth();
  // Dados de todas as empresas só aparecem com o SPY selecionado: dentro da empresa de um cliente, só o que é dela.
  const noSpy = !!user?.isMaster && activeTenantId === user.tenantId;
  const { status } = useBillingStatus();
  const [meses] = useState(ultimosMeses);
  const [mes, setMes] = useState(meses[0].valor);

  return (
    <PageContainer title="Consumo de IA" description="Quanto a inteligência artificial foi usada, por quem e em quais dias.">
      <div className="space-y-4 pb-12">
        <ConsumoIA limite={status?.ai} meses={meses} mes={mes} onMes={setMes} />
        {noSpy && <ConsumoDosClientes mes={mes} />}
      </div>
    </PageContainer>
  );
}

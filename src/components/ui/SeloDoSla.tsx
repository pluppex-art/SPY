import { BellRing, CheckCircle2, Clock } from "lucide-react";
import { textoDoSla, type SituacaoDoSla } from "../../lib/slaPrimeiroContato";
import "./agente.css";

const ICONE = { prazo: Clock, perto: Clock, estourado: BellRing, atendido: CheckCircle2 };

/** O tempo do SLA em uma etiqueta: o relógio gira quando está perto e o sino toca quando estoura. */
export function SeloDoSla({ situacao, prefixo = "SLA" }: { situacao: SituacaoDoSla; prefixo?: string }) {
  const Icone = ICONE[situacao.fase];
  return (
    <span className={`selo-sla selo-sla--${situacao.fase}`} title={`${prefixo} de primeiro contato: ${textoDoSla(situacao)}`}>
      <Icone className="selo-sla__icone" size={11} strokeWidth={2.6} aria-hidden="true" />
      {prefixo} · {textoDoSla(situacao)}
    </span>
  );
}

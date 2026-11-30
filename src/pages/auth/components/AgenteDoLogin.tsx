import { Agente, type EstadoAgente } from "../../../components/ui/Agente";

interface Props {
  cor: string;
  campo: "email" | "senha" | null;
  /** Quantas letras o e-mail já tem: os olhos acompanham a digitação. */
  letras: number;
  entrando: boolean;
  erro: boolean;
}

/**
 * O agente recebe quem entra: segue o mouse, lê junto o e-mail e, no campo de senha, abaixa o chapéu.
 * Ele é captador de dados de venda, não bisbilhoteiro: nunca olha a senha, nem quando ela está visível.
 */
export function AgenteDoLogin({ cor, campo, letras, entrando, erro }: Props) {
  const senha = campo === "senha" && !entrando;
  const estado: EstadoAgente = entrando ? "capturando" : erro && !campo ? "erro" : "parceiro";
  const fala = entrando ? "Conferindo…" : senha ? "Pode digitar, eu não olho." : erro ? "Ops, algo não bateu." : campo === "email" ? "Anotando…" : "Oi! Bora vender?";
  return (
    <div className="flex flex-col items-center gap-2">
      <Agente
        estado={estado} cor={cor} size={88} rotulo="" interativo entrada seguirCursor
        tampado={senha}
        olhar={campo === "email" ? { x: -1 + Math.min(letras, 28) / 14, y: 1 } : null}
      />
      <p aria-live="polite" className="text-xs font-semibold" style={{ color: "#94A3B8" }}>{fala}</p>
    </div>
  );
}

import { useState } from "react";
import { MessageSquare } from "lucide-react";
import { Card } from "../card";
import { lerResumoAtendimento } from "../../../lib/resumoAtendimento";

const LIMITE = 280;

/** Mostra (somente leitura) o que o Assessor Secreto entendeu da conversa. */
export function ResumoAtendimentoCard({ texto, inteiro = false }: { texto: string | null | undefined; /** mostra o resumo todo, sem "Ver mais" */ inteiro?: boolean }) {
  const [aberto, setAberto] = useState(false);
  const r = lerResumoAtendimento(texto);
  if (!r) return null;
  const longo = !inteiro && r.resumo.length > LIMITE;
  const resumo = longo && !aberto ? `${r.resumo.slice(0, LIMITE).trimEnd()}…` : r.resumo;
  const extras = [r.retorno && `Retorno: ${r.retorno}`, r.esperava && `Esperava: R$ ${r.esperava}`].filter(Boolean).join(" · ");

  return (
    <Card className="p-3.5 bg-[var(--color-surface-elevated)] border border-[var(--color-border-default)] shadow-sm space-y-2">
      <h4 className="text-[10px] font-black uppercase tracking-wider text-[var(--color-text-muted)] flex items-center gap-1.5">
        <MessageSquare className="w-3.5 h-3.5 text-[var(--color-primary-blue)]" /> Resumo do atendimento
      </h4>

      {r.motivo && (
        <div className="rounded-[var(--radius-control)] border border-warning/30 bg-warning/10 px-2.5 py-2 text-xs text-[var(--color-text-primary)]">
          <p><strong>Motivo da repescagem:</strong> {r.motivo}{extras && ` · ${extras}`}</p>
          {r.fala && <p className="text-[11px] text-[var(--color-text-muted)] mt-0.5 break-words">{r.fala}</p>}
        </div>
      )}

      {resumo && <p className="text-xs text-[var(--color-text-primary)] leading-relaxed whitespace-pre-line break-words">{resumo}</p>}
      {longo && (
        <button type="button" onClick={() => setAberto(!aberto)} className="text-[11px] font-bold text-[var(--color-primary-blue)] hover:underline cursor-pointer">
          {aberto ? "Ver menos" : "Ver mais"}
        </button>
      )}

      {r.proximoPasso && <p className="text-xs text-[var(--color-text-muted)] break-words"><strong>Próximo passo:</strong> {r.proximoPasso}</p>}
      {r.sugestao && <p className="text-xs text-[var(--color-text-muted)] break-words"><strong>Sugestão (confirme):</strong> {r.sugestao}</p>}
    </Card>
  );
}

import { useState } from "react";
import { Copy, Check, KeyRound } from "lucide-react";
import { IconeTroca } from "../../IconeTroca";
import { toast } from "sonner";
import { Modal } from "../../modal";
import { Button } from "../../button";

export type CredenciaisAcesso = {
  nome: string;
  email: string;
  /** Vazio quando o colaborador recebeu convite por e-mail e define a própria senha. */
  senha?: string;
};

/** Link de entrada do sistema (mesma origem em que o admin está logado). */
export const linkDeAcesso = () => `${window.location.origin}/login`;

function Linha({ rotulo, valor, mono }: { rotulo: string; valor: string; mono?: boolean }) {
  const [copiado, setCopiado] = useState(false);
  const copiar = async () => {
    try {
      await navigator.clipboard.writeText(valor);
      setCopiado(true);
      setTimeout(() => setCopiado(false), 1500);
    } catch {
      toast.error("Não foi possível copiar. Selecione o texto e copie manualmente.");
    }
  };
  return (
    <div className="space-y-1">
      <p className="text-[10px] font-black uppercase tracking-wider text-[var(--color-text-muted)]">{rotulo}</p>
      <div className="flex items-center gap-2 rounded-[var(--radius-control)] border border-[var(--color-border)] bg-[var(--color-surface-sunken)] px-3 py-2">
        <span className={`flex-1 min-w-0 truncate text-sm select-all ${mono ? "font-mono" : ""}`}>{valor}</span>
        <button type="button" onClick={copiar} aria-label={`Copiar ${rotulo}`} className="shrink-0 text-[var(--color-text-muted)] hover:text-[var(--color-text-primary)] cursor-pointer">
          <IconeTroca trocado={copiado} antes={<Copy size={15} />} depois={<Check size={15} />} />
        </button>
      </div>
    </div>
  );
}

export function CredenciaisAcessoModal({ dados, onClose }: { dados: CredenciaisAcesso | null; onClose: () => void }) {
  const link = linkDeAcesso();
  const textoCompleto = dados
    ? `Acesso ao SPY\nLink: ${link}\nE-mail: ${dados.email}${dados.senha ? `\nSenha: ${dados.senha}` : ""}`
    : "";
  return (
    <Modal
      isOpen={!!dados}
      onClose={onClose}
      title={<span className="flex items-center gap-2"><KeyRound size={18} /> Acesso de {dados?.nome}</span>}
      description={dados?.senha
        ? "Envie estes dados ao colaborador por um canal seguro. A senha não fica salva em nenhum outro lugar."
        : "O colaborador recebeu um convite por e-mail e define a própria senha pelo link recebido."}
      maxWidth="max-w-md"
      closeOnBackdrop={false}
      footer={
        <div className="flex justify-end gap-2">
          <Button variant="outline" onClick={() => { navigator.clipboard.writeText(textoCompleto).then(() => toast.success("Dados copiados"), () => toast.error("Não foi possível copiar")); }}>
            <Copy size={14} className="mr-1.5" /> Copiar tudo
          </Button>
          <Button onClick={onClose}>Concluir</Button>
        </div>
      }
    >
      {dados && (
        <div className="space-y-3">
          <Linha rotulo="Link de acesso" valor={link} />
          <Linha rotulo="E-mail" valor={dados.email} />
          {dados.senha && <Linha rotulo="Senha" valor={dados.senha} mono />}
        </div>
      )}
    </Modal>
  );
}

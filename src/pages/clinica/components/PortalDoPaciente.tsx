// Faixa na tela de Pacientes: ligar o portal e copiar o link para mandar aos pacientes.
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { Button } from "../../../components/ui/button";
import { confirmDialog } from "../../../components/ui/confirm-dialog";
import { apiFetch } from "../../../lib/apiClient";

export function PortalDoPaciente({ tenantId }: { tenantId: string }) {
  const [portal, setPortal] = useState<{ ativo: boolean; admin: boolean; link: string } | null>(null);
  const [ocupado, setOcupado] = useState(false);
  const url = `/api/clinica/portal?tenantId=${encodeURIComponent(tenantId)}`;

  useEffect(() => {
    // Sem resposta (ambiente sem o portal), a faixa simplesmente não aparece.
    apiFetch(url).then(async (r) => setPortal(r.ok ? await r.json() : null)).catch(() => setPortal(null));
  }, [url]);

  if (!portal || (!portal.ativo && !portal.admin)) return null;

  const mudar = async (ativo: boolean) => {
    if (!(await confirmDialog({
      title: ativo ? "Ligar o portal do paciente?" : "Desligar o portal?",
      description: ativo ? "Quem tiver o número cadastrado como paciente poderá entrar com um código enviado pelo WhatsApp da clínica." : "Ninguém mais consegue entrar pelo link.",
      confirmLabel: ativo ? "Ligar" : "Desligar",
    }))) return;
    setOcupado(true);
    try {
      const r = await apiFetch(url, { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ ativo, tenantId }) });
      const j = await r.json();
      if (!r.ok) throw new Error(j.error);
      setPortal(j);
    } catch (e: any) { toast.error(e.message || "Não foi possível salvar."); }
    finally { setOcupado(false); }
  };

  return (
    <div className="flex flex-wrap items-center justify-between gap-2 rounded-[var(--radius-control)] border border-[var(--color-border-default)] bg-[var(--color-surface-elevated)] p-3 text-xs">
      <span className="text-[var(--color-text-primary)]">
        <strong>Portal do paciente:</strong> {portal.ativo ? "ligado" : "desligado"}
        <span className="ml-2 text-[var(--color-text-muted)]">O paciente vê consultas, confirma presença e preenche fichas.</span>
      </span>
      <span className="flex gap-2">
        {portal.ativo && <Button variant="outline" className="h-8 text-xs" onClick={() => navigator.clipboard.writeText(portal.link).then(() => toast.success("Link copiado."), () => toast.error(portal.link))}>Copiar link</Button>}
        {portal.admin && <Button variant={portal.ativo ? "ghost" : "default"} className="h-8 text-xs" disabled={ocupado} onClick={() => mudar(!portal.ativo)}>{portal.ativo ? "Desligar" : "Ligar"}</Button>}
      </span>
    </div>
  );
}

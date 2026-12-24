// Acompanhamento pós-operatório de um paciente: a equipe informa a data e o sistema envia o checklist nos dias combinados.
import { useCallback, useEffect, useState } from "react";
import { toast } from "sonner";
import { Button } from "../../../components/ui/button";
import { confirmDialog } from "../../../components/ui/confirm-dialog";
import { apiFetch } from "../../../lib/apiClient";

interface Acompanhamento { id: string; cirurgia_em: string; procedimento: string; dias: number[]; ativo: boolean }

const CAMPO = "rounded-[var(--radius-control)] border border-[var(--color-border-default)] bg-[var(--color-surface-sunken)] px-3 py-2 text-sm text-[var(--color-text-primary)]";
const dataBR = (d: string) => d.split("-").reverse().join("/");

export function PosOperatorio({ pacienteId }: { pacienteId: string }) {
  const [lista, setLista] = useState<Acompanhamento[]>([]);
  const [data, setData] = useState("");
  const [procedimento, setProcedimento] = useState("");
  const [dias, setDias] = useState("1, 3, 7, 30");
  const [ocupado, setOcupado] = useState(false);

  const chamar = async (url: string, init?: RequestInit) => {
    const r = await apiFetch(url, init);
    const j = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(j.error || "Não foi possível concluir.");
    return j;
  };

  const carregar = useCallback(async () => {
    try { setLista((await chamar(`/api/clinica/pos-operatorio?pacienteId=${encodeURIComponent(pacienteId)}`)).acompanhamentos); }
    catch (e: any) { toast.error(e.message); }
  }, [pacienteId]);
  useEffect(() => { carregar(); }, [carregar]);

  const agir = async (fn: () => Promise<void>) => {
    setOcupado(true);
    try { await fn(); await carregar(); } catch (e: any) { toast.error(e.message); } finally { setOcupado(false); }
  };

  const iniciar = async () => {
    if (!data) return toast.error("Informe a data do procedimento.");
    if (!(await confirmDialog({ title: "Ligar o acompanhamento?", description: `O paciente vai receber mensagens no WhatsApp nos dias ${dias} depois de ${dataBR(data)}.`, confirmLabel: "Ligar" }))) return;
    await agir(async () => {
      await chamar("/api/clinica/pos-operatorio", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ pacienteId, cirurgiaEm: data, procedimento, dias }) });
      setData(""); setProcedimento(""); toast.success("Acompanhamento ligado.");
    });
  };

  const encerrar = (a: Acompanhamento) => agir(async () => {
    await chamar(`/api/clinica/pos-operatorio/${a.id}/encerrar`, { method: "POST" });
    toast.success("Acompanhamento encerrado.");
  });

  return (
    <section className="space-y-2 rounded-[var(--radius-control)] border border-[var(--color-border-subtle)] p-3 text-xs">
      <h4 className="font-bold text-[var(--color-text-primary)]">Pós-operatório automático</h4>
      <p className="text-[var(--color-text-muted)]">Nos dias escolhidos, o paciente recebe o checklist pelo WhatsApp (entre 9h e 19h). Sem resposta em 24 h, a equipe é avisada.</p>
      {lista.map((a) => (
        <div key={a.id} className="flex flex-wrap items-center justify-between gap-2 text-[var(--color-text-primary)]">
          <span>{dataBR(a.cirurgia_em)}{a.procedimento ? ` · ${a.procedimento}` : ""} · dias {a.dias.join(", ")} · {a.ativo ? "ligado" : "encerrado"}</span>
          {a.ativo && <Button variant="outline" className="h-7 text-[11px]" disabled={ocupado} onClick={() => encerrar(a)}>Encerrar</Button>}
        </div>
      ))}
      <div className="flex flex-wrap items-end gap-2">
        <label className="grid gap-1 text-[var(--color-text-muted)]">Data do procedimento<input type="date" className={CAMPO} value={data} onChange={(e) => setData(e.target.value)} /></label>
        <label className="grid flex-1 gap-1 text-[var(--color-text-muted)]">Procedimento (opcional)<input className={CAMPO} maxLength={160} value={procedimento} onChange={(e) => setProcedimento(e.target.value)} /></label>
        <label className="grid gap-1 text-[var(--color-text-muted)]">Dias<input className={`${CAMPO} w-28`} value={dias} onChange={(e) => setDias(e.target.value)} /></label>
        <Button className="h-9 text-xs font-bold" disabled={ocupado} onClick={iniciar}>Ligar</Button>
      </div>
    </section>
  );
}

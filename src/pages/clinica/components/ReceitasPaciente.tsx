// Receitas de um paciente: gerar, baixar para assinar com o certificado ICP-Brasil, devolver assinada e enviar.
// Ver server/receitas.ts.
import { useCallback, useEffect, useState } from "react";
import { toast } from "sonner";
import { Modal } from "../../../components/ui/modal";
import { Button } from "../../../components/ui/button";
import { apiFetch } from "../../../lib/apiClient";
import { confirmDialog } from "../../../components/ui/confirm-dialog";

interface Receita { id: string; texto: string; profissional: string; registro: string; criadaEm: string; assinadaEm: string | null; enviadaEm: string | null; canceladaEm: string | null; link: string | null }

const CAMPO = "w-full rounded-lg border border-[var(--color-border-default)] bg-[var(--color-surface)] px-3 py-2 text-sm text-[var(--color-text-primary)]";
const dia = (d: string) => new Date(d).toLocaleDateString("pt-BR");

export function ReceitasPaciente({ paciente, onClose }: { paciente: { id: string; nome: string }; onClose: () => void }) {
  const [receitas, setReceitas] = useState<Receita[] | null>(null);
  // O último profissional usado neste aparelho já vem preenchido.
  const [profissional, setProfissional] = useState(() => localStorage.getItem("receita-profissional") || "");
  const [registro, setRegistro] = useState(() => localStorage.getItem("receita-registro") || "");
  const [texto, setTexto] = useState("");
  const [ocupado, setOcupado] = useState(false);

  const pedir = async (url: string, init?: RequestInit) => {
    const r = await apiFetch(url, init);
    if (!r.ok) throw new Error((await r.json().catch(() => ({}))).error || "Não foi possível concluir.");
    return r;
  };
  const carregar = useCallback(async () => {
    try { setReceitas((await (await pedir(`/api/clinica/receitas?pacienteId=${encodeURIComponent(paciente.id)}`)).json()).receitas || []); }
    catch (e: any) { toast.error(e.message); setReceitas([]); }
  }, [paciente.id]);
  useEffect(() => { void carregar(); }, [carregar]);

  const agir = async (fn: () => Promise<unknown>, ok?: string) => {
    setOcupado(true);
    try { await fn(); if (ok) toast.success(ok); await carregar(); } catch (e: any) { toast.error(e.message); } finally { setOcupado(false); }
  };
  const json = (corpo: unknown) => ({ method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(corpo) });

  const gerar = () => agir(async () => {
    await pedir("/api/clinica/receitas", json({ pacienteId: paciente.id, texto, profissional, registro }));
    localStorage.setItem("receita-profissional", profissional); localStorage.setItem("receita-registro", registro);
    setTexto("");
  }, "Receita gerada. Agora baixe e assine.");

  const baixar = (r: Receita) => agir(async () => {
    const url = URL.createObjectURL(await (await pedir(`/api/clinica/receitas/${r.id}/pdf`)).blob());
    const a = document.createElement("a");
    a.href = url; a.download = `receita-${r.id.slice(0, 8)}.pdf`; a.click();
    setTimeout(() => URL.revokeObjectURL(url), 2000);
  });
  const devolver = (r: Receita, arquivo?: File | null) => {
    if (!arquivo) return;
    void agir(() => pedir(`/api/clinica/receitas/${r.id}/assinada`, { method: "POST", headers: { "Content-Type": "application/pdf" }, body: arquivo }), "Receita assinada recebida.");
  };
  const cancelar = async (r: Receita) => {
    if (!(await confirmDialog({ title: "Cancelar receita", description: "O link do paciente deixa de abrir. A receita continua no histórico." }))) return;
    void agir(() => pedir(`/api/clinica/receitas/${r.id}/cancelar`, json({})), "Receita cancelada.");
  };

  return (
    <Modal isOpen onClose={onClose} maxWidth="max-w-2xl" title={`Receitas de ${paciente.nome}`} description="Assinatura com o certificado ICP-Brasil do profissional. Não serve para receita de controle especial.">
      <div className="space-y-4">
        <div className="space-y-2 rounded-xl border border-[var(--color-border-subtle)] p-3">
          <div className="grid sm:grid-cols-2 gap-2">
            <input className={CAMPO} aria-label="Nome do profissional" placeholder="Nome do profissional" value={profissional} onChange={(e) => setProfissional(e.target.value)} />
            <input className={CAMPO} aria-label="Registro profissional" placeholder="Registro (ex.: CRM-TO 1234)" value={registro} onChange={(e) => setRegistro(e.target.value)} />
          </div>
          <textarea className={`${CAMPO} resize-y`} rows={5} aria-label="Texto da receita" placeholder={"1) Medicamento, dose\n   Como tomar e por quantos dias"} value={texto} onChange={(e) => setTexto(e.target.value)} />
          <Button onClick={gerar} disabled={ocupado || !texto.trim() || !profissional.trim() || !registro.trim()} className="h-9 px-4 text-xs font-bold">Gerar receita</Button>
        </div>

        {receitas === null && <p className="text-sm text-[var(--color-text-muted)]">Carregando…</p>}
        {receitas?.length === 0 && <p className="text-sm text-[var(--color-text-muted)]">Nenhuma receita ainda.</p>}
        {receitas?.map((r) => (
          <article key={r.id} className="rounded-xl border border-[var(--color-border-subtle)] p-3 space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
              <b className="text-[var(--color-text-primary)]">{dia(r.criadaEm)} · {r.profissional}</b>
              <span className="font-semibold text-[var(--color-text-muted)]">{r.canceladaEm ? "Cancelada" : r.assinadaEm ? (r.enviadaEm ? "Assinada e enviada" : "Assinada") : "Falta assinar"}</span>
            </div>
            <p className="text-sm whitespace-pre-wrap line-clamp-3 text-[var(--color-text-secondary)]">{r.texto}</p>
            {!r.canceladaEm && (
              <div className="flex flex-wrap items-center gap-2">
                {!r.assinadaEm && <>
                  <Button variant="outline" disabled={ocupado} onClick={() => baixar(r)} className="h-8 px-3 text-xs">1. Baixar para assinar</Button>
                  <label className="h-8 px-3 inline-flex items-center rounded-lg border border-[var(--color-border-default)] text-xs font-medium cursor-pointer">
                    2. Enviar o PDF assinado
                    <input type="file" accept="application/pdf" className="hidden" disabled={ocupado} onChange={(e) => { devolver(r, e.target.files?.[0]); e.target.value = ""; }} />
                  </label>
                </>}
                {r.link && <>
                  <Button disabled={ocupado} onClick={() => agir(() => pedir(`/api/clinica/receitas/${r.id}/enviar`, json({})), "Enviada no WhatsApp.")} className="h-8 px-3 text-xs">Enviar no WhatsApp</Button>
                  <Button variant="outline" onClick={() => navigator.clipboard.writeText(r.link!).then(() => toast.success("Link copiado."))} className="h-8 px-3 text-xs">Copiar link</Button>
                  <a href="https://validar.iti.gov.br" target="_blank" rel="noreferrer" className="text-xs underline">Conferir no validar.iti.gov.br</a>
                </>}
                <button type="button" disabled={ocupado} onClick={() => cancelar(r)} className="text-xs font-bold text-[var(--color-danger)] bg-transparent border-none cursor-pointer">Cancelar</button>
              </div>
            )}
          </article>
        ))}
      </div>
    </Modal>
  );
}

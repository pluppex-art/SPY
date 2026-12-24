// Fichas de um paciente: criar o link, enviar pelo WhatsApp e ler as respostas.
import { useCallback, useEffect, useState } from "react";
import { toast } from "sonner";
import { AlertTriangle, Copy, Send, Trash2 } from "lucide-react";
import { Modal } from "../../../components/ui/modal";
import { Button } from "../../../components/ui/button";
import { confirmDialog } from "../../../components/ui/confirm-dialog";
import { apiFetch } from "../../../lib/apiClient";
import { PosOperatorio } from "./PosOperatorio";
import { MODELOS, NOMES_FICHA, alertas, pendencias, textoDaResposta, type Pergunta, type Respostas, type TipoFicha } from "../../../lib/fichaPaciente";

interface Ficha { id: string; tipo: TipoFicha; status: "aguardando" | "respondido"; itens: Pergunta[]; respostas: Respostas | null; link: string | null; criado_em: string; respondido_em: string | null }

const dia = (iso: string) => new Date(iso).toLocaleDateString("pt-BR", { timeZone: "America/Sao_Paulo" });

export function FichasPaciente({ paciente, onClose }: { paciente: { id: string; nome: string }; onClose: () => void }) {
  const [fichas, setFichas] = useState<Ficha[] | null>(null);
  const [tipo, setTipo] = useState<TipoFicha>("anamnese");
  const [fora, setFora] = useState<Set<string>>(new Set());
  const [extras, setExtras] = useState("");
  const [ocupado, setOcupado] = useState(false);
  const [aberta, setAberta] = useState<string | null>(null);

  const chamar = async (url: string, init?: RequestInit) => {
    const r = await apiFetch(url, init);
    const j = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(j.error || "Não foi possível concluir.");
    return j;
  };

  const carregar = useCallback(async () => {
    try { setFichas((await chamar(`/api/clinica/fichas?pacienteId=${encodeURIComponent(paciente.id)}`)).fichas); }
    catch (e: any) { setFichas([]); toast.error(e.message); }
  }, [paciente.id]);
  useEffect(() => { carregar(); }, [carregar]);

  const agir = async (fn: () => Promise<void>) => {
    setOcupado(true);
    try { await fn(); } catch (e: any) { toast.error(e.message); } finally { setOcupado(false); }
  };

  const criar = () => agir(async () => {
    await chamar("/api/clinica/fichas", {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ pacienteId: paciente.id, tipo, incluir: MODELOS[tipo].map((q) => q.id).filter((id) => !fora.has(id)), extras: extras.split("\n") }),
    });
    setExtras(""); toast.success("Link criado. Envie pelo WhatsApp ou copie."); await carregar();
  });

  const enviar = (f: Ficha) => agir(async () => {
    const r = await chamar(`/api/clinica/fichas/${f.id}/enviar`, { method: "POST" });
    if (r.enviado) toast.success("Enviado pelo WhatsApp.");
    else toast.error(`Não foi enviado: ${r.motivo}. Copie o link.`);
  });

  const copiar = async (link: string) => {
    try { await navigator.clipboard.writeText(link); toast.success("Link copiado."); }
    catch { toast.error("Não consegui copiar. Link: " + link); }
  };

  const cancelar = async (f: Ficha) => {
    if (!(await confirmDialog({ title: "Cancelar este link?", description: "O paciente não vai mais conseguir abrir a ficha.", confirmLabel: "Cancelar link", variant: "danger" }))) return;
    await agir(async () => { await chamar(`/api/clinica/fichas/${f.id}`, { method: "DELETE" }); await carregar(); });
  };

  return (
    <Modal isOpen onClose={onClose} maxWidth="max-w-2xl" title={`Fichas de ${paciente.nome}`} description="O paciente preenche pelo celular, por um link que vale 7 dias.">
      <div className="space-y-5">
        <section className="space-y-3 rounded-[var(--radius-control)] border border-[var(--color-border-subtle)] p-3">
          <div className="flex flex-wrap gap-2">
            {(Object.keys(NOMES_FICHA) as TipoFicha[]).map((t) => (
              <Button key={t} variant={tipo === t ? "default" : "outline"} className="h-8 text-xs" onClick={() => { setTipo(t); setFora(new Set()); }}>{NOMES_FICHA[t]}</Button>
            ))}
          </div>
          <div className="grid gap-1 text-xs text-[var(--color-text-primary)]">
            {MODELOS[tipo].map((q) => (
              <label key={q.id} className="flex items-start gap-2">
                <input type="checkbox" checked={!fora.has(q.id)} onChange={() => setFora((s) => { const n = new Set(s); if (!n.delete(q.id)) n.add(q.id); return n; })} />
                <span>{q.texto}</span>
              </label>
            ))}
          </div>
          <textarea value={extras} onChange={(e) => setExtras(e.target.value)} rows={2} placeholder="Itens da sua clínica, um por linha (opcional)"
            className="w-full rounded-[var(--radius-control)] border border-[var(--color-border-default)] bg-[var(--color-surface-sunken)] px-3 py-2 text-sm text-[var(--color-text-primary)]" />
          <Button onClick={criar} disabled={ocupado} className="h-9 text-xs font-bold">Criar link</Button>
        </section>

        <PosOperatorio pacienteId={paciente.id} />

        <section className="space-y-2">
          {fichas === null && <p className="text-xs text-[var(--color-text-muted)]">Carregando...</p>}
          {fichas?.length === 0 && <p className="text-xs text-[var(--color-text-muted)]">Nenhuma ficha ainda.</p>}
          {fichas?.map((f) => {
            const atencao = f.respostas ? alertas(f.itens, f.respostas) : [];
            const faltando = f.respostas ? pendencias(f.itens, f.respostas) : [];
            return (
              <div key={f.id} className="rounded-[var(--radius-control)] border border-[var(--color-border-subtle)] p-3 text-xs">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="text-[var(--color-text-primary)]">
                    <strong>{NOMES_FICHA[f.tipo]}</strong>{" "}
                    <span className="text-[var(--color-text-muted)]">
                      {f.status === "respondido" ? `respondida em ${dia(f.respondido_em!)}` : f.link ? `aguardando desde ${dia(f.criado_em)}` : "link vencido"}
                    </span>
                    {atencao.length > 0 && <span className="ml-2 inline-flex items-center gap-1 font-bold text-rose-500"><AlertTriangle className="h-3.5 w-3.5" />{atencao.length} alerta(s)</span>}
                    {faltando.length > 0 && <span className="ml-2 text-amber-500">{faltando.length} item(ns) sem marcar</span>}
                  </div>
                  <div className="flex gap-1.5">
                    {f.status === "respondido" && <Button variant="outline" className="h-7 text-[11px]" onClick={() => setAberta(aberta === f.id ? null : f.id)}>{aberta === f.id ? "Fechar" : "Ver respostas"}</Button>}
                    {f.link && <>
                      <Button variant="outline" className="h-7 gap-1 text-[11px]" disabled={ocupado} onClick={() => enviar(f)}><Send className="h-3 w-3" />WhatsApp</Button>
                      <Button variant="outline" className="h-7 gap-1 text-[11px]" onClick={() => copiar(f.link!)}><Copy className="h-3 w-3" />Copiar</Button>
                    </>}
                    {f.status === "aguardando" && <Button variant="ghost" className="h-7 px-2" aria-label="Cancelar link" disabled={ocupado} onClick={() => cancelar(f)}><Trash2 className="h-3 w-3" /></Button>}
                  </div>
                </div>
                {aberta === f.id && f.respostas && (
                  <dl className="mt-3 space-y-2 border-t border-[var(--color-border-subtle)] pt-3">
                    {f.itens.map((q) => (
                      <div key={q.id}>
                        <dt className="text-[var(--color-text-muted)]">{q.texto}</dt>
                        <dd className={atencao.includes(q) ? "font-bold text-rose-500" : "text-[var(--color-text-primary)]"}>{textoDaResposta(q, f.respostas![q.id])}</dd>
                      </div>
                    ))}
                  </dl>
                )}
              </div>
            );
          })}
        </section>
      </div>
    </Modal>
  );
}

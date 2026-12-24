// Fotos clínicas de um paciente: enviar o original, ver por momento (antes, durante, depois), baixar e apagar.
import { useCallback, useEffect, useState } from "react";
import { toast } from "sonner";
import { Download, Trash2 } from "lucide-react";
import { Modal } from "../../../components/ui/modal";
import { Button } from "../../../components/ui/button";
import { confirmDialog } from "../../../components/ui/confirm-dialog";
import { apiFetch } from "../../../lib/apiClient";
import { supabase } from "../../../lib/supabase";

interface Foto { id: string; nome: string; mime: string; tamanho: number; momento: string; data: string; observacao: string; url: string | null }

const MOMENTOS: Array<[string, string]> = [["antes", "Antes"], ["durante", "Durante"], ["depois", "Depois"], ["outro", "Outras"]];
const CAMPO = "rounded-[var(--radius-control)] border border-[var(--color-border-default)] bg-[var(--color-surface-sunken)] px-3 py-2 text-sm text-[var(--color-text-primary)]";
const hoje = () => new Date().toLocaleDateString("en-CA", { timeZone: "America/Sao_Paulo" });

export function FotosPaciente({ paciente, onClose }: { paciente: { id: string; nome: string }; onClose: () => void }) {
  const [fotos, setFotos] = useState<Foto[] | null>(null);
  const [momento, setMomento] = useState("antes");
  const [dataFoto, setDataFoto] = useState(hoje);
  const [observacao, setObservacao] = useState("");
  const [consentimento, setConsentimento] = useState(false);
  const [progresso, setProgresso] = useState("");

  const chamar = async (url: string, init?: RequestInit) => {
    const r = await apiFetch(url, init);
    const j = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(j.error || "Não foi possível concluir.");
    return j;
  };
  const carregar = useCallback(async () => {
    try { setFotos((await chamar(`/api/clinica/fotos?pacienteId=${encodeURIComponent(paciente.id)}`)).fotos); }
    catch (e: any) { setFotos([]); toast.error(e.message); }
  }, [paciente.id]);
  useEffect(() => { carregar(); }, [carregar]);

  const enviar = async (arquivos: File[]) => {
    if (!supabase || !arquivos.length) return;
    let feitas = 0;
    for (const [i, arquivo] of arquivos.entries()) {
      setProgresso(`Enviando ${i + 1} de ${arquivos.length}...`);
      // Alguns aparelhos não informam o tipo de HEIC.
      const mime = arquivo.type || (/\.hei[cf]$/i.test(arquivo.name) ? "image/heic" : "");
      try {
        const e = await chamar("/api/clinica/fotos", {
          method: "POST", headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ pacienteId: paciente.id, nome: arquivo.name, mime, tamanho: arquivo.size, momento, dataFoto, observacao, consentimento }),
        });
        const { error } = await supabase.storage.from("fotos-clinicas").uploadToSignedUrl(e.caminho, e.token, arquivo, { contentType: mime });
        if (error) throw new Error(error.message);
        await chamar(`/api/clinica/fotos/${e.id}/confirmar`, { method: "POST" });
        feitas++;
      } catch (x: any) { toast.error(`${arquivo.name}: ${x.message}`); }
    }
    setProgresso("");
    if (feitas) toast.success(`${feitas} foto(s) guardada(s).`);
    await carregar();
  };

  const baixar = async (f: Foto) => {
    try { window.location.assign((await chamar(`/api/clinica/fotos/${f.id}/baixar`)).url); } catch (e: any) { toast.error(e.message); }
  };
  const apagar = async (f: Foto) => {
    if (!(await confirmDialog({ title: "Tirar esta foto da ficha?", description: "Ela sai da tela. O arquivo continua guardado, porque é registro clínico.", confirmLabel: "Tirar", variant: "danger" }))) return;
    try { await chamar(`/api/clinica/fotos/${f.id}`, { method: "DELETE" }); await carregar(); } catch (e: any) { toast.error(e.message); }
  };

  return (
    <Modal isOpen onClose={onClose} maxWidth="max-w-4xl" title={`Fotos de ${paciente.nome}`} description="O arquivo é guardado como foi tirado, sem compressão, em área fechada.">
      <div className="space-y-5">
        <section className="space-y-2 rounded-[var(--radius-control)] border border-[var(--color-border-subtle)] p-3 text-xs">
          <div className="flex flex-wrap items-end gap-2 text-[var(--color-text-muted)]">
            <label className="grid gap-1">Momento<select className={CAMPO} value={momento} onChange={(e) => setMomento(e.target.value)}>{MOMENTOS.map(([v, n]) => <option key={v} value={v}>{n}</option>)}</select></label>
            <label className="grid gap-1">Data<input type="date" className={CAMPO} value={dataFoto} onChange={(e) => setDataFoto(e.target.value)} /></label>
            <label className="grid flex-1 gap-1">Observação (opcional)<input className={CAMPO} maxLength={300} value={observacao} onChange={(e) => setObservacao(e.target.value)} /></label>
          </div>
          <label className="flex items-start gap-2 text-[var(--color-text-primary)]">
            <input type="checkbox" checked={consentimento} onChange={(e) => setConsentimento(e.target.checked)} />
            <span>O paciente autorizou o registro e a guarda destas fotos.</span>
          </label>
          <input type="file" multiple accept="image/jpeg,image/png,image/webp,.heic,.heif" disabled={!consentimento || !!progresso} aria-label="Escolher fotos"
            onChange={(e) => { const lista = Array.from(e.target.files || []); e.target.value = ""; enviar(lista); }} className="text-[var(--color-text-primary)]" />
          {progresso && <p className="text-[var(--color-text-muted)]">{progresso}</p>}
        </section>

        {fotos === null && <p className="text-xs text-[var(--color-text-muted)]">Carregando...</p>}
        {fotos?.length === 0 && <p className="text-xs text-[var(--color-text-muted)]">Nenhuma foto ainda.</p>}
        {MOMENTOS.map(([v, titulo]) => {
          const grupo = (fotos || []).filter((f) => f.momento === v);
          if (!grupo.length) return null;
          return (
            <section key={v} className="space-y-2">
              <h4 className="text-xs font-bold uppercase text-[var(--color-text-faint)]">{titulo}</h4>
              <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
                {grupo.map((f) => (
                  <figure key={f.id} className="overflow-hidden rounded-[var(--radius-control)] border border-[var(--color-border-subtle)]">
                    {f.url && !/hei[cf]/.test(f.mime)
                      ? <a href={f.url} target="_blank" rel="noreferrer"><img src={f.url} alt={`Foto ${titulo.toLowerCase()} de ${f.data}`} className="aspect-square w-full object-cover" /></a>
                      : <div className="flex aspect-square items-center justify-center p-2 text-center text-[11px] text-[var(--color-text-muted)]">Foto HEIC: baixe para ver</div>}
                    <figcaption className="flex items-center justify-between gap-1 p-2 text-[11px] text-[var(--color-text-muted)]">
                      <span className="truncate" title={f.observacao || f.nome}>{f.data.split("-").reverse().join("/")}{f.observacao ? ` · ${f.observacao}` : ""}</span>
                      <span className="flex shrink-0 gap-1">
                        <Button variant="ghost" className="h-6 px-1.5" aria-label="Baixar original" onClick={() => baixar(f)}><Download className="h-3 w-3" /></Button>
                        <Button variant="ghost" className="h-6 px-1.5" aria-label="Tirar da ficha" onClick={() => apagar(f)}><Trash2 className="h-3 w-3" /></Button>
                      </span>
                    </figcaption>
                  </figure>
                ))}
              </div>
            </section>
          );
        })}
      </div>
    </Modal>
  );
}

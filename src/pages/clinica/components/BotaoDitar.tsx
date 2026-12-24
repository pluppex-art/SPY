// Botão de ditado de um campo do prontuário: grava, manda para o transcritor próprio e acrescenta o texto ao campo.
// Quem dita confere o texto antes de salvar. Ver server/vozProntuario.ts.
import { useEffect, useRef, useState } from "react";
import { Loader2, Mic, Square } from "lucide-react";
import { toast } from "sonner";
import { apiFetch } from "../../../lib/apiClient";

const MAX_MS = 5 * 60_000;

/** O servidor tem o transcritor configurado e o aparelho sabe gravar? */
export function useVozLigada() {
  const [ligada, setLigada] = useState(false);
  useEffect(() => {
    if (typeof MediaRecorder === "undefined" || !navigator.mediaDevices?.getUserMedia) return;
    apiFetch("/api/clinica/voz").then(async (r) => { if (r.ok) setLigada((await r.json()).ligada === true); }).catch(() => {});
  }, []);
  return ligada;
}

export function BotaoDitar({ campo, onTexto, onOcupado }: { campo: string; onTexto: (t: string) => void; onOcupado: (ocupado: boolean) => void }) {
  const [estado, setEstado] = useState<"parado" | "gravando" | "enviando">("parado");
  const gravador = useRef<MediaRecorder | null>(null);
  const vivo = useRef(true);
  const prazo = useRef<ReturnType<typeof setTimeout>>(undefined);

  useEffect(() => {
    vivo.current = true;
    return () => { vivo.current = false; clearTimeout(prazo.current); if (gravador.current?.state === "recording") gravador.current.stop(); };
  }, []);

  const enviar = async (audio: Blob) => {
    setEstado("enviando");
    try {
      const r = await apiFetch("/api/clinica/voz/transcrever", { method: "POST", headers: { "Content-Type": audio.type || "audio/webm" }, body: audio });
      const j = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(j.error || "Não foi possível transcrever.");
      if (vivo.current) onTexto(j.texto);
    } catch (e: any) {
      toast.error(e.message);
    } finally {
      if (vivo.current) { setEstado("parado"); onOcupado(false); }
    }
  };

  const gravar = async () => {
    try {
      const fluxo = await navigator.mediaDevices.getUserMedia({ audio: true });
      const formato = ["audio/webm;codecs=opus", "audio/mp4", "audio/ogg;codecs=opus"].find((t) => MediaRecorder.isTypeSupported(t));
      const rec = new MediaRecorder(fluxo, { ...(formato ? { mimeType: formato } : {}), audioBitsPerSecond: 32000 });
      const partes: Blob[] = [];
      rec.ondataavailable = (e) => { if (e.data.size) partes.push(e.data); };
      rec.onstop = () => {
        clearTimeout(prazo.current);
        fluxo.getTracks().forEach((t) => t.stop());
        if (vivo.current) void enviar(new Blob(partes, { type: (rec.mimeType || "audio/webm").split(";")[0] }));
      };
      rec.start();
      gravador.current = rec;
      prazo.current = setTimeout(() => { if (rec.state === "recording") rec.stop(); }, MAX_MS);
      setEstado("gravando");
      onOcupado(true);
    } catch {
      toast.error("Não consegui usar o microfone. Libere o acesso no navegador.");
    }
  };

  return (
    <button
      type="button"
      onClick={() => (estado === "gravando" ? gravador.current?.stop() : void gravar())}
      disabled={estado === "enviando"}
      aria-label={estado === "gravando" ? `Parar de ditar ${campo}` : `Ditar ${campo}`}
      className={`inline-flex items-center gap-1 rounded-md border border-[var(--color-border-default)] bg-transparent px-2 py-1 text-[10px] font-bold cursor-pointer ${estado === "gravando" ? "text-rose-500" : "text-[var(--color-text-muted)]"}`}
    >
      {estado === "enviando" ? <Loader2 className="w-3 h-3 animate-spin" /> : estado === "gravando" ? <Square className="w-3 h-3" /> : <Mic className="w-3 h-3" />}
      {estado === "enviando" ? "Escrevendo…" : estado === "gravando" ? "Parar" : "Ditar"}
    </button>
  );
}

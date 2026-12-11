import { useRef, useState } from "react";
import { ImagePlus, Loader2 } from "lucide-react";
import { Button } from "../../../../components/ui/button";
import { lerPartes, type Parte } from "../../../../lib/blocosHtml";
import { campoInput } from "../Formularios/CamposLista";

/** Campos para mudar cada parte da página (textos e imagens), sem mostrar o código. */
export function EditorDePartes({ html, onChange, semFormulario, enviarImagem }: {
  html: string; onChange: (h: string) => void; semFormulario?: boolean; enviarImagem: (f: File) => Promise<string | null>;
}) {
  // Só relê o HTML quando ele muda por fora (outra página, IA, desfazer): enquanto a pessoa digita, os campos são os mesmos.
  const lido = useRef<{ html: string; semFormulario?: boolean; doc: ReturnType<typeof lerPartes>; valores: string[] } | null>(null);
  const [, redesenhar] = useState(0);
  const [enviando, setEnviando] = useState<number | null>(null);
  const arquivo = useRef<HTMLInputElement>(null);
  const alvo = useRef(0);
  if (!lido.current || lido.current.html !== html || lido.current.semFormulario !== semFormulario) {
    const doc = lerPartes(html, { semFormulario });
    lido.current = { html, semFormulario, doc, valores: doc.partes.map((p) => p.valor) };
  }
  const atual = lido.current;

  const mudar = (i: number, parte: Parte, v: string) => {
    parte.mudar(v);
    atual.valores[i] = v;
    atual.html = atual.doc.html();
    onChange(atual.html);
    redesenhar((n) => n + 1);
  };

  if (!atual.doc.partes.length) return <p className="text-xs text-slate-400 p-3">Esta página ainda não tem textos para editar.</p>;

  return (
    <div className="space-y-3">
      <input ref={arquivo} type="file" accept="image/png,image/jpeg,image/webp" className="hidden" onChange={async (e) => {
        const f = e.target.files?.[0]; e.target.value = "";
        if (!f) return;
        const i = alvo.current;
        setEnviando(i);
        const url = await enviarImagem(f);
        setEnviando(null);
        if (url) mudar(i, lido.current!.doc.partes[i], url);
      }} />
      {atual.doc.partes.map((p, i) => (
        <div key={i}>
          <label className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">{p.rotulo}</label>
          {p.tipo === "texto" ? (
            atual.valores[i].length > 60
              ? <textarea className={campoInput + " mt-1"} rows={3} value={atual.valores[i]} onChange={(e) => mudar(i, p, e.target.value)} aria-label={p.rotulo} />
              : <input className={campoInput + " mt-1"} value={atual.valores[i]} onChange={(e) => mudar(i, p, e.target.value)} aria-label={p.rotulo} />
          ) : (
            <div className="mt-1 flex items-center gap-2">
              <img src={atual.valores[i]} alt="" className="h-10 w-14 rounded object-contain bg-white/10 border border-white/10 shrink-0" />
              <input className={campoInput} value={atual.valores[i]} onChange={(e) => mudar(i, p, e.target.value)} aria-label={p.rotulo} placeholder="Cole o link ou envie a imagem" />
              <Button type="button" variant="outline" size="sm" className="shrink-0" disabled={enviando !== null} onClick={() => { alvo.current = i; arquivo.current?.click(); }}>
                {enviando === i ? <Loader2 className="w-4 h-4 animate-spin" /> : <ImagePlus className="w-4 h-4 mr-1.5" />}Trocar
              </Button>
            </div>
          )}
        </div>
      ))}
    </div>
  );
}

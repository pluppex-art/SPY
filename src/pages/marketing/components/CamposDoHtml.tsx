/** Caixinhas para editar os textos, links e imagens de um HTML pronto, sem mexer no código. */
import { useRef, useState } from "react";
import { ImagePlus, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "../../../components/ui/button";
import { camposDoHtml, trocarCampo, type Campo, type ChaveDaParte } from "../../../lib/camposDoHtml";
import { MAX_HTML } from "../../../lib/emailHtml";

const campoCss = "w-full px-3 py-2 rounded-lg text-xs font-medium border border-[var(--color-border-default)] bg-[var(--color-surface)] text-[var(--color-text-primary)]";
const MAX_CAIXAS = 150;
const NOME_DA_PARTE: Record<ChaveDaParte, string> = { texto: "Texto", link: "Link", imagem: "Endereço da imagem", descricao: "Descrição da imagem" };

export function CamposDoHtml({ html, onHtml, enviarImagem }: { html: string; onHtml: (v: string) => void; enviarImagem: (arquivo: File) => Promise<string> }) {
  // A lista fica estável enquanto se escreve; só é lida de novo quando o HTML muda por fora (outro arquivo, outro modelo).
  const guardado = useRef<{ html: string; campos: Campo[] } | null>(null);
  if (guardado.current?.html !== html) guardado.current = { html, campos: camposDoHtml(html) };
  const { campos } = guardado.current;
  const entrada = useRef<HTMLInputElement>(null);
  const [alvo, setAlvo] = useState<string | null>(null);
  const [enviando, setEnviando] = useState<string | null>(null);

  const mudar = (id: string, chave: ChaveDaParte, valor: string) => {
    const atual = guardado.current!;
    const novo = trocarCampo(atual.html, atual.campos, id, chave, valor);
    if (novo.html.length > MAX_HTML) { toast.error("O e-mail chegou ao limite de tamanho."); return; }
    guardado.current = novo;
    onHtml(novo.html);
  };
  const enviar = async (arquivo?: File | null) => {
    const id = alvo;
    if (!arquivo || !id) return;
    setEnviando(id);
    try { mudar(id, "imagem", await enviarImagem(arquivo)); }
    catch (e: any) { toast.error(e.message); }
    finally { setEnviando(null); }
  };

  if (!campos.length) return <p className="rounded-xl border border-dashed border-[var(--color-border-default)] p-3 text-[11px] text-[var(--color-text-muted)]">Não encontrei textos para editar neste HTML. Ligue “Ver o código” para alterar.</p>;
  return (
    <div className="space-y-2 max-h-[560px] overflow-auto pr-1">
      <input ref={entrada} type="file" accept="image/png,image/jpeg,image/webp" className="hidden" aria-label="Nova imagem" onChange={(e) => { void enviar(e.target.files?.[0]); e.target.value = ""; }} />
      {campos.slice(0, MAX_CAIXAS).map((c) => (
        <div key={c.id} className="rounded-xl border border-[var(--color-border-default)] bg-[var(--color-surface-elevated)] p-2.5 space-y-1.5">
          <p className="text-[10px] font-black uppercase tracking-wider text-[var(--color-text-muted)]">{c.rotulo}</p>
          {c.partes.map((p) => {
            const nome = `${NOME_DA_PARTE[p.chave]} · ${c.rotulo}`;
            if (p.chave === "texto") {
              const longo = p.valor.length > 70 || p.valor.includes("\n");
              const titulo = c.rotulo.startsWith("Título") ? "!text-base !font-extrabold" : c.rotulo.startsWith("Subtítulo") ? "!text-sm !font-bold" : "";
              return <textarea key={p.chave} aria-label={nome} value={p.valor} onChange={(e) => mudar(c.id, p.chave, e.target.value)} rows={longo ? 3 : 1} className={`${campoCss} ${titulo} resize-y`} />;
            }
            return (
              <div key={p.chave} className="flex items-center gap-2">
                {p.chave === "imagem" && /^https?:\/\//i.test(p.valor) && <img src={p.valor} alt="" className="h-9 w-12 shrink-0 rounded bg-white object-contain" />}
                <input aria-label={nome} value={p.valor} onChange={(e) => mudar(c.id, p.chave, e.target.value)} placeholder={NOME_DA_PARTE[p.chave]} title={NOME_DA_PARTE[p.chave]} className={campoCss} />
                {p.chave === "imagem" && (
                  <Button type="button" variant="outline" disabled={!!enviando} onClick={() => { setAlvo(c.id); entrada.current?.click(); }} className="h-8 shrink-0 px-3 text-[11px] gap-1.5">
                    {enviando === c.id ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <ImagePlus className="w-3.5 h-3.5" />} Trocar
                  </Button>
                )}
              </div>
            );
          })}
        </div>
      ))}
      {campos.length > MAX_CAIXAS && <p className="text-[11px] text-[var(--color-text-muted)]">Mostrando os {MAX_CAIXAS} primeiros trechos. Os demais podem ser alterados no código.</p>}
    </div>
  );
}

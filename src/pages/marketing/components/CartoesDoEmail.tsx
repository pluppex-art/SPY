/** E-mail em cartões, no visual do S.P.Y.: cada cartão é um pedaço do e-mail (título, texto, botão…). */
import { useRef, useState } from "react";
import { ArrowDown, ArrowUp, ImagePlus, Loader2, Plus, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "../../../components/ui/button";
import { cartaoPreenchido, enderecoDoLink, novoCartao, TIPOS_DE_CARTAO, MAX_CARTOES, type Cartao, type TipoDeCartao } from "../../../lib/emailCartoes";

const campo = "w-full px-3 py-2 rounded-lg text-xs font-medium border border-[var(--color-border-default)] bg-[var(--color-surface)] text-[var(--color-text-primary)]";
const botaoIcone = "grid place-items-center w-7 h-7 rounded-lg bg-transparent border-0 cursor-pointer text-[var(--color-text-muted)] hover:bg-[var(--color-surface-sunken)] disabled:opacity-30 disabled:cursor-default";
const FONTE_DA_CAIXA: Partial<Record<TipoDeCartao, string>> = { titulo: "!text-base !font-extrabold", subtitulo: "!text-sm !font-bold" };

export function CartoesDoEmail({ cartoes, onCartoes, enviarImagem }: {
  cartoes: Cartao[]; onCartoes: (c: Cartao[]) => void; enviarImagem: (arquivo: File) => Promise<string>;
}) {
  const entrada = useRef<HTMLInputElement>(null);
  const [alvo, setAlvo] = useState<string | null>(null);
  const [enviando, setEnviando] = useState<string | null>(null);
  // O envio da imagem demora: a troca vale sobre os cartões mais novos.
  const atuais = useRef(cartoes);
  atuais.current = cartoes;

  const mudar = (id: string, dados: Partial<Cartao>) => onCartoes(atuais.current.map((c) => (c.id === id ? { ...c, ...dados } : c)));
  const mover = (i: number, passo: -1 | 1) => { const l = [...cartoes]; [l[i], l[i + passo]] = [l[i + passo], l[i]]; onCartoes(l); };
  const adicionar = (tipo: TipoDeCartao) => {
    if (cartoes.length >= MAX_CARTOES) { toast.error(`O limite é de ${MAX_CARTOES} cartões.`); return; }
    onCartoes([...cartoes, novoCartao(tipo)]);
  };
  const enviar = async (arquivo?: File | null) => {
    const id = alvo;
    if (!arquivo || !id) return;
    setEnviando(id);
    try { mudar(id, { url: await enviarImagem(arquivo) }); }
    catch (e: any) { toast.error(e.message); }
    finally { setEnviando(null); }
  };

  return (
    <div className="space-y-2">
      <input ref={entrada} type="file" accept="image/png,image/jpeg,image/webp" className="hidden" aria-label="Arquivo da imagem do cartão" onChange={(e) => { void enviar(e.target.files?.[0]); e.target.value = ""; }} />
      {cartoes.map((c, i) => {
        const info = TIPOS_DE_CARTAO.find((t) => t.tipo === c.tipo)!;
        const faltaLink = c.tipo === "botao" && !!c.texto.trim() && !enderecoDoLink(c.url);
        return (
          <div key={c.id} className="rounded-xl border border-[var(--color-border-default)] bg-[var(--color-surface-elevated)] p-2.5 space-y-2">
            <div className="flex items-center gap-1">
              <select aria-label={`Tipo do cartão ${i + 1}`} value={c.tipo} onChange={(e) => mudar(c.id, { tipo: e.target.value as TipoDeCartao })}
                className="h-7 rounded-lg border border-[var(--color-border-subtle)] bg-[var(--color-surface-sunken)] px-2 text-[11px] font-black text-[var(--color-text-primary)]">
                {TIPOS_DE_CARTAO.map((t) => <option key={t.tipo} value={t.tipo}>{t.nome}</option>)}
              </select>
              {!cartaoPreenchido(c) && <span className="text-[10px] text-[var(--color-text-faint)]">{faltaLink ? "falta o link" : "vazio: não aparece"}</span>}
              <span className="ml-auto flex">
                <button type="button" aria-label="Subir cartão" title="Subir" disabled={i === 0} onClick={() => mover(i, -1)} className={botaoIcone}><ArrowUp className="w-3.5 h-3.5" /></button>
                <button type="button" aria-label="Descer cartão" title="Descer" disabled={i === cartoes.length - 1} onClick={() => mover(i, 1)} className={botaoIcone}><ArrowDown className="w-3.5 h-3.5" /></button>
                <button type="button" aria-label="Remover cartão" title="Remover" onClick={() => onCartoes(cartoes.filter((x) => x.id !== c.id))} className={`${botaoIcone} !text-[var(--color-danger)]`}><Trash2 className="w-3.5 h-3.5" /></button>
              </span>
            </div>

            {c.tipo === "destaque" && <input aria-label="Rótulo do destaque" value={c.rotulo ?? ""} onChange={(e) => mudar(c.id, { rotulo: e.target.value })} maxLength={60} placeholder="Rótulo (ex.: Quando)" className={campo} />}
            {c.tipo === "texto" ? (
              <textarea aria-label="Texto" value={c.texto} onChange={(e) => mudar(c.id, { texto: e.target.value })} rows={4} maxLength={5000} placeholder={info.exemplo} className={`${campo} resize-y`} />
            ) : (
              <input aria-label={info.nome} value={c.texto} onChange={(e) => mudar(c.id, { texto: e.target.value })} maxLength={300} placeholder={c.tipo === "imagem" ? "Descrição (aparece se a imagem não carregar)" : `Ex.: ${info.exemplo}`} className={`${campo} ${FONTE_DA_CAIXA[c.tipo] ?? ""}`} />
            )}
            {c.tipo === "botao" && <input aria-label="Link do botão" value={c.url ?? ""} onChange={(e) => mudar(c.id, { url: e.target.value })} maxLength={1000} placeholder="Link do botão: https://…" className={campo} />}
            {c.tipo === "imagem" && (
              <div className="flex flex-col sm:flex-row gap-2">
                {enderecoDoLink(c.url) && <img src={enderecoDoLink(c.url)!} alt="" className="w-full sm:w-24 h-24 object-contain rounded-lg bg-white border border-[var(--color-border-subtle)]" />}
                <div className="flex-1 min-w-0 space-y-2">
                  <div className="flex gap-2">
                    <input aria-label="Endereço da imagem" value={c.url ?? ""} onChange={(e) => mudar(c.id, { url: e.target.value })} maxLength={1000} placeholder="Endereço da imagem ou envie um arquivo" className={campo} />
                    <Button type="button" variant="outline" disabled={!!enviando} onClick={() => { setAlvo(c.id); entrada.current?.click(); }} className="h-8 shrink-0 px-3 text-[11px] gap-1.5">
                      {enviando === c.id ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <ImagePlus className="w-3.5 h-3.5" />} Enviar
                    </Button>
                  </div>
                  <input aria-label="Link ao clicar na imagem" value={c.link ?? ""} onChange={(e) => mudar(c.id, { link: e.target.value })} maxLength={1000} placeholder="Link ao clicar (opcional): https://…" className={campo} />
                </div>
              </div>
            )}
          </div>
        );
      })}
      <div className="flex flex-wrap items-center gap-1.5 rounded-xl border border-dashed border-[var(--color-border-default)] p-2.5">
        <span className="flex items-center gap-1 text-[11px] font-bold text-[var(--color-text-muted)]"><Plus className="w-3.5 h-3.5" /> Adicionar:</span>
        {TIPOS_DE_CARTAO.map((t) => (
          <button key={t.tipo} type="button" onClick={() => adicionar(t.tipo)}
            className="rounded-full border border-[var(--color-border-default)] bg-transparent px-2.5 py-1 text-[11px] font-bold text-[var(--color-text-muted)] cursor-pointer hover:text-[var(--color-primary-blue)] hover:border-[var(--color-primary-blue)]">{t.nome}</button>
        ))}
      </div>
    </div>
  );
}

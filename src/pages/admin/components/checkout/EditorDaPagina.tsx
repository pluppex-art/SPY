import { ArrowDown, ArrowUp, Plus, RotateCcw, Trash2 } from "lucide-react";
import { Card } from "../../../../components/ui/card";
import { Button } from "../../../../components/ui/button";
import { GRUPOS_DE_TEXTO, MAX_PERGUNTAS, PAGINA_PADRAO, PARTES, type ChaveDeTexto, type PaginaCheckout } from "../../../../lib/paginaDoCheckout";
import { campo, rotulo } from "./comum";

type Props = { rascunho: PaginaCheckout; mudar: (p: PaginaCheckout) => void; salvar: () => void; alterado: boolean; ocupado: boolean };

function BarraDeSalvar({ salvar, alterado, ocupado }: Pick<Props, "salvar" | "alterado" | "ocupado">) {
  return (
    <div className="sticky bottom-2 z-10 flex items-center justify-end gap-3 rounded-xl border border-[var(--color-border-default)] bg-[var(--color-surface-elevated)] p-3">
      {alterado && <span className="text-xs font-semibold text-amber-500">Há mudanças sem salvar.</span>}
      <Button size="sm" disabled={ocupado || !alterado} onClick={salvar}>Salvar</Button>
    </div>
  );
}

/** Textos, partes que aparecem e o bloco "Depois do pagamento". */
export function EditorDeTextos(props: Props) {
  const { rascunho: p, mudar } = props;
  const texto = (chave: ChaveDeTexto, valor: string) => mudar({ ...p, textos: { ...p.textos, [chave]: valor } });
  const etapa = (i: number, j: 0 | 1, valor: string) => mudar({ ...p, depois: p.depois.map((d, n) => (n === i ? (j === 0 ? [valor, d[1]] : [d[0], valor]) : d) as [string, string]) });

  return (
    <div className="space-y-4">
      <Card className="p-5 space-y-3">
        <h3 className="font-black text-sm">O que aparece na página</h3>
        <div className="grid gap-2 sm:grid-cols-2">
          {PARTES.map(([chave, nome]) => (
            <label key={chave} className="inline-flex items-center gap-2 text-xs font-semibold cursor-pointer">
              <input type="checkbox" checked={p.mostrar[chave]} onChange={(e) => mudar({ ...p, mostrar: { ...p.mostrar, [chave]: e.target.checked } })} /> {nome}
            </label>
          ))}
        </div>
      </Card>

      <Card className="p-5 space-y-2">
        <h3 className="font-black text-sm">Textos</h3>
        <p className="text-xs text-[var(--color-text-muted)]">Campo vazio volta ao texto original.</p>
        {GRUPOS_DE_TEXTO.map((g, i) => (
          <details key={g.titulo} open={i === 0} className="rounded-lg border border-[var(--color-border-default)] px-3 py-2">
            <summary className="cursor-pointer text-xs font-bold">{g.titulo}</summary>
            <div className="mt-3 mb-1 grid gap-3 sm:grid-cols-2">
              {g.campos.map((c) => {
                const chave = c.chave as ChaveDeTexto;
                const longo = c.padrao.length > 60;
                const mudou = p.textos[chave] !== c.padrao;
                return (
                  <div key={chave} className={longo ? "sm:col-span-2" : undefined}>
                    <div className="flex items-center justify-between gap-2">
                      <label className={rotulo} htmlFor={`ck-txt-${chave}`}>{c.rotulo}</label>
                      {mudou && <button type="button" className="inline-flex items-center gap-1 text-[11px] font-semibold text-[var(--color-primary-blue)] cursor-pointer" onClick={() => texto(chave, c.padrao)}><RotateCcw className="w-3 h-3" /> Original</button>}
                    </div>
                    {longo
                      ? <textarea id={`ck-txt-${chave}`} className={`${campo} mt-1`} rows={2} maxLength={300} placeholder={c.padrao} value={p.textos[chave]} onChange={(e) => texto(chave, e.target.value)} />
                      : <input id={`ck-txt-${chave}`} className={`${campo} mt-1`} maxLength={300} placeholder={c.padrao} value={p.textos[chave]} onChange={(e) => texto(chave, e.target.value)} />}
                  </div>
                );
              })}
            </div>
          </details>
        ))}
      </Card>

      <Card className="p-5 space-y-3">
        <h3 className="font-black text-sm">Depois do pagamento (três etapas)</h3>
        <div className="grid gap-3 sm:grid-cols-3">
          {p.depois.map(([titulo, descricao], i) => (
            <div key={i} className="space-y-2">
              <label className={rotulo}>Etapa {i + 1}<input className={`${campo} mt-1`} maxLength={80} placeholder={PAGINA_PADRAO.depois[i][0]} value={titulo} onChange={(e) => etapa(i, 0, e.target.value)} /></label>
              <textarea className={campo} rows={3} maxLength={300} aria-label={`Explicação da etapa ${i + 1}`} placeholder={PAGINA_PADRAO.depois[i][1]} value={descricao} onChange={(e) => etapa(i, 1, e.target.value)} />
            </div>
          ))}
        </div>
      </Card>

      <BarraDeSalvar {...props} />
    </div>
  );
}

export function EditorDePerguntas(props: Props) {
  const { rascunho: p, mudar } = props;
  const trocar = (lista: [string, string][]) => mudar({ ...p, perguntas: lista });
  const mover = (i: number, para: number) => { const l = [...p.perguntas]; const [x] = l.splice(i, 1); l.splice(para, 0, x); trocar(l); };
  const icone = "p-1 cursor-pointer disabled:opacity-30 disabled:cursor-default";

  return (
    <div className="space-y-4">
      <Card className="p-5 space-y-3">
        <h3 className="font-black text-sm">Perguntas frequentes do checkout</h3>
        <p className="text-xs text-[var(--color-text-muted)]">Valem só para o checkout. Pergunta sem resposta não é publicada.</p>
        {p.perguntas.map(([q, r], i) => (
          <div key={i} className="rounded-lg border border-[var(--color-border-default)] p-3 space-y-2">
            <div className="flex items-center gap-1">
              <input className={campo} maxLength={200} aria-label={`Pergunta ${i + 1}`} placeholder="Pergunta" value={q} onChange={(e) => trocar(p.perguntas.map((x, n) => (n === i ? [e.target.value, x[1]] : x)))} />
              <button type="button" className={icone} aria-label="Subir pergunta" disabled={i === 0} onClick={() => mover(i, i - 1)}><ArrowUp className="w-3.5 h-3.5" /></button>
              <button type="button" className={icone} aria-label="Descer pergunta" disabled={i === p.perguntas.length - 1} onClick={() => mover(i, i + 1)}><ArrowDown className="w-3.5 h-3.5" /></button>
              <button type="button" className={`${icone} hover:text-rose-400`} aria-label="Excluir pergunta" onClick={() => trocar(p.perguntas.filter((_, n) => n !== i))}><Trash2 className="w-3.5 h-3.5" /></button>
            </div>
            <textarea className={campo} rows={2} maxLength={1200} aria-label={`Resposta ${i + 1}`} placeholder="Resposta" value={r} onChange={(e) => trocar(p.perguntas.map((x, n) => (n === i ? [x[0], e.target.value] : x)))} />
          </div>
        ))}
        <div className="flex gap-2 flex-wrap">
          <Button size="sm" variant="outline" disabled={p.perguntas.length >= MAX_PERGUNTAS} onClick={() => trocar([...p.perguntas, ["", ""]])}><Plus className="w-3.5 h-3.5 mr-1" /> Nova pergunta</Button>
          <Button size="sm" variant="outline" onClick={() => trocar(PAGINA_PADRAO.perguntas.map((x) => [...x] as [string, string]))}><RotateCcw className="w-3.5 h-3.5 mr-1" /> Voltar às originais</Button>
        </div>
      </Card>
      <BarraDeSalvar {...props} />
    </div>
  );
}

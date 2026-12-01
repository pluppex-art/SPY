import { useCallback, useEffect, useState } from "react";
import { toast } from "sonner";
import { Plus, Trash2 } from "lucide-react";
import { Card } from "../../../../components/ui/card";
import { Button } from "../../../../components/ui/button";
import { confirmDialog } from "../../../../components/ui/confirm-dialog";
import { PassosDoHeroSpark } from "../../../../components/herospark/PassosDoHeroSpark";
import { lerCentavos } from "../../../../lib/dinheiro";
import type { ProdutoHeroSpark } from "../../../../lib/herospark";
import { call, campo, emReais, rotulo } from "./comum";

interface Tela { ativo: boolean; token: string; produtos: ProdutoHeroSpark[]; endereco: string; cabecalho: string; planos: { code: string; name: string; price_cents: number }[] }
type Linha = { produto: string; plano: string; ciclo: "monthly" | "yearly"; minimo: string };
const emLinhas = (p: ProdutoHeroSpark[]): Linha[] => p.map((x) => ({ produto: x.produto, plano: x.plano, ciclo: x.ciclo, minimo: emReais(x.minimoCents) }));

/** Venda do SPY feita na HeroSpark: qual produto de lá libera qual plano aqui. */
export function VendaPelaHeroSpark() {
  const [tela, setTela] = useState<Tela | null>(null);
  const [linhas, setLinhas] = useState<Linha[]>([]);
  const [ativo, setAtivo] = useState(false);
  const [ocupado, setOcupado] = useState(false);
  const [erro, setErro] = useState("");

  const aplicar = (t: Tela) => { setTela(t); setLinhas(emLinhas(t.produtos)); setAtivo(t.ativo); };
  const carregar = useCallback(async () => {
    try { aplicar(await call<Tela>("GET", "/api/herospark/admin")); } catch (e: any) { setErro(e.message); }
  }, []);
  useEffect(() => { void carregar(); }, [carregar]);

  const salvar = async (extra: Record<string, unknown> = {}, ok = "HeroSpark salva.") => {
    setOcupado(true);
    try {
      aplicar(await call<Tela>("PUT", "/api/herospark/admin", { ativo, produtos: linhas.map((l) => ({ produto: l.produto.trim(), plano: l.plano, ciclo: l.ciclo, minimoCents: lerCentavos(l.minimo) })), ...extra }));
      toast.success(ok);
    } catch (e: any) { toast.error(e.message); }
    finally { setOcupado(false); }
  };
  const trocarSenha = async () => {
    if (!(await confirmDialog({ title: "Gerar uma senha nova?", description: "A senha atual para de valer na hora. Cole a nova em todas as automações da HeroSpark.", confirmText: "Gerar nova" }))) return;
    await salvar({ novaSenha: true }, "Senha nova gerada.");
  };
  const mudar = (i: number, p: Partial<Linha>) => setLinhas((l) => l.map((x, n) => (n === i ? { ...x, ...p } : x)));
  const incompleta = linhas.some((l) => !l.produto.trim() || !l.plano || lerCentavos(l.minimo) < 100);

  if (erro) return <p className="text-xs text-rose-500">{erro}</p>;
  if (!tela) return <p className="text-xs text-[var(--color-text-muted)]">Carregando…</p>;

  return (
    <div className="space-y-4">
      <Card className="p-5 space-y-3">
        <h3 className="font-black text-sm">Vender o SPY pela HeroSpark</h3>
        <p className="text-xs text-[var(--color-text-muted)]">Quando o pagamento de um produto abaixo for confirmado na HeroSpark, o SPY cria a empresa, liga o plano e envia o acesso. Pagamento abaixo do valor mínimo não libera: fica para você conferir. Estorno e cancelamento só avisam, não bloqueiam.</p>
        {linhas.map((l, i) => (
          <div key={i} className="grid gap-2 rounded-lg border border-[var(--color-border-default)] p-3 sm:grid-cols-[1.3fr_1fr_.8fr_.9fr_auto] sm:items-end">
            <label className={rotulo}>ID do produto na HeroSpark<input className={`${campo} mt-1`} value={l.produto} onChange={(e) => mudar(i, { produto: e.target.value })} /></label>
            <label className={rotulo}>Libera o plano
              <select className={`${campo} mt-1`} value={l.plano} onChange={(e) => { const p = tela.planos.find((x) => x.code === e.target.value); mudar(i, { plano: e.target.value, minimo: l.minimo && lerCentavos(l.minimo) ? l.minimo : emReais(p?.price_cents) }); }}>
                <option value="">Escolha</option>
                {tela.planos.map((p) => <option key={p.code} value={p.code}>{p.name}</option>)}
              </select>
            </label>
            <label className={rotulo}>Período<select className={`${campo} mt-1`} value={l.ciclo} onChange={(e) => mudar(i, { ciclo: e.target.value as Linha["ciclo"] })}><option value="monthly">Mensal</option><option value="yearly">Anual</option></select></label>
            <label className={rotulo}>Valor mínimo pago, R$<input className={`${campo} mt-1`} inputMode="decimal" value={l.minimo} onChange={(e) => mudar(i, { minimo: e.target.value })} /></label>
            <button type="button" className="p-1.5 hover:text-rose-400 cursor-pointer" aria-label="Remover produto" onClick={() => setLinhas((x) => x.filter((_, n) => n !== i))}><Trash2 className="w-4 h-4" /></button>
          </div>
        ))}
        <Button size="sm" variant="outline" onClick={() => setLinhas((l) => [...l, { produto: "", plano: "", ciclo: "monthly", minimo: "" }])}><Plus className="w-3.5 h-3.5 mr-1" /> Ligar um produto</Button>
        <div className="flex items-center justify-between gap-3 flex-wrap">
          <label className="inline-flex items-center gap-2 text-xs font-semibold cursor-pointer"><input type="checkbox" checked={ativo} onChange={(e) => setAtivo(e.target.checked)} /> Liberar acesso automaticamente</label>
          <div className="flex gap-2">
            {tela.token && <Button size="sm" variant="outline" disabled={ocupado} onClick={() => void trocarSenha()}>Gerar senha nova</Button>}
            <Button size="sm" disabled={ocupado || incompleta} onClick={() => void salvar()}>{tela.token ? "Salvar" : "Salvar e gerar a senha"}</Button>
          </div>
        </div>
        {incompleta && <p className="text-xs text-amber-500">Preencha o ID, o plano e o valor mínimo de cada produto.</p>}
      </Card>
      {tela.token && <PassosDoHeroSpark endereco={tela.endereco} cabecalho={tela.cabecalho} token={tela.token} />}
      <p className="text-xs text-[var(--color-text-muted)]">Para as vendas dos outros produtos entrarem no funil de uma empresa, use Configurações › Integrações › HeroSpark.</p>
    </div>
  );
}

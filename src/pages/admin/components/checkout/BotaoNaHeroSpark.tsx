import { useEffect, useState } from "react";
import { Card } from "../../../../components/ui/card";
import { Button } from "../../../../components/ui/button";
import { linkDaHeroSpark, modoHeroSpark, type CheckoutHeroSpark } from "../../../../lib/paginaDoCheckout";
import { campo, rotulo } from "./comum";
import type { PlanoDoPainel } from "./EditorDePlanos";

type Props = { planos: PlanoDoPainel[]; salvo: CheckoutHeroSpark; salvar: (h: CheckoutHeroSpark) => Promise<boolean>; ocupado: boolean };

/** Faz o botão de comprar do checkout abrir o pagamento na HeroSpark, um link por plano. */
export function BotaoNaHeroSpark({ planos, salvo, salvar, ocupado }: Props) {
  const [f, setF] = useState(salvo);
  const origem = JSON.stringify(salvo);
  useEffect(() => { setF(JSON.parse(origem)); }, [origem]);
  const aVenda = planos.filter((p) => p.active && p.show_on_site);
  const alterado = JSON.stringify(f) !== origem;
  const recusado = Object.values(f.links).some((l) => [l.mensal, l.anual].some((v) => v.trim() && !linkDaHeroSpark(v)));
  const modo = modoHeroSpark(f, aVenda.map((p) => p.code));
  const mudar = (plano: string, campoDoLink: "mensal" | "anual", v: string) =>
    setF({ ...f, links: { ...f.links, [plano]: { mensal: "", anual: "", ...f.links[plano], [campoDoLink]: v } } });

  return (
    <Card className="p-5 space-y-3">
      <h3 className="font-black text-sm">Botão de comprar abre a HeroSpark</h3>
      <p className="text-xs text-[var(--color-text-muted)]">O cliente escolhe o plano na nossa página e paga no checkout da HeroSpark, onde ficam os preços. Cupom, adicionais e Pix do SPY saem da compra nova; renovação e adicionais de quem já é cliente continuam aqui.</p>
      {aVenda.map((p) => (
        <div key={p.id} className="grid gap-2 sm:grid-cols-2">
          <label className={rotulo}>{p.name}: link mensal
            <input className={`${campo} mt-1`} placeholder="https://pay.herospark.com/..." value={f.links[p.code]?.mensal ?? ""} onChange={(e) => mudar(p.code, "mensal", e.target.value)} /></label>
          <label className={rotulo}>{p.name}: link anual (opcional)
            <input className={`${campo} mt-1`} placeholder="https://pay.herospark.com/..." value={f.links[p.code]?.anual ?? ""} onChange={(e) => mudar(p.code, "anual", e.target.value)} /></label>
        </div>
      ))}
      <label className="flex items-center gap-2 text-xs font-semibold cursor-pointer"><input type="checkbox" checked={f.ativo} onChange={(e) => setF({ ...f, ativo: e.target.checked })} /> Usar a HeroSpark no checkout</label>
      <label className="flex items-center gap-2 text-xs font-semibold cursor-pointer"><input type="checkbox" checked={f.mostrarPrecos} onChange={(e) => setF({ ...f, mostrarPrecos: e.target.checked })} /> Mostrar os preços na nossa página (os da aba Planos: mantenha iguais aos da HeroSpark)</label>
      {recusado && <p className="text-xs text-rose-500">Só vale link que comece com https:// e seja da HeroSpark.</p>}
      {f.ativo && !modo.ligado && !recusado && <p className="text-xs text-amber-500">Falta o link mensal de algum plano. Enquanto faltar, o checkout continua como está hoje.</p>}
      {modo.ligado && <p className="text-xs text-amber-500">Com isso ligado, os cupons do SPY não valem na compra nova: crie-os também na HeroSpark. Revise as perguntas frequentes, que falam em Pix.</p>}
      <div className="flex items-center justify-end gap-3">
        {alterado && <span className="text-xs font-semibold text-amber-500">Sem salvar</span>}
        <Button size="sm" disabled={ocupado || !alterado || recusado} onClick={() => void salvar(f)}>Salvar</Button>
      </div>
    </Card>
  );
}

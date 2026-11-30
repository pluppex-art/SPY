import { useEffect, useState } from "react";
import { Card } from "../../../../components/ui/card";
import { Button } from "../../../../components/ui/button";
import { Badge } from "../../../../components/ui/badge";
import { confirmDialog } from "../../../../components/ui/confirm-dialog";
import { lerCentavos } from "../../../../lib/dinheiro";
import { brl } from "../../../../lib/saasApi";
import type { ItemVenda, LugarDoItem } from "../../../../lib/catalogoSpy";
import { call, campo, emReais, rotulo, type Rodar } from "./comum";
import { LinkDoProduto, useFoco } from "./LinkDoProduto";

export type ItemDoPainel = ItemVenda & { ativo: boolean; produtoId?: string };

export const LUGARES: [LugarDoItem, string][] = [["plano", "Junto dos planos (passo 1)"], ["destaque", "Destaque nos adicionais"], ["lista", "Lista dos adicionais"], ["oculto", "Não aparece para cliente novo"]];

const doItem = (i: ItemDoPainel) => ({ nome: i.nome, descricao: i.descricao, mensal: emReais(i.mensalCents), implantacao: emReais(i.implCents) });

function CartaoDoItem({ item, lugar, mudarLugar, rodar, ocupado, foco }: { item: ItemDoPainel; lugar: LugarDoItem; mudarLugar: (l: LugarDoItem) => void; rodar: Rodar; ocupado: boolean; foco: boolean }) {
  const cartao = useFoco(foco);
  const [f, setF] = useState(() => doItem(item));
  const origem = JSON.stringify(doItem(item));
  useEffect(() => { setF(JSON.parse(origem)); }, [origem]);
  const alterado = JSON.stringify(f) !== origem;
  const mensal = lerCentavos(f.mensal);
  const implantacao = lerCentavos(f.implantacao);

  const salvar = async () => {
    if (mensal !== item.mensalCents || implantacao !== item.implCents) {
      const ok = await confirmDialog({
        title: `Mudar o preço de ${item.nome}?`,
        description: `De ${brl(item.mensalCents)}/mês + ${brl(item.implCents)} para ${brl(mensal)}/mês + ${brl(implantacao)} de implantação. Vale nas novas compras e nas próximas renovações de quem já tem este adicional.`,
        confirmText: "Mudar o preço",
      });
      if (!ok) return;
    }
    await rodar(() => call("PUT", `/api/checkout/admin/itens/${item.sku}`, { nome: f.nome, descricao: f.descricao, mensalCents: mensal, implCents: implantacao }), "Adicional salvo.");
  };

  return (
    <div ref={cartao} className={foco ? "rounded-2xl ring-2 ring-[var(--color-primary-blue)]" : undefined}>
    <Card className="p-4 space-y-3">
      <div className="flex items-center justify-between gap-2">
        <h3 className="font-black text-sm">{item.nome}</h3>
        <div className="flex items-center gap-2">
          {!item.ativo && <Badge variant="neutral">Inativo no catálogo</Badge>}
          {item.produtoId && <LinkDoProduto produtoId={item.produtoId} />}
        </div>
      </div>
      <label className={rotulo}>Onde aparece
        <select className={`${campo} mt-1`} value={lugar} disabled={ocupado} onChange={(e) => mudarLugar(e.target.value as LugarDoItem)}>
          {LUGARES.map(([v, n]) => <option key={v} value={v}>{n}</option>)}
        </select>
      </label>
      <label className={rotulo}>Nome<input className={`${campo} mt-1`} maxLength={80} value={f.nome} onChange={(e) => setF({ ...f, nome: e.target.value })} /></label>
      <label className={rotulo}>Descrição<textarea className={`${campo} mt-1`} rows={3} maxLength={400} value={f.descricao} onChange={(e) => setF({ ...f, descricao: e.target.value })} /></label>
      <div className="grid grid-cols-2 gap-3">
        <label className={rotulo}>Preço por mês, R$<input className={`${campo} mt-1`} inputMode="decimal" value={f.mensal} onChange={(e) => setF({ ...f, mensal: e.target.value })} /><span className="mt-1 block font-normal">{brl(mensal)}</span></label>
        <label className={rotulo}>Implantação, R$<input className={`${campo} mt-1`} inputMode="decimal" value={f.implantacao} onChange={(e) => setF({ ...f, implantacao: e.target.value })} /><span className="mt-1 block font-normal">{brl(implantacao)}</span></label>
      </div>
      <div className="flex items-center justify-end gap-3">
        {alterado && <span className="text-xs font-semibold text-amber-500">Sem salvar</span>}
        <Button size="sm" disabled={ocupado || !alterado || !f.nome.trim() || mensal < 100} onClick={() => void salvar()}>Salvar</Button>
      </div>
    </Card>
    </div>
  );
}

export function EditorDeAdicionais({ itens, lugares, mudarLugar, rodar, ocupado, foco }: { itens: ItemDoPainel[]; lugares: Record<string, LugarDoItem>; mudarLugar: (sku: string, l: LugarDoItem) => void; rodar: Rodar; ocupado: boolean; foco?: string | null }) {
  const ordem: LugarDoItem[] = ["plano", "destaque", "lista", "oculto"];
  return (
    <div className="space-y-4">
      <p className="text-xs text-[var(--color-text-muted)]">“Onde aparece” salva na hora e vale para cliente novo. Quem já é cliente vê todos os adicionais ao liberar módulos.</p>
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3 items-start">
        {[...itens].sort((a, b) => ordem.indexOf(lugares[a.sku]) - ordem.indexOf(lugares[b.sku])).map((i) => (
          <CartaoDoItem key={i.sku} item={i} lugar={lugares[i.sku] ?? "oculto"} mudarLugar={(l) => mudarLugar(i.sku, l)} rodar={rodar} ocupado={ocupado} foco={foco === i.sku} />
        ))}
      </div>
      {itens.length === 0 && <p className="text-xs text-[var(--color-text-muted)]">Nenhum adicional no catálogo.</p>}
    </div>
  );
}

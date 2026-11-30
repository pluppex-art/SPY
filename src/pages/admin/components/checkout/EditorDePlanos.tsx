import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Plus } from "lucide-react";
import { Card } from "../../../../components/ui/card";
import { Button } from "../../../../components/ui/button";
import { Badge } from "../../../../components/ui/badge";
import { confirmDialog } from "../../../../components/ui/confirm-dialog";
import { lerCentavos } from "../../../../lib/dinheiro";
import { brl } from "../../../../lib/saasApi";
import { call, campo, emReais, rotulo, type Rodar } from "./comum";
import { LinkDoProduto, useFoco } from "./LinkDoProduto";

export interface PlanoDoPainel {
  id: string; code: string; name: string; tagline: string | null; badge: string | null; features: string[] | null; highlight: boolean | null;
  show_on_site: boolean | null; active: boolean; sort_order: number | null; price_cents: number; setup_price_cents: number | null; billing_interval: string; product_id?: string | null;
}

const doPlano = (p: PlanoDoPainel) => ({
  nome: p.name, tagline: p.tagline ?? "", badge: p.badge ?? "", features: (p.features || []).join("\n"), highlight: !!p.highlight,
  showOnSite: !!p.show_on_site, sortOrder: String(p.sort_order ?? 0), mensal: emReais(p.price_cents), implantacao: emReais(p.setup_price_cents),
});

function CartaoDoPlano({ plano, rodar, ocupado, foco }: { plano: PlanoDoPainel; rodar: Rodar; ocupado: boolean; foco: boolean }) {
  const cartao = useFoco(foco);
  const [f, setF] = useState(() => doPlano(plano));
  const origem = JSON.stringify(doPlano(plano));
  // Só refaz o formulário quando ESTE plano muda no servidor; salvar outro não apaga o que está sendo digitado.
  useEffect(() => { setF(JSON.parse(origem)); }, [origem]);
  const alterado = JSON.stringify(f) !== origem;
  const mensal = lerCentavos(f.mensal);
  const implantacao = lerCentavos(f.implantacao);
  const periodo = plano.billing_interval === "yearly" ? "ano" : "mês";

  const salvar = async () => {
    if (mensal !== plano.price_cents || implantacao !== (plano.setup_price_cents ?? 0)) {
      const ok = await confirmDialog({
        title: `Mudar o preço do plano ${plano.name}?`,
        description: `De ${brl(plano.price_cents)}/${periodo} + ${brl(plano.setup_price_cents ?? 0)} para ${brl(mensal)}/${periodo} + ${brl(implantacao)} de implantação. Vale no checkout, no site e nas próximas renovações; o produto ligado ao plano muda junto. Cobrança já ativa no cartão não muda sozinha.`,
        confirmText: "Mudar o preço",
      });
      if (!ok) return;
    }
    await rodar(() => call("PUT", `/api/checkout/admin/planos/${plano.id}`, {
      nome: f.nome, tagline: f.tagline, badge: f.badge, features: f.features.split("\n"), highlight: f.highlight, showOnSite: f.showOnSite,
      sortOrder: Number(f.sortOrder) || 0, priceCents: mensal, setupCents: implantacao,
    }), "Plano salvo.");
  };

  return (
    <div ref={cartao} className={foco ? "rounded-2xl ring-2 ring-[var(--color-primary-blue)]" : undefined}>
    <Card className="p-5 space-y-3">
      <div className="flex items-center justify-between gap-2">
        <h3 className="font-black text-sm">{plano.name} <span className="text-xs font-semibold text-[var(--color-text-muted)]">({plano.code})</span></h3>
        <div className="flex items-center gap-2">
          {!plano.active && <Badge variant="neutral">Inativo</Badge>}
          {plano.product_id && <LinkDoProduto produtoId={plano.product_id} aba="saas" />}
        </div>
      </div>
      <label className={rotulo}>Nome<input className={`${campo} mt-1`} maxLength={80} value={f.nome} onChange={(e) => setF({ ...f, nome: e.target.value })} /></label>
      <label className={rotulo}>Frase do plano<textarea className={`${campo} mt-1`} rows={2} maxLength={300} value={f.tagline} onChange={(e) => setF({ ...f, tagline: e.target.value })} /></label>
      <div className="grid grid-cols-2 gap-3">
        <label className={rotulo}>Preço por {periodo}, R$<input className={`${campo} mt-1`} inputMode="decimal" value={f.mensal} onChange={(e) => setF({ ...f, mensal: e.target.value })} /><span className="mt-1 block font-normal">{brl(mensal)}</span></label>
        <label className={rotulo}>Implantação, R$<input className={`${campo} mt-1`} inputMode="decimal" value={f.implantacao} onChange={(e) => setF({ ...f, implantacao: e.target.value })} /><span className="mt-1 block font-normal">{brl(implantacao)}</span></label>
      </div>
      <label className={rotulo}>O que está incluído (um item por linha)<textarea className={`${campo} mt-1`} rows={6} value={f.features} onChange={(e) => setF({ ...f, features: e.target.value })} /></label>
      <div className="grid grid-cols-[1fr_90px] gap-3">
        <label className={rotulo}>Selo ao lado do nome<input className={`${campo} mt-1`} maxLength={40} placeholder="Recomendado" value={f.badge} onChange={(e) => setF({ ...f, badge: e.target.value })} /></label>
        <label className={rotulo}>Ordem<input className={`${campo} mt-1`} inputMode="numeric" value={f.sortOrder} onChange={(e) => setF({ ...f, sortOrder: e.target.value.replace(/\D/g, "") })} /></label>
      </div>
      <label className="flex items-center gap-2 text-xs font-semibold cursor-pointer"><input type="checkbox" checked={f.showOnSite} onChange={(e) => setF({ ...f, showOnSite: e.target.checked })} /> Mostrar no checkout e no site</label>
      <label className="flex items-center gap-2 text-xs font-semibold cursor-pointer"><input type="checkbox" checked={f.highlight} onChange={(e) => setF({ ...f, highlight: e.target.checked })} /> Já vem escolhido (destaque)</label>
      <div className="flex items-center justify-end gap-3">
        {alterado && <span className="text-xs font-semibold text-amber-500">Sem salvar</span>}
        <Button size="sm" disabled={ocupado || !alterado || !f.nome.trim() || mensal < 100} onClick={() => void salvar()}>Salvar plano</Button>
      </div>
    </Card>
    </div>
  );
}

export function EditorDePlanos({ planos, rodar, ocupado, foco }: { planos: PlanoDoPainel[]; rodar: Rodar; ocupado: boolean; foco?: string | null }) {
  const navigate = useNavigate();
  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-3 flex-wrap">
        <p className="text-xs text-[var(--color-text-muted)]">Módulos liberados e limite de IA continuam no cadastro do produto.</p>
        <div className="flex gap-2">
          <Button size="sm" variant="outline" onClick={() => navigate("/app/admin?tab=plans&sub=catalogo")}>Ver em Planos & Pacotes</Button>
          <Button size="sm" variant="outline" onClick={() => navigate("/app/produtos?novo=1&type=Digital")}><Plus className="w-3.5 h-3.5 mr-1" /> Novo plano</Button>
        </div>
      </div>
      <div className="grid gap-4 lg:grid-cols-2 xl:grid-cols-3 items-start">
        {planos.map((p) => <CartaoDoPlano key={p.id} plano={p} rodar={rodar} ocupado={ocupado} foco={foco === p.id || foco === p.code} />)}
      </div>
      {planos.length === 0 && <p className="text-xs text-[var(--color-text-muted)]">Nenhum plano cadastrado.</p>}
    </div>
  );
}

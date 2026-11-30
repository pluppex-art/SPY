import { useCallback, useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { toast } from "sonner";
import { Card } from "../../../components/ui/card";
import { Button } from "../../../components/ui/button";
import { Badge } from "../../../components/ui/badge";
import { brl } from "../../../lib/saasApi";
import type { PaginaCheckout } from "../../../lib/paginaDoCheckout";
import type { LugarDoItem } from "../../../lib/catalogoSpy";
import { call, campo } from "./checkout/comum";
import { LUGARES, type ItemDoPainel } from "./checkout/EditorDeAdicionais";
import { LinkDoProduto } from "./checkout/LinkDoProduto";

/** Os adicionais vendidos no checkout, vistos de Planos & Pacotes; "No checkout" é a mesma escolha da aba Checkout. */
export function AdicionaisDoCatalogo() {
  const navigate = useNavigate();
  const [itens, setItens] = useState<ItemDoPainel[] | null>(null);
  const [lugares, setLugares] = useState<Record<string, LugarDoItem>>({});
  const [ocupado, setOcupado] = useState(false);

  const carregar = useCallback(async () => {
    try {
      const r = await call<{ itens?: ItemDoPainel[]; pagina?: PaginaCheckout }>("GET", "/api/checkout/admin");
      setItens(r.itens || []); setLugares(r.pagina?.lugares || {});
    } catch (e: any) { setItens([]); toast.error(e.message); }
  }, []);
  useEffect(() => { void carregar(); }, [carregar]);

  const mudar = async (sku: string, lugar: LugarDoItem) => {
    setOcupado(true);
    try {
      const r = await call<{ pagina: PaginaCheckout }>("PUT", "/api/checkout/admin/pagina", { pagina: { lugares: { [sku]: lugar } } });
      setLugares(r.pagina.lugares); toast.success("Checkout atualizado.");
    } catch (e: any) { toast.error(e.message); }
    finally { setOcupado(false); }
  };

  const th = "py-1.5 pr-3 text-left font-semibold text-[var(--color-text-muted)]";
  return (
    <Card className="p-5 space-y-4">
      <div className="flex items-center justify-between gap-3 flex-wrap">
        <h3 className="font-black text-sm">Adicionais e módulos à venda</h3>
        <Button size="sm" variant="outline" onClick={() => navigate("/app/admin?tab=plans&sub=checkout&aba=adicionais")}>Abrir no checkout</Button>
      </div>
      <div className="overflow-x-auto">
        <table className="w-full text-sm">
          <thead><tr><th className={th}>Adicional</th><th className={th}>Por mês</th><th className={th}>Implantação</th><th className={th}>No checkout (cliente novo)</th><th className={th}>Status</th><th /></tr></thead>
          <tbody>
            {(itens || []).map((i) => (
              <tr key={i.sku} className="border-t border-[var(--color-border-default)]">
                <td className="py-2 pr-3 font-semibold">{i.nome}</td>
                <td className="pr-3 whitespace-nowrap">{brl(i.mensalCents)}</td>
                <td className="pr-3 whitespace-nowrap">{i.implCents ? brl(i.implCents) : "—"}</td>
                <td className="pr-3">
                  <select className={`${campo} min-w-44`} aria-label={`Onde ${i.nome} aparece no checkout`} disabled={ocupado} value={lugares[i.sku] ?? "oculto"} onChange={(e) => void mudar(i.sku, e.target.value as LugarDoItem)}>
                    {LUGARES.map(([v, n]) => <option key={v} value={v}>{n}</option>)}
                  </select>
                </td>
                <td className="pr-3"><Badge variant={i.ativo ? "success" : "neutral"}>{i.ativo ? "Ativo" : "Inativo"}</Badge></td>
                <td className="text-right whitespace-nowrap">
                  <Button size="sm" variant="outline" className="mr-2" onClick={() => navigate(`/app/admin?tab=plans&sub=checkout&aba=adicionais&foco=${i.sku}`)}>Editar no checkout</Button>
                  {i.produtoId && <LinkDoProduto produtoId={i.produtoId} />}
                </td>
              </tr>
            ))}
            {itens === null && <tr><td colSpan={6} className="py-3 text-[var(--color-text-muted)]">Carregando…</td></tr>}
            {itens?.length === 0 && <tr><td colSpan={6} className="py-3 text-[var(--color-text-muted)]">Nenhum adicional no catálogo.</td></tr>}
          </tbody>
        </table>
      </div>
    </Card>
  );
}

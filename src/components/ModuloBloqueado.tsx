import type React from "react";
import { useEffect, useState } from "react";
import { MessageCircle } from "lucide-react";
import { Agente } from "./ui/Agente";
import { useBloqueios } from "../hooks/useBloqueios";
import { SOBRE_O_MODULO, skuDoModulo, type ItemVenda } from "../lib/catalogoSpy";

let guardado: Promise<ItemVenda[]> | null = null;
/** Preços à venda (os mesmos do checkout). Falhou = lista vazia, e a tela oferece o contato. */
export function useCatalogo(): ItemVenda[] | null {
  const [itens, setItens] = useState<ItemVenda[] | null>(null);
  useEffect(() => {
    let vivo = true;
    guardado ||= fetch("/api/checkout/plans")
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error(String(r.status)))))
      .then((j) => (Array.isArray(j?.itens) ? (j.itens as ItemVenda[]) : []))
      .catch(() => { guardado = null; return []; });
    void guardado.then((l) => { if (vivo) setItens(l); });
    return () => { vivo = false; };
  }, []);
  return itens;
}

/**
 * Cadeado de um módulo que a empresa não tem: o que é e como falar com a equipe para ativar.
 * Com `children`, vira um pop-up por cima da própria página, que aparece desfocada e sem poder ser usada.
 */
export function ModuloBloqueado({ modulo, children }: { modulo: string; children?: React.ReactNode }) {
  const { comoCliente, empresa } = useBloqueios();
  const sku = skuDoModulo(modulo);
  const [nome, texto] = (sku && SOBRE_O_MODULO[sku]) || ["Este módulo", ""];
  const cartao = (
    <div role={children ? "dialog" : undefined} aria-label={children ? `${nome} bloqueado` : undefined} className="w-full max-w-md text-center space-y-4 rounded-[var(--radius-panel-lg)] border border-[var(--color-border-default)] bg-[var(--color-surface-elevated)] p-8 shadow-[var(--shadow-panel)]">
      <div className="flex justify-center"><Agente estado="bloqueado" size={96} fundo="auto" rotulo="" interativo entrada seguirCursor /></div>
      <h1 className="text-xl font-black text-[var(--color-text-primary)]">{nome} não está ativo</h1>
      {texto && <p className="text-sm text-[var(--color-text-muted)]">{texto}</p>}
      <p className="text-sm font-bold text-[var(--color-text-primary)]">Fale com a equipe para ativar este módulo.</p>
      <a href="/contato" target="_blank" rel="noopener" className="inline-flex items-center justify-center gap-2 rounded-xl bg-[var(--color-primary-blue)] px-5 py-3 text-sm font-bold !text-white">
        <MessageCircle className="w-4 h-4" aria-hidden="true" /> Falar com a equipe
      </a>
    </div>
  );
  if (!children) return <div className="flex-1 flex items-center justify-center p-6">{cartao}</div>;
  return (
    <div className="relative h-full min-h-[480px] overflow-hidden">
      <div inert aria-hidden="true" className="h-full overflow-hidden blur-[3px] opacity-60 pointer-events-none select-none">{children}</div>
      {comoCliente && empresa && <p role="status" className="absolute inset-x-0 top-0 z-40 m-0 px-4 py-1.5 text-center text-[11px] font-bold bg-amber-100 text-amber-800">Você está vendo {empresa} com os mesmos bloqueios do cliente.</p>}
      <div className="absolute inset-0 z-30 flex items-start justify-center p-4 pt-[8vh] overflow-y-auto bg-black/20 rounded-[var(--radius-panel-lg)]">{cartao}</div>
    </div>
  );
}

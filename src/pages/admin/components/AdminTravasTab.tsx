/** Admin › Empresas › Produtos e acessos: quadro empresa x produto e catálogo com as travas. Só consulta. */
import { useEffect, useState } from "react";
import { Check, Lock, LockOpen, Search } from "lucide-react";
import { Card } from "../../../components/ui/card";
import { supabase } from "../../../lib/supabase";
import { PRODUTOS_E_TRAVAS, empresaTem, nomeDoProduto, type TipoDeProduto, type Trava } from "../../../lib/travas";

export type EmpresaDoQuadro = { id: string; name: string; modules: Record<string, unknown> | null };

export const TRAVA: Record<Trava, [rotulo: string, cor: string]> = {
  endereco: ["Travado", "text-emerald-600"],
  tela: ["Travado na tela", "text-emerald-600"],
  servidor: ["Travado no servidor", "text-emerald-600"],
  aberta: ["Abre pelo endereço", "text-amber-600"],
  nenhuma: ["Sem trava", "text-rose-600"],
};
const TIPO: Record<TipoDeProduto, string> = { agente: "Agente", modulo: "Módulo", segmento: "Segmento" };
const TIPOS: ("todos" | TipoDeProduto)[] = ["todos", "agente", "modulo", "segmento"];
const falha = (t: Trava) => t === "aberta" || t === "nenhuma";

export function QuadroDeTravas({ empresas }: { empresas: EmpresaDoQuadro[] }) {
  const [busca, setBusca] = useState("");
  const [tipo, setTipo] = useState<"todos" | TipoDeProduto>("todos");
  const produtos = PRODUTOS_E_TRAVAS.filter((p) => tipo === "todos" || p.tipo === tipo);
  const lista = empresas.filter((e) => e.name.toLowerCase().includes(busca.trim().toLowerCase()));
  const fixa = "sticky left-0 z-10 bg-[var(--color-surface-elevated)]";

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <label className="relative block w-full sm:w-64">
          <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-[var(--color-text-faint)]" aria-hidden="true" />
          <input type="search" value={busca} onChange={(e) => setBusca(e.target.value)} placeholder="Buscar empresa..." aria-label="Buscar empresa" className="w-full h-9 pl-8 pr-3 rounded-lg text-xs bg-[var(--color-surface)] border border-[var(--color-border-default)] text-[var(--color-text-primary)]" />
        </label>
        <div role="group" aria-label="Tipo de produto" className="flex gap-1">
          {TIPOS.map((t) => (
            <button key={t} type="button" aria-pressed={tipo === t} onClick={() => setTipo(t)} className={`h-8 px-3 rounded-lg border text-[11px] font-bold cursor-pointer ${tipo === t ? "bg-[var(--color-primary-blue)] border-[var(--color-primary-blue)] !text-white" : "bg-transparent border-[var(--color-border-default)] text-[var(--color-text-muted)]"}`}>{t === "todos" ? "Todos" : `${TIPO[t]}s`}</button>
          ))}
        </div>
      </div>

      <p className="flex flex-wrap gap-x-5 gap-y-1 text-[11px] text-[var(--color-text-muted)] m-0">
        <span className="inline-flex items-center gap-1"><Check className="w-3.5 h-3.5 text-emerald-600" /> Contratado</span>
        <span className="inline-flex items-center gap-1"><Lock className="w-3.5 h-3.5 text-[var(--color-text-faint)]" /> Não contratado e travado</span>
        <span className="inline-flex items-center gap-1"><LockOpen className="w-3.5 h-3.5 text-amber-600" /> Não contratado, mas ainda sem trava completa</span>
      </p>

      <Card className="overflow-x-auto p-0">
        <table className="text-xs border-collapse">
          <thead>
            <tr>
              <th className={`${fixa} p-3 text-left min-w-[180px] align-bottom`}>Empresa</th>
              {produtos.map((p) => (
                <th key={p.sku} className="p-2 w-24 min-w-24 align-bottom text-[10px] font-bold leading-tight">
                  <span className="block">{nomeDoProduto(p.sku)}</span>
                  <span className={`block mt-1 font-medium ${TRAVA[p.trava][1]}`}>{TRAVA[p.trava][0]}</span>
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-[var(--color-border-subtle)]">
            {lista.map((e) => (
              <tr key={e.id}>
                <th scope="row" className={`${fixa} p-3 text-left font-bold text-[var(--color-text-primary)]`}>{e.name}</th>
                {produtos.map((p) => {
                  const tem = empresaTem(e.modules, p.sku);
                  const rotulo = `${e.name}, ${nomeDoProduto(p.sku)}: ${tem ? "contratado" : falha(p.trava) ? "não contratado, sem trava completa" : "não contratado, travado"}`;
                  const Icone = tem ? Check : falha(p.trava) ? LockOpen : Lock;
                  return <td key={p.sku} className="p-2 text-center" title={rotulo}><Icone aria-label={rotulo} className={`w-4 h-4 inline ${tem ? "text-emerald-600" : falha(p.trava) ? "text-amber-600" : "text-[var(--color-text-faint)]"}`} /></td>;
                })}
              </tr>
            ))}
            {lista.length === 0 && <tr><td colSpan={produtos.length + 1} className="p-8 text-center text-[var(--color-text-faint)]">Nenhuma empresa encontrada.</td></tr>}
          </tbody>
        </table>
      </Card>

    </div>
  );
}

export function CatalogoDeProdutos({ empresas }: { empresas: EmpresaDoQuadro[] | null }) {
  return (
      <Card className="overflow-x-auto p-0">
        <table className="w-full text-xs text-left">
          <thead className="text-[10px] uppercase text-[var(--color-text-muted)]"><tr><th className="p-3">Produto</th><th className="p-3">Tipo</th><th className="p-3">Telas</th><th className="p-3">Como está travado hoje</th><th className="p-3 text-right">Empresas com o produto</th></tr></thead>
          <tbody className="divide-y divide-[var(--color-border-subtle)]">
            {PRODUTOS_E_TRAVAS.map((p) => (
              <tr key={p.sku}>
                <td className="p-3 font-bold text-[var(--color-text-primary)]">{nomeDoProduto(p.sku)}</td>
                <td className="p-3">{TIPO[p.tipo]}</td>
                <td className="p-3 font-mono text-[11px] text-[var(--color-text-muted)]">{p.telas.join(", ") || "—"}</td>
                <td className={`p-3 font-bold whitespace-nowrap ${TRAVA[p.trava][1]}`}>{TRAVA[p.trava][0]}</td>
                <td className="p-3 text-right font-bold">{empresas ? empresas.filter((e) => empresaTem(e.modules, p.sku)).length : "…"}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </Card>
  );
}

function useEmpresas() {
  const [empresas, setEmpresas] = useState<EmpresaDoQuadro[] | null>(null);
  const [erro, setErro] = useState(false);
  useEffect(() => {
    void supabase?.from("tenants").select("id, name, modules").is("deleted_at", null).order("name").then(({ data, error }) => {
      if (error) setErro(true);
      setEmpresas((data ?? []) as EmpresaDoQuadro[]);
    });
  }, []);
  return { empresas, erro };
}

export function AdminCatalogoTab() {
  const { empresas, erro } = useEmpresas();
  return (
    <div className="space-y-4">
      {erro && <p role="alert" className="text-xs text-danger">Não foi possível contar as empresas.</p>}
      <CatalogoDeProdutos empresas={erro ? null : empresas} />
    </div>
  );
}

export function AdminTravasTab() {
  const { empresas, erro } = useEmpresas();
  if (erro) return <p role="alert" className="text-xs text-danger">Não foi possível carregar as empresas.</p>;
  if (!empresas) return <p className="p-8 text-center text-xs text-[var(--color-text-muted)]">Carregando...</p>;
  return <QuadroDeTravas empresas={empresas} />;
}

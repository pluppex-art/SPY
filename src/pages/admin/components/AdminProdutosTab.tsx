/** Admin › Empresas › Produtos e acessos: ligar/desligar por empresa, quadro de travas e catálogo num lugar só. */
import { useState } from "react";
import { AdminEmpresaProdutos } from "./AdminEmpresaProdutos";
import { AdminCatalogoTab, AdminTravasTab } from "./AdminTravasTab";
import { AdminModuleManifestTab } from "./AdminModuleManifestTab";

export type VisaoDeProdutos = "empresa" | "quadro" | "catalogo";
const VISOES: [VisaoDeProdutos, string, string][] = [
  ["empresa", "Por empresa", "Libere ou bloqueie o que cada empresa usa."],
  ["quadro", "Quadro geral", "Todas as empresas lado a lado, com o que está travado."],
  ["catalogo", "Catálogo e travas", "Cada produto vendido, as telas dele e como é travado hoje."],
];

export function AdminProdutosTab({ visaoInicial = "empresa", initialTenant, onTenantChange }: { visaoInicial?: VisaoDeProdutos; initialTenant?: string; onTenantChange?: (name: string) => void }) {
  const [visao, setVisao] = useState<VisaoDeProdutos>(visaoInicial);
  return (
    <div className="space-y-4">
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2" role="group" aria-label="Visão">
        {VISOES.map(([id, nome, texto]) => (
          <button key={id} type="button" aria-pressed={visao === id} onClick={() => setVisao(id)} className={`p-3 rounded-xl border text-left cursor-pointer ${visao === id ? "border-[var(--color-primary-blue)] bg-[var(--color-primary-blue)]/10" : "border-[var(--color-border-default)] bg-[var(--color-surface-elevated)] hover:bg-[var(--color-surface-sunken)]"}`}>
            <span className="block text-xs font-black text-[var(--color-text-primary)]">{nome}</span>
            <span className="block text-[11px] text-[var(--color-text-muted)] mt-0.5">{texto}</span>
          </button>
        ))}
      </div>
      {visao === "empresa" && <AdminEmpresaProdutos initialTenant={initialTenant} onTenantChange={onTenantChange} />}
      {visao === "quadro" && <AdminTravasTab />}
      {visao === "catalogo" && (
        <>
          <AdminCatalogoTab />
          <details className="bg-[var(--color-surface-elevated)] border border-[var(--color-border-default)] rounded-2xl p-4">
            <summary className="text-xs font-black text-[var(--color-text-primary)] cursor-pointer">Detalhes técnicos de cada módulo (rotas e tabelas)</summary>
            <div className="mt-3"><AdminModuleManifestTab /></div>
          </details>
        </>
      )}
    </div>
  );
}

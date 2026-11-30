import { useEffect, useRef } from "react";
import { Link } from "react-router-dom";
import { ExternalLink } from "lucide-react";

/** Atalho para o cadastro do produto por trás de um plano ou adicional. */
export function LinkDoProduto({ produtoId, aba }: { produtoId: string; aba?: "saas" }) {
  return (
    <Link to={`/app/produtos?editar=${produtoId}${aba ? `&aba=${aba}` : ""}`} className="inline-flex items-center gap-1 whitespace-nowrap text-[11px] font-semibold text-[var(--color-primary-blue)]">
      Produto <ExternalLink className="w-3 h-3" />
    </Link>
  );
}

/** Rola até o cartão que veio indicado no atalho (depois que a aba aparece). */
export function useFoco(foco: boolean) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!foco) return;
    const t = setTimeout(() => ref.current?.scrollIntoView({ behavior: "smooth", block: "center" }), 150);
    return () => clearTimeout(t);
  }, [foco]);
  return ref;
}

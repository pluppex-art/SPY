import { Link } from "react-router-dom";
import { Pencil } from "lucide-react";

const ADMIN = "/app/admin?tab=plans";

/** Só para o administrador da plataforma logado: atalhos do checkout para onde cada parte dele é editada. */
export function CheckoutBarraDoDono({ plano }: { plano: string }) {
  const parte = (aba: string, extra = "") => `${ADMIN}&sub=checkout&aba=${aba}${extra}`;
  const atalhos: [string, string][] = [
    ["Textos", parte("textos")],
    ["Planos", parte("planos", plano ? `&foco=${encodeURIComponent(plano)}` : "")],
    ["Adicionais", parte("adicionais")],
    ["Perguntas", parte("perguntas")],
    ["Pix e avisos", parte("pix")],
    ["HeroSpark", parte("herospark")],
    ["Cupons", parte("cupons")],
    ["Pedidos", parte("pedidos")],
    ["Planos & Pacotes", `${ADMIN}&sub=catalogo`],
  ];
  return (
    <nav className="ck-dono" aria-label="Editar o checkout">
      <div className="sp-wrap">
        <span><Pencil size={14} aria-hidden="true" /> Só você vê. Editar:</span>
        {atalhos.map(([nome, para]) => <Link key={nome} to={para}>{nome}</Link>)}
      </div>
    </nav>
  );
}

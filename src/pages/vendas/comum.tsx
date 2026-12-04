/**
 * Peças comuns das páginas de venda (/vendas/...). Usam o visual da landing institucional (classes sp-) e levam ao
 * checkout. Regra de conteúdo: só recurso confirmado no produto; exemplos sempre rotulados; sem número inventado.
 */
import { useRef, useState, type ReactNode } from "react";
import { Link } from "react-router-dom";
import { ArrowRight, ChevronDown } from "lucide-react";
import { PERGUNTAS_PADRAO } from "../../lib/paginaDoCheckout";
import { ProdutoUnico } from "../landing/components/ProdutoUnico";
import { useDocumentMeta } from "../landing/useDocumentMeta";
import { useRevealOnScroll } from "../landing/useRevealOnScroll";
import { rv } from "../landing/reveal";
import "../landing/landing.css";
import "../landing/landing-polish.css";
import "./vendas.css";

export function PaginaDeVenda({ tema, titulo, descricao, cta, children }: { tema: string; titulo: string; descricao: string; cta: string; children: ReactNode }) {
  const root = useRef<HTMLDivElement>(null);
  useRevealOnScroll(root);
  useDocumentMeta(titulo, descricao);
  return (
    <div className={`sp-root sv ${tema}`} ref={root}>
      <a href="#conteudo" className="sp-skip">Ir para o conteúdo</a>
      {/* Página de venda não tem menu: logo, um caminho para quem já é cliente e o botão. */}
      <header className="sp-header sv-topo">
        <div className="sp-wrap sv-topo__barra">
          <Link to="/landing" className="sp-brand" aria-label="SPY — conhecer a plataforma">
            {/* a página de recuperação tem tema âmbar e usa a versão laranja da logo */}
            <img className="sp-brand__img" src={tema === "sv-recupera" ? "/logo-topbar-laranja.webp" : "/logo-topbar.webp"} alt="SPY, Inteligência Comercial" width={720} height={320} decoding="async" />
          </Link>
          <a href="#planos" className="sp-btn sp-btn--primary sp-btn--sm">{cta}</a>
        </div>
      </header>
      <main id="conteudo">{children}</main>
      <footer className="sv-rodape">
        <div className="sp-wrap">
          <nav aria-label="Rodapé">
            <Link to="/landing">Conhecer a plataforma</Link>
            <Link to="/contato">Contato</Link>
            <Link to="/termos">Termos de uso</Link>
            <Link to="/privacidade">Privacidade</Link>
            <Link to="/login">Já sou cliente</Link>
          </nav>
          <p>© {new Date().getFullYear()} SPY. Todos os direitos reservados.</p>
        </div>
      </footer>
    </div>
  );
}

/** O produto único, com as faixas do cadastro (as mesmas do checkout); o botão abre o checkout com a faixa marcada. */
export function PlanosDeVenda({ titulo, texto, botao }: { titulo: string; texto: string; botao: (nome: string) => string }) {
  return (
    <section id="planos" className="sp-section" aria-labelledby="sv-planos-titulo">
      <div className="sp-wrap">
        <h2 id="sv-planos-titulo" className="sp-h2" {...rv()}>{titulo}</h2>
        <p className="sp-lede" {...rv(1)}>{texto}</p>
        <ProdutoUnico botao={botao} />
      </div>
    </section>
  );
}

export type Pergunta = [pergunta: string, resposta: string];

export const PERGUNTAS: Pergunta[] = PERGUNTAS_PADRAO;

export function Perguntas({ itens = PERGUNTAS, titulo = "Antes de decidir." }: { itens?: Pergunta[]; titulo?: string }) {
  const [aberta, setAberta] = useState<number | null>(0);
  return (
    <section className="sp-section sv-perguntas" aria-labelledby="sv-faq-titulo">
      <div className="sp-wrap">
        <h2 id="sv-faq-titulo" className="sp-h2" {...rv()}>{titulo}</h2>
        <div className="sp-faq">
          {itens.map(([q, a], i) => (
            <div className="sp-faq__item" key={q}>
              <h3 style={{ font: "inherit" }}>
                <button type="button" className="sp-faq__q" aria-expanded={aberta === i} aria-controls={`sv-r-${i}`} onClick={() => setAberta(aberta === i ? null : i)}>
                  {q}<ChevronDown size={20} strokeWidth={1.75} aria-hidden="true" />
                </button>
              </h3>
              <div className="sp-faq__panel" data-open={aberta === i} id={`sv-r-${i}`}>
                <div><p className="sp-faq__a">{a}</p></div>
              </div>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}

export function Chamada({ titulo, texto, botao }: { titulo: string; texto: string; botao: string }) {
  return (
    <section className="sp-section sv-chamada">
      <div className="sp-wrap">
        <h2 {...rv()}>{titulo}</h2>
        <p {...rv(1)}>{texto}</p>
        <a href="#planos" className="sp-btn sp-btn--primary" {...rv(2)}>{botao}<ArrowRight size={18} strokeWidth={1.75} aria-hidden="true" /></a>
      </div>
    </section>
  );
}

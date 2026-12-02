/**
 * Um produto só (SPY, cobrado por usuário). A pessoa escolhe a faixa (1, 3, 5, 10 ou Enterprise) e vê o preço.
 * Cada faixa é um plano do cadastro (Admin › Planos); Enterprise é sob consulta e leva ao contato.
 */
import { useState } from "react";
import { Link } from "react-router-dom";
import { ArrowRight, Check } from "lucide-react";
import { DESCONTO_ANUAL } from "../../../lib/catalogoSpy";
import { usePublicPlans } from "../../../lib/usePublicPlans";
import { anualDoPlano } from "../anual";

const ENTERPRISE = "enterprise";

export function ProdutoUnico({ botao }: { botao?: (nome: string) => string }) {
  const { plans } = usePublicPlans();
  const [escolha, setEscolha] = useState("");
  const enterprise = escolha === ENTERPRISE;
  const plano = plans.find((p) => p.id === escolha) ?? plans.find((p) => p.highlight) ?? plans[0];
  const unidade = plans.find((p) => p.id === "individual");
  const marcado = enterprise ? ENTERPRISE : plano.id;

  return (
    <div className="sp-produto">
      <article className="sp-plan sp-plan--hl" aria-label="SPY">
        <h3>SPY</h3>
        <p className="sp-plan__tag">{unidade ? `Um produto só: R$ ${unidade.monthlyPrice} por usuário, por mês.` : "Um produto só, cobrado por usuário."}</p>
        <p className="sp-plan__head">Quantas pessoas vão usar?</p>
        <div className="sp-faixas" role="radiogroup" aria-label="Quantidade de usuários">
          {[...plans.map((p) => ({ id: p.id, rotulo: p.name })), { id: ENTERPRISE, rotulo: "Enterprise" }].map((o) => (
            <button key={o.id} type="button" role="radio" aria-checked={marcado === o.id} onClick={() => setEscolha(o.id)}>{o.rotulo}</button>
          ))}
        </div>
        <div className="sp-price" aria-live="polite">
          {enterprise ? (
            <>
              <strong>Sob consulta</strong>
              <small>Para equipes com mais de 10 pessoas.</small>
            </>
          ) : (
            <>
              <span>R$ </span><strong>{plano.monthlyPrice}</strong><span> /mês</span>
              {plano.setupPrice && <small>Implantação, paga uma vez: <b>{plano.setupPrice}</b></small>}
              {anualDoPlano(plano.monthlyPrice) && <small>No anual: <b>{anualDoPlano(plano.monthlyPrice)}</b> por ano ({DESCONTO_ANUAL}% a menos)</small>}
            </>
          )}
        </div>
        <ul>
          {(enterprise ? ["Assessor Secreto de Vendas e Aurora para o time todo", "CRM, funil e clientes", "Agenda e tarefas", "Proposta sob medida"] : plano.features).map((f) => (
            <li key={f}><Check size={16} strokeWidth={2} aria-hidden="true" />{f}</li>
          ))}
        </ul>
        <Link to={enterprise ? "/contato" : `/checkout?plano=${plano.id}`} className="sp-btn sp-btn--primary">
          {enterprise ? "Pedir proposta" : botao ? botao(plano.name) : plano.ctaText}
          <ArrowRight size={18} strokeWidth={1.75} aria-hidden="true" />
        </Link>
      </article>
    </div>
  );
}

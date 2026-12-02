import { rv } from "../reveal";
import { CREDITS_COPY } from "../plansData";
import { ProdutoUnico } from "./ProdutoUnico";
import { usePublicPlans } from "../../../lib/usePublicPlans";

export function PlansSection() {
  const { tokenTiers: TOKEN_TIERS } = usePublicPlans();
  return (
    <section id="planos" className="sp-section sp-band" aria-labelledby="sp-planos-title">
      <div className="sp-wrap">
        <h2 id="sp-planos-title" className="sp-h2" {...rv()}>
          Um produto. Do tamanho do seu time.
        </h2>
        <p className="sp-lede" {...rv(1)}>Cada usuário tem o Assessor Secreto de Vendas e a Aurora, com o CRM junto. Mensalidade por usuário, mais a implantação paga uma vez.</p>

        <ProdutoUnico />

        <div className="sp-credits" {...rv()}>
          <div>
            <h3>{CREDITS_COPY.title}</h3>
            <p>{CREDITS_COPY.description}</p>
            <dl>
              {TOKEN_TIERS.map((t) => (
                <div key={t.credits}>
                  <dt>{t.credits}</dt>
                  <dd>{t.price}</dd>
                </div>
              ))}
            </dl>
          </div>
          <div>
            <h3>{CREDITS_COPY.extraUsage}</h3>
            <p>{CREDITS_COPY.disclaimer}</p>
          </div>
          <div>
            <h3>{CREDITS_COPY.controlTitle}</h3>
            <ul className="sp-credits__ctl">
              {CREDITS_COPY.controlItems.map((c) => (
                <li key={c.id}>
                  <h4>{c.title}</h4>
                  <p>{c.text}</p>
                </li>
              ))}
            </ul>
          </div>
        </div>
      </div>
    </section>
  );
}

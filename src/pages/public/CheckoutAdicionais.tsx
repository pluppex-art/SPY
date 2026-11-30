import { Check, Headset, Plus, Radar, Sparkles } from "lucide-react";
import { formatBRLCentavos } from "../../lib/dinheiro";
import { ITENS_SPY, QTD_MAXIMA, precoDoCiclo, type Ciclo, type DefinicaoItem, type ItemVenda } from "../../lib/catalogoSpy";

export type Escolhidos = Record<string, number>;

const ICONES: Record<string, typeof Radar> = { "SPY-ADD-RADAR": Radar, "SPY-ADD-JULIA": Headset };

const GRUPOS: [DefinicaoItem["grupo"], string][] = [["adicional", "Inteligência artificial"], ["modulo", "Módulos"], ["segmento", "Do seu segmento"]];

/** Lista de adicionais e módulos do checkout. `ativos` = o que a empresa já tem; `semGrupos` = lista curta, sem os títulos; `destaques` = itens em cartão grande. */
export function Adicionais({ itens, escolhidos, ciclo, marcar, ativos = [], semGrupos = false, destaques = [] }: { itens: ItemVenda[]; escolhidos: Escolhidos; ciclo: Ciclo; marcar: (sku: string, qtd: number) => void; ativos?: string[]; semGrupos?: boolean; destaques?: string[] }) {
  return (
    <>
      {GRUPOS.map(([grupo, titulo]) => {
        const lista = itens.filter((i) => ITENS_SPY[i.sku]?.grupo === grupo);
        if (!lista.length) return null;
        return (
          <section key={grupo} aria-label={titulo}>
            {!semGrupos && <h3 className="ck-grupo">{titulo}</h3>}
            <div className="ck-adicionais">
              {lista.map((i) => {
                const qtd = escolhidos[i.sku] || 0;
                const jaTem = ativos.includes(i.sku);
                const destaque = destaques.includes(i.sku);
                const Icone = ICONES[i.sku] ?? Sparkles;
                return (
                  <div key={i.sku} className={destaque ? "ck-item ck-item--destaque" : "ck-item"} data-marcado={qtd > 0 && !jaTem}>
                    {destaque && <span className="ck-item__icone"><Icone size={28} strokeWidth={1.75} aria-hidden="true" /></span>}
                    <div>
                      <strong>{i.nome}</strong>
                      {i.descricao && <p>{i.descricao}</p>}
                      <small>{formatBRLCentavos(precoDoCiclo(i.mensalCents, ciclo))}{ciclo === "yearly" ? "/ano" : "/mês"}{i.implCents > 0 ? ` + ${formatBRLCentavos(i.implCents)} de implantação` : ""}</small>
                    </div>
                    {jaTem ? <span className="ck-ativo">Já ativo</span> : destaque && qtd === 0 ? (
                      <button type="button" className="sp-btn sp-btn--primary" aria-label={`Adicionar ${i.nome}`} onClick={() => marcar(i.sku, 1)}><Plus size={18} aria-hidden="true" /> Adicionar</button>
                    ) : ITENS_SPY[i.sku].quantidade ? (
                      <div className="ck-qtd">
                        <button type="button" aria-label={`Menos ${i.nome}`} disabled={qtd === 0} onClick={() => marcar(i.sku, qtd - 1)}>−</button>
                        <b aria-live="polite">{qtd}</b>
                        <button type="button" aria-label={`Mais ${i.nome}`} disabled={qtd >= QTD_MAXIMA} onClick={() => marcar(i.sku, qtd + 1)}>+</button>
                      </div>
                    ) : (
                      <button type="button" className={`sp-btn ${qtd && !destaque ? "sp-btn--primary" : "sp-btn--outline"}`} aria-pressed={qtd > 0} onClick={() => marcar(i.sku, qtd ? 0 : 1)}>{qtd && destaque ? <Check size={18} aria-hidden="true" /> : null}{qtd ? "Adicionado" : "Adicionar"}</button>
                    )}
                  </div>
                );
              })}
            </div>
          </section>
        );
      })}
    </>
  );
}

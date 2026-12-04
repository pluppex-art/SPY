/**
 * Modo lista ou modo card em qualquer tela de registros. Envolve a tabela (ou a grade de cartões) que já existe:
 * no modo `natural` nada muda; no outro, o exibicao.css transforma linhas em cartões ou a grade em uma coluna.
 * A escolha fica guardada no navegador, por tela.
 */
import { useEffect, useRef, useState, type ReactNode } from "react";
import { LayoutGrid, List } from "lucide-react";
import { ViewToggle } from "./view-toggle";
import "./exibicao.css";

export type Modo = "lista" | "card";

export function useModo(id: string, natural: Modo) {
  const chave = `spy_exibicao:${id}`;
  const [modo, setModo] = useState<Modo>(() => {
    try { const v = localStorage.getItem(chave); return v === "lista" || v === "card" ? v : natural; } catch { return natural; }
  });
  const trocar = (m: Modo) => { setModo(m); try { localStorage.setItem(chave, m); } catch { /* navegador sem armazenamento: vale só agora */ } };
  return [modo, trocar] as const;
}

export function SeletorDeModo({ value, onChange }: { value: Modo; onChange: (m: Modo) => void }) {
  return <ViewToggle value={value} onChange={onChange} options={[{ id: "lista", label: "Lista", icon: List }, { id: "card", label: "Card", icon: LayoutGrid }]} />;
}

export function Exibicao({ id, natural, children }: { id: string; natural: Modo; children: ReactNode }) {
  const [modo, setModo] = useModo(id, natural);
  const ref = useRef<HTMLDivElement>(null);
  const emCards = natural === "lista" && modo === "card";

  // No modo card cada célula precisa dizer de qual coluna é: copia o título do cabeçalho para a célula.
  useEffect(() => {
    const raiz = ref.current;
    if (!emCards || !raiz) return;
    const rotular = () => raiz.querySelectorAll("table").forEach((tabela) => {
      const titulos = Array.from(tabela.querySelectorAll("thead tr:last-child th"), (th) => th.textContent?.trim() || "");
      tabela.querySelectorAll("tbody tr, tfoot tr").forEach((tr) => Array.from(tr.children).forEach((td, i) => {
        const rotulo = (td as HTMLTableCellElement).colSpan > 1 ? "" : titulos[i] || "";
        if (td.getAttribute("data-rotulo") !== rotulo) td.setAttribute("data-rotulo", rotulo);
      }));
    });
    rotular();
    const obs = new MutationObserver(rotular);
    obs.observe(raiz, { childList: true, subtree: true, characterData: true });
    return () => obs.disconnect();
  }, [emCards]);

  return (
    <div className="exibir w-full min-w-0" data-visao={modo === natural ? undefined : modo}>
      <div className="exibir-barra flex justify-end p-2"><SeletorDeModo value={modo} onChange={setModo} /></div>
      <div ref={ref} className="exibir-conteudo">{children}</div>
    </div>
  );
}

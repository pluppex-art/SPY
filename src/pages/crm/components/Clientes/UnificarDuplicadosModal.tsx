/** Junta cadastros repetidos da Base de Clientes: mostra os grupos (mesmo documento, e-mail, telefone ou nome), deixa escolher qual cadastro fica e leva leads, contatos, financeiro e implantações para ele antes de apagar os repetidos. */
import { useEffect, useMemo, useState } from "react";
import { Loader2, GitMerge } from "lucide-react";
import { toast } from "sonner";
import { Modal } from "../../../../components/ui/modal";
import { Button } from "../../../../components/ui/button";
import { Badge } from "../../../../components/ui/badge";
import { supabase } from "../../../../lib/supabase";
import { agruparDuplicados, type GrupoDuplicado } from "../../../../lib/clientesDuplicados";

type Cli = { id: string; name?: string; email?: string; phone?: string; documento?: string; industry?: string; city?: string; state?: string; created_at?: string };

/** Tabelas que apontam para um cliente. Tudo é levado ao cadastro mantido antes de qualquer exclusão (nada some em cascata). */
const REFERENCIAS: { tabela: string; coluna: string }[] = [
  { tabela: "leads", coluna: "clientId" },
  { tabela: "cliente_contatos", coluna: "cliente_id" },
  { tabela: "implementations", coluna: "cliente_id" },
  { tabela: "finance_entries", coluna: "contato_id" },
  { tabela: "indicacoes", coluna: "referrer_cliente_id" },
  { tabela: "vendas", coluna: "cliente_id" },
  { tabela: "reunioes", coluna: "clienteId" },
  { tabela: "products", coluna: "clientId" },
];
const CAMPOS_A_PREENCHER: (keyof Cli)[] = ["email", "phone", "documento", "industry", "city", "state"];

const em = (ids: string[], n = 200) => Array.from({ length: Math.ceil(ids.length / n) }, (_, i) => ids.slice(i * n, i * n + n));

export function UnificarDuplicadosModal({ aberto, onClose, clientes }: { aberto: boolean; onClose: () => void; clientes: Cli[] }) {
  const grupos = useMemo<GrupoDuplicado<Cli>[]>(() => (aberto ? agruparDuplicados(clientes) : []), [aberto, clientes]);
  const [refs, setRefs] = useState<Record<string, number>>({});
  const [mantido, setMantido] = useState<Record<string, string>>({});
  const [marcado, setMarcado] = useState<Record<string, boolean>>({});
  const [carregando, setCarregando] = useState(false);
  const [rodando, setRodando] = useState<{ feitos: number; total: number } | null>(null);

  // Quantas ligações cada cadastro tem (leads, contatos, implantações): quem tem mais fica como padrão.
  useEffect(() => {
    if (!aberto || !supabase || grupos.length === 0) return;
    let cancelado = false;
    setCarregando(true);
    void (async () => {
      const ids = grupos.flatMap((g) => g.itens.map((c) => c.id));
      const cont: Record<string, number> = {};
      for (const { tabela, coluna } of REFERENCIAS.filter((r) => ["leads", "cliente_contatos", "implementations"].includes(r.tabela))) {
        for (const parte of em(ids)) {
          const { data } = await supabase!.from(tabela).select(coluna).in(coluna, parte);
          (data as any[] | null)?.forEach((r) => { const k = r[coluna]; if (k) cont[k] = (cont[k] ?? 0) + (tabela === "cliente_contatos" ? 1 : 3); });
        }
      }
      if (cancelado) return;
      setRefs(cont);
      const m: Record<string, string> = {}; const sel: Record<string, boolean> = {};
      for (const g of grupos) {
        const pontos = (c: Cli) => (cont[c.id] ?? 0) + CAMPOS_A_PREENCHER.filter((k) => c[k]).length;
        const melhor = [...g.itens].sort((a, b) => pontos(b) - pontos(a) || String(a.created_at ?? "").localeCompare(String(b.created_at ?? "")))[0];
        m[g.id] = melhor.id; sel[g.id] = g.forte;
      }
      setMantido(m); setMarcado(sel); setCarregando(false);
    })();
    return () => { cancelado = true; };
  }, [aberto, grupos]);

  const unir = async (g: GrupoDuplicado<Cli>) => {
    if (!supabase) throw new Error("Sem conexão.");
    const fica = g.itens.find((c) => c.id === mantido[g.id]) ?? g.itens[0];
    const sobram = g.itens.filter((c) => c.id !== fica.id);
    const idsSobram = sobram.map((c) => c.id);
    for (const { tabela, coluna } of REFERENCIAS) {
      const { error } = await supabase.from(tabela).update({ [coluna]: fica.id }).in(coluna, idsSobram);
      if (error && !/does not exist|schema cache/i.test(error.message)) throw new Error(`${tabela}: ${error.message}`);
    }
    await supabase.from("leads").update({ clientName: fica.name }).eq("clientId", fica.id).then(() => {}, () => {});
    const preencher: Record<string, string> = {};
    for (const k of CAMPOS_A_PREENCHER) if (!fica[k]) { const v = sobram.find((c) => c[k])?.[k]; if (v) preencher[k] = v; }
    if (Object.keys(preencher).length) { const { error } = await supabase.from("clientes").update(preencher).eq("id", fica.id); if (error) throw new Error(error.message); }
    const { error } = await supabase.from("clientes").delete().in("id", idsSobram);
    if (error) throw new Error(`apagar repetidos: ${error.message}`);
  };

  const unificar = async () => {
    const escolhidos = grupos.filter((g) => marcado[g.id]);
    if (!escolhidos.length) return toast.error("Marque ao menos um grupo.");
    setRodando({ feitos: 0, total: escolhidos.length });
    let ok = 0; let falhas = 0;
    for (const g of escolhidos) {
      try { await unir(g); ok++; } catch (e: any) { falhas++; console.error("[unificar]", e?.message); }
      setRodando({ feitos: ok + falhas, total: escolhidos.length });
    }
    setRodando(null);
    if (falhas) toast.error(`${ok} grupo(s) unificado(s); ${falhas} não deu(ram) certo e ficaram como estavam.`);
    else toast.success(`${ok} grupo(s) unificado(s).`);
    if (ok) window.location.reload();
  };

  return (
    <Modal isOpen={aberto} onClose={() => !rodando && onClose()} title={<span className="flex items-center gap-2"><GitMerge size={18} /> Unificar clientes duplicados</span>} description="Os dados de leads, contatos, financeiro e implantações vão para o cadastro que fica. Só então os repetidos são apagados." maxWidth="max-w-3xl" closeOnBackdrop={false}
      footer={<div className="flex justify-between items-center gap-2"><span className="text-xs text-[var(--color-text-muted)]">{rodando ? `Unificando ${rodando.feitos}/${rodando.total}…` : `${grupos.filter((g) => marcado[g.id]).length} de ${grupos.length} grupo(s) marcados`}</span><div className="flex gap-2"><Button variant="outline" onClick={onClose} disabled={!!rodando}>Fechar</Button><Button onClick={() => void unificar()} disabled={!!rodando || carregando || grupos.length === 0}>{rodando ? <Loader2 size={14} className="animate-spin mr-1.5" /> : <GitMerge size={14} className="mr-1.5" />} Unificar marcados</Button></div></div>}>
      {grupos.length === 0 ? <p className="text-sm text-[var(--color-text-muted)] py-6 text-center">Nenhum cadastro repetido encontrado. 🎉</p> : carregando ? <p className="text-sm text-[var(--color-text-muted)] py-6 text-center">Conferindo as ligações de cada cadastro…</p> : (
        <div className="space-y-3 max-h-[60vh] overflow-y-auto pr-1">
          <div className="flex gap-2 text-[11px]"><Button variant="outline" size="sm" onClick={() => setMarcado(Object.fromEntries(grupos.map((g) => [g.id, g.forte])))}>Só os seguros</Button><Button variant="outline" size="sm" onClick={() => setMarcado(Object.fromEntries(grupos.map((g) => [g.id, true])))}>Marcar todos</Button><Button variant="outline" size="sm" onClick={() => setMarcado({})}>Limpar</Button></div>
          {grupos.map((g) => (
            <div key={g.id} className="rounded-xl border border-[var(--color-border-default)] p-3 space-y-2">
              <label className="flex items-center gap-2 text-xs font-bold cursor-pointer">
                <input type="checkbox" checked={!!marcado[g.id]} onChange={(e) => setMarcado({ ...marcado, [g.id]: e.target.checked })} />
                {g.itens.length} cadastros · mesmo {g.motivos.join(", ")}
                {g.forte ? <Badge variant="success">seguro</Badge> : <Badge variant="warning">conferir: só o nome igual</Badge>}
              </label>
              <ul className="space-y-1">
                {g.itens.map((c) => (
                  <li key={c.id} className="flex items-start gap-2 text-xs">
                    <input type="radio" name={`fica-${g.id}`} checked={mantido[g.id] === c.id} onChange={() => setMantido({ ...mantido, [g.id]: c.id })} className="mt-0.5" aria-label="Manter este cadastro" />
                    <span className="flex-1 min-w-0"><b className="text-[var(--color-text-primary)]">{c.name || "(sem nome)"}</b> <span className="text-[var(--color-text-muted)]">{[c.documento, c.email, c.phone].filter(Boolean).join(" · ") || "sem dados de contato"}{c.created_at ? ` · criado em ${new Date(c.created_at).toLocaleDateString("pt-BR")}` : ""}{(refs[c.id] ?? 0) > 0 ? " · com leads/contatos ligados" : ""}</span></span>
                    {mantido[g.id] === c.id && <Badge variant="info">fica</Badge>}
                  </li>))}
              </ul>
            </div>))}
        </div>)}
    </Modal>
  );
}

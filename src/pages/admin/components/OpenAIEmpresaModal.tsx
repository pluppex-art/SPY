import { useEffect, useState } from "react";
import { Loader2, Sparkles } from "lucide-react";
import { toast } from "sonner";
import { Modal } from "../../../components/ui/modal";
import { Button } from "../../../components/ui/button";
import { apiFetch } from "../../../lib/apiClient";

interface Projeto { project_id: string; credential_name: string | null; limite_usd: number; criado_em: string; limite_alterado_em?: string }

/** Projeto da OpenAI da empresa (só master): criar com limite mensal e mudar o limite depois. A chave fica só no n8n. */
export function OpenAIEmpresaModal({ empresa, onClose }: { empresa: { id: string; name: string } | null; onClose: () => void }) {
  const [projeto, setProjeto] = useState<Projeto | null>(null);
  const [padrao, setPadrao] = useState(51);
  const [limite, setLimite] = useState("51");
  const [carregando, setCarregando] = useState(true);
  const [salvando, setSalvando] = useState(false);

  useEffect(() => {
    if (!empresa) return;
    setCarregando(true); setProjeto(null);
    apiFetch(`/api/admin/tenant/${empresa.id}/openai`).then((r) => r.json()).then((j) => {
      setPadrao(j.limitePadraoUsd ?? 51); setProjeto(j.projeto ?? null);
      setLimite(String(j.projeto?.limite_usd ?? j.limitePadraoUsd ?? 51));
    }).catch(() => toast.error("Não consegui ler o projeto da OpenAI.")).finally(() => setCarregando(false));
  }, [empresa]);

  async function enviar(url: string, metodo: "POST" | "PUT") {
    if (!empresa) return;
    setSalvando(true);
    try {
      const r = await apiFetch(url, { method: metodo, headers: { "Content-Type": "application/json" }, body: JSON.stringify({ limiteUsd: limite }) });
      const j = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(j?.error || `Erro ${r.status}`);
      setProjeto(j.projeto);
      toast.success(metodo === "POST" ? "Projeto criado na OpenAI." : "Limite atualizado.");
    } catch (e: any) { toast.error(e.message); }
    finally { setSalvando(false); }
  }

  const [aurora, setAurora] = useState<{ encontrados: string[]; motivo?: string } | null>(null);
  async function ligar(aplicar: boolean) {
    if (!empresa) return;
    setSalvando(true);
    try {
      const r = await apiFetch(`/api/admin/tenant/${empresa.id}/openai/aurora`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ aplicar }) });
      const j = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(j?.error || `Erro ${r.status}`);
      if (aplicar && j.aplicado) { toast.success("Chave ligada na Aurora da empresa."); setAurora(null); }
      else setAurora({ encontrados: j.encontrados ?? [], motivo: j.motivo });
    } catch (e: any) { toast.error(e.message); }
    finally { setSalvando(false); }
  }

  const base = empresa ? `/api/admin/tenant/${empresa.id}/openai` : "";
  return (
    <Modal isOpen={!!empresa} onClose={onClose} title={`OpenAI · ${empresa?.name ?? ""}`}>
      {carregando ? <div className="py-8 flex justify-center"><Loader2 className="w-5 h-5 animate-spin" /></div> : (
        <div className="space-y-4 text-sm">
          {projeto ? (
            <div className="rounded-xl border border-[var(--color-border-default)] p-3 space-y-1">
              <p><b>Projeto:</b> <span className="font-mono text-xs">{projeto.project_id}</span></p>
              <p><b>Credencial no n8n:</b> {projeto.credential_name ?? "—"}</p>
              <p className="text-xs text-[var(--color-text-muted)]">Criado em {new Date(projeto.criado_em).toLocaleString("pt-BR")}. A chave fica só no n8n.</p>
            </div>
          ) : <p className="text-[var(--color-text-muted)]">Esta empresa ainda não tem projeto na OpenAI. Ao criar, o limite mensal padrão é US$ {padrao}.</p>}
          <label className="block">
            <span className="text-xs font-bold">Limite mensal (US$)</span>
            <input type="number" min={1} max={10000} step="0.01" value={limite} onChange={(e) => setLimite(e.target.value)}
              className="mt-1 w-full h-11 px-3 rounded-xl border border-[var(--color-border-default)] bg-[var(--color-surface-sunken)]" />
            <span className="text-xs text-[var(--color-text-muted)]">Ao chegar no limite, a OpenAI bloqueia as chamadas da empresa até o mês virar ou o limite subir.</span>
          </label>
          {projeto?.credential_name && (
            <div className="rounded-xl border border-[var(--color-border-default)] p-3 space-y-2">
              <p className="text-xs font-bold">Aurora desta empresa</p>
              {aurora ? (
                aurora.encontrados.length === 1 ? (
                  <>
                    <p className="text-xs">Vai trocar a chave da OpenAI do fluxo <b>{aurora.encontrados[0]}</b> por <b>{projeto.credential_name}</b>. A Aurora ao vivo passa a gastar desse projeto.</p>
                    <Button disabled={salvando} onClick={() => ligar(true)}>{salvando ? "Ligando…" : "Confirmar e ligar"}</Button>
                  </>
                ) : <p className="text-xs text-[var(--color-text-muted)]">{aurora.motivo || (aurora.encontrados.length ? `Achei ${aurora.encontrados.length} fluxos com esse nome; não troco sem ter certeza.` : "Não achei a Aurora desta empresa no n8n.")}</p>
              ) : <Button variant="outline" disabled={salvando} onClick={() => ligar(false)}>{salvando ? "Procurando…" : "Ligar na Aurora desta empresa"}</Button>}
            </div>
          )}
          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={onClose}>Fechar</Button>
            {projeto
              ? <Button disabled={salvando} onClick={() => enviar(`${base}/limite`, "PUT")}>{salvando ? "Salvando…" : "Salvar limite"}</Button>
              : <Button disabled={salvando} onClick={() => enviar(base, "POST")}><Sparkles className="w-4 h-4 mr-1" />{salvando ? "Criando…" : "Criar projeto na OpenAI"}</Button>}
          </div>
        </div>
      )}
    </Modal>
  );
}

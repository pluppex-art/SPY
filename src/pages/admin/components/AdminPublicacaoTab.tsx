import { useCallback, useEffect, useState } from "react";
import { ExternalLink, Loader2, Rocket, RefreshCw } from "lucide-react";
import { toast } from "sonner";
import { Card } from "../../../components/ui/card";
import { Button } from "../../../components/ui/button";
import { apiFetch } from "../../../lib/apiClient";

interface Estado { configurado: boolean; enderecoTeste: string; versao?: string; pendencias?: { titulo: string; quando: string }[] }

/** O que está no ambiente de teste esperando, e o botão que leva para produção. */
export function AdminPublicacaoTab() {
  const [estado, setEstado] = useState<Estado | null>(null);
  const [erro, setErro] = useState("");
  const [subindo, setSubindo] = useState(false);

  const carregar = useCallback(async () => {
    setErro("");
    const r = await apiFetch("/api/publicacao");
    const j = await r.json().catch(() => ({}));
    if (!r.ok) { setErro(j.error || "Não foi possível consultar."); return; }
    setEstado(j);
  }, []);
  useEffect(() => { carregar(); }, [carregar]);

  const subir = async () => {
    if (!estado?.versao || !window.confirm("Subir estas atualizações para produção? Todos os clientes passam a ver.")) return;
    setSubindo(true);
    const r = await apiFetch("/api/publicacao/subir", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ versao: estado.versao }) });
    const j = await r.json().catch(() => ({}));
    setSubindo(false);
    if (!r.ok) { toast.error(j.error || "Não foi possível publicar."); return; }
    toast.success("Enviado para produção. Em 2 a 3 minutos está no ar.");
    carregar();
  };

  const pendencias = estado?.pendencias ?? [];
  return (
    <Card className="p-5 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="text-sm font-bold text-[var(--color-text-primary)]">Publicação</h3>
          <p className="text-xs text-[var(--color-text-muted)]">Confira no ambiente de teste e depois suba para produção.</p>
        </div>
        <div className="flex gap-2">
          <Button variant="outline" onClick={carregar}><RefreshCw className="w-4 h-4 mr-1.5" /> Atualizar</Button>
          {estado && <a href={estado.enderecoTeste} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1.5 px-3 text-xs font-bold text-[var(--color-primary-blue)] hover:underline"><ExternalLink className="w-4 h-4" /> Abrir o teste</a>}
        </div>
      </div>

      {erro && <p className="text-xs text-error">{erro}</p>}
      {!estado && !erro && <Loader2 className="w-5 h-5 animate-spin text-[var(--color-text-muted)]" />}
      {estado && !estado.configurado && (
        <p className="text-xs text-warning">Falta a chave de publicação: cadastre <b>GITHUB_PUBLICACAO_TOKEN</b> na Vercel (permissão de escrita no repositório do SPY) e publique de novo.</p>
      )}
      {estado?.configurado && pendencias.length === 0 && <p className="text-xs text-[var(--color-text-muted)]">Nada esperando: a produção está igual ao teste.</p>}
      {pendencias.length > 0 && (
        <>
          <ul className="divide-y divide-[var(--color-border-default)]">
            {pendencias.map((p, i) => (
              <li key={i} className="py-2 flex justify-between gap-3 text-xs">
                <span className="text-[var(--color-text-primary)]">{p.titulo}</span>
                <span className="shrink-0 text-[var(--color-text-muted)]">{p.quando && new Date(p.quando).toLocaleString("pt-BR", { dateStyle: "short", timeStyle: "short" })}</span>
              </li>
            ))}
          </ul>
          <Button onClick={subir} disabled={subindo}>
            {subindo ? <Loader2 className="w-4 h-4 mr-1.5 animate-spin" /> : <Rocket className="w-4 h-4 mr-1.5" />} Subir para produção ({pendencias.length})
          </Button>
        </>
      )}
    </Card>
  );
}

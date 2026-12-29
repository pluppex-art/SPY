import { useCallback, useEffect, useState } from "react";
import { toast } from "sonner";
import { Card } from "../../../../components/ui/card";
import { Button } from "../../../../components/ui/button";
import { Badge } from "../../../../components/ui/badge";
import { confirmDialog } from "../../../../components/ui/confirm-dialog";
import { PassosDoHeroSpark } from "../../../../components/herospark/PassosDoHeroSpark";
import { AvisosRecebidos } from "../../../../components/herospark/AvisosRecebidos";
import { EVENTOS_HEROSPARK } from "../../../../lib/herospark";
import { apiFetch } from "../../../../lib/apiClient";
import { useAuth } from "../../../../contexts/AuthContext";

interface Tela { endereco: string; cabecalho: string; token: string; ultimo: { evento: string; em: string } | null }

/** HeroSpark da empresa selecionada: cada compra, Pix, boleto ou carrinho abandonado entra no funil dela. */
export function ConfigIntegracoesHeroSpark() {
  const { activeTenantId } = useAuth();
  const [tela, setTela] = useState<Tela | null>(null);
  const [erro, setErro] = useState("");
  const [ocupado, setOcupado] = useState(false);

  const chamar = useCallback(async (metodo: string, caminho = "") => {
    const res = await apiFetch(`/api/herospark/empresa${caminho}?tenantId=${encodeURIComponent(activeTenantId || "")}`, { method: metodo });
    const json = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(json?.error || `Erro ${res.status}`);
    return json as Tela;
  }, [activeTenantId]);

  useEffect(() => {
    let vivo = true;
    setTela(null); setErro(""); // ao trocar de empresa, nada da anterior fica na tela
    chamar("GET").then((t) => { if (vivo) setTela(t); }).catch((e) => { if (vivo) setErro(e.message); });
    return () => { vivo = false; };
  }, [chamar]);

  const agir = async (fn: () => Promise<Tela>, ok: string) => {
    setOcupado(true);
    try { setTela(await fn()); toast.success(ok); } catch (e: any) { toast.error(e.message); } finally { setOcupado(false); }
  };
  const trocar = async () => {
    if (tela?.token && !(await confirmDialog({ title: "Gerar uma senha nova?", description: "A senha atual para de valer na hora. Você precisa colar a nova em todas as automações da HeroSpark.", confirmText: "Gerar nova" }))) return;
    await agir(() => chamar("POST", "/senha"), "Senha gerada.");
  };
  const desligar = async () => {
    if (!(await confirmDialog({ title: "Desligar a HeroSpark?", description: "Os avisos da HeroSpark passam a ser recusados. Os leads já criados continuam no funil.", confirmText: "Desligar" }))) return;
    await agir(() => chamar("DELETE"), "HeroSpark desligada.");
  };
  const ultimo = tela?.ultimo ? EVENTOS_HEROSPARK.find((e) => e.id === tela.ultimo!.evento)?.gatilho ?? tela.ultimo.evento : null;

  return (
    <div className="space-y-4">
      <Card className="p-5 space-y-3">
        <div className="flex items-center justify-between gap-3 flex-wrap">
          <h3 className="font-black text-sm flex items-center gap-2">HeroSpark {tela && <Badge variant={tela.ultimo ? "success" : "neutral"}>{!tela.token ? "Desligada" : tela.ultimo ? "Recebendo" : "Aguardando o primeiro aviso"}</Badge>}</h3>
          {tela?.token && (
            <div className="flex gap-2">
              <Button size="sm" variant="outline" disabled={ocupado} onClick={() => void trocar()}>Gerar senha nova</Button>
              <Button size="sm" variant="outline" disabled={ocupado} onClick={() => void desligar()}>Desligar</Button>
            </div>
          )}
        </div>
        <p className="text-xs text-[var(--color-text-muted)]">Compras, Pix, boletos e carrinhos abandonados da sua conta na HeroSpark entram no funil comercial desta empresa. Quem já é lead é atualizado, sem duplicar.</p>
        {ultimo && <p className="text-xs">Último aviso: <strong>{ultimo}</strong>, em {new Date(tela!.ultimo!.em).toLocaleString("pt-BR")}.</p>}
        {erro && <p className="text-xs text-rose-500">{erro}</p>}
        {!tela && !erro && <p className="text-xs text-[var(--color-text-muted)]">Carregando…</p>}
        {tela && !tela.token && <Button size="sm" disabled={ocupado} onClick={() => void trocar()}>Ligar a HeroSpark</Button>}
      </Card>
      {tela?.token && <PassosDoHeroSpark endereco={tela.endereco} cabecalho={tela.cabecalho} token={tela.token} />}
      {tela?.token && <AvisosRecebidos />}
    </div>
  );
}

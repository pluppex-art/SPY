import { useCallback, useEffect, useState } from "react";
import { toast } from "sonner";
import { Card } from "../../../../components/ui/card";
import { Button } from "../../../../components/ui/button";
import { Badge } from "../../../../components/ui/badge";
import { Input } from "../../../../components/ui/input";
import { FormField } from "../../../../components/ui/form-field";
import { apiFetch } from "../../../../lib/apiClient";
import { useAuth } from "../../../../contexts/AuthContext";

interface Tela { paginaAtiva: boolean; ligarParaVisitante: boolean; paginaMensagem: string; paginaUrl: string; configurado: boolean; baseUrl: string; sourceNumber: string; flowId: string; temChave: boolean; webhookUrl: string }

/** Telefonia (VoIPBin) da empresa selecionada: endereço do servidor, número, fluxo e chave. Só administrador. */
export function ConfigIntegracoesTelefonia() {
  const { activeTenantId } = useAuth();
  const [tela, setTela] = useState<Tela | null>(null);
  const [erro, setErro] = useState("");
  const [ocupado, setOcupado] = useState(false);
  const [baseUrl, setBaseUrl] = useState("");
  const [sourceNumber, setSourceNumber] = useState("");
  const [flowId, setFlowId] = useState("");
  const [accessKey, setAccessKey] = useState("");
  const [paginaAtiva, setPaginaAtiva] = useState(false);
  const [ligarParaVisitante, setLigarParaVisitante] = useState(false);
  const [paginaMensagem, setPaginaMensagem] = useState("");

  const qs = `?tenantId=${encodeURIComponent(activeTenantId || "")}`;
  const preencher = (t: Tela) => { setTela(t); setBaseUrl(t.baseUrl); setSourceNumber(t.sourceNumber); setFlowId(t.flowId); setAccessKey(""); setPaginaAtiva(t.paginaAtiva); setLigarParaVisitante(t.ligarParaVisitante); setPaginaMensagem(t.paginaMensagem); };

  const carregar = useCallback(async () => {
    const res = await apiFetch(`/api/integrations/voipbin/config${qs}`);
    const json = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(json?.error || `Erro ${res.status}`);
    return json as Tela;
  }, [qs]);

  useEffect(() => {
    let vivo = true;
    setTela(null); setErro(""); // ao trocar de empresa, nada da anterior fica na tela
    carregar().then((t) => { if (vivo) preencher(t); }).catch((e) => { if (vivo) setErro(e.message); });
    return () => { vivo = false; };
  }, [carregar]);

  const salvar = async () => {
    setOcupado(true);
    try {
      const res = await apiFetch(`/api/integrations/voipbin/config${qs}`, {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ baseUrl, sourceNumber, flowId, paginaAtiva, ligarParaVisitante, paginaMensagem, ...(accessKey.trim() ? { accessKey: accessKey.trim() } : {}) }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(json?.error || `Erro ${res.status}`);
      preencher(json as Tela);
      toast.success("Telefonia salva.");
    } catch (e: any) { toast.error(e.message); } finally { setOcupado(false); }
  };

  const testar = async () => {
    setOcupado(true);
    try {
      const res = await apiFetch(`/api/integrations/voipbin/testar${qs}`, { method: "POST" });
      const json = await res.json().catch(() => ({}));
      (json?.ok ? toast.success : toast.error)(json?.mensagem || "Não consegui testar agora.");
    } catch { toast.error("Não consegui testar agora."); } finally { setOcupado(false); }
  };

  const copiar = async (texto = tela?.webhookUrl || "") => {
    try { await navigator.clipboard.writeText(texto); toast.success("Endereço copiado."); } catch { toast.error("Não consegui copiar. Selecione o texto e copie."); }
  };

  return (
    <div className="space-y-4">
      <Card className="p-5 space-y-4">
        <div className="flex items-center justify-between gap-3 flex-wrap">
          <h3 className="font-black text-sm flex items-center gap-2">
            Telefonia (VoIPBin)
            {tela && <Badge variant={tela.configurado ? "success" : "neutral"}>{tela.configurado ? "Conectada" : "Não conectada"}</Badge>}
          </h3>
        </div>
        <p className="text-xs text-[var(--color-text-muted)]">
          Ligue para o lead com um clique, pelo telefone da empresa. Quando a ligação termina, ela aparece sozinha no histórico do lead, com a duração.
          Isso exige um servidor de telefonia VoIPBin já instalado e uma operadora contratada: o SPY só conversa com ele.
        </p>
        {erro && <p className="text-xs text-rose-500">{erro}</p>}
        {!tela && !erro && <p className="text-xs text-[var(--color-text-muted)]">Carregando…</p>}
        {tela && (
          <div className="grid gap-3 md:grid-cols-2">
            <FormField label="Endereço do servidor" hint="Começa com https. Ex.: https://api.voipbin.net/v1.0">
              <Input value={baseUrl} onChange={(e) => setBaseUrl(e.target.value)} placeholder="https://..." autoComplete="off" />
            </FormField>
            <FormField label="Número da empresa" hint="No formato internacional, como na operadora. Ex.: +5511999999999">
              <Input value={sourceNumber} onChange={(e) => setSourceNumber(e.target.value)} placeholder="+55..." autoComplete="off" />
            </FormField>
            <FormField label="Identificador do fluxo" hint="O roteiro da chamada, criado dentro do VoIPBin.">
              <Input value={flowId} onChange={(e) => setFlowId(e.target.value)} placeholder="00000000-0000-0000-0000-000000000000" autoComplete="off" />
            </FormField>
            <FormField label="Chave de acesso" hint={tela.temChave ? "Já existe uma chave salva. Deixe em branco para manter." : "Gerada no painel do VoIPBin."}>
              <Input type="password" value={accessKey} onChange={(e) => setAccessKey(e.target.value)} placeholder={tela.temChave ? "••••••••••••" : "vb_..."} autoComplete="new-password" />
            </FormField>
          </div>
        )}
        {tela && (
          <div className="flex gap-2 flex-wrap">
            <Button size="sm" disabled={ocupado} onClick={() => void salvar()}>{ocupado ? "Aguarde…" : "Salvar"}</Button>
            <Button size="sm" variant="outline" disabled={ocupado || !tela.configurado} onClick={() => void testar()}>Testar conexão</Button>
          </div>
        )}
      </Card>

      {tela && (
        <Card className="p-5 space-y-3">
          <h3 className="font-black text-sm flex items-center gap-2">Página pública para ligar <Badge variant={tela.paginaAtiva ? "success" : "neutral"}>{tela.paginaAtiva ? "No ar" : "Desligada"}</Badge></h3>
          <p className="text-xs text-[var(--color-text-muted)]">Um link para colocar no site, no Instagram ou no WhatsApp. Quem abre vê o telefone da empresa com um botão de ligar. Só vale depois de salvar.</p>
          <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={paginaAtiva} onChange={(e) => setPaginaAtiva(e.target.checked)} /> Ligar a página pública</label>
          <label className="flex items-start gap-2 text-sm"><input type="checkbox" className="mt-1" checked={ligarParaVisitante} disabled={!paginaAtiva} onChange={(e) => setLigarParaVisitante(e.target.checked)} />
            <span>Deixar o visitante pedir que a empresa ligue para ele. <strong>Atenção:</strong> cada pedido gera uma ligação paga na sua operadora. Há limite de 20 pedidos por hora e só números do Brasil.</span></label>
          <FormField label="Mensagem da página" hint="Uma frase curta mostrada no topo. Opcional.">
            <Input value={paginaMensagem} maxLength={300} onChange={(e) => setPaginaMensagem(e.target.value)} placeholder="Atendemos de segunda a sexta, das 9h às 18h." />
          </FormField>
          {tela.paginaUrl && (
            <div className="flex gap-2 items-center">
              <Input readOnly value={tela.paginaUrl} onFocus={(e) => e.currentTarget.select()} />
              <Button size="sm" variant="outline" onClick={() => void copiar(tela.paginaUrl)}>Copiar</Button>
              <Button size="sm" variant="outline" onClick={() => window.open(tela.paginaUrl, "_blank")}>Abrir</Button>
            </div>
          )}
        </Card>
      )}

      {tela?.webhookUrl && (
        <Card className="p-5 space-y-2">
          <h3 className="font-black text-sm">Aviso de fim de ligação</h3>
          <p className="text-xs text-[var(--color-text-muted)]">
            No VoIPBin, cadastre este endereço como o aviso (webhook) da conta, com o método POST. Ele é a senha desta empresa: não compartilhe.
          </p>
          <div className="flex gap-2 items-center">
            <Input readOnly value={tela.webhookUrl} onFocus={(e) => e.currentTarget.select()} />
            <Button size="sm" variant="outline" onClick={() => void copiar(tela?.webhookUrl)}>Copiar</Button>
          </div>
        </Card>
      )}
    </div>
  );
}

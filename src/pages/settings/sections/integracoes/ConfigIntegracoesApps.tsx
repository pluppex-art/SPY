import { WhatsAppOficialModal, useNumerosOficiais } from "./WhatsAppOficialModal";
import { setFilialMaxdata } from "../../../../lib/useMaxdataPage";
import React, { useState, useEffect, useMemo } from "react";
import { useNavigate } from "react-router-dom";
import { Card } from "../../../../components/ui/card";
import { Button } from "../../../../components/ui/button";
import { Badge } from "../../../../components/ui/badge";
import { Input } from "../../../../components/ui/input";
import { Switch } from "../../../../components/ui/switch";
import { FormField } from "../../../../components/ui/form-field";
import { Modal } from "../../../../components/ui/modal";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "../../../../components/ui/tabs";
import { Alert } from "../../../../components/ui/alert";
import { EmptyState } from "../../../../components/ui/empty-state";
import { BadgeCheck, Zap, Settings, MessageSquare, Search, Activity, CheckCircle2, Globe, CreditCard, Wallet, Send, ShieldCheck, Play, Server, Facebook, Plus, Layers, Database, Truck, ShoppingCart, CalendarDays, Bot, Plug, Link2, ChevronDown, Phone } from "lucide-react";
import { PassoAPasso } from "../../../../components/integracoes/PassoAPasso";
import { DESCRICAO_SIMPLES, GUIA_DO_CARTAO, INTEGRACOES, situacaoDe } from "../../../../lib/centralDeIntegracoes";
import { useData } from "../../../../contexts/DataContext";
import { useAuth } from "../../../../contexts/AuthContext";
import { toast } from "sonner";
import { IA_AGENTS } from "../../../../lib/iaAgents";
import { NovaIntegracaoModal } from "../../../../components/ui/modals/settings/NovaIntegracaoModal";
import { apiFetch } from "../../../../lib/apiClient";
import { TesteMetaAds } from "./TesteMetaAds";
import { DEFAULT_META_CONFIG, DEFAULT_GOOGLE_CONFIG, DEFAULT_PAYMENT_CONFIG, DEFAULT_MAXDATA_CONFIG } from "../../../../lib/tenantIntegrations";
import { INTEGRATION_CATALOG, catalogHasAnyValue, catalogMissingRequired, type CatalogIntegration, type CatalogValues } from "../../../../lib/integrationCatalog";

import { HelpTip } from "../../../../components/ui/help-tip";
// Integration Categories
type IntegrationCategory = "todas" | "anuncios" | "mensageria" | "pagamentos" | "automacoes" | "email" | "dados" | "crm" | "erp" | "ecommerce" | "produtividade" | "logistica";

type MaxDataConfig = typeof DEFAULT_MAXDATA_CONFIG;

const SYNC_LABELS: Record<string, string> = { clientes: "Clientes", produtos: "Produtos e estoque", vendas: "Vendas (cabeçalho)", itens_vendas: "Itens das vendas (lento: a Max Data limita as consultas)" };
type SyncRow = { entidade: string; status: string; total: number | null; sincronizados: number; erro: string | null };

/** Traz tudo da Max Data para o SPY (só leitura na Max Data). Roda em lotes e retoma de onde parou. */
function MaxDataSyncPanel({ which, tenantId }: { which: "notas" | "estoque"; tenantId: string | null }) {
  const [rows, setRows] = useState<Record<string, SyncRow>>({});
  const [running, setRunning] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const stopRef = React.useRef(false);
  const qs = tenantId ? `&tenantId=${encodeURIComponent(tenantId)}` : "";

  const load = async () => {
    try {
      const res = await apiFetch(`/api/integrations/maxdata/sync?which=${which}${qs}`);
      const d = await res.json().catch(() => ({}));
      setRows(Object.fromEntries((d.estados || []).map((r: SyncRow) => [r.entidade, r])));
    } catch { /* sem progresso salvo ainda */ }
  };
  useEffect(() => { load(); return () => { stopRef.current = true; }; }, [which, tenantId]);

  const run = async () => {
    stopRef.current = false; setRunning(true); setMsg(null);
    try {
      for (const entity of ["clientes", "produtos", "vendas", "itens_vendas"]) {
        let guard = 0;
        while (!stopRef.current && guard++ < 5000) {
          // Falha de rede (ex.: ERR_NETWORK_CHANGED ao trocar de Wi-Fi/VPN) não derruba a carga: tenta de novo,
          // e o servidor retoma do cursor salvo, então repetir a chamada é seguro.
          let res: Response | null = null;
          for (let tentativa = 0; tentativa < 8 && !stopRef.current; tentativa++) {
            try {
              const r = await apiFetch(`/api/integrations/maxdata/sync${tenantId ? `?tenantId=${encodeURIComponent(tenantId)}` : ""}`, {
                method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ which, entity }),
              });
              // 401 (sessão renovando após o computador dormir) e 502/503/504 sem estado são momentâneos: o cursor está salvo, repetir é seguro.
              const transitorio = [401, 429, 502, 503, 504].includes(r.status) && !(await r.clone().json().catch(() => ({})))?.entidade;
              if (transitorio && tentativa < 7) throw new Error("transitorio");
              res = r;
              break;
            } catch {
              setMsg(`Conexão instável, tentando de novo (${tentativa + 1}/8)…`);
              await new Promise((r) => setTimeout(r, Math.min(15000, 2000 * (tentativa + 1))));
            }
          }
          if (stopRef.current) return;
          if (!res) { setMsg("Sem conexão com o servidor. Clique em Sincronizar para retomar de onde parou."); return; }
          setMsg(null);
          const d = await res.json().catch(() => ({}));
          if (!res.ok && !d?.entidade) { setMsg(d?.error || "Falha ao sincronizar."); return; }
          setRows((p) => ({ ...p, [entity]: d }));
          if (d.status === "erro") { setMsg(`${SYNC_LABELS[entity]}: ${d.erro || "erro"}. Clique em Sincronizar para retomar.`); return; }
          if (d.status === "concluida") break;
        }
        if (stopRef.current) return;
      }
      setMsg("Sincronização concluída.");
    } finally { setRunning(false); }
  };

  // Vendas "em aberto" aqui podem já ter sido pagas/canceladas na Max Data: reconfere uma a uma, em lotes.
  const reverificar = async () => {
    stopRef.current = false;
    setRunning(true);
    let porStatus: Record<string, number> = {};
    let cursor: string | null = null, pagas = 0, canceladas = 0, falhas = 0, verificadas = 0, restantes = 0;
    try {
      do {
        const res = await apiFetch(`/api/integrations/maxdata/vendas/reverificar${tenantId ? `?tenantId=${encodeURIComponent(tenantId)}` : ""}`, {
          method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ which, cursor }),
        });
        const d = await res.json().catch(() => ({}));
        if (!res.ok) { setMsg(d?.error || "Falha ao reverificar as vendas em aberto."); return; }
        pagas += d.viraramPagas || 0; canceladas += d.viraramCanceladas || 0; falhas += d.falhas || 0; verificadas += d.verificadas || 0; restantes = d.restantes || 0; porStatus = d.porStatus || {};
        cursor = d.cursor || null;
        setMsg(`Reverificando vendas em aberto… ${verificadas.toLocaleString("pt-BR")} conferidas · ${pagas} já pagas · ${canceladas} canceladas`);
      } while (cursor && !stopRef.current);
      setMsg(`Reverificação ${stopRef.current ? "pausada" : "concluída"}: ${verificadas.toLocaleString("pt-BR")} conferidas, ${pagas} estavam pagas, ${canceladas} canceladas${falhas ? `, ${falhas} falharam (tente de novo)` : ""}. Ainda em aberto: ${restantes.toLocaleString("pt-BR")}${Object.keys(porStatus).length ? ` (${Object.entries(porStatus).map(([k, n]) => `${k.replace(/_/g, " ")}: ${n}`).join(" · ")})` : ""}.`);
    } finally { setRunning(false); }
  };

  return (
    <div className="space-y-2 rounded-[var(--radius-control)] border border-[var(--color-border-default)] p-3">
      <p className="text-xs font-bold text-[var(--color-text-primary)]">Sincronizar dados para o SPY</p>
      <p className="text-[11px] text-[var(--color-text-muted)]">Traz tudo da Max Data (só leitura lá). Os itens das vendas são a etapa mais lenta (a Max Data limita as consultas por segundo e pode levar horas): mantenha esta janela aberta ou clique de novo depois — retoma de onde parou.</p>
      {["clientes", "produtos", "vendas", "itens_vendas"].map((e) => {
        const r = rows[e];
        const pct = r?.total ? Math.min(100, Math.round((r.sincronizados / r.total) * 100)) : 0;
        return (
          <div key={e} className="text-[11px] flex justify-between gap-2">
            <span>{SYNC_LABELS[e]}</span>
            <span className="text-[var(--color-text-muted)]">{r ? `${r.status === "concluida" ? "concluída" : r.status} · ${r.sincronizados.toLocaleString("pt-BR")}${r.total ? ` / ${r.total.toLocaleString("pt-BR")} (${pct}%)` : ""}` : "não iniciada"}</span>
          </div>
        );
      })}
      {msg && <p className="text-[11px] text-[var(--color-text-secondary)]">{msg}</p>}
      <div className="flex gap-2">
        <Button variant="outline" onClick={run} disabled={running} className="flex-1 text-xs font-bold">{running ? "Sincronizando…" : "Sincronizar tudo"}</Button>
        <Button variant="outline" onClick={reverificar} disabled={running} className="flex-1 text-xs font-bold">Reverificar vendas em aberto</Button>
        {running && <Button variant="outline" onClick={() => { stopRef.current = true; }} className="text-xs">Pausar</Button>}
      </div>
    </div>
  );
}

/** Modal de uma conexão Max Data (a mesma tela serve às duas APIs: notas fiscais e estoque). */
function MaxDataConnectionModal({
  title, subtitle, which, tenantId, config, setConfig, onClose, onToggleConnected,
}: {
  title: string;
  subtitle: string;
  which: "notas" | "estoque";
  tenantId: string | null;
  config: MaxDataConfig;
  setConfig: React.Dispatch<React.SetStateAction<MaxDataConfig>>;
  onClose: () => void;
  onToggleConnected: () => void;
}) {
  const { empresaFiliais } = useData();
  const [testing, setTesting] = useState(false);
  const [result, setResult] = useState<{ ok: boolean; text: string } | null>(null);

  // Usa a configuração já SALVA (o servidor lê do banco — a chave nunca sai do navegador pra essa chamada).
  const [testingWrite, setTestingWrite] = useState(false);
  // Prova a gravação sem mudar nada: lê um cliente e o reenvia idêntico (valida repasse de IP + permissão da chave).
  const handleTestWrite = async () => {
    setTestingWrite(true);
    setResult(null);
    try {
      const res = await apiFetch(`/api/integrations/maxdata/escrita/testar${tenantId ? `?tenantId=${encodeURIComponent(tenantId)}` : ""}`, {
        method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ which }),
      });
      const data = await res.json().catch(() => ({}));
      setResult(res.ok && data.ok ? { ok: true, text: data.mensagem || "Gravação aceita pela Max Data." } : { ok: false, text: data?.error || "A Max Data não aceitou a gravação." });
    } catch {
      setResult({ ok: false, text: "Falha ao contatar o servidor." });
    } finally {
      setTestingWrite(false);
    }
  };

  const handleTest = async () => {
    setTesting(true);
    setResult(null);
    try {
      const res = await apiFetch(`/api/integrations/maxdata/test${tenantId ? `?tenantId=${encodeURIComponent(tenantId)}` : ""}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ which }),
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok && data.ok) {
        const nome = data.empresa?.fantasia || data.empresa?.razaoSocial;
        setResult({ ok: true, text: nome ? `Conexão validada — empresa: ${nome}.` : "Login aceito pela Max Data." });
      } else {
        setResult({ ok: false, text: data?.error || "Falha ao conectar à Max Data." });
      }
    } catch {
      setResult({ ok: false, text: "Falha ao contatar o servidor." });
    } finally {
      setTesting(false);
    }
  };

  return (
    <Modal
      isOpen={true}
      onClose={onClose}
      maxWidth="max-w-xl"
      title={
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-violet-500/10 border border-violet-500/20 flex items-center justify-center">
            <Database className="w-5 h-5 text-violet-400" />
          </div>
          <div>
            <h3 className="text-base font-black text-[var(--color-text-primary)]">{title}</h3>
            <p className="text-xs text-[var(--color-text-muted)]">{subtitle}</p>
          </div>
        </div>
      }
      footer={
        <div className="flex justify-between items-center w-full">
          <Badge variant={config.connected ? "success" : "neutral"} dot dotPulse={config.connected}>
            {config.connected ? "Conectada" : "Desconectada"}
          </Badge>
          <Button onClick={() => { toast.success("Configuração salva."); onClose(); }}>Fechar</Button>
        </div>
      }
    >
      <div className="space-y-4">
        <Alert variant="info" title="Conexão pronta, comportamento a definir">
          Login da MaxAPI: nome, chave e descrição da aplicação, mais terminal e empresa. Os campos são salvos
          automaticamente. Por padrão o SPY só LÊ dados do Max. Para cadastrar/alterar clientes e produtos pelo SPY, ative
          "Gravar na Max Data" abaixo e use "Testar gravação". Vendas e NF-e não estão ligadas.
        </Alert>
        <FormField label="Filial desta conexão" hint="Cada conexão pertence a UMA filial: ao escolher a filial na barra lateral, todo o sistema mostra só os dados dela. Em “Todas as filiais” aparece tudo junto.">
          <select className="w-full h-10 rounded-lg border border-border bg-card px-3 text-sm" value={config.filialId || ""} onChange={(e) => { const f = (empresaFiliais as any[]).find((x) => x.id === e.target.value); setConfig((p) => ({ ...p, filialId: e.target.value, filial: f?.nome || "" })); }}>
            <option value="">— sem filial (só aparece em “Todas as filiais”) —</option>
            {(empresaFiliais as any[]).map((f) => <option key={f.id} value={f.id}>{f.nome}</option>)}
          </select>
        </FormField>
        <FormField label="URL base da API" required hint="Servidor da MaxAPI deste cliente com /v2 (ex.: http://IP:porta/v2) — pedir à Max Data. Não é o link da documentação">
          <Input type="text" name={`maxdata-${which}-url`} autoComplete="off" value={config.apiUrl} onChange={(e) => setConfig((p) => ({ ...p, apiUrl: e.target.value }))} placeholder="http://IP:porta/v2" />
        </FormField>
        <FormField label="Nome da aplicação (application_name)" required>
          <Input type="text" name={`maxdata-${which}-app-name`} autoComplete="off" data-1p-ignore data-lpignore="true" value={config.clientId} onChange={(e) => setConfig((p) => ({ ...p, clientId: e.target.value }))} />
        </FormField>
        <FormField label="Chave da aplicação (application_key)" required hint="Fica guardada neste ambiente e nunca aparece em relatórios nem links">
          <Input type="text" style={{ WebkitTextSecurity: "disc" } as React.CSSProperties} name={`maxdata-${which}-app-key`} autoComplete="off" data-1p-ignore data-lpignore="true" value={config.apiKey} onChange={(e) => setConfig((p) => ({ ...p, apiKey: e.target.value }))} />
        </FormField>
        <FormField label="Descrição da aplicação (application_description)" required>
          <Input type="text" name={`maxdata-${which}-app-desc`} autoComplete="off" value={config.applicationDescription} onChange={(e) => setConfig((p) => ({ ...p, applicationDescription: e.target.value }))} placeholder="EMPRESA_SPYCRM" />
        </FormField>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <FormField label="Terminal" required hint="Ex.: PDV01">
            <Input type="text" name={`maxdata-${which}-terminal`} autoComplete="off" value={config.terminal} onChange={(e) => setConfig((p) => ({ ...p, terminal: e.target.value }))} />
          </FormField>
          <FormField label="ID da empresa (empId)" required>
            <Input type="text" inputMode="numeric" value={config.empId} onChange={(e) => setConfig((p) => ({ ...p, empId: e.target.value.replace(/\D/g, "") }))} />
          </FormField>
          <FormField label="ID do usuário (idUser)" hint="0 se não houver">
            <Input type="text" inputMode="numeric" value={config.idUser} onChange={(e) => setConfig((p) => ({ ...p, idUser: e.target.value.replace(/\D/g, "") }))} />
          </FormField>
        </div>
        <FormField label="Ambiente">
          <select
            value={config.environment}
            onChange={(e) => setConfig((p) => ({ ...p, environment: e.target.value as "sandbox" | "production" }))}
            className="w-full bg-[var(--color-surface-sunken)] border border-[var(--color-border-default)] rounded-[var(--radius-control)] px-3 py-2 text-xs cursor-pointer"
          >
            <option value="production">Produção</option>
            <option value="sandbox">Sandbox / testes</option>
          </select>
        </FormField>
        <FormField label="Gravar na Max Data" hint="Não = só leitura. Sim = administradores podem cadastrar/alterar clientes e produtos pelo SPY. A chave precisa ter permissão de escrita.">
          <select
            value={config.escritaHabilitada || "Não"}
            onChange={(e) => setConfig((p) => ({ ...p, escritaHabilitada: e.target.value }))}
            className="w-full bg-[var(--color-surface-sunken)] border border-[var(--color-border-default)] rounded-[var(--radius-control)] px-3 py-2 text-xs cursor-pointer"
          >
            <option value="Não">Não — somente leitura</option>
            <option value="Sim">Sim — permitir cadastrar e alterar</option>
          </select>
        </FormField>
        <FormField label="Observações">
          <Input type="text" value={config.notes} onChange={(e) => setConfig((p) => ({ ...p, notes: e.target.value }))} />
        </FormField>
        <Button variant="outline" onClick={handleTest} disabled={testing} className="w-full text-xs font-bold gap-2">
          <Activity className="w-3.5 h-3.5 text-cyan-500" /> {testing ? "Testando…" : "Testar conexão (usa a configuração salva)"}
        </Button>
        {config.escritaHabilitada === "Sim" && (
          <Button variant="outline" onClick={handleTestWrite} disabled={testingWrite} className="w-full text-xs font-bold gap-2">
            <Activity className="w-3.5 h-3.5 text-amber-500" /> {testingWrite ? "Testando gravação…" : "Testar gravação (reenvia um cliente sem alterar nada)"}
          </Button>
        )}
        {result && (
          <div className={`p-3 rounded-[var(--radius-control)] border text-xs ${result.ok ? "border-success/30 bg-success/10 text-success" : "border-danger/30 bg-danger/10 text-danger"}`}>
            {result.text}
          </div>
        )}
        <MaxDataSyncPanel which={which} tenantId={tenantId} />
        <div className="flex items-center justify-between rounded-[var(--radius-control)] border border-[var(--color-border-default)] p-3">
          <div>
            <p className="text-xs font-bold text-[var(--color-text-primary)]">Marcar como conectada</p>
            <p className="text-[11px] text-[var(--color-text-muted)]">Só depois de testar. Requer os campos obrigatórios preenchidos.</p>
          </div>
          <Switch checked={config.connected} onCheckedChange={onToggleConnected} />
        </div>
      </div>
    </Modal>
  );
}

const CATALOG_CATEGORY_STYLE: Record<string, { icon: any; iconBg: string }> = {
  anuncios: { icon: Globe, iconBg: "bg-[var(--color-surface-sunken)] text-[var(--color-text-muted)] border-[var(--color-border-default)]" },
  mensageria: { icon: MessageSquare, iconBg: "bg-[var(--color-surface-sunken)] text-[var(--color-text-muted)] border-[var(--color-border-default)]" },
  pagamentos: { icon: CreditCard, iconBg: "bg-[var(--color-surface-sunken)] text-[var(--color-text-muted)] border-[var(--color-border-default)]" },
  email: { icon: Send, iconBg: "bg-[var(--color-surface-sunken)] text-[var(--color-text-muted)] border-[var(--color-border-default)]" },
  crm: { icon: Layers, iconBg: "bg-[var(--color-surface-sunken)] text-[var(--color-text-muted)] border-[var(--color-border-default)]" },
  erp: { icon: Server, iconBg: "bg-[var(--color-surface-sunken)] text-[var(--color-text-muted)] border-[var(--color-border-default)]" },
  ecommerce: { icon: ShoppingCart, iconBg: "bg-[var(--color-surface-sunken)] text-[var(--color-text-muted)] border-[var(--color-border-default)]" },
  produtividade: { icon: Zap, iconBg: "bg-[var(--color-surface-sunken)] text-[var(--color-text-muted)] border-[var(--color-border-default)]" },
  logistica: { icon: Truck, iconBg: "bg-[var(--color-surface-sunken)] text-[var(--color-text-muted)] border-[var(--color-border-default)]" },
};

/** Modal genérico do catálogo: mesma tela pra qualquer serviço, montada a partir dos campos dele. */
function CatalogIntegrationModal({
  def, values, onChange, onClose, onToggleReady, tenantId,
}: {
  tenantId?: string | null;
  def: CatalogIntegration;
  values: CatalogValues;
  onChange: (patch: CatalogValues) => void;
  onClose: () => void;
  onToggleReady: () => void;
}) {
  const style = CATALOG_CATEGORY_STYLE[def.category];
  const Icon = style.icon;
  const [progress, setProgress] = useState("");
  const [busy, setBusy] = useState<"test" | "import" | "live" | null>(null);
  const [result, setResult] = useState<{ ok: boolean; text: string } | null>(null);
  const missing = catalogMissingRequired(def, values);

  // Atualização ao vivo: a Kommo avisa o SPY (webhook) a cada mudança, depois da importação completa.
  const enableLive = async () => {
    if (missing.length > 0) { toast.error(`Preencha: ${missing.join(", ")}`); return; }
    setBusy("live"); setResult(null);
    try {
      const res = await apiFetch(`/api/integrations/kommo/webhook${tenantId ? `?tenantId=${encodeURIComponent(tenantId)}` : ""}`, {
        method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ register: true }),
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok) {
        setResult({ ok: true, text: data.alreadyRegistered ? "A atualização ao vivo já estava ligada: cada mudança na Kommo chega ao SPY." : "Atualização ao vivo ligada: cada mudança na Kommo chega ao SPY." });
        onChange({ liveAt: new Date().toISOString() });
      } else {
        setResult({ ok: false, text: `${data?.error || "Não foi possível ligar."}${data?.url ? ` Cadastre manualmente em Kommo → Configurações → Webhooks este endereço: ${data.url}` : ""}` });
      }
    } catch (e: any) {
      setResult({ ok: false, text: e?.message || "Falha de rede." });
    } finally { setBusy(null); }
  };

  const callKommo = async (action: "test" | "import") => {
    if (missing.length > 0) { toast.error(`Preencha: ${missing.join(", ")}`); return; }
    setBusy(action); setResult(null);
    try {
      // O servidor lê as credenciais salvas — aguarda o autosave do card antes de chamar.
      await new Promise((r) => setTimeout(r, 800));
      const url = `/api/integrations/kommo/${action}${tenantId ? `?tenantId=${encodeURIComponent(tenantId)}` : ""}`;
      if (action === "test") {
        const res = await apiFetch(url, { method: "POST" });
        const data = await res.json().catch(() => ({}));
        if (!res.ok) { setResult({ ok: false, text: data?.error || "Falha ao falar com a Kommo." }); return; }
        const funis = (data.pipelines || []).map((p: any) => `${p.name} (${p.stages} etapas)`).join(", ");
        setResult({ ok: true, text: `Conectado à conta "${data.account?.name}". Funis: ${funis || "nenhum"}.` });
        onChange({ connected: true });
      } else {
        // O servidor processa alguns lotes por chamada (limite de tempo da hospedagem); repetimos até acabar.
        let cursor: number | null = 1;
        let created = 0, updated = 0, skipped = 0, funis = 0, truncated = false;
        let vendedores: string[] = [];
        let cadastro: any = null;
        const porFunil: Record<string, { nome: string; vistos: number; salvos: number }> = {};
        const amostras: string[] = [];
        while (cursor) {
          setProgress(`Importando… ${created + updated} leads até agora`);
          const res: Response = await apiFetch(url, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ cursor }) });
          const data: any = await res.json().catch(() => ({}));
          if (!res.ok) {
            setResult({ ok: false, text: `${data?.error || "Falha ao importar da Kommo."}${created + updated > 0 ? ` (${created + updated} leads já foram salvos; é só importar de novo para continuar.)` : ""}` });
            return;
          }
          created += data.created; updated += data.updated; skipped += data.skipped; funis = data.funis; truncated = !!data.truncated; vendedores = data.vendedores || vendedores; cadastro = data.cadastroVendedores || cadastro;
          for (const [pid, v] of Object.entries<any>(data.porFunil || {})) {
            const e = (porFunil[pid] ||= { nome: v.nome, vistos: 0, salvos: 0 });
            e.vistos += v.vistos; e.salvos += v.salvos;
          }
          for (const a of data.skippedSamples || []) if (amostras.length < 5) amostras.push(a);
          cursor = data.done ? null : data.nextCursor;
        }
        // Etapas complementares — cada uma devolve quanto a Kommo entregou ("vistos") e quanto foi gravado ("saved").
        const rotulos: Record<string, string> = {
          produtos: "produtos", tags: "tags", empresas: "empresas (Clientes)", contatos: "contatos",
          entrada: "leads da caixa de entrada", notas: "notas e ligações", tarefas: "tarefas", historico: "mudanças de etapa",
        };
        const conf: Record<string, { vistos: number; saved: number; detalhe: Record<string, number> }> = {};
        const avisos: string[] = [];
        for (const step of Object.keys(rotulos)) {
          let c: number | null = 1;
          conf[step] = { vistos: 0, saved: 0, detalhe: {} };
          while (c) {
            setProgress(`Importando ${rotulos[step]}… ${conf[step].saved} até agora`);
            const r: Response = await apiFetch(url, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ step, cursor: c }) });
            const d: any = await r.json().catch(() => ({}));
            if (!r.ok) { avisos.push(`${rotulos[step]}: ${d?.error || "falhou"}`); break; }
            conf[step].vistos += d.vistos || 0;
            conf[step].saved += d.saved || 0;
            for (const [k, v] of Object.entries<number>(d.detalhe || {})) conf[step].detalhe[k] = (conf[step].detalhe[k] || 0) + v;
            if (d.warning) avisos.push(d.warning);
            c = d.done ? null : d.nextCursor;
          }
        }
        const leadsVistos = Object.values(porFunil).reduce((n, f) => n + f.vistos, 0);
        const confLinhas = [
          `leads ${leadsVistos} → ${created + updated}`,
          ...Object.entries(conf).map(([k, v]) => {
            const det = Object.entries(v.detalhe).map(([dk, dv]) => `${dv} ${dk}`).join(", ");
            return `${rotulos[k]} ${v.vistos} → ${v.saved}${det ? ` (${det})` : ""}`;
          }),
        ];
        const text = `${created + updated} leads sincronizados (${created} novos, ${updated} atualizados) em ${funis} funil(is).${skipped ? ` ${skipped} ignorados (funil arquivado).` : ""}${cadastro ? ` Vendedores: ${cadastro.created.length} cadastrados, ${cadastro.existing} já existiam, ${cadastro.colaboradores} no RH (Colaboradores)${cadastro.skipped.length ? `, ${cadastro.skipped.length} não cadastrados (${cadastro.skipped.map((s: any) => `${s.name}: ${s.reason}`).join("; ")})` : ""}. Eles entram pelo "Esqueci minha senha".` : vendedores.length ? ` Vendedores: ${vendedores.join(", ")}.` : ""}${truncated ? " Limite de segurança atingido; importe de novo para continuar." : ""}\nPor funil (Kommo → SPY): ${Object.values(porFunil).map((f) => `${f.nome} ${f.vistos} → ${f.salvos}`).join(" · ")}.${amostras.length ? ` Não importados: ${amostras.join("; ")}.` : ""}\nConferência (Kommo → SPY): ${confLinhas.join(" · ")}.${avisos.length ? `\nAvisos: ${avisos.join("; ")}.` : ""}`;
        setResult({ ok: true, text });
        onChange({ connected: true, lastImportAt: new Date().toISOString(), lastImportSummary: text });
        toast.success("Kommo sincronizada com o SPY.");
      }
    } catch (e: any) {
      setResult({ ok: false, text: e?.message || "Falha de rede." });
    } finally { setBusy(null); }
  };

  return (
    <Modal
      isOpen={true}
      onClose={onClose}
      maxWidth="max-w-xl"
      title={
        <div className="flex items-center gap-3">
          <div className={`w-10 h-10 rounded-xl border flex items-center justify-center ${style.iconBg}`}>
            <Icon className="w-5 h-5" />
          </div>
          <div>
            <h3 className="text-base font-black text-[var(--color-text-primary)]">{def.name}</h3>
            <p className="text-xs text-[var(--color-text-muted)]">{def.live ? "Conexão e sincronização" : "Cadastro de credenciais"}</p>
          </div>
        </div>
      }
      footer={
        <div className="flex justify-between items-center w-full">
          <Badge variant={values.connected ? "success" : "neutral"} dot>{values.connected ? (def.live ? "Conectada" : "Credenciais prontas") : "Não marcada"}</Badge>
          <Button onClick={onClose}>Fechar</Button>
        </div>
      }
    >
      <div className="space-y-4">
        {def.live ? (
          <Alert variant="info" title={`Sincronização com ${def.name}`}>
            Preencha as credenciais (salvas automaticamente), use <strong>Testar conexão</strong> e depois <strong>Importar da {def.name}</strong>.
            A importação traz o Kommo completo (funis, leads, contatos, empresas, produtos, notas, tarefas e vendedores) e pode ser repetida sem duplicar: o que já foi importado é atualizado.
          </Alert>
        ) : (
          <Alert variant="info" title="Só credenciais, por enquanto">
            Guarda com segurança as credenciais deste serviço neste ambiente (salvas automaticamente). O SPY ainda
            <strong> não sincroniza dados</strong> com {def.name} — o cadastro deixa tudo pronto para quando a conexão for ligada.
          </Alert>
        )}
        {def.fields.map((f) => (
          <FormField key={f.prop} label={f.label} required={f.required} hint={f.help}>
            {f.kind === "select" ? (
              <select
                value={values[f.prop] ?? f.options?.[0] ?? ""}
                onChange={(e) => onChange({ [f.prop]: e.target.value })}
                className="w-full bg-[var(--color-surface-sunken)] border border-[var(--color-border-default)] rounded-[var(--radius-control)] px-3 py-2 text-xs cursor-pointer"
              >
                {f.options?.map((o) => <option key={o} value={o}>{o}</option>)}
              </select>
            ) : (
              <Input
                type={f.kind === "secret" ? "password" : "text"}
                autoComplete="off"
                value={values[f.prop] ?? ""}
                placeholder={f.placeholder}
                onChange={(e) => onChange({ [f.prop]: e.target.value })}
              />
            )}
          </FormField>
        ))}
        <FormField label="Observações">
          <Input type="text" value={values.notes ?? ""} onChange={(e) => onChange({ notes: e.target.value })} />
        </FormField>
        {def.live ? (
          <div className="space-y-3">
            <div className="flex gap-2">
              <Button variant="outline" onClick={() => callKommo("test")} disabled={!!busy}>{busy === "test" ? "Testando…" : "Testar conexão"}</Button>
              <Button onClick={() => callKommo("import")} disabled={!!busy}>{busy === "import" ? (progress || "Importando…") : `Importar da ${def.name}`}</Button>
            </div>
            <div className="flex items-center gap-2">
              <Button variant="outline" onClick={enableLive} disabled={!!busy}>{busy === "live" ? "Ligando…" : "Ligar atualização ao vivo"}</Button>
              <span className="text-[11px] text-[var(--color-text-muted)]">{values.liveAt ? `Ligada em ${new Date(values.liveAt).toLocaleString("pt-BR")}` : "Depois da importação, mantém o SPY igual à Kommo a cada mudança."}</span>
            </div>
            {result && <Alert variant={result.ok ? "success" : "danger"} title={result.ok ? "Tudo certo" : "Não deu certo"}>{result.text}</Alert>}
            {!result && values.lastImportAt && (
              <p className="text-[11px] text-[var(--color-text-muted)]">
                Última importação: {new Date(values.lastImportAt).toLocaleString("pt-BR")} — {values.lastImportSummary}
              </p>
            )}
          </div>
        ) : (
          <div className="flex items-center justify-between rounded-[var(--radius-control)] border border-[var(--color-border-default)] p-3">
            <div>
              <p className="text-xs font-bold text-[var(--color-text-primary)]">Marcar credenciais como prontas</p>
              <p className="text-[11px] text-[var(--color-text-muted)]">Requer os campos obrigatórios preenchidos.</p>
            </div>
            <Switch checked={!!values.connected} onCheckedChange={onToggleReady} />
          </div>
        )}
      </div>
    </Modal>
  );
}

/** Recorte da Central de Integrações usado pela configuração de um módulo (ex.: Varejo → Max Data). */
export interface IntegrationsScope { onlyIds: string[]; title: string; subtitle: string }

export function ConfigIntegracoesApps({ scope }: { scope?: IntegrationsScope } = {}) {
  const navigate = useNavigate();
  const { activeTenantId } = useAuth();
  const { setWhatsappWebhookUrl, appSettings, appSettingsLoaded, saveAppSetting, globalWebhooks } = useData();

  // Search & Filter State
  const [activeCategory, setActiveCategory] = useState<IntegrationCategory>("todas");
  const [searchQuery, setSearchQuery] = useState("");
  const [comoAberto, setComoAberto] = useState<string | null>(null);

  // Modals
  const [isNovaIntegracaoModalOpen, setIsNovaIntegracaoModalOpen] = useState(false);
  const [selectedConfigModal, setSelectedConfigModal] = useState<string | null>(null);
  const oficial = useNumerosOficiais(activeTenantId);

  // Meta Ads, Google Ads, Pagamentos e integrações customizadas vêm do
  // Supabase (app_settings, via DataContext) — hidratado uma vez quando o
  // fetch inicial do tenant chega, e daí em diante lido/gravado por lá.
  const [metaConfig, setMetaConfig] = useState(DEFAULT_META_CONFIG);
  const [googleConfig, setGoogleConfig] = useState(DEFAULT_GOOGLE_CONFIG);
  const [paymentConfig, setPaymentConfig] = useState(DEFAULT_PAYMENT_CONFIG);
  const [maxdataConfig, setMaxdataConfig] = useState(DEFAULT_MAXDATA_CONFIG);
  const [maxdataEstoqueConfig, setMaxdataEstoqueConfig] = useState(DEFAULT_MAXDATA_CONFIG);
  const [catalogConfig, setCatalogConfig] = useState<Record<string, CatalogValues>>({});
  const [customIntegrations, setCustomIntegrations] = useState<any[]>([]);
  const [hydrated, setHydrated] = useState(false);

  // Rascunho editável do modal de pagamento (Mercado Pago/Stripe/Asaas) — os
  // <Input> desse modal eram `defaultValue` sem `onChange`, então nada que o
  // usuário digitava era capturado em lugar nenhum, e "Salvar Credenciais"
  // nunca gravava nada. Corrigido: os campos agora são controlados por este
  // estado, hidratado a partir de paymentConfig quando o modal abre.
  const [paymentDraft, setPaymentDraft] = useState<{ environment: "sandbox" | "production"; publicKey: string; secretKey: string }>({
    environment: "sandbox", publicKey: "", secretKey: "",
  });
  const [testingPayment, setTestingPayment] = useState(false);
  const [paymentTestResult, setPaymentTestResult] = useState<{ ok: boolean; detail: string } | null>(null);

  useEffect(() => {
    if (selectedConfigModal === "mercadopago") {
      setPaymentDraft({ environment: paymentConfig.mercadoPago.environment, publicKey: paymentConfig.mercadoPago.publicKey, secretKey: paymentConfig.mercadoPago.accessToken });
      setPaymentTestResult(null);
    } else if (selectedConfigModal === "stripe") {
      setPaymentDraft({ environment: paymentConfig.stripe.environment, publicKey: paymentConfig.stripe.publishableKey, secretKey: paymentConfig.stripe.secretKey });
      setPaymentTestResult(null);
    } else if (selectedConfigModal === "asaas") {
      setPaymentDraft({ environment: paymentConfig.asaas.environment, publicKey: paymentConfig.asaas.apiKey, secretKey: paymentConfig.asaas.apiKey });
      setPaymentTestResult(null);
    }
  }, [selectedConfigModal]);

  const handleSavePaymentCredentials = () => {
    if (selectedConfigModal === "mercadopago") {
      setPaymentConfig((prev: any) => ({ ...prev, mercadoPago: { ...prev.mercadoPago, environment: paymentDraft.environment, publicKey: paymentDraft.publicKey, accessToken: paymentDraft.secretKey } }));
    } else if (selectedConfigModal === "stripe") {
      setPaymentConfig((prev: any) => ({ ...prev, stripe: { ...prev.stripe, environment: paymentDraft.environment, publishableKey: paymentDraft.publicKey, secretKey: paymentDraft.secretKey } }));
    } else if (selectedConfigModal === "asaas") {
      setPaymentConfig((prev: any) => ({ ...prev, asaas: { ...prev.asaas, environment: paymentDraft.environment, apiKey: paymentDraft.secretKey } }));
    }
    toast.success("Credenciais salvas.");
    setSelectedConfigModal(null);
  };

  const handleTestPaymentGateway = async () => {
    if (!paymentDraft.secretKey) {
      toast.error("Preencha a chave secreta / access token antes de testar.");
      return;
    }
    setTestingPayment(true);
    setPaymentTestResult(null);
    try {
      const res = await apiFetch("/api/integrations/payment-gateway-test", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ provider: selectedConfigModal, environment: paymentDraft.environment, secretKey: paymentDraft.secretKey }),
      });
      const data = await res.json();
      setPaymentTestResult({ ok: !!data.ok, detail: data.ok ? (data.accountLabel || "Credenciais válidas.") : (data.error || "Falha na autenticação.") });
      if (data.ok) toast.success(`Conexão validada — ${data.accountLabel || "credenciais aceitas pelo gateway"}.`);
      else toast.error(data.error || "Falha na autenticação com o gateway.");
    } catch (err: any) {
      setPaymentTestResult({ ok: false, detail: "Falha ao contatar o servidor." });
      toast.error("Falha ao contatar o servidor para testar o gateway.");
    } finally {
      setTestingPayment(false);
    }
  };

  useEffect(() => {
    if (hydrated || !appSettingsLoaded) return;
    // Defaults por baixo do que está salvo: uma configuração PARCIAL (ex.: gravada
    // de fora pela Implementação) não pode derrubar a tela ao ler campo ausente.
    if (appSettings.integracoes_meta_ads) setMetaConfig({ ...DEFAULT_META_CONFIG, ...appSettings.integracoes_meta_ads, trackedEvents: { ...DEFAULT_META_CONFIG.trackedEvents, ...(appSettings.integracoes_meta_ads.trackedEvents || {}) }, crmSync: { ...DEFAULT_META_CONFIG.crmSync, ...(appSettings.integracoes_meta_ads.crmSync || {}) } });
    if (appSettings.integracoes_google_ads) setGoogleConfig({ ...DEFAULT_GOOGLE_CONFIG, ...appSettings.integracoes_google_ads });
    if (appSettings.integracoes_payments) {
      const saved = appSettings.integracoes_payments;
      setPaymentConfig({
        mercadoPago: { ...DEFAULT_PAYMENT_CONFIG.mercadoPago, ...(saved.mercadoPago || {}) },
        stripe: { ...DEFAULT_PAYMENT_CONFIG.stripe, ...(saved.stripe || {}) },
        asaas: { ...DEFAULT_PAYMENT_CONFIG.asaas, ...(saved.asaas || {}) },
      });
    }
    if (appSettings.integracoes_maxdata) setMaxdataConfig({ ...DEFAULT_MAXDATA_CONFIG, ...appSettings.integracoes_maxdata });
    if (appSettings.integracoes_maxdata_estoque) setMaxdataEstoqueConfig({ ...DEFAULT_MAXDATA_CONFIG, ...appSettings.integracoes_maxdata_estoque });
    if (appSettings.integracoes_catalogo && typeof appSettings.integracoes_catalogo === "object") setCatalogConfig(appSettings.integracoes_catalogo);
    if (appSettings.integracoes_custom) setCustomIntegrations(appSettings.integracoes_custom);
    setHydrated(true);
  }, [appSettings, appSettingsLoaded, hydrated]);

  // WhatsApp (Simulador ou WAHA real) State
  const [instances, setInstances] = useState<any[]>([]);
  const [newInstanceName, setNewInstanceName] = useState("");
  const [creatingInstance, setCreatingInstance] = useState(false);
  const [connectingInstanceId, setConnectingInstanceId] = useState<string | null>(null);

  // Persiste no Supabase a cada mudança (mesmo modelo de auto-save que já
  // existia, só trocando o destino de localStorage para app_settings) — só
  // depois de hidratar, pra não sobrescrever dado real salvo com os padrões.
  useEffect(() => {
    if (hydrated) saveAppSetting("integracoes_meta_ads", metaConfig);
  }, [metaConfig, hydrated]);

  useEffect(() => {
    if (hydrated) saveAppSetting("integracoes_google_ads", googleConfig);
  }, [googleConfig, hydrated]);

  useEffect(() => {
    if (hydrated) saveAppSetting("integracoes_payments", paymentConfig);
  }, [paymentConfig, hydrated]);

  useEffect(() => {
    if (hydrated) saveAppSetting("integracoes_custom", customIntegrations);
  }, [customIntegrations, hydrated]);

  useEffect(() => {
    setFilialMaxdata("maxdata:notas", maxdataConfig.filial || "SR", false);
    if (hydrated) saveAppSetting("integracoes_maxdata", maxdataConfig);
  }, [maxdataConfig, hydrated]);

  useEffect(() => {
    setFilialMaxdata("maxdata:estoque", maxdataEstoqueConfig.filial || "Casa São Paulo", true);
    if (hydrated) saveAppSetting("integracoes_maxdata_estoque", maxdataEstoqueConfig);
  }, [maxdataEstoqueConfig, hydrated]);

  useEffect(() => {
    if (hydrated) saveAppSetting("integracoes_catalogo", catalogConfig);
  }, [catalogConfig, hydrated]);

  const updateCatalog = (id: string, patch: CatalogValues) =>
    setCatalogConfig((prev) => ({ ...prev, [id]: { ...(prev[id] || {}), ...patch } }));

  const toggleCatalogReady = (def: CatalogIntegration) => {
    const cur = catalogConfig[def.id];
    const next = !cur?.connected;
    const missing = catalogMissingRequired(def, cur);
    if (next && missing.length > 0) {
      toast.error(`Falta preencher: ${missing.join(", ")}.`);
      setSelectedConfigModal(`cat-${def.id}`);
      return;
    }
    updateCatalog(def.id, { connected: next });
    toast[next ? "success" : "info"](next ? `${def.name}: credenciais marcadas como prontas.` : `${def.name}: desmarcada.`);
  };

  const toggleMaxdata = (
    cfg: MaxDataConfig,
    setCfg: React.Dispatch<React.SetStateAction<MaxDataConfig>>,
    modalId: string,
    label: string
  ) => {
    const next = !cfg.connected;
    if (next && (!cfg.apiUrl.trim() || !cfg.apiKey.trim() || !cfg.clientId.trim() || !cfg.applicationDescription.trim() || !cfg.terminal.trim() || !cfg.empId.trim())) {
      toast.error("Preencha URL, nome/chave/descrição da aplicação, terminal e empresa antes de marcar como conectada.");
      setSelectedConfigModal(modalId);
      return;
    }
    setCfg((prev) => ({ ...prev, connected: next }));
    toast[next ? "success" : "info"](next ? `${label} marcada como conectada.` : `${label} desconectada.`);
  };
  const handleToggleMaxdataConnected = () => toggleMaxdata(maxdataConfig, setMaxdataConfig, "maxdata", "Max Data — Notas fiscais");
  const handleToggleMaxdataEstoqueConnected = () => toggleMaxdata(maxdataEstoqueConfig, setMaxdataEstoqueConfig, "maxdata-estoque", "Max Data — Estoque");

  const [whatsappProviderStatus, setWhatsappProviderStatus] = useState<{ provider: "simulator" | "waha"; configured: boolean } | null>(null);

  // Load instances for WhatsApp
  useEffect(() => {
    fetchInstances();
    apiFetch("/api/whatsapp/provider-status").then((r) => r.json()).then(setWhatsappProviderStatus).catch(() => setWhatsappProviderStatus(null));
  }, [activeTenantId]);

  const fetchInstances = () => {
    apiFetch(`/api/whatsapp/instances${activeTenantId ? `?tenantId=${encodeURIComponent(activeTenantId)}` : ""}`)
      .then((res) => res.json())
      .then((data) => {
        setInstances(data);
        if (data.length > 0) setWhatsappWebhookUrl(data[0].webhookUrl || "");
      })
      .catch((err) => console.error("Error fetching instances:", err));
  };

  // Meta Ads actions
  const [selectedMetaTestEvent, setSelectedMetaTestEvent] = useState("Lead");
  const [isTestingMeta, setIsTestingMeta] = useState(false);

  const handleTestMetaPixel = async () => {
    if (!metaConfig.pixelId || !metaConfig.capiToken) {
      toast.error("Preencha o ID do Pixel e o Token de Acesso CAPI antes de testar.");
      return;
    }
    setIsTestingMeta(true);
    const started = Date.now();
    try {
      const res = await apiFetch("/api/integrations/meta-pixel-test", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ pixelId: metaConfig.pixelId, accessToken: metaConfig.capiToken, event: selectedMetaTestEvent }),
      });
      const data = await res.json();
      const pingResult = {
        event: selectedMetaTestEvent,
        timestamp: new Date().toLocaleTimeString("pt-BR"),
        status: data.status ?? 0,
        latency: Date.now() - started,
        ok: !!data.ok,
        motivo: data.ok ? "" : [data.error, data.codigo != null ? `código ${data.codigo}${data.subcodigo ? `/${data.subcodigo}` : ""}` : ""].filter(Boolean).join(" · "),
      };
      setMetaConfig((prev: any) => ({ ...prev, lastTestPing: pingResult, pixelStatus: data.ok ? "active" : "pending" }));
      if (data.ok) toast.success(`Evento '${selectedMetaTestEvent}' aceito pela Graph API do Meta (HTTP ${data.status}).`);
      else toast.error(data.error || `Graph API recusou o evento (HTTP ${data.status ?? "?"}). Confira o Pixel ID e o token.`);
    } catch (err: any) {
      toast.error("Falha ao contatar o servidor para testar o Pixel.");
    } finally {
      setIsTestingMeta(false);
    }
  };

  const handleToggleMetaConnected = () => {
    setMetaConfig((prev: any) => {
      const next = !prev.connected;
      if (next && (!prev.pixelId || !prev.capiToken)) {
        toast.error("Preencha o Pixel ID e o Token CAPI e valide com o teste de ping antes de marcar como conectado.");
        return prev;
      }
      toast[next ? "success" : "info"](
        next ? "Meta Ads marcado como conectado." : "Meta Ads desconectado."
      );
      return { ...prev, connected: next };
    });
  };

  // Google Ads / GA4 actions
  const [isTestingGoogle, setIsTestingGoogle] = useState(false);
  const handleTestGoogleTag = async () => {
    if (!googleConfig.measurementId || !googleConfig.apiSecret) {
      toast.error("Preencha o Measurement ID (GA4) e o API Secret antes de testar.");
      return;
    }
    setIsTestingGoogle(true);
    const started = Date.now();
    try {
      const res = await apiFetch("/api/integrations/ga4-test", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ measurementId: googleConfig.measurementId, apiSecret: googleConfig.apiSecret, event: "generate_lead" }),
      });
      const data = await res.json();
      const pingResult = {
        event: "generate_lead",
        timestamp: new Date().toLocaleTimeString("pt-BR"),
        status: data.status ?? 0,
        latency: Date.now() - started,
        ok: !!data.ok,
      };
      setGoogleConfig((prev: any) => ({ ...prev, lastTestPing: pingResult, tagStatus: data.ok ? "active" : "pending" }));
      if (data.ok) toast.success("Payload validado pelo endpoint de depuração do GA4 (Measurement Protocol).");
      else toast.error(data.error || (data.validationMessages?.[0]?.description) || "GA4 rejeitou o payload de teste. Confira o Measurement ID e o API Secret.");
    } catch (err: any) {
      toast.error("Falha ao contatar o servidor para validar o GA4.");
    } finally {
      setIsTestingGoogle(false);
    }
  };

  const handleToggleGoogleConnected = () => {
    setGoogleConfig((prev: any) => {
      const next = !prev.connected;
      if (next && !prev.measurementId) {
        toast.error("Preencha ao menos o Measurement ID antes de marcar como conectado.");
        return prev;
      }
      toast[next ? "success" : "info"](
        next ? "Google Ads/Analytics marcado como conectado." : "Google Ads/Analytics desconectado."
      );
      return { ...prev, connected: next };
    });
  };

  const handleCreateInstance = () => {
    if (!newInstanceName.trim()) { toast.error("Dê um nome para a instância."); return; }
    setCreatingInstance(true);
    // A URL de webhook não é mais enviada daqui — o servidor gera e registra
    // automaticamente no WAHA ao criar a instância (ver POST /api/whatsapp/instances).
    apiFetch("/api/whatsapp/instances", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name: newInstanceName.trim() }),
    })
      .then(async (res) => {
        const data = await res.json();
        if (!res.ok) throw new Error(data?.error || "Erro ao criar instância.");
        toast.success("Instância criada.");
        setNewInstanceName("");
        fetchInstances();
      })
      .catch((err: any) => toast.error(err?.message || "Erro ao criar instância."))
      .finally(() => setCreatingInstance(false));
  };

  const handleConnectInstance = (id: string) => {
    setConnectingInstanceId(id);
    apiFetch(`/api/whatsapp/instances/${id}/connect`, { method: "POST" })
      .then(async (res) => {
        const data = await res.json();
        if (!res.ok) throw new Error(data?.error || "Erro ao conectar instância.");
        toast.success(data.status === "CONNECTED" ? "Instância conectada!" : `Status: ${data.status}`);
        fetchInstances();
      })
      .catch((err: any) => toast.error(err?.message || "Erro ao conectar instância."))
      .finally(() => setConnectingInstanceId(null));
  };

  // IA que atende este número de WhatsApp (SDR / CS / Chatbot) — a Mensageria filtra as conversas por isso.
  const handleSetInstanceIa = (id: string, iaAgent: string) => {
    apiFetch(`/api/whatsapp/instances/${id}`, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ iaAgent: iaAgent || null }),
    })
      .then(async (res) => {
        const data = await res.json();
        if (!res.ok) throw new Error(data?.error || "Erro ao salvar a IA deste número.");
        setInstances((prev) => prev.map((i) => (i.id === id ? { ...i, iaAgent: data.iaAgent ?? null } : i)));
        toast.success(data.iaAgent ? `Número vinculado à IA: ${IA_AGENTS.find((a) => a.id === data.iaAgent)?.label}.` : "Número sem IA vinculada.");
      })
      .catch((err: any) => toast.error(err?.message || "Erro ao salvar a IA deste número."));
  };

  const [backfillingInstanceId, setBackfillingInstanceId] = useState<string | null>(null);
  const handleBackfillInstance = (id: string) => {
    setBackfillingInstanceId(id);
    apiFetch(`/api/whatsapp/instances/${id}/backfill`, { method: "POST" })
      .then(async (res) => {
        const data = await res.json();
        if (!res.ok) throw new Error(data?.error || "Erro ao importar histórico.");
        toast.success(`Histórico importado: ${data.contatosImportados} conversas, ${data.mensagensImportadas} mensagens novas (${data.mensagensExistentes} já existiam)${data.erros ? `, ${data.erros} com erro` : ""}.`);
      })
      .catch((err: any) => toast.error(err?.message || "Erro ao importar histórico."))
      .finally(() => setBackfillingInstanceId(null));
  };

  // Built-in list of catalog integrations
  const allIntegrations = useMemo(() => {
    const list = [
      {
        id: "meta-ads",
        name: "Meta Ads (Facebook & Instagram)",
        category: "anuncios" as IntegrationCategory,
        icon: Facebook,
        iconBg: "bg-blue-600/10 text-blue-500 border-blue-500/20",
        description:
          "Rastreamento avançado com Pixel Meta, Conversions API (CAPI) server-side, captura automática de Leads e sincronização de funis.",
        connected: metaConfig.connected,
        statusText: metaConfig.connected ? "Conectado" : "Não Conectado",
        statusVariant: (metaConfig.connected ? "success" : "neutral") as any,
        badgeText: metaConfig.connected ? (metaConfig.trackingActive ? "Pixel Ativo" : "Pausado") : "Disponível",
        highlightInfo: metaConfig.connected
          ? `Pixel: ${metaConfig.pixelId || "Não configurado"}`
          : "Requer Token ou Pixel ID",
        onConfigure: () => setSelectedConfigModal("meta-ads"),
        onToggle: handleToggleMetaConnected,
      },
      {
        id: "google-ads",
        name: "Google Ads & Analytics (G-Tag)",
        category: "anuncios" as IntegrationCategory,
        icon: Globe,
        iconBg: "bg-emerald-500/10 text-emerald-500 border-emerald-500/20",
        description:
          "Rastreamento de conversões Google Ads (AW-XXXX), integração com Google Analytics 4 e Enhanced Conversions para páginas de captura.",
        connected: googleConfig.connected,
        statusText: googleConfig.connected ? "Conectado" : "Não Conectado",
        statusVariant: (googleConfig.connected ? "success" : "neutral") as any,
        badgeText: googleConfig.connected ? "Tag Ativa" : "Disponível",
        highlightInfo: googleConfig.connected
          ? `Tag: ${googleConfig.measurementId}`
          : "Requer ID de Medição",
        onConfigure: () => setSelectedConfigModal("google-ads"),
        onToggle: handleToggleGoogleConnected,
      },
      {
        id: "whatsapp",
        name: "WhatsApp (QR code)",
        category: "mensageria" as IntegrationCategory,
        icon: MessageSquare,
        iconBg: "bg-emerald-500/10 text-emerald-400 border-emerald-500/20",
        description:
          "Conexão com instâncias de WhatsApp para envio e recebimento de mensagens (WAHA quando configurado, ou simulador em ambiente de testes).",
        // Só conta como ativa a instância realmente conectada; o total aparece junto.
        connected: instances.some((i: any) => i.status === "CONNECTED"),
        statusText: instances.some((i: any) => i.status === "CONNECTED") ? "Conectado" : instances.length > 0 ? "Desconectado" : "Aguardando",
        statusVariant: (instances.some((i: any) => i.status === "CONNECTED") ? "success" : "warning") as any,
        badgeText: `${instances.filter((i: any) => i.status === "CONNECTED").length} de ${instances.length} conectada(s)`,
        highlightInfo: instances.length > 0
          ? `Linhas: ${instances.filter((i: any) => i.status === "CONNECTED").map((i: any) => (i.phone && i.phone !== "-" ? i.phone : i.name)).slice(0, 2).join(", ") || "nenhuma conectada"}`
          : "Nenhuma instância criada",
        onConfigure: () => setSelectedConfigModal("whatsapp"),
        onToggle: () => setSelectedConfigModal("whatsapp"),
      },
      {
        id: "whatsapp-oficial",
        name: "WhatsApp Business (API oficial)",
        category: "mensageria" as IntegrationCategory,
        icon: BadgeCheck,
        iconBg: "bg-emerald-500/10 text-emerald-500 border-emerald-500/20",
        description:
          "Números conectados pela API oficial da Meta (Cloud API), com webhook configurado automaticamente, mensagens no Chat e envio de texto.",
        connected: oficial.numeros.some((n) => n.webhookAtivo),
        statusText: oficial.numeros.some((n) => n.webhookAtivo) ? "Conectado" : oficial.numeros.length > 0 ? "Webhook pendente" : "Não Conectado",
        statusVariant: (oficial.numeros.some((n) => n.webhookAtivo) ? "success" : oficial.numeros.length > 0 ? "warning" : "neutral") as any,
        badgeText: oficial.numeros.length > 0 ? `${oficial.numeros.length} número(s)` : "Disponível",
        highlightInfo: oficial.numeros.length > 0
          ? `Linhas: ${oficial.numeros.map((n) => n.telefone || n.apelido).filter(Boolean).slice(0, 2).join(", ")}`
          : "Cloud API da Meta",
        onConfigure: () => setSelectedConfigModal("whatsapp-oficial"),
        onToggle: () => setSelectedConfigModal("whatsapp-oficial"),
      },
      {
        id: "mercadopago",
        name: "Mercado Pago",
        category: "pagamentos" as IntegrationCategory,
        icon: Wallet,
        iconBg: "bg-cyan-500/10 text-cyan-400 border-cyan-500/20",
        description:
          "Recebimento de pagamentos via PIX instantâneo, Cartão de Crédito e Boleto Bancário com baixa automática no fluxo financeiro do SPY.",
        connected: paymentConfig.mercadoPago.connected,
        statusText: paymentConfig.mercadoPago.connected ? "Conectado" : "Não Conectado",
        statusVariant: (paymentConfig.mercadoPago.connected ? "success" : "neutral") as any,
        badgeText: paymentConfig.mercadoPago.connected ? paymentConfig.mercadoPago.environment.toUpperCase() : "Disponível",
        highlightInfo: paymentConfig.mercadoPago.connected
          ? `Ambiente: ${paymentConfig.mercadoPago.environment}`
          : "PIX & Cartão",
        onConfigure: () => setSelectedConfigModal("mercadopago"),
        onToggle: () => {
          setPaymentConfig((prev: any) => ({
            ...prev,
            mercadoPago: { ...prev.mercadoPago, connected: !prev.mercadoPago.connected },
          }));
          toast.success("Status do Mercado Pago atualizado.");
        },
      },
      {
        id: "stripe",
        name: "Stripe Gateway",
        category: "pagamentos" as IntegrationCategory,
        icon: CreditCard,
        iconBg: "bg-indigo-500/10 text-indigo-400 border-indigo-500/20",
        description:
          "Processamento global de pagamentos em moeda nacional e internacional, suporte a cobranças recorrentes, planos e faturas.",
        connected: paymentConfig.stripe.connected,
        statusText: paymentConfig.stripe.connected ? "Conectado" : "Não Conectado",
        statusVariant: (paymentConfig.stripe.connected ? "success" : "neutral") as any,
        badgeText: paymentConfig.stripe.connected ? paymentConfig.stripe.environment.toUpperCase() : "Disponível",
        highlightInfo: paymentConfig.stripe.connected
          ? `Status: Ativo (${paymentConfig.stripe.environment})`
          : "Checkout Global",
        onConfigure: () => setSelectedConfigModal("stripe"),
        onToggle: () => {
          setPaymentConfig((prev: any) => ({
            ...prev,
            stripe: { ...prev.stripe, connected: !prev.stripe.connected },
          }));
          toast.success("Status da Stripe atualizado.");
        },
      },
      {
        id: "asaas",
        name: "Asaas Cobranças",
        category: "pagamentos" as IntegrationCategory,
        icon: ShieldCheck,
        iconBg: "bg-purple-500/10 text-purple-400 border-purple-500/20",
        description:
          "Emissão automatizada de boletos registrados, cobranças PIX dinâmicas e gestão de faturamento integrada com Vendas.",
        connected: paymentConfig.asaas.connected,
        statusText: paymentConfig.asaas.connected ? "Conectado" : "Não Conectado",
        statusVariant: (paymentConfig.asaas.connected ? "success" : "neutral") as any,
        badgeText: paymentConfig.asaas.connected ? "Ativo" : "Disponível",
        highlightInfo: paymentConfig.asaas.connected ? "Boletos & PIX Ativos" : "Gestão de Cobrança",
        onConfigure: () => setSelectedConfigModal("asaas"),
        onToggle: () => {
          setPaymentConfig((prev: any) => ({
            ...prev,
            asaas: { ...prev.asaas, connected: !prev.asaas.connected },
          }));
          toast.success("Status do Asaas atualizado.");
        },
      },
      {
        id: "maxdata",
        name: "Max Data — Notas fiscais",
        category: "dados" as IntegrationCategory,
        icon: Database,
        iconBg: "bg-violet-500/10 text-violet-400 border-violet-500/20",
        description:
          "API que recebe e valida as notas fiscais de entrada. A conexão fica pronta aqui (URL, chave e ID da base); o envio das notas ainda não está ligado — entra quando a API for mapeada.",
        connected: maxdataConfig.connected,
        statusText: maxdataConfig.connected ? "Conectado" : maxdataConfig.apiUrl ? "Credenciais Preenchidas" : "Não Conectado",
        statusVariant: (maxdataConfig.connected ? "success" : maxdataConfig.apiUrl ? "info" : "neutral") as any,
        badgeText: maxdataConfig.connected ? maxdataConfig.environment.toUpperCase() : "Disponível",
        highlightInfo: maxdataConfig.clientId ? `Base: ${maxdataConfig.clientId}` : "Requer URL, chave e ID da base",
        onConfigure: () => setSelectedConfigModal("maxdata"),
        onToggle: handleToggleMaxdataConnected,
      },
      {
        id: "maxdata-estoque",
        name: "Max Data — Estoque",
        category: "dados" as IntegrationCategory,
        icon: Database,
        iconBg: "bg-violet-500/10 text-violet-400 border-violet-500/20",
        description:
          "API de estoque: recebe a entrada dos produtos depois que a nota é validada. A conexão fica pronta aqui; a sincronização de estoque ainda não está ligada — entra quando a API for mapeada.",
        connected: maxdataEstoqueConfig.connected,
        statusText: maxdataEstoqueConfig.connected ? "Conectado" : maxdataEstoqueConfig.apiUrl ? "Credenciais Preenchidas" : "Não Conectado",
        statusVariant: (maxdataEstoqueConfig.connected ? "success" : maxdataEstoqueConfig.apiUrl ? "info" : "neutral") as any,
        badgeText: maxdataEstoqueConfig.connected ? maxdataEstoqueConfig.environment.toUpperCase() : "Disponível",
        highlightInfo: maxdataEstoqueConfig.clientId ? `Base: ${maxdataEstoqueConfig.clientId}` : "Requer URL, chave e ID da base",
        onConfigure: () => setSelectedConfigModal("maxdata-estoque"),
        onToggle: handleToggleMaxdataEstoqueConnected,
      },
      {
        id: "n8n",
        name: "n8n / Webhooks Globais",
        category: "automacoes" as IntegrationCategory,
        icon: Zap,
        iconBg: "bg-amber-500/10 text-amber-400 border-amber-500/20",
        description:
          "Endpoints HTTPS para orquestração com n8n ou qualquer automação externa. O disparo automático em eventos de Vendas ainda não existe — hoje só o botão de teste manual envia uma requisição real.",
        connected: globalWebhooks.some((w: any) => w.active),
        statusText: globalWebhooks.length > 0 ? "Webhook(s) Cadastrado(s)" : "Nenhum Webhook",
        statusVariant: (globalWebhooks.length > 0 ? "info" : "neutral") as any,
        badgeText: globalWebhooks.length > 0 ? `${globalWebhooks.length} endpoint(s)` : "Disponível",
        highlightInfo: globalWebhooks.length > 0 ? "Disparo manual via teste" : "Nenhum endpoint cadastrado",
        onConfigure: () => navigate("/app/configuracoes/integracoes/webhooks"),
        onToggle: () => navigate("/app/configuracoes/integracoes/webhooks"),
      },
      {
        id: "telefonia",
        name: "Telefonia (ligar para o lead)",
        category: "mensageria" as IntegrationCategory,
        icon: Phone,
        iconBg: "bg-sky-500/10 text-sky-400 border-sky-500/20",
        description: "Ligue para o lead com um clique pelo telefone da empresa. A ligação encerrada aparece sozinha no histórico do lead. Exige um servidor de telefonia VoIPBin.",
        connected: Boolean(appSettings?.integracoes_voipbin?.baseUrl && appSettings?.integracoes_voipbin?.accessKey && appSettings?.integracoes_voipbin?.flowId),
        statusText: appSettings?.integracoes_voipbin?.baseUrl && appSettings?.integracoes_voipbin?.accessKey ? "Conectada" : "Não configurada",
        statusVariant: (appSettings?.integracoes_voipbin?.baseUrl && appSettings?.integracoes_voipbin?.accessKey ? "success" : "neutral") as any,
        badgeText: "VoIPBin",
        highlightInfo: appSettings?.integracoes_voipbin?.sourceNumber || "Ligações pelo telefone da empresa",
        onConfigure: () => navigate("/app/configuracoes/integracoes/telefonia"),
        onToggle: () => navigate("/app/configuracoes/integracoes/telefonia"),
      },
      {
        id: "herospark",
        name: "HeroSpark",
        category: "ecommerce" as IntegrationCategory,
        icon: Zap,
        iconBg: "bg-orange-500/10 text-orange-400 border-orange-500/20",
        description: "Compras, Pix e boletos gerados e carrinhos abandonados da HeroSpark entram no funil comercial da empresa.",
        connected: Boolean(appSettings?.integracoes_herospark?.ultimo),
        statusText: appSettings?.integracoes_herospark?.ultimo ? "Recebendo avisos" : appSettings?.integracoes_herospark?.token ? "Aguardando o primeiro aviso" : "Não configurada",
        statusVariant: (appSettings?.integracoes_herospark?.ultimo ? "success" : appSettings?.integracoes_herospark?.token ? "info" : "neutral") as any,
        badgeText: "Webhook",
        highlightInfo: "Vendas e carrinhos no funil",
        onConfigure: () => navigate("/app/configuracoes/integracoes/herospark"),
        onToggle: () => navigate("/app/configuracoes/integracoes/herospark"),
      },
      {
        id: "smtp",
        name: "Servidores SMTP Transacional",
        category: "email" as IntegrationCategory,
        icon: Server,
        iconBg: "bg-rose-500/10 text-rose-400 border-rose-500/20",
        description:
          "Credenciais SMTP para validar conexão (AWS SES, G-Suite, SendGrid ou servidor dedicado). O envio real de propostas/contratos/notificações por e-mail ainda não usa essas credenciais — hoje elas só servem para o teste de conexão.",
        connected: Boolean(appSettings?.integracoes_smtp?.smtpServer && appSettings?.integracoes_smtp?.smtpUser),
        statusText: appSettings?.integracoes_smtp?.smtpServer ? "Credenciais Preenchidas" : "Não Configurado",
        statusVariant: (appSettings?.integracoes_smtp?.smtpServer ? "info" : "neutral") as any,
        badgeText: appSettings?.integracoes_smtp?.smtpServer ? "Aguarda Teste" : "Disponível",
        highlightInfo: appSettings?.integracoes_smtp?.smtpServer || "Nenhum servidor configurado",
        onConfigure: () => navigate("/app/configuracoes/integracoes/smtp"),
        onToggle: () => navigate("/app/configuracoes/integracoes/smtp"),
      },
    ];

    // Add custom integrations created by user
    const customList = customIntegrations.map((ci: any) => ({
      id: ci.id,
      name: ci.nome,
      category: "automacoes" as IntegrationCategory,
      icon: Zap,
      iconBg: "bg-cyan-500/10 text-cyan-400 border-cyan-500/20",
      description: ci.descricao || "Integração customizada configurada pelo usuário.",
      connected: ci.ativo,
      statusText: ci.ativo ? "Conectado" : "Desativado",
      statusVariant: (ci.ativo ? "success" : "neutral") as any,
      badgeText: ci.tipo || "API REST",
      highlightInfo: ci.apiUrl ? `Endpoint: ${ci.apiUrl}` : "Configuração personalizada",
      onConfigure: () => setSelectedConfigModal(`custom-${ci.id}`),
      onToggle: () => {
        setCustomIntegrations((prev: any[]) =>
          prev.map((item) => (item.id === ci.id ? { ...item, ativo: !item.ativo } : item))
        );
        toast.success(`Integração '${ci.nome}' alterada.`);
      },
    }));

    const catalogList = INTEGRATION_CATALOG.map((def) => {
      const cfg = catalogConfig[def.id];
      const style = CATALOG_CATEGORY_STYLE[def.category];
      const missing = catalogMissingRequired(def, cfg);
      const hasAny = catalogHasAnyValue(def, cfg);
      const ready = !!cfg?.connected;
      return {
        id: `cat-${def.id}`,
        name: def.name,
        category: def.category as IntegrationCategory,
        icon: style.icon,
        iconBg: style.iconBg,
        description: def.description,
        connected: ready,
        credentialOnly: !def.live,
        statusText: ready ? (def.live ? "Conectada" : "Credenciais prontas") : hasAny ? "Incompleta" : "Não configurada",
        statusVariant: (ready ? "success" : hasAny ? "info" : "neutral") as any,
        badgeText: def.live ? "Sincroniza" : "Só credenciais",
        highlightInfo: def.live && cfg?.lastImportAt ? `Importado em ${new Date(cfg.lastImportAt).toLocaleDateString("pt-BR")}` : ready ? "Credenciais salvas" : missing.length > 0 ? `Falta: ${missing[0]}${missing.length > 1 ? ` +${missing.length - 1}` : ""}` : "Pronta para marcar",
        configureLabel: def.live ? "Conectar / Sincronizar" : "Configurar",
        toggleOnLabel: "Marcar pronta",
        toggleOffLabel: "Desmarcar",
        onConfigure: () => setSelectedConfigModal(`cat-${def.id}`),
        onToggle: () => toggleCatalogReady(def),
      };
    });

    // Outras telas de integração entram na mesma lista, para tudo ficar numa página só.
    const OUTRAS: Record<string, { icon: any; categoria: IntegrationCategory; cor: string }> = {
      conexoes: { icon: CalendarDays, categoria: "produtividade", cor: "bg-sky-500/10 text-sky-400 border-sky-500/20" },
      sdr: { icon: Bot, categoria: "crm", cor: "bg-violet-500/10 text-violet-400 border-violet-500/20" },
      conectores: { icon: Plug, categoria: "automacoes", cor: "bg-teal-500/10 text-teal-400 border-teal-500/20" },
      links: { icon: Link2, categoria: "crm", cor: "bg-emerald-500/10 text-emerald-400 border-emerald-500/20" },
    };
    const outras = INTEGRACOES.filter((i) => OUTRAS[i.id]).map((i) => {
      const sit = situacaoDe(i.id, { appSettings, globalWebhooks });
      const o = OUTRAS[i.id];
      return {
        id: `pg-${i.id}`, name: i.titulo, category: o.categoria, icon: o.icon, iconBg: o.cor, description: i.paraQue,
        connected: sit === "ligada",
        statusText: sit === "ligada" ? "Ligada" : sit === "preenchida" ? "Falta testar" : "Abrir para configurar",
        statusVariant: (sit === "ligada" ? "success" : sit === "preenchida" ? "warning" : "neutral") as any,
        badgeText: i.precisaDeTI ? "Pode pedir ajuda da TI" : "Fácil",
        highlightInfo: `Cerca de ${i.tempo}`,
        configureLabel: "Abrir",
        onConfigure: () => navigate(i.rota),
        onToggle: () => navigate(i.rota),
        hideToggle: true,
      };
    });

    return [...list, ...outras, ...customList, ...catalogList] as any[];
  }, [metaConfig, googleConfig, instances, paymentConfig, maxdataConfig, maxdataEstoqueConfig, customIntegrations, globalWebhooks, appSettings, catalogConfig, oficial.numeros]);

  // Filtered integrations based on Category and Search Query
  const filteredIntegrations = useMemo(() => {
    return allIntegrations.filter((item) => {
      if (scope && !scope.onlyIds.includes(item.id)) return false;
      if (activeCategory !== "todas" && item.category !== activeCategory) return false;
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        return (
          item.name.toLowerCase().includes(q) ||
          item.description.toLowerCase().includes(q) ||
          item.category.toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [allIntegrations, activeCategory, searchQuery, scope]);

  const realIntegrations = allIntegrations.filter((i) => !i.credentialOnly);
  const connectedReal = realIntegrations.filter((i) => i.connected).length;
  const catalogTotal = allIntegrations.length - realIntegrations.length;
  const catalogReady = allIntegrations.filter((i) => i.credentialOnly && i.connected).length;

  return (
    <div className="space-y-6 max-w-6xl mx-auto">
      {/* Header & Quick Actions */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-black tracking-tight text-[var(--color-text-primary)] flex items-center gap-2.5">
            {scope?.title ?? "Central de Integrações"}
            <span className="w-2 h-2 rounded-full bg-[var(--color-primary-blue)] animate-pulse hidden sm:inline-block"></span>
          </h1>
          <p className="text-sm text-[var(--color-text-muted)] mt-1">
            {scope?.subtitle ?? "Ligue o SPY às ferramentas que você já usa: anúncios, WhatsApp, pagamentos, e-mail e outros sistemas. Em cada cartão, clique em “Como funciona” para ver o passo a passo."}
          </p>
        </div>
        {!scope && <div className="flex items-center gap-2.5">
          <Button
            onClick={() => setIsNovaIntegracaoModalOpen(true)}
            className="font-bold gap-2 text-xs h-10 shadow-sm"
          >
            <Plus className="w-4 h-4" /> Nova Integração Personalizada
          </Button>
        </div>}
      </div>

      {!scope && (<>
      {/* Resumo: integrações REAIS conectadas x catálogo de credenciais */}
      <div className="rounded-[var(--radius-panel)] border border-[var(--color-border-default)] bg-[var(--color-surface-elevated)] p-4 space-y-3">
        <div>
          <div className="flex items-center justify-between text-xs mb-1.5">
            <span className="font-semibold text-[var(--color-text-primary)]">Ferramentas ligadas ao SPY</span>
            <span className="tabular-nums font-bold text-[var(--color-text-primary)]">{connectedReal} de {realIntegrations.length}</span>
          </div>
          <div className="w-full h-1.5 rounded-full bg-[var(--color-surface-sunken)] overflow-hidden">
            <div className="h-full rounded-full bg-[var(--color-primary-blue)] transition-all duration-500" style={{ width: `${realIntegrations.length === 0 ? 0 : Math.round((connectedReal / realIntegrations.length) * 100)}%` }} />
          </div>
        </div>
        <p className="text-[11px] text-[var(--color-text-muted)] leading-relaxed">
          Há mais <strong>{catalogTotal} serviços</strong> na lista ({catalogReady} com a chave já guardada). Os marcados como
          <span className="mx-1 px-1.5 py-0.5 rounded bg-[var(--color-surface-sunken)] border border-[var(--color-border-subtle)] text-[10px] font-bold uppercase text-[var(--color-text-faint)]">Só credenciais</span>
          guardam a sua chave com segurança, mas <strong>ainda não trazem dados sozinhos</strong>.
        </p>
      </div>

      {/* Filter Tabs & Search Bar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-[var(--color-surface-elevated)] p-2 rounded-[var(--radius-panel)] border border-[var(--color-border-default)] shadow-[var(--shadow-control)]">
        <div className="flex items-center gap-1 overflow-x-auto pb-1 sm:pb-0 scrollbar-none">
          {[
            { id: "todas", label: "Todas" },
            { id: "anuncios", label: "Tráfego & Anúncios" },
            { id: "mensageria", label: "Chat & WhatsApp" },
            { id: "pagamentos", label: "Pagamentos & Checkout" },
            { id: "automacoes", label: "Automações & Webhooks" },
            { id: "email", label: "E-mail & SMTP" },
            { id: "dados", label: "Dados & Bases" },
            { id: "crm", label: "Vendas & Marketing" },
            { id: "erp", label: "ERP & Fiscal" },
            { id: "ecommerce", label: "E-commerce" },
            { id: "produtividade", label: "Produtividade" },
            { id: "logistica", label: "Logística" },
          ].map((tab) => (
            <button
              key={tab.id}
              onClick={() => setActiveCategory(tab.id as IntegrationCategory)}
              className={`px-3 py-1.5 rounded-[var(--radius-control)] text-xs font-bold transition-all shrink-0 cursor-pointer ${
                activeCategory === tab.id
                  ? "bg-[var(--color-primary-blue)] !text-white shadow-sm"
                  : "text-[var(--color-text-muted)] hover:text-[var(--color-text-primary)] hover:bg-[var(--color-surface-sunken)]"
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <div className="relative w-full sm:w-64">
          <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-[var(--color-text-faint)]" />
          <Input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Procure por nome ou assunto: e-mail, anúncio, pix…"
            className="pl-9 h-8 text-xs"
          />
        </div>
      </div>

      </>)}

      {/* Integrations Grid */}
      {filteredIntegrations.length === 0 ? (
        <EmptyState
          icon={Zap}
          title="Nenhuma integração encontrada"
          description="Nenhuma ferramenta corresponde aos critérios de pesquisa ou categoria selecionada."
          action={
            <Button
              variant="outline"
              size="sm"
              onClick={() => {
                setActiveCategory("todas");
                setSearchQuery("");
              }}
            >
              Limpar Filtros
            </Button>
          }
        />
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
          {filteredIntegrations.map((item) => {
            const IconComp = item.icon;
            return (
              <Card
                key={item.id}
                className={`p-5 flex flex-col justify-between transition-all duration-200 hover:border-[var(--color-primary-blue)]/40 hover:shadow-md ${
                  item.connected ? "border-[var(--color-border-default)]" : "border-[var(--color-border-subtle)] opacity-90"
                }`}
              >
                <div>
                  <div className="flex items-start justify-between gap-3 mb-3.5">
                    <div
                      className={`w-11 h-11 rounded-xl flex items-center justify-center border shrink-0 ${item.iconBg}`}
                    >
                      <IconComp className="w-5 h-5" />
                    </div>
                    <div className="flex flex-col items-end gap-1">
                      <Badge variant={item.statusVariant} dot dotPulse={item.connected}>
                        {item.statusText}
                      </Badge>
                      <span className="text-[10px] font-bold text-[var(--color-text-faint)] uppercase tracking-wider">
                        {item.badgeText}
                      </span>
                    </div>
                  </div>

                  <h3 className="font-bold text-[var(--color-text-primary)] text-base tracking-tight mb-1.5 flex items-center gap-1.5">
                    {item.name}
                  </h3>
                  <p className="text-xs text-[var(--color-text-muted)] line-clamp-3 leading-relaxed mb-4">
                    {DESCRICAO_SIMPLES[item.id] ?? item.description}
                  </p>
                </div>

                <div className="pt-3.5 border-t border-[var(--color-border-subtle)] flex flex-col gap-2.5">
                  <div className="flex items-center justify-between text-[11px]">
                    <span className="text-[var(--color-text-faint)] font-medium">Situação</span>
                    <span className="font-mono text-xs font-semibold text-[var(--color-text-primary)] truncate max-w-[170px]">
                      {item.highlightInfo}
                    </span>
                  </div>

                  <div className="flex items-center gap-2 pt-1">
                    <Button
                      variant={item.connected ? "default" : "outline"}
                      size="sm"
                      onClick={item.onConfigure}
                      className="flex-1 text-xs font-bold gap-1.5"
                    >
                      <Settings className="w-3.5 h-3.5" />
                      {(item as any).configureLabel || "Configurar"}
                    </Button>
                    {!(item as any).hideToggle && <Button
                      variant="ghost"
                      size="sm"
                      onClick={item.onToggle}
                      className={`text-xs px-2.5 ${
                        item.connected
                          ? "text-[var(--color-danger)] hover:bg-[var(--color-danger)]/10"
                          : "text-[var(--color-primary-blue)] hover:bg-[var(--color-primary-blue)]/10"
                      }`}
                    >
                      {item.connected ? (item as any).toggleOffLabel || "Desligar" : (item as any).toggleOnLabel || "Ligar"}
                    </Button>}
                  </div>
                  {(() => {
                    const guia = INTEGRACOES.find((g) => g.id === GUIA_DO_CARTAO[item.id]);
                    if (!guia) return null;
                    const aberto = comoAberto === item.id;
                    return (
                      <>
                        <button type="button" aria-expanded={aberto} onClick={() => setComoAberto(aberto ? null : item.id)} className="inline-flex items-center gap-1 self-start text-xs font-bold text-[var(--color-primary-blue)] hover:underline">
                          Como funciona <ChevronDown className={`w-3.5 h-3.5 transition-transform ${aberto ? "rotate-180" : ""}`} aria-hidden="true" />
                        </button>
                        {aberto && <div className="border-t border-[var(--color-border-subtle)] pt-3"><p className="text-xs text-[var(--color-text-muted)] mb-3"><strong>Um exemplo:</strong> {guia.exemplo}</p><PassoAPasso item={guia} /></div>}
                      </>
                    );
                  })()}
                </div>
              </Card>
            );
          })}
        </div>
      )}

      {/* ========================================================================= */}
      {/* MODAL DEDICADO: META ADS, PIXEL & CONVERSIONS API (CAPI) */}
      {/* ========================================================================= */}
      {selectedConfigModal === "meta-ads" && (
        <Modal
          isOpen={true}
          onClose={() => setSelectedConfigModal(null)}
          maxWidth="max-w-2xl"
          title={
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-blue-600/10 border border-blue-500/20 flex items-center justify-center">
                <Facebook className="w-5 h-5 text-blue-500" />
              </div>
              <div>
                <h3 className="text-base font-black text-[var(--color-text-primary)]">
                  Configuração Meta Ads & Pixel / CAPI
                 <HelpTip label="Sobre Configuração Meta Ads & Pixel / CAPI">Gerencie o Pixel e a API de Conversões da Meta, que acompanham os eventos do seu site e dos anúncios.</HelpTip></h3>
              </div>
            </div>
          }
          footer={
            <div className="flex justify-between items-center w-full">
              <div className="flex items-center gap-2">
                <Badge
                  variant={metaConfig.connected ? "success" : "neutral"}
                  dot
                  dotPulse={metaConfig.connected}
                >
                  {metaConfig.connected ? "Conta Conectada" : "Desconectada"}
                </Badge>
                {metaConfig.lastTestPing && (
                  <span className="text-[11px] text-[var(--color-text-muted)] font-mono">
                    Último Ping: {metaConfig.lastTestPing.timestamp} ({metaConfig.lastTestPing.latency}ms)
                  </span>
                )}
              </div>
              <div className="flex items-center gap-2">
                <Button
                  variant="outline"
                  onClick={() => setSelectedConfigModal(null)}
                >
                  Fechar
                </Button>
                <Button
                  onClick={() => {
                    toast.success("Configurações do Meta Ads e Pixel salvas!");
                    setSelectedConfigModal(null);
                  }}
                >
                  Salvar Alterações
                </Button>
              </div>
            </div>
          }
        >
          <div className="space-y-6">
            <Alert
              variant={metaConfig.connected ? "success" : "info"}
              title="Status do Rastreamento Meta"
            >
              {metaConfig.connected
                ? "Sua conta comercial Meta está conectada. O Pixel e a Conversions API (CAPI) estão sincronizados para rastrear conversões em formulários, landing pages e estágios de Vendas."
                : "Conecte sua conta para começar a rastrear visitantes, atribuir origem de leads com precisão e alimentar os algoritmos de tráfego do Facebook e Instagram."}
            </Alert>

            <Tabs defaultValue="pixel" className="w-full">
              <TabsList className="w-full grid grid-cols-2 sm:grid-cols-4">
                <TabsTrigger value="pixel">Pixel & CAPI</TabsTrigger>
                <TabsTrigger value="eventos">Eventos & Tracking</TabsTrigger>
                <TabsTrigger value="crm">Conversões de Vendas</TabsTrigger>
                <TabsTrigger value="teste">Teste de Ping ao Vivo</TabsTrigger>
              </TabsList>

              {/* TAB 1: Pixel & CAPI Settings */}
              <TabsContent value="pixel" className="space-y-4 pt-3">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <FormField label="ID do Pixel Meta" required hint="Encontrado no Gerenciador de Eventos da Meta">
                    <Input
                      type="text"
                      value={metaConfig.pixelId}
                      onChange={(e) =>
                        setMetaConfig((prev: any) => ({ ...prev, pixelId: e.target.value }))
                      }
                      placeholder="Ex: 10293847568291"
                    />
                  </FormField>

                  <FormField label="Dataset / Conjunto de Dados ID" hint="Identificador de dataset da Meta">
                    <Input
                      type="text"
                      value={metaConfig.datasetId}
                      onChange={(e) =>
                        setMetaConfig((prev: any) => ({ ...prev, datasetId: e.target.value }))
                      }
                      placeholder="Ex: ds_984729104"
                    />
                  </FormField>
                </div>

                <FormField
                  label="Token de Acesso Conversions API (CAPI)"
                  hint="Token gerado na aba Configurações do Gerenciador de Eventos"
                >
                  <Input
                    type="password"
                    value={metaConfig.capiToken}
                    onChange={(e) =>
                      setMetaConfig((prev: any) => ({ ...prev, capiToken: e.target.value }))
                    }
                    placeholder="EAAQZBz..."
                  />
                </FormField>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <FormField
                    label="ID da conta de anúncios"
                    hint="Só números, como aparece no Gerenciador de Anúncios (sem 'act_')"
                  >
                    <Input
                      type="text"
                      value={metaConfig.accountId}
                      onChange={(e) => setMetaConfig((prev: any) => ({ ...prev, accountId: e.target.value.replace(/\D/g, "") }))}
                      placeholder="1234567890"
                    />
                  </FormField>
                  <FormField
                    label="Token de anúncios (ads_read e ads_management)"
                    hint="Com ads_read o SPY lê gasto, impressões e cliques. Para criar, ligar, pausar e duplicar campanhas pelo SPY, o token também precisa de ads_management e de acesso à página do Facebook."
                  >
                    <Input
                      type="password"
                      value={metaConfig.adsToken}
                      onChange={(e) => setMetaConfig((prev: any) => ({ ...prev, adsToken: e.target.value }))}
                      placeholder="EAAB..."
                    />
                  </FormField>
                </div>
                <TesteMetaAds accountId={metaConfig.accountId} adsToken={metaConfig.adsToken} />

                <div className="p-4 rounded-[var(--radius-panel)] border border-[var(--color-border-default)] bg-[var(--color-surface-sunken)]/60 flex items-center justify-between">
                  <div className="space-y-0.5">
                    <span className="text-xs font-bold text-[var(--color-text-primary)] block">
                      Rastreamento Automático Ativo
                    </span>
                    <span className="text-[11px] text-[var(--color-text-muted)] block">
                      Injetar script do Pixel e disparar eventos CAPI em todas as páginas de captura
                    </span>
                  </div>
                  <Switch
                    checked={metaConfig.trackingActive}
                    onCheckedChange={(checked) =>
                      setMetaConfig((prev: any) => ({ ...prev, trackingActive: checked }))
                    }
                  />
                </div>
              </TabsContent>

              {/* TAB 2: Event Mapping & Toggles */}
              <TabsContent value="eventos" className="space-y-4 pt-3">
                <p className="text-xs text-[var(--color-text-muted)] leading-relaxed">
                  Selecione quais eventos padrão da Meta serão disparados automaticamente quando o usuário realizar ações no sistema:
                </p>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {[
                    { key: "PageView", label: "PageView", desc: "Abertura de Landing Pages & Formulários" },
                    { key: "Lead", label: "Lead", desc: "Formulário enviado ou lead cadastrado em Vendas" },
                    { key: "Schedule", label: "Schedule", desc: "Reunião de qualificação agendada no SDR" },
                    { key: "Purchase", label: "Purchase", desc: "Negócio marcado como 'Ganho' na Central de Vendas" },
                    { key: "ViewContent", label: "ViewContent", desc: "Visualização do catálogo de produtos" },
                    { key: "Contact", label: "Contact", desc: "Clique para iniciar conversa no WhatsApp" },
                  ].map((evt) => (
                    <div
                      key={evt.key}
                      className="p-3.5 rounded-[var(--radius-control)] border border-[var(--color-border-default)] bg-[var(--color-surface-elevated)] flex items-center justify-between"
                    >
                      <div className="space-y-0.5 pr-2">
                        <span className="text-xs font-black text-[var(--color-text-primary)] block font-mono">
                          {evt.label}
                        </span>
                        <span className="text-[10px] text-[var(--color-text-muted)] block leading-tight">
                          {evt.desc}
                        </span>
                      </div>
                      <Switch
                        size="sm"
                        checked={metaConfig.trackedEvents?.[evt.key] ?? true}
                        onCheckedChange={(checked) =>
                          setMetaConfig((prev: any) => ({
                            ...prev,
                            trackedEvents: { ...prev.trackedEvents, [evt.key]: checked },
                          }))
                        }
                      />
                    </div>
                  ))}
                </div>
              </TabsContent>

              {/* TAB 3: Live Test Ping Tool */}
              {/* TAB: Conversões de Vendas (lead qualificado e compra enviados sozinhos à Conversions API) */}
              <TabsContent value="crm" className="space-y-4 pt-3">
                <MetaCrmSyncTab metaConfig={metaConfig} setMetaConfig={setMetaConfig} tenantId={activeTenantId} />
              </TabsContent>

              <TabsContent value="teste" className="space-y-4 pt-3">
                <div className="p-4 rounded-[var(--radius-panel)] border border-[var(--color-border-default)] bg-[var(--color-surface-sunken)]/50 space-y-4">
                  <div>
                    <h4 className="text-xs font-bold uppercase tracking-wider text-[var(--color-primary-blue)] mb-1">
                      Disparador de Evento de Teste (Pixel & CAPI)
                     <HelpTip label="Sobre Disparador de Evento de Teste (Pixel & C">Envia um evento de teste de verdade para a API de Conversões da Meta, para confirmar que o Pixel ID e o token estão corretos. Hoje não há envio automático dos eventos de Vendas (novo lead, negócio ganho): só este teste manual.</HelpTip></h4>
                  </div>

                  <div className="flex flex-col sm:flex-row items-center gap-3">
                    <select
                      value={selectedMetaTestEvent}
                      onChange={(e) => setSelectedMetaTestEvent(e.target.value)}
                      className="w-full sm:w-48 bg-[var(--color-surface-elevated)] border border-[var(--color-border-default)] rounded-[var(--radius-control)] px-3 py-2 text-xs font-bold text-[var(--color-text-primary)] focus:outline-none focus:ring-2 focus:ring-[var(--color-primary-blue)]"
                    >
                      <option value="Lead">Evento: Lead</option>
                      <option value="PageView">Evento: PageView</option>
                      <option value="Schedule">Evento: Schedule</option>
                      <option value="Purchase">Evento: Purchase</option>
                      <option value="Contact">Evento: Contact</option>
                    </select>

                    <Button
                      onClick={handleTestMetaPixel}
                      loading={isTestingMeta}
                      className="w-full sm:w-auto font-bold text-xs gap-2"
                    >
                      <Play className="w-3.5 h-3.5 fill-current" /> Disparar Teste de Rastreamento
                    </Button>
                  </div>

                  {metaConfig.lastTestPing && (
                    <div className={`p-3.5 rounded-[var(--radius-control)] border space-y-2 text-xs ${metaConfig.lastTestPing.ok ? "border-success/30 bg-success/10" : "border-danger/30 bg-danger/10"}`}>
                      <div className={`flex items-center justify-between font-bold ${metaConfig.lastTestPing.ok ? "text-success" : "text-danger"}`}>
                        <span className="flex items-center gap-1.5">
                          <CheckCircle2 className="w-4 h-4" /> {metaConfig.lastTestPing.ok ? `HTTP ${metaConfig.lastTestPing.status} — Evento aceito pela Graph API` : `HTTP ${metaConfig.lastTestPing.status || "?"} — Graph API recusou o evento`}
                        </span>
                        <span className="font-mono text-[10px]">
                          {metaConfig.lastTestPing.timestamp} • {metaConfig.lastTestPing.latency}ms
                        </span>
                      </div>
                      {!metaConfig.lastTestPing.ok && metaConfig.lastTestPing.motivo && (
                        <p className="m-0 text-[12px] font-bold text-danger break-words">Motivo informado pela Meta: {metaConfig.lastTestPing.motivo}</p>
                      )}
                      <p className="text-[11px] text-[var(--color-text-muted)]">
                        Evento '{metaConfig.lastTestPing.event}' enviado de verdade ao endpoint /events da Graph API com o Pixel ID e token informados acima — esta é a resposta real da Meta, não uma simulação.
                      </p>
                    </div>
                  )}
                </div>
              </TabsContent>
            </Tabs>
          </div>
        </Modal>
      )}

      {/* ========================================================================= */}
      {/* MODAL DEDICADO: GOOGLE ADS & ANALYTICS */}
      {/* ========================================================================= */}
      {selectedConfigModal?.startsWith("cat-") && (() => {
        const def = INTEGRATION_CATALOG.find((c) => `cat-${c.id}` === selectedConfigModal);
        return def ? (
          <CatalogIntegrationModal
            def={def}
            values={catalogConfig[def.id] || {}}
            onChange={(patch) => updateCatalog(def.id, patch)}
            onClose={() => setSelectedConfigModal(null)}
            onToggleReady={() => toggleCatalogReady(def)}
            tenantId={activeTenantId}
          />
        ) : null;
      })()}

      {selectedConfigModal === "maxdata" && (
        <MaxDataConnectionModal
          title="Max Data — Notas fiscais"
          subtitle="API que recebe e valida as notas fiscais de entrada"
          which="notas"
          tenantId={activeTenantId}
          config={maxdataConfig}
          setConfig={setMaxdataConfig}
          onClose={() => setSelectedConfigModal(null)}
          onToggleConnected={handleToggleMaxdataConnected}
        />
      )}

      {selectedConfigModal === "maxdata-estoque" && (
        <MaxDataConnectionModal
          title="Max Data — Estoque"
          subtitle="API de estoque: recebe a entrada dos produtos"
          which="estoque"
          tenantId={activeTenantId}
          config={maxdataEstoqueConfig}
          setConfig={setMaxdataEstoqueConfig}
          onClose={() => setSelectedConfigModal(null)}
          onToggleConnected={handleToggleMaxdataEstoqueConnected}
        />
      )}

      {selectedConfigModal === "google-ads" && (
        <Modal
          isOpen={true}
          onClose={() => setSelectedConfigModal(null)}
          maxWidth="max-w-xl"
          title={
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-emerald-500/10 border border-emerald-500/20 flex items-center justify-center">
                <Globe className="w-5 h-5 text-emerald-500" />
              </div>
              <div>
                <h3 className="text-base font-black text-[var(--color-text-primary)]">
                  Configuração Google Ads & G-Tag
                 <HelpTip label="Sobre Configuração Google Ads & G-Tag">Acompanhe as conversões dos anúncios do Google e o Google Analytics 4.</HelpTip></h3>
              </div>
            </div>
          }
          footer={
            <div className="flex justify-end gap-2 w-full">
              <Button variant="outline" onClick={() => setSelectedConfigModal(null)}>
                Cancelar
              </Button>
              <Button
                onClick={() => {
                  toast.success("Configuração do Google Ads/Analytics salva.");
                  setSelectedConfigModal(null);
                }}
              >
                Fechar
              </Button>
            </div>
          }
        >
          <div className="space-y-4">
            <p className="text-[11px] text-[var(--color-text-muted)] leading-relaxed">
              Os campos abaixo já são salvos automaticamente conforme você digita. O teste de validação usa o
              endpoint de depuração do Measurement Protocol do GA4 (requer Measurement ID + API Secret) — a
              validação de conversão do Google Ads em si (via OAuth/Google Ads API) não está implementada.
            </p>
            <FormField label="ID de Medição GA4" required hint="Ex: G-XXXXXXXXXX (Admin > Fluxos de dados)">
              <Input
                type="text"
                value={googleConfig.measurementId}
                onChange={(e) =>
                  setGoogleConfig((prev: any) => ({ ...prev, measurementId: e.target.value }))
                }
                placeholder="G-XXXXXXXXXX"
              />
            </FormField>

            <FormField label="API Secret (Measurement Protocol)" hint="Gerado em Admin > Fluxos de dados > Measurement Protocol API secrets">
              <Input
                type="password"
                value={googleConfig.apiSecret}
                onChange={(e) =>
                  setGoogleConfig((prev: any) => ({ ...prev, apiSecret: e.target.value }))
                }
                placeholder="••••••••••••"
              />
            </FormField>

            <FormField label="Rótulo de Conversão Google Ads (opcional)" hint="Ex: AW-1029482910/XyZ_Lead — apenas armazenado, ainda não usado em nenhuma chamada real">
              <Input
                type="text"
                value={googleConfig.conversionLabel}
                onChange={(e) =>
                  setGoogleConfig((prev: any) => ({ ...prev, conversionLabel: e.target.value }))
                }
                placeholder="AW-1029482910/XyZ_Lead"
              />
            </FormField>

            <div className="p-3.5 rounded-[var(--radius-panel)] border border-[var(--color-border-default)] bg-[var(--color-surface-sunken)]/60 flex items-center justify-between">
              <div className="space-y-0.5">
                <span className="text-xs font-bold text-[var(--color-text-primary)] block">
                  Enhanced Conversions (Conversões Aprimoradas)
                </span>
                <span className="text-[11px] text-[var(--color-text-muted)] block">
                  Enviar dados criptografados (SHA256) de e-mail e telefone para maximizar correspondência
                </span>
              </div>
              <Switch
                checked={googleConfig.enhancedConversions}
                onCheckedChange={(checked) =>
                  setGoogleConfig((prev: any) => ({ ...prev, enhancedConversions: checked }))
                }
              />
            </div>

            <div className="pt-2 space-y-3">
              <Button
                variant="outline"
                onClick={handleTestGoogleTag}
                loading={isTestingGoogle}
                className="w-full text-xs font-bold gap-2"
              >
                <Activity className="w-3.5 h-3.5 text-[var(--color-primary-blue)]" /> Validar via GA4 Measurement Protocol
              </Button>
              {googleConfig.lastTestPing && (
                <div className={`p-3 rounded-[var(--radius-control)] border text-xs ${googleConfig.lastTestPing.ok ? "border-success/30 bg-success/10 text-success" : "border-danger/30 bg-danger/10 text-danger"}`}>
                  {googleConfig.lastTestPing.ok
                    ? `HTTP ${googleConfig.lastTestPing.status} — payload aceito pelo GA4 (${googleConfig.lastTestPing.timestamp})`
                    : `HTTP ${googleConfig.lastTestPing.status || "?"} — GA4 rejeitou o payload (${googleConfig.lastTestPing.timestamp})`}
                </div>
              )}
            </div>
          </div>
        </Modal>
      )}

      {/* ========================================================================= */}
      {/* MODAL DEDICADO: WHATSAPP (WAHA OU SIMULADOR) */}
      {/* ========================================================================= */}
      <WhatsAppOficialModal
        aberto={selectedConfigModal === "whatsapp-oficial"}
        onClose={() => setSelectedConfigModal(null)}
        tenantId={activeTenantId}
        numeros={oficial.numeros}
        carregando={oficial.carregando}
        recarregar={oficial.recarregar}
      />

      {selectedConfigModal === "whatsapp" && (
        <Modal
          isOpen={true}
          onClose={() => setSelectedConfigModal(null)}
          maxWidth="max-w-2xl"
          title={
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-emerald-500/10 border border-emerald-500/20 flex items-center justify-center">
                <MessageSquare className="w-5 h-5 text-emerald-500" />
              </div>
              <div>
                <h3 className="text-base font-black text-[var(--color-text-primary)]">
                  Chat WhatsApp
                </h3>
                <p className="text-xs text-[var(--color-text-muted)]">
                  {whatsappProviderStatus?.provider === "waha"
                    ? "Conectado ao WAHA — mensagens reais."
                    : "Modo Simulador — nenhuma conexão real com WhatsApp ainda. Configure WAHA_API_URL (e WAHA_API_KEY, se seu servidor exigir) para produção."}
                </p>
              </div>
            </div>
          }
          footer={
            <div className="flex justify-end gap-2 w-full">
              <Button variant="outline" onClick={() => setSelectedConfigModal(null)}>
                Fechar
              </Button>
            </div>
          }
        >
          <div className="space-y-5">
            {/* Instance details */}
            <div className="p-4 rounded-[var(--radius-panel)] border border-[var(--color-border-default)] bg-[var(--color-surface-elevated)] space-y-3">
              <div className="flex items-center justify-between">
                <Badge variant={instances.some((i) => i.status === "CONNECTED") ? "success" : "warning"} dot dotPulse>
                  {instances.some((i) => i.status === "CONNECTED") ? "Instância Conectada" : instances.length > 0 ? "Instância Desconectada" : "Sem Instância"}
                </Badge>
              </div>

              {instances.map((inst) => (
                <div key={inst.id} className="grid grid-cols-1 gap-2 text-xs font-mono border-b border-[var(--color-border-subtle)] pb-2 last:border-0">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 items-center">
                    <div className="text-[var(--color-text-muted)]">
                      {inst.name} — 📞 <span className="font-bold text-[var(--color-text-primary)]">{inst.phone || "sem número"}</span>
                    </div>
                    <div className="text-[var(--color-text-muted)] flex items-center justify-between">
                      🌐 Status: <span className={inst.status === "CONNECTED" ? "text-success font-bold" : "text-warning font-bold"}>{inst.status}</span>
                      {inst.status !== "CONNECTED" ? (
                        <Button size="sm" onClick={() => handleConnectInstance(inst.id)} loading={connectingInstanceId === inst.id} className="h-7 text-[10px] px-2.5">
                          Conectar
                        </Button>
                      ) : (
                        <Button
                          size="sm" variant="outline"
                          onClick={() => handleBackfillInstance(inst.id)}
                          loading={backfillingInstanceId === inst.id}
                          title="Importa as conversas e mensagens que já existiam no WhatsApp antes de conectar aqui — o que chega depois de conectado já entra sozinho."
                          className="h-7 text-[10px] px-2.5"
                        >
                          Importar histórico
                        </Button>
                      )}
                    </div>
                  </div>
                  <label className="flex items-center justify-between gap-3 text-[var(--color-text-muted)]">
                    <span>🤖 IA deste número:</span>
                    <select
                      value={inst.iaAgent || ""}
                      onChange={(e) => handleSetInstanceIa(inst.id, e.target.value)}
                      className="h-8 rounded-lg bg-[var(--color-surface-sunken)] border border-[var(--color-border-default)] px-2 text-xs font-bold text-[var(--color-text-primary)] cursor-pointer"
                    >
                      <option value="">Nenhuma (número comum)</option>
                      {IA_AGENTS.map((a) => <option key={a.id} value={a.id}>{a.label}</option>)}
                    </select>
                  </label>
                  {inst.webhookUrl && (
                    <div className="text-[10px] text-[var(--color-text-faint)] truncate" title={inst.webhookUrl}>
                      🔗 Webhook (gerado automaticamente): {inst.webhookUrl}
                    </div>
                  )}
                </div>
              ))}

              <div className="flex gap-2 pt-2 border-t border-[var(--color-border-subtle)]">
                <Input
                  type="text"
                  value={newInstanceName}
                  onChange={(e) => setNewInstanceName(e.target.value)}
                  placeholder="Nome da nova instância (ex: Comercial)"
                  className="font-mono text-xs"
                />
                <Button onClick={handleCreateInstance} loading={creatingInstance} className="shrink-0">
                  + Instância
                </Button>
              </div>
              <p className="text-[10px] text-[var(--color-text-faint)]">
                A URL de webhook é gerada e registrada automaticamente no WAHA ao criar a instância — nada pra configurar manualmente.
              </p>
            </div>
          </div>
        </Modal>
      )}

      {/* ========================================================================= */}
      {/* MODAIS DE PAGAMENTO: MERCADO PAGO, STRIPE, ASAAS */}
      {/* ========================================================================= */}
      {(selectedConfigModal === "mercadopago" ||
        selectedConfigModal === "stripe" ||
        selectedConfigModal === "asaas") && (
        <Modal
          isOpen={true}
          onClose={() => setSelectedConfigModal(null)}
          maxWidth="max-w-lg"
          title={`Configuração ${
            selectedConfigModal === "mercadopago"
              ? "Mercado Pago"
              : selectedConfigModal === "stripe"
              ? "Stripe"
              : "Asaas"
          }`}
          footer={
            <div className="flex justify-end gap-2 w-full">
              <Button variant="outline" onClick={() => setSelectedConfigModal(null)}>
                Cancelar
              </Button>
              <Button onClick={handleSavePaymentCredentials}>
                Salvar Credenciais
              </Button>
            </div>
          }
        >
          <div className="space-y-4">
            <p className="text-[11px] text-[var(--color-text-muted)] leading-relaxed">
              Nenhuma cobrança é processada por este painel ainda — estas credenciais só são usadas para o teste de
              conexão abaixo (uma chamada real à API do gateway para confirmar que a chave é válida).
            </p>
            <FormField label="Ambiente de Operação">
              <select
                value={paymentDraft.environment}
                onChange={(e) => setPaymentDraft((prev) => ({ ...prev, environment: e.target.value as "sandbox" | "production" }))}
                className="w-full bg-[var(--color-surface-elevated)] border border-[var(--color-border-default)] rounded-[var(--radius-control)] px-3 py-2 text-xs font-bold text-[var(--color-text-primary)]"
              >
                <option value="sandbox">Sandbox (Ambiente de Testes)</option>
                <option value="production">Produção (Live Real)</option>
              </select>
            </FormField>

            {selectedConfigModal !== "asaas" && (
              <FormField label="Chave Pública (Public Key)" required>
                <Input
                  type="text"
                  placeholder="Ex: APP_USR-xxxx / pk_test_xxxx"
                  value={paymentDraft.publicKey}
                  onChange={(e) => setPaymentDraft((prev) => ({ ...prev, publicKey: e.target.value }))}
                />
              </FormField>
            )}

            <FormField label={selectedConfigModal === "asaas" ? "API Key" : "Chave Secreta / Access Token"} required>
              <Input
                type="password"
                placeholder="Ex: APP_USR-xxxx / sk_test_xxxx"
                value={paymentDraft.secretKey}
                onChange={(e) => setPaymentDraft((prev) => ({ ...prev, secretKey: e.target.value }))}
              />
            </FormField>

            <Button
              variant="outline"
              size="sm"
              onClick={handleTestPaymentGateway}
              loading={testingPayment}
              className="w-full text-xs font-bold gap-2 mt-2"
            >
              <Activity className="w-3.5 h-3.5 text-cyan-500" /> Testar Comunicação com o Gateway
            </Button>

            {paymentTestResult && (
              <div className={`p-3 rounded-[var(--radius-control)] border text-xs ${paymentTestResult.ok ? "border-success/30 bg-success/10 text-success" : "border-danger/30 bg-danger/10 text-danger"}`}>
                {paymentTestResult.detail}
              </div>
            )}
          </div>
        </Modal>
      )}

      {/* ========================================================================= */}
      {/* MODAL: NOVA INTEGRAÇÃO CUSTOMIZADA */}
      {/* ========================================================================= */}
      <NovaIntegracaoModal
        isOpen={isNovaIntegracaoModalOpen}
        onClose={() => setIsNovaIntegracaoModalOpen(false)}
        onSave={(data) => {
          setCustomIntegrations((prev: any[]) => [
            ...prev,
            { id: Date.now().toString(), ...data },
          ]);
          toast.success(`Integração '${data.nome}' criada com sucesso!`);
          setIsNovaIntegracaoModalOpen(false);
        }}
      />
    </div>
  );
}


/** Conversões do CRM -> Meta: quando o lead chega numa etapa qualificada ou fecha, o SPY avisa a Meta (dados com hash)
 *  para ela otimizar as campanhas por lead qualificado e por venda. Desligado até a empresa ligar aqui. */
function MetaCrmSyncTab({ metaConfig, setMetaConfig, tenantId }: { metaConfig: any; setMetaConfig: (fn: (p: any) => any) => void; tenantId: string | null }) {
  const crm = { ...DEFAULT_META_CONFIG.crmSync, ...(metaConfig.crmSync || {}) };
  const set = (patch: Partial<typeof crm>) => setMetaConfig((prev: any) => ({ ...prev, crmSync: { ...DEFAULT_META_CONFIG.crmSync, ...(prev.crmSync || {}), ...patch } }));
  const [log, setLog] = useState<{ sent: number; failed: number; recent: { lead_id: string; event_name: string; status: string; detail: string | null; created_at: string }[] } | null>(null);
  useEffect(() => {
    if (!tenantId) return;
    let off = false;
    apiFetch(`/api/ads/conversion-log?tenantId=${encodeURIComponent(tenantId)}`).then((r) => (r.ok ? r.json() : null)).then((j) => { if (!off && j) setLog(j); }).catch(() => undefined);
    return () => { off = true; };
  }, [tenantId]);
  const pronto = !!(metaConfig.pixelId && metaConfig.capiToken);
  const box = "flex items-start gap-2.5 p-3 rounded-xl border border-[var(--color-border-subtle)] bg-[var(--color-surface-sunken)] text-xs cursor-pointer";
  return (
    <div className="space-y-3">
      <p className="text-xs text-[var(--color-text-muted)] leading-relaxed">
        Devolve para a Meta <b>quem virou lead qualificado</b> e <b>quem comprou</b>, para ela otimizar suas campanhas por resultado de verdade (não só por clique ou cadastro). Só vão dados de contato com hash (e-mail, telefone, nome) — nunca em texto aberto. Cada lead envia cada evento uma única vez.
      </p>
      {!pronto && <p className="text-xs font-bold text-[var(--color-warning)]">Preencha o ID do Pixel e o Token CAPI na aba "Pixel & CAPI" antes de ligar.</p>}
      <label className={box}><input type="checkbox" checked={!!crm.enabled} disabled={!pronto} onChange={(e) => set({ enabled: e.target.checked })} className="mt-0.5" /><span><b className="text-[var(--color-text-primary)]">Enviar conversões de Vendas para a Meta</b><br />Liga tudo abaixo para esta empresa.</span></label>
      {crm.enabled && (
        <>
          <label className={box}><input type="checkbox" checked={crm.qualificado !== false} onChange={(e) => set({ qualificado: e.target.checked })} className="mt-0.5" /><span><b className="text-[var(--color-text-primary)]">Lead qualificado</b><br />Quando o lead chega numa etapa de qualificação (por padrão: a etapa de entrega do SDR IA, "Qualificado" ou "Reunião agendada").</span></label>
          <label className={box}><input type="checkbox" checked={crm.venda !== false} onChange={(e) => set({ venda: e.target.checked })} className="mt-0.5" /><span><b className="text-[var(--color-text-primary)]">Compra</b><br />Quando o lead fecha, com o valor da venda em reais.</span></label>
          <div className="grid sm:grid-cols-2 gap-3">
            <FormField label="Nome do evento de qualificado" hint="Padrão: QualifiedLead (só letras, números e _)">
              <Input type="text" value={crm.eventoQualificado} onChange={(e) => set({ eventoQualificado: e.target.value.replace(/[^A-Za-z0-9_]/g, "") })} />
            </FormField>
            <FormField label="Código de evento de teste (opcional)" hint="Do Gerenciador de Eventos › Testar eventos. Deixe vazio em produção.">
              <Input type="text" value={crm.testEventCode} onChange={(e) => set({ testEventCode: e.target.value.trim() })} />
            </FormField>
          </div>
          <FormField label="Etapas que contam como qualificado (opcional)" hint="Nomes separados por vírgula, iguais aos do funil. Vazio = automático.">
            <Input type="text" value={(crm.etapasQualificadas || []).join(", ")} onChange={(e) => set({ etapasQualificadas: e.target.value.split(",").map((x) => x.trim()).filter(Boolean) })} />
          </FormField>
        </>
      )}
      {log && (
        <div className="p-3 rounded-xl border border-[var(--color-border-subtle)] text-xs space-y-1.5">
          <div className="font-bold text-[var(--color-text-primary)]">Envios: {log.sent} com sucesso · {log.failed} com falha</div>
          {log.recent.length === 0 ? <div className="text-[var(--color-text-muted)]">Nenhum envio ainda.</div> : (
            <ul className="space-y-0.5 max-h-32 overflow-auto text-[var(--color-text-muted)]">
              {log.recent.map((r, i) => <li key={i}>{new Date(r.created_at).toLocaleString("pt-BR")} · <b>{r.event_name}</b> · {r.status}{r.status !== "sent" && r.detail ? ` — ${r.detail}` : ""}</li>)}
            </ul>
          )}
        </div>
      )}
      <p className="text-[11px] text-[var(--color-text-faint)]">Google Ads: ainda não há envio nativo. Use os webhooks de saída (Integrações › Webhooks) com o n8n para devolver conversões ao Google.</p>
    </div>
  );
}

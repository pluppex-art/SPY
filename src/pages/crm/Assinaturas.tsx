import { useCallback, useContext, useEffect, useMemo, useState } from "react";
import { createPortal } from "react-dom";
import { useLocation, useNavigate } from "react-router-dom";
import { toast } from "sonner";
import { CheckCircle2, Clock, Copy, Download, FileSignature, Plus, RefreshCw, Send, XCircle, Ban, PenLine, Settings2 } from "lucide-react";
import { HeaderSlotContext } from "../../components/ui/header-slot";
import { useAuth } from "../../contexts/AuthContext";
import { Button } from "../../components/ui/button";
import { Card } from "../../components/ui/card";
import { Badge } from "../../components/ui/badge";
import { EmptyState } from "../../components/ui/empty-state";
import { ConfirmModal } from "../../components/ui/modals/shared/ConfirmModal";
import { Table, TableHeader, TableBody, TableRow, TableHead, TableCell } from "../../components/ui/table";
import { FilterBar, FilterSearch, FilterSelect } from "../../components/ui/kpi-filter-card";
import { FinanceKpiFilter } from "../finance/components/FinanceKpiFilter";
import { NovaAssinatura, LinksAssinatura, useApiAssinaturas, botaoIcone as botao, type Documento, type PedidoAssinatura } from "./components/Assinaturas/NovaAssinatura";
import { normalizeText } from "../../lib/utils";
import { PadraoAssinatura } from "./components/Assinaturas/PadraoAssinatura";

const STATUS = {
  enviado: { rotulo: "Aguardando", variante: "secondary" },
  parcial: { rotulo: "Parcialmente assinado", variante: "warning" },
  concluido: { rotulo: "Assinado", variante: "success" },
  recusado: { rotulo: "Recusado", variante: "destructive" },
  cancelado: { rotulo: "Cancelado", variante: "destructive" },
} as const;

const dataBR = (iso?: string | null) => (iso ? new Date(iso).toLocaleDateString("pt-BR") : "—");

/** Aba "Assinaturas" da página de Propostas; o botão de novo envio vai para o cabeçalho da página. */
export function PainelAssinaturas() {
  const cabecalho = useContext(HeaderSlotContext);
  const { chamar, lerErro, activeTenantId } = useApiAssinaturas();
  const { user } = useAuth();
  const meuEmail = user?.email?.trim().toLowerCase();
  const location = useLocation();
  const navigate = useNavigate();
  const [documentos, setDocumentos] = useState<Documento[]>([]);
  const [configurado, setConfigurado] = useState(true);
  const [carregando, setCarregando] = useState(true);
  const [erroCarga, setErroCarga] = useState("");
  const [pedido, setPedido] = useState<PedidoAssinatura | null>(null);
  const [ocupado, setOcupado] = useState<string | null>(null);
  const [cancelar, setCancelar] = useState<string | null>(null);
  const [links, setLinks] = useState<Documento | null>(null);
  const [busca, setBusca] = useState("");
  const [status, setStatus] = useState("Todos");
  const [admin, setAdmin] = useState(false);
  const [padraoAberto, setPadraoAberto] = useState(false);

  const carregar = useCallback(async () => {
    if (!activeTenantId) return;
    setCarregando(true);
    setErroCarga("");
    try {
      const r = await chamar();
      if (!r.ok) { setErroCarga(await lerErro(r)); setDocumentos([]); return; }
      const d = await r.json();
      setConfigurado(d.configurado);
      setDocumentos(d.documentos);
    } catch {
      setErroCarga("Sem conexão com o servidor.");
    } finally {
      setCarregando(false);
    }
  }, [activeTenantId, chamar]);

  useEffect(() => { carregar(); }, [carregar]);
  useEffect(() => {
    setAdmin(false);
    if (activeTenantId) chamar("/padrao").then((r) => (r.ok ? r.json() : null)).then((d) => setAdmin(!!d?.admin)).catch(() => undefined);
  }, [activeTenantId, chamar]);

  // Vindo de "Enviar para assinatura" em um contrato ou proposta: abre o envio já preenchido.
  useEffect(() => {
    const d = (location.state as any)?.novo;
    if (!d) return;
    setPedido(d);
    navigate(location.pathname + location.search, { replace: true, state: null });
  }, [location.state, location.pathname, location.search, navigate]);

  const filtrados = useMemo(() => {
    const q = normalizeText(busca);
    return documentos.filter((d) => {
      if (status !== "Todos" && STATUS[d.status]?.rotulo !== status) return false;
      return !q || normalizeText(d.titulo).includes(q) || d.signatarios.some((s) => normalizeText(`${s.nome} ${s.email}`).includes(q));
    });
  }, [documentos, busca, status]);

  const conta = (...s: string[]) => filtrados.filter((d) => s.includes(d.status)).length;

  const trocar = (id: string, doc: Documento) => setDocumentos((l) => l.map((d) => (d.id === id ? { ...d, ...doc } : d)));

  const atualizar = async (d: Documento) => {
    setOcupado(d.id);
    try {
      const r = await chamar(`/${d.id}/atualizar`, { method: "POST" });
      if (!r.ok) return toast.error(await lerErro(r));
      trocar(d.id, await r.json());
      toast.success("Situação atualizada.");
    } finally { setOcupado(null); }
  };

  const baixar = async (d: Documento) => {
    setOcupado(d.id);
    try {
      const r = await chamar(`/${d.id}/arquivo`);
      if (!r.ok) return toast.error(await lerErro(r));
      const url = URL.createObjectURL(await r.blob());
      const a = document.createElement("a");
      a.href = url; a.download = `${d.titulo} (assinado).pdf`; a.click();
      URL.revokeObjectURL(url);
    } finally { setOcupado(null); }
  };

  const confirmarCancelamento = async () => {
    const id = cancelar;
    if (!id) return;
    const r = await chamar(`/${id}/cancelar`, { method: "POST" });
    if (!r.ok) return toast.error(await lerErro(r));
    trocar(id, await r.json());
    toast.success("Envio cancelado.");
  };


  return (
    <>
      {cabecalho && createPortal(
        <div className="flex items-center gap-2">
          {admin && (
            <Button size="lg" variant="outline" className="gap-2" onClick={() => setPadraoAberto(true)}>
              <Settings2 className="w-4 h-4" /> Padrões
            </Button>
          )}
          <Button size="lg" className="gap-2" onClick={() => setPedido({})} disabled={!configurado}>
            <Plus className="w-4 h-4" /> Nova assinatura
          </Button>
        </div>,
        cabecalho,
      )}
      <div className="space-y-6">
        <FinanceKpiFilter
          activeCount={(busca ? 1 : 0) + (status !== "Todos" ? 1 : 0)}
          onClear={() => { setBusca(""); setStatus("Todos"); }}
          kpis={[
            { label: "Documentos enviados", value: filtrados.length, icon: Send },
            { label: "Aguardando assinatura", value: conta("enviado", "parcial"), icon: Clock },
            { label: "Assinados", value: conta("concluido"), icon: CheckCircle2 },
            { label: "Recusados ou cancelados", value: conta("recusado", "cancelado"), icon: XCircle },
          ]}
        >
          <FilterBar>
            <FilterSearch value={busca} onChange={setBusca} placeholder="Buscar documento, nome ou e-mail..." />
            <FilterSelect icon={FileSignature} value={status} onChange={setStatus} options={Object.values(STATUS).map((s) => s.rotulo)} allLabel="Todas as situações" allValue="Todos" />
          </FilterBar>
        </FinanceKpiFilter>

        {!configurado && (
          <Card className="p-4 text-sm text-[var(--color-text-muted)]">
            A assinatura eletrônica ainda não foi ativada neste servidor. Assim que for ativada, o botão "Nova assinatura" libera.
          </Card>
        )}

        <Card className="overflow-hidden">
          {filtrados.length === 0 ? (
            <EmptyState
              icon={FileSignature}
              title={carregando ? "Carregando..." : erroCarga ? "Não foi possível carregar" : "Nenhum documento"}
              description={carregando ? "" : erroCarga || 'Clique em "Nova assinatura" para enviar o primeiro documento.'}
              className="border-none rounded-none"
            />
          ) : (
            <div className="overflow-x-auto">
              <Table className="whitespace-nowrap">
                <TableHeader>
                  <TableRow>
                    <TableHead>Documento</TableHead>
                    <TableHead>Quem assina</TableHead>
                    <TableHead>Situação</TableHead>
                    <TableHead>Enviado em</TableHead>
                    <TableHead>Assinado em</TableHead>
                    <TableHead className="text-right">Ações</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {filtrados.map((d) => {
                    const aberto = d.status === "enviado" || d.status === "parcial";
                    // A minha vez: sou um dos signatários e ainda não assinei.
                    const meu = aberto ? d.signatarios.find((s) => s.email.toLowerCase() === meuEmail && s.status !== "SIGNED" && s.signingUrl) : undefined;
                    return (
                      <TableRow key={d.id}>
                        <TableCell className="font-semibold text-[var(--color-text-primary)] max-w-[280px] truncate" title={d.titulo}>{d.titulo}</TableCell>
                        <TableCell className="text-xs text-[var(--color-text-muted)]">
                          {d.signatarios.map((s, i) => (
                            <div key={`${s.email}-${i}`} className="flex items-center gap-1.5" title={s.email}>
                              {s.status === "SIGNED" ? <CheckCircle2 className="w-3.5 h-3.5 text-success" aria-label="Assinou" /> : <Clock className="w-3.5 h-3.5" aria-label="Ainda não assinou" />}
                              {s.nome}
                            </div>
                          ))}
                        </TableCell>
                        <TableCell><Badge variant={STATUS[d.status]?.variante ?? "secondary"}>{STATUS[d.status]?.rotulo ?? d.status}</Badge></TableCell>
                        <TableCell className="text-xs text-[var(--color-text-muted)]">{dataBR(d.criado_em)}</TableCell>
                        <TableCell className="text-xs text-[var(--color-text-muted)]">{dataBR(d.concluido_em)}</TableCell>
                        <TableCell className="text-right">
                          <div className="flex items-center justify-end gap-1">
                            {meu && (
                              <a href={meu.signingUrl!} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-[var(--color-primary-blue)] text-white text-xs font-bold hover:brightness-110 transition">
                                <PenLine className="w-3.5 h-3.5" /> Assinar
                              </a>
                            )}
                            {aberto && <button className={botao} title="Links para assinar" onClick={() => setLinks(d)}><Copy className="w-3.5 h-3.5" /></button>}
                            <button className={botao} title="Atualizar situação" disabled={ocupado === d.id} onClick={() => atualizar(d)}><RefreshCw className={`w-3.5 h-3.5 ${ocupado === d.id ? "animate-spin" : ""}`} /></button>
                            {d.status === "concluido" && <button className={botao} title="Baixar PDF assinado" disabled={ocupado === d.id} onClick={() => baixar(d)}><Download className="w-3.5 h-3.5" /></button>}
                            {aberto && <button className={botao} title="Cancelar envio" onClick={() => setCancelar(d.id)}><Ban className="w-3.5 h-3.5" /></button>}
                          </div>
                        </TableCell>
                      </TableRow>
                    );
                  })}
                </TableBody>
              </Table>
            </div>
          )}
        </Card>
      </div>

      <NovaAssinatura pedido={pedido} onClose={() => setPedido(null)} onEnviado={(doc) => setDocumentos((l) => [doc, ...l])} />
      <LinksAssinatura documento={links} onClose={() => setLinks(null)} />
      <PadraoAssinatura aberto={padraoAberto} onClose={() => setPadraoAberto(false)} />

      <ConfirmModal
        isOpen={cancelar !== null}
        onClose={() => setCancelar(null)}
        onConfirm={confirmarCancelamento}
        title="Cancelar este envio?"
        message="Os links deixam de funcionar. Para assinar depois, será preciso enviar de novo."
        confirmText="Cancelar envio"
        cancelText="Voltar"
      />
    </>
  );
}

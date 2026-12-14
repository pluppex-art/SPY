import { useCallback, useEffect, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { toast } from "sonner";
import { Ban, CheckCircle2, Clock, Copy, Download, PenLine, RefreshCw } from "lucide-react";
import { useAuth } from "../../contexts/AuthContext";
import { Card } from "../../components/ui/card";
import { Badge } from "../../components/ui/badge";
import { ConfirmModal } from "../../components/ui/modals/shared/ConfirmModal";
import { Table, TableHeader, TableBody, TableRow, TableHead, TableCell } from "../../components/ui/table";
import { NovaAssinatura, LinksAssinatura, useApiAssinaturas, botaoIcone as botao, type Documento, type PedidoAssinatura } from "./components/Assinaturas/NovaAssinatura";
import { PadraoAssinatura } from "./components/Assinaturas/PadraoAssinatura";

const STATUS = {
  enviado: { rotulo: "Aguardando", variante: "secondary" },
  parcial: { rotulo: "Parcialmente assinado", variante: "warning" },
  concluido: { rotulo: "Assinado", variante: "success" },
  recusado: { rotulo: "Recusado", variante: "destructive" },
  cancelado: { rotulo: "Cancelado", variante: "destructive" },
} as const;

const dataBR = (iso?: string | null) => (iso ? new Date(iso).toLocaleDateString("pt-BR") : "—");

/** O documento deste contrato: enviado pelo próprio contrato ou pela proposta que o gerou. O mais novo que não foi cancelado. */
export function documentoDoContrato(documentos: Documento[], contrato: { id: string; proposalId?: string | null }): Documento | undefined {
  const dele = documentos.filter((d) => d.contrato_id === contrato.id || (!!contrato.proposalId && d.contrato_id === `proposta:${contrato.proposalId}`));
  return dele.find((d) => d.status !== "cancelado") ?? dele[0];
}

/** Documentos, ações e janelas de assinatura, para a aba "Contratos e Assinaturas". */
export function useAssinaturas() {
  const { chamar, lerErro, activeTenantId } = useApiAssinaturas();
  const { user } = useAuth();
  const meuEmail = user?.email?.trim().toLowerCase();
  const location = useLocation();
  const navigate = useNavigate();
  const [documentos, setDocumentos] = useState<Documento[]>([]);
  const [configurado, setConfigurado] = useState(true);
  const [erroCarga, setErroCarga] = useState("");
  const [pedido, setPedido] = useState<PedidoAssinatura | null>(null);
  const [ocupado, setOcupado] = useState<string | null>(null);
  const [cancelar, setCancelar] = useState<string | null>(null);
  const [links, setLinks] = useState<Documento | null>(null);
  const [admin, setAdmin] = useState(false);
  const [padraoAberto, setPadraoAberto] = useState(false);

  const carregar = useCallback(async () => {
    setDocumentos([]);
    setErroCarga("");
    if (!activeTenantId) return;
    try {
      const r = await chamar();
      if (!r.ok) return setErroCarga(await lerErro(r));
      const d = await r.json();
      setConfigurado(d.configurado);
      setDocumentos(d.documentos);
    } catch {
      setErroCarga("Sem conexão com o servidor.");
    }
  }, [activeTenantId, chamar, lerErro]);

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

  const acoes = (d: Documento) => {
    const aberto = d.status === "enviado" || d.status === "parcial";
    // A minha vez: sou um dos signatários e ainda não assinei.
    const meu = aberto ? d.signatarios.find((s) => s.email.toLowerCase() === meuEmail && s.status !== "SIGNED" && s.signingUrl) : undefined;
    return (
      <>
        {meu && (
          <a href={meu.signingUrl!} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-[var(--color-primary-blue)] text-white text-xs font-bold hover:brightness-110 transition">
            <PenLine className="w-3.5 h-3.5" /> Assinar
          </a>
        )}
        {aberto && <button className={botao} title="Links para assinar" onClick={() => setLinks(d)}><Copy className="w-3.5 h-3.5" /></button>}
        <button className={botao} title="Atualizar situação da assinatura" disabled={ocupado === d.id} onClick={() => atualizar(d)}><RefreshCw className={`w-3.5 h-3.5 ${ocupado === d.id ? "animate-spin" : ""}`} /></button>
        {d.status === "concluido" && <button className={botao} title="Baixar PDF assinado" disabled={ocupado === d.id} onClick={() => baixar(d)}><Download className="w-3.5 h-3.5" /></button>}
        {aberto && <button className={botao} title="Cancelar envio" onClick={() => setCancelar(d.id)}><Ban className="w-3.5 h-3.5" /></button>}
      </>
    );
  };

  const janelas = (
    <>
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

  return { documentos, configurado, erroCarga, admin, acoes, janelas, novaAssinatura: () => setPedido({}), abrirPadroes: () => setPadraoAberto(true) };
}

export function SituacaoAssinatura({ documento }: { documento: Documento }) {
  return <Badge variant={STATUS[documento.status]?.variante ?? "secondary"}>{STATUS[documento.status]?.rotulo ?? documento.status}</Badge>;
}

/** Documentos que não pertencem a nenhum contrato da lista acima (arquivo avulso, proposta ainda sem contrato, contrato fora do filtro). */
export function OutrosDocumentos({ documentos, acoes }: { documentos: Documento[]; acoes: (d: Documento) => React.ReactNode }) {
  if (!documentos.length) return null;
  return (
    <div className="space-y-2">
      <h3 className="text-sm font-bold text-[var(--color-text-primary)]">Outros documentos para assinatura</h3>
      <Card className="overflow-hidden">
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
              {documentos.map((d) => (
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
                  <TableCell><SituacaoAssinatura documento={d} /></TableCell>
                  <TableCell className="text-xs text-[var(--color-text-muted)]">{dataBR(d.criado_em)}</TableCell>
                  <TableCell className="text-xs text-[var(--color-text-muted)]">{dataBR(d.concluido_em)}</TableCell>
                  <TableCell className="text-right"><div className="flex items-center justify-end gap-1">{acoes(d)}</div></TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      </Card>
    </div>
  );
}

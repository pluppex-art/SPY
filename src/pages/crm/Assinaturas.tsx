import { useCallback, useContext, useEffect, useMemo, useState } from "react";
import { createPortal } from "react-dom";
import { useLocation, useNavigate } from "react-router-dom";
import { toast } from "sonner";
import { CheckCircle2, Clock, Copy, Download, Eye, FileSignature, MessageCircle, Plus, RefreshCw, Send, Trash2, XCircle, Ban } from "lucide-react";
import { HeaderSlotContext } from "../../components/ui/header-slot";
import { Button } from "../../components/ui/button";
import { Input } from "../../components/ui/input";
import { Card } from "../../components/ui/card";
import { Badge } from "../../components/ui/badge";
import { Modal } from "../../components/ui/modal";
import { EmptyState } from "../../components/ui/empty-state";
import { ConfirmModal } from "../../components/ui/modals/shared/ConfirmModal";
import { Table, TableHeader, TableBody, TableRow, TableHead, TableCell } from "../../components/ui/table";
import { FilterBar, FilterSearch, FilterSelect } from "../../components/ui/kpi-filter-card";
import { FinanceKpiFilter } from "../finance/components/FinanceKpiFilter";
import { apiFetch } from "../../lib/apiClient";
import { useAuth } from "../../contexts/AuthContext";
import { useData } from "../../contexts/DataContext";
import { FormContratoSpy, contratanteDe, contratoVazio, type Contrato, type ModeloContrato } from "./components/Assinaturas/FormContratoSpy";
import { normalizeText } from "../../lib/utils";

const MAX_PDF = 3 * 1024 * 1024;

type Pessoa = { nome: string; email: string; signingUrl?: string | null; status?: string; assinadoEm?: string | null };
type Documento = { id: string; titulo: string; status: keyof typeof STATUS; signatarios: Pessoa[]; criado_em: string; concluido_em?: string | null };
type Novo = { titulo: string; mensagem: string; contratoId?: string; arquivo: File | null; pessoas: { nome: string; email: string }[]; contrato: Contrato | null; meuModelo?: string; mensalidade?: number };

const STATUS = {
  enviado: { rotulo: "Aguardando", variante: "secondary" },
  parcial: { rotulo: "Parcialmente assinado", variante: "warning" },
  concluido: { rotulo: "Assinado", variante: "success" },
  recusado: { rotulo: "Recusado", variante: "destructive" },
  cancelado: { rotulo: "Cancelado", variante: "destructive" },
} as const;

const vazio = (): Novo => ({ titulo: "", mensagem: "", arquivo: null, pessoas: [{ nome: "", email: "" }], contrato: null });
const dataBR = (iso?: string | null) => (iso ? new Date(iso).toLocaleDateString("pt-BR") : "—");
const emBase64 = (f: Blob) =>
  new Promise<string>((ok, erro) => {
    const r = new FileReader();
    r.onload = () => ok(String(r.result).split(",")[1] ?? "");
    r.onerror = () => erro(r.error);
    r.readAsDataURL(f);
  });

/** Aba "Assinaturas" da página de Propostas; o botão de novo envio vai para o cabeçalho da página. */
export function PainelAssinaturas() {
  const cabecalho = useContext(HeaderSlotContext);
  const { activeTenantId, user } = useAuth();
  const { clienteBase } = useData();
  const [modelo, setModelo] = useState<ModeloContrato | null>(null);
  const [meus, setMeus] = useState<{ id: string; nome: string; podeExcluir: boolean }[]>([]);
  const [salvando, setSalvando] = useState(false);
  const eu = useMemo(() => ({ nome: user?.name ?? "", email: user?.email ?? "" }), [user]);
  const location = useLocation();
  const navigate = useNavigate();
  const [documentos, setDocumentos] = useState<Documento[]>([]);
  const [configurado, setConfigurado] = useState(true);
  const [carregando, setCarregando] = useState(true);
  const [erroCarga, setErroCarga] = useState("");
  const [novo, setNovo] = useState<Novo | null>(null);
  const [enviando, setEnviando] = useState(false);
  const [ocupado, setOcupado] = useState<string | null>(null);
  const [cancelar, setCancelar] = useState<string | null>(null);
  const [links, setLinks] = useState<Documento | null>(null);
  const [busca, setBusca] = useState("");
  const [status, setStatus] = useState("Todos");

  const chamar = useCallback(
    (caminho = "", init?: RequestInit) => apiFetch(`/api/assinaturas${caminho}?tenantId=${encodeURIComponent(activeTenantId ?? "")}`, init),
    [activeTenantId],
  );
  const lerErro = async (r: Response) => (await r.json().catch(() => null))?.error || "Não foi possível concluir. Tente de novo.";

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
    setModelo(null);
    setMeus([]);
    if (!activeTenantId) return;
    chamar("/modelos").then((r) => (r.ok ? r.json() : null)).then((d) => { setModelo(d?.modelos?.[0] ?? null); setMeus(d?.meus ?? []); }).catch(() => undefined);
  }, [activeTenantId, chamar]);

  // Vindo de "Enviar para assinatura" em um contrato: abre o envio já preenchido.
  useEffect(() => {
    const d = (location.state as any)?.novo;
    if (!d) return;
    setNovo({ titulo: d.titulo, mensagem: "", contratoId: d.contratoId, mensalidade: d.mensalidade, arquivo: d.arquivo ?? null, pessoas: [{ nome: d.nome ?? "", email: d.email ?? "" }], contrato: null });
    navigate(location.pathname + location.search, { replace: true, state: null });
  }, [location.state, location.pathname, location.search, navigate]);

  // Quem vende a licença do SPY usa o contrato timbrado no lugar do PDF genérico do contrato.
  const usarModelo = (base: Novo): Novo => {
    const cliente = (clienteBase as any[]).find((c) => c.name === base.pessoas[0]?.nome);
    const contratante = contratanteDe(cliente, base.pessoas[0]);
    return { ...base, titulo: base.titulo || "Contrato de licença do SPY", arquivo: null, meuModelo: undefined, contrato: contratoVazio(eu, contratante, base.mensalidade) };
  };
  useEffect(() => {
    if (modelo && novo?.contratoId && !novo.contrato) setNovo(usarModelo(novo));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [modelo, novo?.contratoId]);

  const filtrados = useMemo(() => {
    const q = normalizeText(busca);
    return documentos.filter((d) => {
      if (status !== "Todos" && STATUS[d.status]?.rotulo !== status) return false;
      return !q || normalizeText(d.titulo).includes(q) || d.signatarios.some((s) => normalizeText(`${s.nome} ${s.email}`).includes(q));
    });
  }, [documentos, busca, status]);

  const conta = (...s: string[]) => filtrados.filter((d) => s.includes(d.status)).length;

  const trocar = (id: string, doc: Documento) => setDocumentos((l) => l.map((d) => (d.id === id ? { ...d, ...doc } : d)));

  const enviar = async () => {
    if (!novo) return;
    const k = novo.contrato;
    if (!novo.titulo.trim()) return toast.error("Dê um título ao documento.");
    if (!k && !novo.meuModelo && !novo.arquivo) return toast.error("Escolha o arquivo em PDF ou Word.");
    if (!k && !novo.meuModelo && novo.arquivo!.size > MAX_PDF) return toast.error("O arquivo passa de 3 MB.");
    if (k && !k.contratante.razaoSocial.trim()) return toast.error("Informe a razão social do contratante.");
    const pessoas = k
      ? [k.contratada, { nome: k.contratante.responsavel || k.contratante.razaoSocial, email: k.contratante.email }, ...k.testemunhas.filter((t) => t.nome.trim() || t.email.trim())]
      : novo.pessoas.filter((p) => p.nome.trim() || p.email.trim());
    if (!pessoas.length || pessoas.some((p) => !p.nome.trim() || !p.email.includes("@"))) return toast.error("Preencha nome e e-mail de quem vai assinar.");
    setEnviando(true);
    try {
      const r = await chamar("", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          titulo: novo.titulo, mensagem: novo.mensagem, contratoId: novo.contratoId, signatarios: pessoas,
          ...(k
            ? { modelo: { contratante: k.contratante, data: k.data, valores: k.valores, clausulas: k.clausulas } }
            : novo.meuModelo
              ? { modeloProprioId: novo.meuModelo }
              : { arquivoBase64: await emBase64(novo.arquivo!), arquivoNome: novo.arquivo!.name }),
        }),
      });
      if (!r.ok) return toast.error(await lerErro(r));
      const doc: Documento = await r.json();
      doc.criado_em ??= new Date().toISOString();
      setDocumentos((l) => [doc, ...l]);
      setNovo(null);
      setLinks(doc);
      toast.success("Documento enviado. Cada pessoa recebe o link por e-mail.");
    } catch {
      toast.error("Sem conexão com o servidor.");
    } finally {
      setEnviando(false);
    }
  };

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


  const json = (corpo: unknown): RequestInit => ({ method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(corpo) });

  const abrirPdf = async (pedir: () => Promise<Response>) => {
    // A aba precisa abrir já no clique, senão o navegador bloqueia depois da espera.
    const aba = window.open("", "_blank");
    try {
      const r = await pedir();
      if (!r.ok) { aba?.close(); return toast.error(await lerErro(r)); }
      const url = URL.createObjectURL(await r.blob());
      if (aba) aba.location.href = url; else window.location.assign(url);
      setTimeout(() => URL.revokeObjectURL(url), 60_000);
    } catch {
      aba?.close();
      toast.error("Sem conexão com o servidor.");
    }
  };

  const verContrato = () => {
    const k = novo?.contrato;
    if (k) abrirPdf(() => chamar("/modelos/previa", json({ modelo: { contratante: k.contratante, data: k.data, valores: k.valores, clausulas: k.clausulas } })));
  };
  const verArquivo = () => {
    const f = novo?.arquivo;
    if (novo?.meuModelo) return abrirPdf(() => chamar(`/modelos/meus/${novo.meuModelo}/arquivo`));
    if (f) abrirPdf(async () => chamar("/converter", json({ arquivoBase64: await emBase64(f), arquivoNome: f.name })));
  };

  const salvarModelo = async () => {
    const f = novo?.arquivo;
    if (!novo || !f) return;
    if (!novo.titulo.trim()) return toast.error("Escreva o título: ele vira o nome do modelo.");
    if (f.size > MAX_PDF) return toast.error("O arquivo passa de 3 MB.");
    setSalvando(true);
    try {
      const r = await chamar("/modelos/meus", json({ nome: novo.titulo, arquivoBase64: await emBase64(f), arquivoNome: f.name }));
      if (!r.ok) return toast.error(await lerErro(r));
      const salvo = await r.json();
      setMeus((l) => [...l, salvo].sort((a, b) => a.nome.localeCompare(b.nome)));
      setNovo((n) => n && { ...n, meuModelo: salvo.id, arquivo: null });
      toast.success("Modelo salvo. Da próxima vez é só escolher.");
    } catch {
      toast.error("Sem conexão com o servidor.");
    } finally {
      setSalvando(false);
    }
  };

  const excluirModelo = async (id: string) => {
    if (!window.confirm("Excluir este modelo? Os documentos já enviados não mudam.")) return;
    const r = await chamar(`/modelos/meus/${id}`, { method: "DELETE" });
    if (!r.ok) return toast.error(await lerErro(r));
    setMeus((l) => l.filter((m) => m.id !== id));
    setNovo((n) => n && { ...n, meuModelo: undefined });
  };

  const copiar = async (texto: string) => {
    await navigator.clipboard.writeText(texto);
    toast.success("Link copiado.");
  };

  const mudarPessoa = (i: number, campo: "nome" | "email", valor: string) =>
    setNovo((n) => n && { ...n, pessoas: n.pessoas.map((p, j) => (j === i ? { ...p, [campo]: valor } : p)) });

  const botao = "p-2 bg-[var(--color-surface-sunken)] border border-[var(--color-border-subtle)] text-[var(--color-text-muted)] hover:text-accent hover:bg-accent/10 hover:border-accent/25 rounded-xl transition-colors disabled:opacity-50";

  return (
    <>
      {cabecalho && createPortal(
        <Button size="lg" className="gap-2" onClick={() => setNovo(vazio())} disabled={(!configurado || !!erroCarga) && !modelo}>
          <Plus className="w-4 h-4" /> Nova assinatura
        </Button>,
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
                    return (
                      <TableRow key={d.id}>
                        <TableCell className="font-semibold text-[var(--color-text-primary)] max-w-[280px] truncate" title={d.titulo}>{d.titulo}</TableCell>
                        <TableCell className="text-xs text-[var(--color-text-muted)]">
                          {d.signatarios.map((s) => (
                            <div key={s.email} className="flex items-center gap-1.5" title={s.email}>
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

      <Modal
        isOpen={!!novo}
        onClose={() => !enviando && setNovo(null)}
        closeOnBackdrop={false}
        title="Nova assinatura"
        maxWidth="max-w-2xl"
        footer={
          <>
            <Button variant="outline" onClick={() => setNovo(null)} disabled={enviando}>Voltar</Button>
            {novo?.contrato && <Button variant="outline" className="gap-2" onClick={verContrato}><Eye className="w-4 h-4" /> Ver contrato</Button>}
            <Button className="gap-2" onClick={enviar} disabled={enviando || !configurado || !!erroCarga}><Send className="w-4 h-4" /> {enviando ? "Enviando..." : "Enviar para assinatura"}</Button>
          </>
        }
      >
        {novo && (
          <div className="space-y-4">
            {modelo && (
              <div className="flex gap-2">
                <Button variant={novo.contrato ? "default" : "outline"} onClick={() => !novo.contrato && setNovo(usarModelo(novo))}>{modelo.nome}</Button>
                <Button variant={novo.contrato ? "outline" : "default"} onClick={() => setNovo({ ...novo, contrato: null })}>Meu documento</Button>
              </div>
            )}
            <label className="block text-xs font-bold text-[var(--color-text-muted)] space-y-1.5">
              <span>Título do documento</span>
              <Input value={novo.titulo} maxLength={150} onChange={(e) => setNovo({ ...novo, titulo: e.target.value })} placeholder="Contrato de prestação de serviços" />
            </label>
            {novo.contrato && modelo ? (
              <FormContratoSpy modelo={modelo} valor={novo.contrato} clientes={clienteBase as any[]} onChange={(contrato) => setNovo({ ...novo, contrato })} />
            ) : (
            <>
            <div className="space-y-1.5">
              {meus.length > 0 && (
                <label className="block text-xs font-bold text-[var(--color-text-muted)] space-y-1.5">
                  <span>Modelos da empresa</span>
                  <select
                    value={novo.meuModelo ?? ""}
                    onChange={(e) => setNovo({ ...novo, meuModelo: e.target.value || undefined, arquivo: null, titulo: novo.titulo || (meus.find((m) => m.id === e.target.value)?.nome ?? "") })}
                    className="h-10 w-full rounded-[var(--radius-control)] border border-[var(--color-border-default)] bg-[var(--color-surface-elevated)] px-3 text-sm font-normal text-[var(--color-text-primary)]"
                  >
                    <option value="">Anexar um arquivo novo</option>
                    {meus.map((m) => <option key={m.id} value={m.id}>{m.nome}</option>)}
                  </select>
                </label>
              )}
              {!novo.meuModelo && (
                <label className="block text-xs font-bold text-[var(--color-text-muted)] space-y-1.5">
                  <span>Arquivo em PDF ou Word (até 3 MB)</span>
                  <Input type="file" accept=".pdf,.doc,.docx,.odt" onChange={(e) => setNovo({ ...novo, arquivo: e.target.files?.[0] ?? null })} />
                </label>
              )}
              <div className="flex flex-wrap items-center gap-3">
                {(novo.arquivo || novo.meuModelo) && (
                  <button type="button" onClick={verArquivo} className="inline-flex items-center gap-1.5 text-xs font-bold text-[var(--color-primary-blue)]">
                    <Eye className="w-3.5 h-3.5" /> Conferir
                  </button>
                )}
                {novo.arquivo && (
                  <button type="button" onClick={salvarModelo} disabled={salvando} className="inline-flex items-center gap-1.5 text-xs font-bold text-[var(--color-primary-blue)] disabled:opacity-50">
                    <Plus className="w-3.5 h-3.5" /> {salvando ? "Salvando..." : "Salvar como modelo da empresa"}
                  </button>
                )}
                {meus.some((m) => m.id === novo.meuModelo && m.podeExcluir) && (
                  <button type="button" onClick={() => excluirModelo(novo.meuModelo!)} className="inline-flex items-center gap-1.5 text-xs font-bold text-danger">
                    <Trash2 className="w-3.5 h-3.5" /> Excluir modelo
                  </button>
                )}
              </div>
              <p className="text-xs text-[var(--color-text-faint)]">A folha de assinaturas é acrescentada no fim do documento automaticamente.</p>
            </div>
            <div className="space-y-2">
              <span className="block text-xs font-bold text-[var(--color-text-muted)]">Quem vai assinar</span>
              {novo.pessoas.map((p, i) => (
                <div key={i} className="flex flex-col sm:flex-row gap-2">
                  <Input aria-label="Nome" placeholder="Nome completo" value={p.nome} onChange={(e) => mudarPessoa(i, "nome", e.target.value)} />
                  <Input aria-label="E-mail" type="email" placeholder="email@cliente.com" value={p.email} onChange={(e) => mudarPessoa(i, "email", e.target.value)} />
                  {novo.pessoas.length > 1 && (
                    <button type="button" className={botao} title="Remover" onClick={() => setNovo({ ...novo, pessoas: novo.pessoas.filter((_, j) => j !== i) })}>
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              ))}
              {novo.pessoas.length < 10 && (
                <Button variant="outline" className="gap-2" onClick={() => setNovo({ ...novo, pessoas: [...novo.pessoas, { nome: "", email: "" }] })}>
                  <Plus className="w-4 h-4" /> Outra pessoa
                </Button>
              )}
            </div>
            </>
            )}
            <label className="block text-xs font-bold text-[var(--color-text-muted)] space-y-1.5">
              <span>Mensagem no e-mail (opcional)</span>
              <textarea
                rows={3}
                maxLength={1000}
                value={novo.mensagem}
                onChange={(e) => setNovo({ ...novo, mensagem: e.target.value })}
                className="w-full rounded-[var(--radius-control)] border border-[var(--color-border-default)] bg-[var(--color-surface-elevated)] px-3 py-2 text-sm font-normal text-[var(--color-text-primary)]"
              />
            </label>
          </div>
        )}
      </Modal>

      <Modal isOpen={!!links} onClose={() => setLinks(null)} title="Links para assinar" maxWidth="max-w-lg">
        <div className="space-y-3">
          <p className="text-sm text-[var(--color-text-muted)]">Cada pessoa já recebeu o link por e-mail. Se quiser, mande também por outro canal. O link é individual.</p>
          {links?.signatarios.map((s) => (
            <div key={s.email} className="flex items-center gap-2">
              <div className="flex-1 min-w-0">
                <div className="text-sm font-semibold text-[var(--color-text-primary)] truncate">{s.nome}</div>
                <div className="text-xs text-[var(--color-text-muted)] truncate">{s.status === "SIGNED" ? "Já assinou" : s.email}</div>
              </div>
              {s.signingUrl && s.status !== "SIGNED" && (
                <>
                  <button className={botao} title="Copiar link" onClick={() => copiar(s.signingUrl!)}><Copy className="w-3.5 h-3.5" /></button>
                  <a className={botao} title="Enviar pelo WhatsApp" target="_blank" rel="noopener noreferrer"
                    href={`https://wa.me/?text=${encodeURIComponent(`Olá ${s.nome}, segue o link para assinar "${links.titulo}": ${s.signingUrl}`)}`}>
                    <MessageCircle className="w-3.5 h-3.5" />
                  </a>
                </>
              )}
            </div>
          ))}
        </div>
      </Modal>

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

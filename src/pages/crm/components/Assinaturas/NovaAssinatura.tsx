import { useCallback, useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import { Copy, ExternalLink, Eye, MessageCircle, Plus, Send, Trash2 } from "lucide-react";
import { Button } from "../../../../components/ui/button";
import { Input } from "../../../../components/ui/input";
import { Modal } from "../../../../components/ui/modal";
import { apiFetch } from "../../../../lib/apiClient";
import { useAuth } from "../../../../contexts/AuthContext";
import { useData } from "../../../../contexts/DataContext";
import { mensagemDeAssinatura, telefoneWhatsApp } from "../../../../lib/mensagemAssinatura";
import { FormContratoSpy, contratanteDe, contratoVazio, type Contrato, type ModeloContrato } from "./FormContratoSpy";

const MAX_PDF = 3 * 1024 * 1024;

export type Pessoa = { nome: string; email: string; telefone?: string; signingUrl?: string | null; status?: string; assinadoEm?: string | null };
export type Documento = { id: string; titulo: string; contrato_id?: string | null; status: "enviado" | "parcial" | "concluido" | "recusado" | "cancelado"; signatarios: Pessoa[]; criado_em: string; concluido_em?: string | null; canal?: "whatsapp" | "email"; envios?: { email: string; enviado: boolean; motivo?: string }[] };
/** O que a tela que abre o envio já sabe; o resto a pessoa preenche. */
export type PedidoAssinatura = {
  titulo?: string; contratoId?: string; propostaId?: string; nome?: string; email?: string; telefone?: string; arquivo?: File | null;
  mensalidade?: number; meses?: number;
  /** Começa no contrato timbrado, quando a empresa tem um. */
  usarContrato?: boolean;
  /** Dados do cliente quando ele ainda não está na base de clientes. */
  cliente?: any; responsavel?: string;
  /** Valores do contrato tirados da proposta. */
  valores?: { usuarios?: number; vencimento?: number };
  /** O que a pessoa precisa conferir antes de enviar. */
  aviso?: string;
};
type Novo = Omit<PedidoAssinatura, "nome" | "email" | "telefone"> & { titulo: string; mensagem: string; arquivo: File | null; pessoas: { nome: string; email: string; telefone?: string }[]; canal: "whatsapp" | "email"; contrato: Contrato | null; meuModelo?: string };

export const botaoIcone = "p-2 bg-[var(--color-surface-sunken)] border border-[var(--color-border-subtle)] text-[var(--color-text-muted)] hover:text-accent hover:bg-accent/10 hover:border-accent/25 rounded-xl transition-colors disabled:opacity-50";

const emBase64 = (f: Blob) =>
  new Promise<string>((ok, erro) => {
    const r = new FileReader();
    r.onload = () => ok(String(r.result).split(",")[1] ?? "");
    r.onerror = () => erro(r.error);
    r.readAsDataURL(f);
  });

export function useApiAssinaturas() {
  const { activeTenantId } = useAuth();
  const chamar = useCallback(
    (caminho = "", init?: RequestInit) => apiFetch(`/api/assinaturas${caminho}?tenantId=${encodeURIComponent(activeTenantId ?? "")}`, init),
    [activeTenantId],
  );
  const lerErro = useCallback(async (r: Response): Promise<string> => (await r.json().catch(() => null))?.error || "Não foi possível concluir. Tente de novo.", []);
  return { chamar, lerErro, activeTenantId };
}

export function LinksAssinatura({ documento, onClose }: { documento: Documento | null; onClose: () => void }) {
  const copiar = async (texto: string) => {
    await navigator.clipboard.writeText(texto);
    toast.success("Link copiado.");
  };
  return (
      <Modal isOpen={!!documento} onClose={onClose} title="Links para assinar" maxWidth="max-w-lg">
        <div className="space-y-3">
          <p className="text-sm text-[var(--color-text-muted)]">Mande o link para quem ainda não recebeu. Cada pessoa tem o seu; você assina pelo botão de abrir.</p>
          {documento?.signatarios.map((s, i) => (
            <div key={`${s.email}-${i}`} className="flex items-center gap-2">
              <div className="flex-1 min-w-0">
                <div className="text-sm font-semibold text-[var(--color-text-primary)] truncate">{s.nome}</div>
                <div className="text-xs text-[var(--color-text-muted)] truncate">{s.status === "SIGNED" ? "Já assinou" : documento?.envios?.find((e) => e.email === s.email)?.enviado ? "Enviado no WhatsApp" : s.email}</div>
              </div>
              {s.signingUrl && s.status !== "SIGNED" && (
                <>
                  <a className={botaoIcone} title="Abrir e assinar" target="_blank" rel="noopener noreferrer" href={s.signingUrl}><ExternalLink className="w-3.5 h-3.5" /></a>
                  <button className={botaoIcone} title="Copiar link" onClick={() => copiar(s.signingUrl!)}><Copy className="w-3.5 h-3.5" /></button>
                  <a className={botaoIcone} title="Enviar pelo WhatsApp" target="_blank" rel="noopener noreferrer"
                    href={`https://wa.me/${s.telefone ?? ""}?text=${encodeURIComponent(mensagemDeAssinatura(s.nome, documento.titulo, s.signingUrl!))}`}>
                    <MessageCircle className="w-3.5 h-3.5" />
                  </a>
                </>
              )}
            </div>
          ))}
        </div>
      </Modal>
  );
}

/** Janela de envio para assinatura, usada na aba Contratos e Assinaturas e no cartão do cliente. */
export function NovaAssinatura({ pedido, onClose, onEnviado }: { pedido: PedidoAssinatura | null; onClose: () => void; onEnviado?: (d: Documento) => void }) {
  const { user } = useAuth();
  const { clienteBase } = useData();
  const { chamar, lerErro, activeTenantId } = useApiAssinaturas();
  const [modelo, setModelo] = useState<ModeloContrato | null>(null);
  const [meus, setMeus] = useState<{ id: string; nome: string; podeExcluir: boolean }[]>([]);
  const [novo, setNovo] = useState<Novo | null>(null);
  const [enviado, setEnviado] = useState<Documento | null>(null);
  const [enviando, setEnviando] = useState(false);
  const [salvando, setSalvando] = useState(false);
  const [padrao, setPadrao] = useState<{ mensagem: string; nome: string; podeAssinarPelaEmpresa: boolean } | null>(null);
  const [jaAssinado, setJaAssinado] = useState(true);
  const eu = useMemo(() => ({ nome: user?.name ?? "", email: user?.email ?? "" }), [user]);
  const botao = botaoIcone;
  const aberto = !!pedido;

  useEffect(() => {
    if (!pedido) return setNovo(null);
    const { nome, email, telefone, ...resto } = pedido;
    setNovo({ ...resto, titulo: pedido.titulo ?? "", mensagem: "", arquivo: pedido.arquivo ?? null, pessoas: [{ nome: nome ?? "", email: email ?? "", telefone: telefone ?? "" }], canal: "whatsapp", contrato: null });
  }, [pedido]);

  useEffect(() => {
    setModelo(null);
    setMeus([]);
    if (!activeTenantId || !aberto) return;
    setPadrao(null);
    setJaAssinado(true);
    chamar("/padrao").then((r) => (r.ok ? r.json() : null)).then(setPadrao).catch(() => undefined);
    chamar("/modelos").then((r) => (r.ok ? r.json() : null)).then((d) => { setModelo(d?.modelos?.[0] ?? null); setMeus(d?.meus ?? []); }).catch(() => undefined);
  }, [activeTenantId, aberto, chamar]);

  const assinarPelaEmpresa = !!padrao?.podeAssinarPelaEmpresa && jaAssinado;
  // A mensagem salva entra sozinha enquanto a pessoa não escreveu outra.
  useEffect(() => {
    if (padrao?.mensagem && novo && !novo.mensagem) setNovo({ ...novo, mensagem: padrao.mensagem });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [padrao, !!novo]);

  // Quem vende a licença do SPY usa o contrato timbrado no lugar do PDF genérico do contrato.
  const usarModelo = (base: Novo): Novo => {
    const cliente = base.cliente ?? (clienteBase as any[]).find((c) => c.name === base.pessoas[0]?.nome);
    const contratante = contratanteDe(cliente, base.pessoas[0]);
    if (base.responsavel) contratante.responsavel = base.responsavel;
    contratante.telefone ||= base.pessoas[0]?.telefone ?? "";
    const contrato = contratoVazio(eu, contratante, base.mensalidade);
    if (base.meses) contrato.valores.meses = String(base.meses);
    for (const [k, v] of Object.entries(base.valores ?? {})) contrato.valores[k as "usuarios" | "vencimento"] = String(v);
    return { ...base, titulo: base.titulo || "Contrato de licença do SPY", arquivo: null, meuModelo: undefined, contrato };
  };
  useEffect(() => {
    if (modelo && novo && (novo.contratoId || novo.usarContrato) && !novo.contrato) setNovo(usarModelo(novo));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [modelo, novo?.contratoId, novo?.usarContrato]);

  const enviar = async () => {
    if (!novo) return;
    const k = novo.contrato;
    if (!novo.titulo.trim()) return toast.error("Dê um título ao documento.");
    if (!k && !novo.meuModelo && !novo.arquivo) return toast.error("Escolha o arquivo em PDF ou Word.");
    if (!k && !novo.meuModelo && novo.arquivo!.size > MAX_PDF) return toast.error("O arquivo passa de 3 MB.");
    if (k && !k.contratante.razaoSocial.trim()) return toast.error("Informe a razão social do contratante.");
    const pessoas = k
      ? [k.contratada, { nome: k.contratante.responsavel || k.contratante.razaoSocial, email: k.contratante.email, telefone: k.contratante.telefone }, ...k.testemunhas.filter((t) => t.nome.trim() || t.email.trim())]
      : novo.pessoas.filter((p) => p.nome.trim() || p.email.trim());
    if (!pessoas.length || pessoas.some((p) => !p.nome.trim() || !p.email.includes("@"))) return toast.error("Preencha nome e e-mail de quem vai assinar.");
    if (novo.canal === "whatsapp" && !pessoas.some((p) => telefoneWhatsApp((p as Pessoa).telefone))) return toast.error("Informe o WhatsApp do cliente, com DDD.");
    setEnviando(true);
    try {
      const r = await chamar("", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          titulo: novo.titulo, mensagem: novo.mensagem, contratoId: novo.contratoId, propostaId: novo.propostaId, signatarios: pessoas, canal: novo.canal, assinarPelaEmpresa,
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
      setNovo(null);
      setEnviado(doc);
      onClose();
      onEnviado?.(doc);
      const falhou = doc.envios?.find((e) => !e.enviado);
      if (doc.canal !== "whatsapp") toast.success("Documento enviado. Cada pessoa recebe o link por e-mail.");
      else if (falhou) toast.warning(`Documento criado, mas não saiu sozinho: ${falhou.motivo}. Toque no ícone do WhatsApp para enviar.`);
      else toast.success("Link enviado pelo WhatsApp.");
    } catch {
      toast.error("Sem conexão com o servidor.");
    } finally {
      setEnviando(false);
    }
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
    if (k) abrirPdf(() => chamar("/modelos/previa", json({ assinarPelaEmpresa, modelo: { contratante: k.contratante, data: k.data, valores: k.valores, clausulas: k.clausulas } })));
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

  const mudarPessoa = (i: number, campo: "nome" | "email" | "telefone", valor: string) =>
    setNovo((n) => n && { ...n, pessoas: n.pessoas.map((p, j) => (j === i ? { ...p, [campo]: valor } : p)) });

  return (
    <>
      <Modal
        isOpen={!!novo}
        onClose={() => !enviando && onClose()}
        closeOnBackdrop={false}
        title="Nova assinatura"
        maxWidth="max-w-2xl"
        footer={
          <>
            <Button variant="outline" onClick={onClose} disabled={enviando}>Voltar</Button>
            {novo?.contrato && <Button variant="outline" className="gap-2" onClick={verContrato}><Eye className="w-4 h-4" /> Ver contrato</Button>}
            <Button className="gap-2" onClick={enviar} disabled={enviando}><Send className="w-4 h-4" /> {enviando ? "Enviando..." : "Enviar para assinatura"}</Button>
          </>
        }
      >
        {novo && (
          <div className="space-y-4">
            {novo.aviso && <p role="alert" className="rounded-[var(--radius-control)] border border-warning/40 bg-warning/10 px-3 py-2 text-xs text-[var(--color-text-primary)]">{novo.aviso}</p>}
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
                  <Input aria-label="WhatsApp" type="tel" placeholder="WhatsApp com DDD" value={p.telefone ?? ""} onChange={(e) => mudarPessoa(i, "telefone", e.target.value)} />
                  <Input aria-label="E-mail" type="email" placeholder="email@cliente.com" value={p.email} onChange={(e) => mudarPessoa(i, "email", e.target.value)} />
                  {novo.pessoas.length > 1 && (
                    <button type="button" className={botao} title="Remover" onClick={() => setNovo({ ...novo, pessoas: novo.pessoas.filter((_, j) => j !== i) })}>
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              ))}
              {novo.pessoas.length < 10 && (
                <Button variant="outline" className="gap-2" onClick={() => setNovo({ ...novo, pessoas: [...novo.pessoas, { nome: "", email: "", telefone: "" }] })}>
                  <Plus className="w-4 h-4" /> Outra pessoa
                </Button>
              )}
            </div>
            </>
            )}
            {padrao?.podeAssinarPelaEmpresa && (
              <label className="flex items-start gap-2 text-sm text-[var(--color-text-primary)]">
                <input type="checkbox" className="mt-1" checked={jaAssinado} onChange={(e) => setJaAssinado(e.target.checked)} />
                <span>Já enviar assinado pela empresa ({padrao.nome}). Só o cliente precisa assinar.</span>
              </label>
            )}
            <div className="space-y-1.5">
              <span className="block text-xs font-bold text-[var(--color-text-muted)]">Enviar por</span>
              <div className="flex gap-2">
                <Button type="button" className="gap-2" variant={novo.canal === "whatsapp" ? "default" : "outline"} onClick={() => setNovo({ ...novo, canal: "whatsapp" })}><MessageCircle className="w-4 h-4" /> WhatsApp</Button>
                <Button type="button" variant={novo.canal === "email" ? "default" : "outline"} onClick={() => setNovo({ ...novo, canal: "email" })}>E-mail</Button>
              </div>
            </div>
            <label className="block text-xs font-bold text-[var(--color-text-muted)] space-y-1.5">
              <span>Mensagem para o cliente (opcional)</span>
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
      <LinksAssinatura documento={enviado} onClose={() => setEnviado(null)} />
    </>
  );
}

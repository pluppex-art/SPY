import { useRef, useState } from "react";
import { CheckCircle2, ExternalLink, Loader2, Paperclip, Pencil, Receipt, Sparkles, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Card } from "../card";
import { supabase } from "../../../lib/supabase";
import { apiFetch } from "../../../lib/apiClient";
import { formatBRL, lerValorPositivo } from "../../../lib/dinheiro";
import { comComprovante, conferirComVenda, editarComprovante, lerComprovantes, semComprovante, type Comprovante } from "../../../lib/comprovantes";
import { idLancamentoDoGanho } from "../../../pages/finance/lib/ganho";
import { useAuth } from "../../../contexts/AuthContext";
import { useData } from "../../../contexts/DataContext";

/** Foto grande demais não cabe na leitura: reduz para até 1600 px (JPEG). PDF e imagem pequena seguem como vieram. */
async function prepararParaLer(arquivo: File): Promise<{ blob: Blob; mimeType: string }> {
  if (arquivo.type === "application/pdf" || arquivo.size <= 1_500_000) return { blob: arquivo, mimeType: arquivo.type };
  try {
    const bmp = await createImageBitmap(arquivo);
    const k = Math.min(1, 1600 / Math.max(bmp.width, bmp.height));
    const c = document.createElement("canvas");
    c.width = Math.round(bmp.width * k); c.height = Math.round(bmp.height * k);
    c.getContext("2d")!.drawImage(bmp, 0, 0, c.width, c.height);
    const blob: Blob | null = await new Promise((ok) => c.toBlob(ok, "image/jpeg", 0.85));
    if (blob) return { blob, mimeType: "image/jpeg" };
  } catch { /* segue com o original */ }
  return { blob: arquivo, mimeType: arquivo.type };
}

const paraBase64 = (blob: Blob) => new Promise<string>((ok, erro) => {
  const r = new FileReader();
  r.onload = () => ok(String(r.result).split(",")[1] ?? "");
  r.onerror = () => erro(r.error);
  r.readAsDataURL(blob);
});

/** Aba Comprovantes do negócio: anexa foto/PDF (ex.: recebido pelo WhatsApp), a IA lê o valor e liga à venda e ao histórico. */
export function ComprovantesSection({ lead, seller, updateLead }: { lead: any; seller?: string; updateLead: (id: string, dados: any) => unknown }) {
  const [abrindo, setAbrindo] = useState("");
  const [passo, setPasso] = useState<"" | "lendo" | "guardando">("");
  const entrada = useRef<HTMLInputElement>(null);
  const { activeTenantId } = useAuth();
  const { leads, financeEntries, financeAttachments, addFinanceAttachment, deleteFinanceAttachment, addLeadActivity } = useData() as any;
  const [editando, setEditando] = useState<number | null>(null);
  const [form, setForm] = useState({ valor: "", pagador: "", quando: "" });
  const [ocupado, setOcupado] = useState(false);
  const atual = (leads as any[]).find((l) => l.id === lead?.id) ?? lead;
  const lista = lerComprovantes(atual?.customFields);
  const valorVenda = lerValorPositivo(atual?.value);
  const conf = conferirComVenda(lista, valorVenda);

  const abrir = async (caminho: string) => {
    if (!supabase) return;
    const aba = window.open("", "_blank");
    if (aba) aba.opener = null;
    setAbrindo(caminho);
    const { data, error } = await supabase.storage.from("finance").createSignedUrl(caminho, 300);
    setAbrindo("");
    if (error || !data?.signedUrl) { aba?.close(); toast.error("Não foi possível abrir o comprovante."); return; }
    if (aba) aba.location.href = data.signedUrl; else window.location.assign(data.signedUrl);
  };

  /** Lê o que está no banco agora (o Assessor Secreto também grava aqui), aplica a mudança e salva. */
  const mudar = async (aplicar: (atuais: unknown) => Record<string, unknown>) => {
    if (!supabase || !lead?.id) return false;
    const { data, error } = await supabase.from("leads").select("customFields").eq("id", lead.id).maybeSingle();
    if (error || !data) { toast.error("Não foi possível salvar agora."); return false; }
    await updateLead(lead.id, { customFields: aplicar((data as any).customFields) });
    return true;
  };

  const comecarEdicao = (c: Comprovante) => {
    setEditando(c.indice);
    setForm({ valor: c.valor === null ? "" : c.valor.toFixed(2).replace(".", ","), pagador: c.pagador, quando: c.quando });
  };

  const salvarEdicao = async (c: Comprovante) => {
    setOcupado(true);
    const v = lerValorPositivo(form.valor);
    const ok = await mudar((atuais) => editarComprovante(atuais, c.indice, { valor: v > 0 ? v : null, pagador: form.pagador, quando: form.quando }));
    if (ok) {
      await addLeadActivity?.(lead.id, "Outro", "Comprovante editado", `${v > 0 ? formatBRL(v) : "valor não informado"}${form.pagador.trim() ? ` · ${form.pagador.trim()}` : ""}`, seller || "");
      setEditando(null);
      toast.success("Comprovante atualizado.");
    }
    setOcupado(false);
  };

  const apagar = async (c: Comprovante) => {
    if (!window.confirm(`Apagar este comprovante${c.valor ? ` (${formatBRL(c.valor)})` : ""}? Ele também sai do anexo da venda no Financeiro.`)) return;
    setOcupado(true);
    const ok = await mudar((atuais) => semComprovante(atuais, c.indice));
    if (ok) {
      if (c.caminho) {
        // anexo da venda no Financeiro e o arquivo guardado
        for (const a of ((financeAttachments as any[]) || []).filter((x) => x.storage_key === c.caminho)) await deleteFinanceAttachment?.(a.id);
        try { await supabase?.storage.from("finance").remove([c.caminho]); } catch { /* o registro já saiu; o arquivo solto não aparece em lugar nenhum */ }
      }
      await addLeadActivity?.(lead.id, "Outro", "Comprovante apagado", `${c.valor ? formatBRL(c.valor) : "valor não lido"}${c.pagador ? ` · ${c.pagador}` : ""}`, seller || "");
      toast.success("Comprovante apagado.");
    }
    setOcupado(false);
  };

  const enviar = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const arquivo = e.target.files?.[0];
    e.target.value = "";
    if (!arquivo || !supabase || !activeTenantId || !lead?.id) return;
    if (!/^(image\/(jpeg|png|webp)|application\/pdf)$/.test(arquivo.type)) { toast.error("Envie uma foto (JPG, PNG) ou um PDF."); return; }
    if (arquivo.size > 25 * 1024 * 1024) { toast.error("O arquivo passa de 25 MB."); return; }
    try {
      // 1) a IA lê o comprovante
      setPasso("lendo");
      let lido: { ehComprovante: boolean; valor: number | null; pagador: string; quando: string; estornado: boolean } | null = null;
      try {
        const { blob, mimeType } = await prepararParaLer(arquivo);
        const r = await apiFetch("/api/ai/ler-comprovante", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ base64: await paraBase64(blob), mimeType }) });
        if (r.ok) lido = await r.json();
      } catch { /* guarda o arquivo mesmo sem a leitura */ }
      if (lido && !lido.ehComprovante) { toast.error("Isso não parece um comprovante de pagamento."); return; }

      // 2) guarda o arquivo e liga ao negócio
      setPasso("guardando");
      const limpo = arquivo.name.normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^\w.\-]+/g, "_").slice(-80);
      const caminho = `${activeTenantId}/comprovantes/${lead.id}/${Date.now()}-${limpo}`;
      const { error: erroEnvio } = await supabase.storage.from("finance").upload(caminho, arquivo, { upsert: false });
      if (erroEnvio) throw erroEnvio;
      // Parte do que está no banco agora: o Assessor Secreto grava comprovantes neste mesmo campo.
      const { data, error } = await supabase.from("leads").select("customFields").eq("id", lead.id).maybeSingle();
      if (error || !data) throw error ?? new Error("negócio não encontrado");
      await updateLead(lead.id, { customFields: comComprovante((data as any).customFields, { path: caminho, valor: lido?.valor, pagador: lido?.pagador, quando: lido?.quando, estornado: lido?.estornado, nome: arquivo.name }) });

      // 3) histórico do negócio
      const valorTxt = lido?.valor ? formatBRL(lido.valor) : "valor não lido";
      await addLeadActivity?.(lead.id, "Outro", "Comprovante anexado", `${valorTxt}${lido?.pagador ? ` · pago por ${lido.pagador}` : ""}${lido?.estornado ? " · ESTORNADO" : ""} · ${arquivo.name}`, seller || "");

      // 4) a venda no Financeiro (quando já existe o lançamento do ganho): o arquivo vai junto
      const lancamento = (financeEntries as any[] | undefined)?.find((f) => f.id === idLancamentoDoGanho(lead.id));
      if (lancamento && addFinanceAttachment) {
        await addFinanceAttachment({ transacao_id: lancamento.id, nome_arquivo: arquivo.name, tamanho_bytes: arquivo.size, storage_key: caminho, url: caminho });
      }
      toast.success(lido?.valor ? `Comprovante guardado: ${formatBRL(lido.valor)}.` : "Comprovante guardado (não consegui ler o valor).");
    } catch (err: any) {
      toast.error(`Não foi possível guardar o comprovante: ${err?.message ?? "erro"}`);
    } finally {
      setPasso("");
    }
  };

  return (
    <div className="space-y-3">
      <Card className="p-3.5 bg-[var(--color-surface-elevated)] border border-[var(--color-border-default)] shadow-sm space-y-2.5">
        <div className="flex items-center justify-between gap-3">
          <div className="min-w-0">
            <h4 className="text-[10px] font-black uppercase tracking-wider text-[var(--color-text-muted)] flex items-center gap-1.5">
              <Receipt className="w-3.5 h-3.5 text-[var(--color-primary-blue)]" /> Comprovantes
            </h4>
            <p className="text-[11px] text-[var(--color-text-muted)] flex items-center gap-1 mt-0.5">
              <Sparkles className="w-3 h-3 shrink-0" /> Anexe a foto ou o PDF: o SPY lê o valor e registra no histórico e na venda.
            </p>
          </div>
          <input ref={entrada} type="file" accept="image/jpeg,image/png,image/webp,application/pdf" className="hidden" onChange={enviar} />
          <button type="button" disabled={!!passo} onClick={() => entrada.current?.click()}
            className="shrink-0 h-9 px-3.5 rounded-lg text-xs font-bold bg-[var(--color-primary-blue)] text-white flex items-center gap-1.5 cursor-pointer disabled:opacity-60">
            {passo ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Paperclip className="w-3.5 h-3.5" />}
            {passo === "lendo" ? "Lendo…" : passo === "guardando" ? "Guardando…" : "Anexar comprovante"}
          </button>
        </div>

        {valorVenda > 0 && (
          <div className="rounded-lg bg-[var(--color-surface-sunken)] px-3 py-2 text-[11px] flex flex-wrap items-center gap-x-4 gap-y-0.5">
            <span className="text-[var(--color-text-muted)]">Venda <b className="text-[var(--color-text-primary)]">{formatBRL(valorVenda)}</b></span>
            <span className="text-[var(--color-text-muted)]">Comprovado <b className="text-[var(--color-text-primary)]">{formatBRL(conf.comprovado)}</b></span>
            {conf.confere
              ? <span className="font-bold text-success flex items-center gap-1"><CheckCircle2 className="w-3.5 h-3.5" /> Confere com a venda</span>
              : lista.length > 0 && <span className="font-bold text-warning">Falta comprovar {formatBRL(conf.falta)}</span>}
          </div>
        )}
      </Card>

      {lista.length === 0 ? (
        <p className="text-xs text-[var(--color-text-muted)] px-1">Nenhum comprovante ainda.</p>
      ) : (
        <Card className="p-3.5 bg-[var(--color-surface-elevated)] border border-[var(--color-border-default)] shadow-sm">
          <ul className="divide-y divide-[var(--color-border-default)]">
            {lista.map((c) => (
              <li key={`${c.caminho}-${c.indice}`} className="py-2 first:pt-0 last:pb-0">
                {editando === c.indice ? (
                  <div className="space-y-2">
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                      {([["valor", "Valor (R$)"], ["pagador", "Quem pagou"], ["quando", "Data e hora"]] as const).map(([campo, rotulo]) => (
                        <label key={campo} className="text-[10px] font-bold uppercase tracking-wider text-[var(--color-text-muted)] space-y-1">
                          {rotulo}
                          <input value={form[campo]} onChange={(ev) => setForm((f) => ({ ...f, [campo]: ev.target.value }))} inputMode={campo === "valor" ? "decimal" : undefined}
                            className="w-full h-8 px-2 rounded-md text-xs normal-case font-normal bg-[var(--color-surface-sunken)] border border-[var(--color-border-default)] text-[var(--color-text-primary)]" />
                        </label>
                      ))}
                    </div>
                    <div className="flex justify-end gap-2">
                      <button type="button" disabled={ocupado} onClick={() => setEditando(null)} className="h-8 px-3 rounded-md text-[11px] font-bold border border-[var(--color-border-default)] text-[var(--color-text-secondary)] cursor-pointer">Cancelar</button>
                      <button type="button" disabled={ocupado} onClick={() => salvarEdicao(c)} className="h-8 px-3 rounded-md text-[11px] font-bold bg-[var(--color-primary-blue)] text-white cursor-pointer disabled:opacity-60">{ocupado ? "Salvando…" : "Salvar"}</button>
                    </div>
                  </div>
                ) : (
                  <div className="flex items-center justify-between gap-3">
                    <div className="min-w-0">
                      <p className={`text-sm font-bold text-[var(--color-text-primary)] ${c.estornado ? "line-through opacity-60" : ""}`}>
                        {c.valor === null ? "Valor não lido" : formatBRL(c.valor)}
                      </p>
                      <p className="text-[11px] text-[var(--color-text-muted)] truncate">{[c.estornado && "Estornado", c.quando, c.pagador].filter(Boolean).join(" · ")}</p>
                    </div>
                    <div className="shrink-0 flex items-center gap-3">
                      {c.caminho ? (
                        <button type="button" disabled={abrindo === c.caminho} onClick={() => abrir(c.caminho)} className="text-[11px] font-bold text-[var(--color-primary-blue)] hover:underline cursor-pointer disabled:opacity-60 flex items-center gap-1">
                          <ExternalLink className="w-3 h-3" /> Abrir
                        </button>
                      ) : <span className="text-[11px] text-[var(--color-text-muted)]">Arquivo não guardado</span>}
                      <button type="button" disabled={ocupado} onClick={() => comecarEdicao(c)} aria-label="Editar comprovante" title="Editar" className="text-[var(--color-text-muted)] hover:text-[var(--color-primary-blue)] cursor-pointer"><Pencil className="w-3.5 h-3.5" /></button>
                      <button type="button" disabled={ocupado} onClick={() => apagar(c)} aria-label="Apagar comprovante" title="Apagar" className="text-[var(--color-text-muted)] hover:text-error cursor-pointer"><Trash2 className="w-3.5 h-3.5" /></button>
                    </div>
                  </div>
                )}
              </li>
            ))}
          </ul>
        </Card>
      )}
    </div>
  );
}

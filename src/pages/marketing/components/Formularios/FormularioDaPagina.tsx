import { useEffect, useRef, useState } from "react";
import { ExternalLink, Loader2, ShieldCheck } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "../../../../lib/supabase";
import { useData } from "../../../../contexts/DataContext";
import { normalizarCampos, type CampoForm } from "../../../../lib/formularioCampos";
import { camposDoHtml, montarDocumento } from "../../../../lib/paginaHtml";

const TIPO: Record<string, string> = { texto: "Texto curto", longo: "Texto longo", email: "E-mail", telefone: "Telefone/WhatsApp", numero: "Número", opcoes: "Escolha uma opção" };

/** Formulário que faz parte de uma landing page: mostra os campos e a página reais (nada de tela de exemplo). */
export function FormularioDaPagina({ form }: { form: { id: string; name: string; previewUrl: string; campos?: any[] } }) {
  const idPagina = form.id.replace(/^lp_/, "");
  const [pg, setPg] = useState<any | null>(null);
  const [falha, setFalha] = useState("");
  const [trocando, setTrocando] = useState(false);
  const [versao, setVersao] = useState(0);
  const frame = useRef<HTMLIFrameElement>(null);
  const { marketingForms, setMarketingForms, marketingLandingPages, setMarketingLandingPages } = useData();

  useEffect(() => {
    let vivo = true;
    fetch(`/api/public/lp/${encodeURIComponent(idPagina)}?contar=0`).then(async (r) => { const j = await r.json().catch(() => ({})); if (!r.ok) throw new Error(j?.error || "Não foi possível abrir a página."); return j; })
      .then((j) => vivo && setPg(j)).catch((e) => vivo && setFalha(e.message));
    return () => { vivo = false; };
  }, [idPagina, versao]);

  // Aqui o formulário é só para conferir: o envio é recusado com um aviso, nada é gravado.
  useEffect(() => {
    const ouvir = (ev: MessageEvent) => {
      if (ev.source !== frame.current?.contentWindow || ev.data?.spyLP !== 1 || ev.data?.tipo !== "envio") return;
      frame.current?.contentWindow?.postMessage({ spyLP: 1, tipo: "erro", mensagem: "Prévia: nada foi enviado. Os leads reais chegam pela página publicada." }, "*");
    };
    window.addEventListener("message", ouvir);
    return () => window.removeEventListener("message", ouvir);
  }, []);

  // Os campos vêm da própria página (o que está nela agora); o cadastro do formulário é só o plano B.
  const campos: CampoForm[] = pg?.formulario?.campos?.length ? pg.formulario.campos : pg?.html ? camposDoHtml(pg.html) : pg ? normalizarCampos(pg.campos) : normalizarCampos(form.campos);

  const controla = pg?.formSistema === true;

  /** Volta a valer o formulário que veio dentro do HTML (o controle é ligado ao salvar em Perguntas). */
  const voltarAoOriginal = async () => {
    if (!supabase) return;
    setTrocando(true);
    try {
      const { data: atual, error: e0 } = await supabase.from("marketing_landing_pages").select("conteudo").eq("id", idPagina).maybeSingle();
      if (e0 || !atual) throw new Error(e0?.message || "Página não encontrada.");
      const conteudo = { ...(atual.conteudo || {}), formSistema: false };
      const [a, b] = await Promise.all([
        supabase.from("marketing_forms").update({ hospedado: false }).eq("id", form.id),
        supabase.from("marketing_landing_pages").update({ conteudo }).eq("id", idPagina),
      ]);
      if (a.error || b.error) throw new Error((a.error || b.error)!.message);
      setMarketingForms((marketingForms || []).map((f: any) => (f.id === form.id ? { ...f, hospedado: false } : f)));
      setMarketingLandingPages((marketingLandingPages || []).map((p: any) => (p.id === idPagina ? { ...p, conteudo } : p)));
      setVersao((v) => v + 1);
      toast.success("Voltou a usar o formulário que veio na página.");
    } catch (e: any) { toast.error(`Não foi possível alterar: ${e?.message || "erro"}`); }
    setTrocando(false);
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2 p-3 rounded-2xl border border-[var(--color-border-default)] bg-[var(--color-surface-sunken)]">
        <p className="text-xs text-[var(--color-text-muted)]">Este formulário é o da página <b>{pg?.nome || form.name.replace(/^Formulário — /, "")}</b>. {controla ? "Vale o que está na aba Campos e botão." : "Para mudar os campos ou o botão, use a aba Campos e botão."}{controla && <> <button type="button" onClick={voltarAoOriginal} disabled={trocando} className="underline font-bold text-orange-500 disabled:opacity-50">Voltar ao formulário original</button></>}</p>
        <a href={`${form.previewUrl.startsWith("http") ? form.previewUrl : `https://${form.previewUrl}`}${form.previewUrl.includes("?") ? "&" : "?"}previa=1`} target="_blank" rel="noopener noreferrer" className="text-[11px] font-bold text-orange-500 hover:underline inline-flex items-center gap-1">
          Abrir a página em modo prévia <ExternalLink className="w-3 h-3" />
        </a>
      </div>

      <div className="rounded-2xl border border-[var(--color-border-default)] bg-[var(--color-surface-elevated)] p-4">
        <p className="text-[10px] font-black uppercase tracking-widest text-[var(--color-text-muted)] mb-3">Campos que a página pede ({campos.length})</p>
        {campos.length === 0 ? <p className="text-xs text-[var(--color-text-muted)]">{pg ? "A página não tem campos de formulário." : "Carregando…"}</p> : (
          <ul className="divide-y divide-white/5">
            {campos.map((c) => (
              <li key={c.id} className="py-2.5 flex flex-wrap items-center gap-x-3 gap-y-1">
                <span className="text-sm font-semibold text-[var(--color-text-primary)]">{c.label}</span>
                <span className="text-[10px] font-black uppercase tracking-wider px-2 py-0.5 rounded bg-white/5 text-[var(--color-text-muted)]">{TIPO[c.tipo] || c.tipo}</span>
                {c.obrigatorio && <span className="text-[10px] font-black uppercase tracking-wider text-rose-500">Obrigatório</span>}
                {c.tipo === "opcoes" && c.opcoes?.length ? <span className="text-xs text-[var(--color-text-muted)]">{c.opcoes.join(" · ")}</span> : null}
              </li>
            ))}
          </ul>
        )}
      </div>

      {falha && <p className="text-xs text-amber-400 p-3 rounded-xl border border-amber-500/20 bg-amber-500/5">{falha} A página precisa estar Online para aparecer aqui.</p>}
      {!pg && !falha && <div className="flex justify-center py-10"><Loader2 className="w-5 h-5 animate-spin text-[var(--color-text-muted)]" /></div>}
      {pg?.html && (
        <div className="rounded-2xl overflow-hidden border border-[var(--color-border-default)]">
          <div className="flex items-center gap-2 px-4 py-2 bg-[var(--color-surface-sunken)] border-b border-[var(--color-border-default)] text-[10px] text-[var(--color-text-muted)]"><ShieldCheck className="w-3.5 h-3.5" /> Prévia da página como ela está no ar. Nada é enviado nem contado.</div>
          <iframe key={versao} ref={frame} title={form.name} srcDoc={montarDocumento(pg.html, { videoUrl: pg.videoUrl, pdfUrl: pg.pdfUrl, formulario: pg.formulario })} sandbox="allow-scripts allow-forms" className="w-full bg-white" style={{ height: "620px", border: "none" }} />
        </div>
      )}
    </div>
  );
}

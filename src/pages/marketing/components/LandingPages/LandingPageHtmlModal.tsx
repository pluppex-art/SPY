import { useEffect, useRef, useState } from "react";
import { FileUp, ImagePlus, Loader2, Sparkles, Wand2 } from "lucide-react";
import { toast } from "sonner";
import { Modal } from "../../../../components/ui/modal";
import { Button } from "../../../../components/ui/button";
import { confirmDialog } from "../../../../components/ui/confirm-dialog";
import { apiFetch } from "../../../../lib/apiClient";
import { supabase } from "../../../../lib/supabase";
import { useAuth } from "../../../../contexts/AuthContext";
import { CONTEUDO_LP_PADRAO, HTML_LP_MAX, normalizarConteudoLP, whatsappValido, type ConteudoLP } from "../../../../lib/paginaLP";
import { faviconDoHtml, linksDaCasa, temFormulario, tituloDoHtml } from "../../../../lib/paginaHtml";
import { campoInput } from "../Formularios/CamposLista";
import { EditorDePartes } from "./EditorDePartes";
import { FunilDosLeads } from "./FunilDosLeads";
import { EventosDePagamento } from "./EventosDePagamento";
import { EnderecoPagina, type EstadoEndereco } from "./EnderecoPagina";
import { gerarSlug } from "../../../../lib/slugLP";
import { montarDocumento } from "../../../../lib/paginaHtml";
import { imagensQueNaoAbrem } from "../../../../lib/imagensDaPagina";

const rotulo = "text-[10px] font-bold text-slate-400 uppercase tracking-wider";

interface Props {
  isOpen: boolean;
  onClose: () => void;
  /** Página em edição (já em HTML); null = criar nova. */
  pagina: { id: string; name: string; conteudo?: any } | null;
  onSalvar: (dados: { id: string; nome: string; conteudo: ConteudoLP }) => Promise<boolean>;
  /** Usar o modelo simples já pronto (título, vantagens e formulário) em vez de IA ou HTML. */
  onModeloPronto?: () => void;
}

const REGRA_MIDIA = {
  video: { pasta: "paginas", tipos: ["video/mp4", "video/webm"], maxMb: 200, formato: "Envie o vídeo em MP4 ou WebM.", grande: "Para vídeos maiores, publique no YouTube ou Vimeo e cole o link." },
  pdf: { pasta: "products", tipos: ["application/pdf"], maxMb: 25, formato: "Envie um arquivo PDF.", grande: "Reduza o PDF ou cole o link de onde ele está." },
};

const lerArquivo = (f: File) => new Promise<string>((ok, no) => { const r = new FileReader(); r.onload = () => ok(String(r.result || "")); r.onerror = () => no(new Error("Não foi possível ler o arquivo.")); r.readAsText(f); });

/** Landing page em HTML próprio: criada pela IA a partir de uma descrição ou importada de arquivo. Fica no ar em /p/<id>, isolada, e cada envio vira lead. */
export function LandingPageHtmlModal({ isOpen, onClose, pagina, onSalvar, onModeloPronto }: Props) {
  const [id, setId] = useState("");
  const [nome, setNome] = useState("");
  const [modo, setModo] = useState<"ia" | "arquivo">("ia");
  const [pedido, setPedido] = useState("");
  const [ajuste, setAjuste] = useState("");
  const [html, setHtml] = useState("");
  const [obrigado, setObrigado] = useState("");
  const [slug, setSlug] = useState("");
  const [slugAuto, setSlugAuto] = useState(true);
  const [empresaSlug, setEmpresaSlug] = useState("");
  const [estadoSlug, setEstadoSlug] = useState<EstadoEndereco>("vazio");
  const [videoUrl, setVideoUrl] = useState("");
  const [pdfUrl, setPdfUrl] = useState("");
  const [whatsapp, setWhatsapp] = useState("");
  const [funilId, setFunilId] = useState("");
  const [funilEtapa, setFunilEtapa] = useState(0);
  const [webhookToken, setWebhookToken] = useState("");
  const [eventos, setEventos] = useState<ConteudoLP["eventos"]>({});
  const [favicon, setFavicon] = useState("");
  const [enviandoIcone, setEnviandoIcone] = useState(false);
  const { activeTenantId } = useAuth();
  const arqIcone = useRef<HTMLInputElement>(null);
  const [enviando, setEnviando] = useState<"" | "video" | "pdf">("");
  const arqVideo = useRef<HTMLInputElement>(null);
  const arqPdf = useRef<HTMLInputElement>(null);
  const [gerando, setGerando] = useState(false);
  const [salvando, setSalvando] = useState(false);
  const arqPagina = useRef<HTMLInputElement>(null);
  const arqObrigado = useRef<HTMLInputElement>(null);
  // Página que já existe abre direto no editor; as configurações e a troca de arquivo ficam em abas próprias.
  const [aba, setAba] = useState<"editar" | "config" | "origem">("origem");
  const [alvo, setAlvo] = useState<"pagina" | "obrigado">("pagina");
  const [previa, setPrevia] = useState({ html: "", obrigado: "" });
  const [formulario, setFormulario] = useState<any>(null);
  const salvo = useRef({ html: "", obrigado: "" });
  const [codigo, setCodigo] = useState(false);

  useEffect(() => {
    if (!isOpen) return;
    const c = normalizarConteudoLP(pagina?.conteudo);
    setId(pagina?.id ?? crypto.randomUUID());
    setNome(pagina?.name ?? "");
    setHtml(pagina ? c.html : ""); setObrigado(pagina ? c.htmlObrigado : "");
    setSlug(c.slug); setEmpresaSlug(c.empresaSlug); setSlugAuto(!c.slug); setVideoUrl(c.videoUrl); setPdfUrl(c.pdfUrl); setWhatsapp(c.whatsapp); setFavicon(c.favicon); setFunilId(c.funilId); setFunilEtapa(c.funilEtapa); setWebhookToken(c.webhookToken); setEventos(c.eventos);
    setPedido(""); setAjuste(""); setGerando(false); setSalvando(false);
    setModo(pagina ? "arquivo" : "ia");
    salvo.current = { html: pagina ? c.html : "", obrigado: pagina ? c.htmlObrigado : "" };
    setPrevia(salvo.current); setAlvo("pagina"); setAba(pagina && c.html ? "editar" : "origem"); setFormulario(null); setCodigo(false);
    // Se as perguntas são controladas pelo sistema, a prévia mostra o formulário que o visitante realmente vê.
    if (pagina && c.formSistema) fetch(`/api/public/lp/${encodeURIComponent(pagina.id)}?contar=0`).then((r) => r.json()).then((j) => setFormulario(j?.formulario ?? null)).catch(() => {});
  }, [isOpen, pagina]);

  useEffect(() => { const t = setTimeout(() => setPrevia({ html, obrigado }), 500); return () => clearTimeout(t); }, [html, obrigado]);

  const atual = alvo === "pagina" ? html : obrigado;
  const setAtual = alvo === "pagina" ? setHtml : setObrigado;
  const mudou = html !== salvo.current.html || obrigado !== salvo.current.obrigado;

  const fechar = async () => {
    if (mudou && !(await confirmDialog({ title: "Sair sem salvar?", description: "As mudanças feitas na página serão perdidas." }))) return;
    onClose();
  };

  const gerar = async (comAjuste: boolean) => {
    setGerando(true);
    try {
      const r = await apiFetch("/api/ai/gerar-landing", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(comAjuste ? { prompt: pedido || nome || "Página de captação", htmlAnterior: atual, ajuste } : { prompt: pedido }) });
      const j = await r.json().catch(() => ({}));
      if (r.status === 504) { toast.error("A IA demorou demais para responder. Peça um ajuste menor ou tente de novo."); setGerando(false); return; }
      if (!r.ok) { toast.error(j?.mensagem || (j?.error === "sem_saldo" ? "O saldo de IA da empresa acabou." : j?.error) || "Não foi possível criar a página agora."); setGerando(false); return; }
      if (comAjuste) setAtual(j.html);
      else { setHtml(j.html); setObrigado(j.htmlObrigado || ""); setAlvo("pagina"); setAba("editar"); }
      if (!nome.trim() && j.titulo) setNome(j.titulo);
      if (comAjuste) setAjuste("");
    } catch { toast.error("Sem conexão. Tente de novo."); }
    setGerando(false);
  };

  /** Capta contato quem tem formulário ou leva, por um botão, a outra página da empresa que tem. */
  const capta = async (t: string) => {
    if (temFormulario(t)) return true;
    const destinos = linksDaCasa(t);
    if (!destinos.length || !supabase || !activeTenantId) return false;
    const { data } = await supabase.from("marketing_landing_pages").select("html:conteudo->>html").eq("tenant_id", activeTenantId).is("deleted_at", null).in("conteudo->>slug", destinos);
    return ((data ?? []) as { html: string | null }[]).some((p) => temFormulario(p.html ?? ""));
  };

  const importar = async (f: File | undefined, destino: "pagina" | "obrigado") => {
    if (!f) return;
    if (f.size > HTML_LP_MAX) { toast.error("O arquivo passa de 300 KB. Tire imagens embutidas e use endereços https."); return; }
    try {
      const t = await lerArquivo(f);
      if (destino === "pagina") { if (!(await capta(t))) { toast.error("Esta página não tem formulário nem botão para uma página sua que tenha, então não captaria nenhum contato."); return; } setHtml(t); if (!nome.trim()) setNome(tituloDoHtml(t)); setAlvo("pagina"); }
      else { setObrigado(t); setAlvo("obrigado"); }
      setAba("editar");
    } catch (e: any) { toast.error(e.message); }
  };

  const enviarIcone = async (file: File) => {
    if (!supabase || !activeTenantId) return;
    if (!["image/png", "image/jpeg", "image/webp"].includes(file.type)) { toast.error("Use PNG, JPG ou WebP."); return; }
    if (file.size > 1024 * 1024) { toast.error("O ícone passa de 1 MB."); return; }
    setEnviandoIcone(true);
    try {
      const seguro = file.name.normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-zA-Z0-9._-]+/g, "_").slice(-60);
      const path = `${activeTenantId}/lp/${id}/icone-${Date.now()}-${seguro}`;
      const { error } = await supabase.storage.from("products").upload(path, file, { contentType: file.type });
      if (error) throw error;
      setFavicon(supabase.storage.from("products").getPublicUrl(path).data.publicUrl);
    } catch (e: any) { toast.error(`Não foi possível enviar o ícone: ${e?.message || "erro"}`); }
    setEnviandoIcone(false);
    if (arqIcone.current) arqIcone.current.value = "";
  };

  /** Sobe o vídeo ou o PDF do computador e coloca o link público no campo. Vale depois de salvar a página. */
  const enviarMidia = async (file: File | undefined, tipo: "video" | "pdf") => {
    if (!file || !supabase || !activeTenantId) return;
    const regra = REGRA_MIDIA[tipo];
    if (!regra.tipos.includes(file.type)) { toast.error(regra.formato); return; }
    if (file.size > regra.maxMb * 1024 * 1024) { toast.error(`O arquivo passa de ${regra.maxMb} MB. ${regra.grande}`); return; }
    setEnviando(tipo);
    try {
      const seguro = file.name.normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-zA-Z0-9._-]+/g, "_").slice(-60);
      const path = `${activeTenantId}/lp/${id}/${Date.now()}-${seguro}`;
      const { error } = await supabase.storage.from(regra.pasta).upload(path, file, { contentType: file.type });
      if (error) throw error;
      const url = supabase.storage.from(regra.pasta).getPublicUrl(path).data.publicUrl;
      (tipo === "video" ? setVideoUrl : setPdfUrl)(url);
      toast.success(`${tipo === "video" ? "Vídeo" : "PDF"} enviado. Salve a página para ele aparecer no site.`);
    } catch (e: any) { toast.error(/maximum allowed size|too large/i.test(e?.message || "") ? "O armazenamento recusou o tamanho: o limite geral do Supabase precisa ser aumentado (Storage › Settings)." : `Não foi possível enviar: ${e?.message || "erro"}`); }
    setEnviando("");
  };

  const enviarImagemDaPagina = async (file: File): Promise<string | null> => {
    if (!supabase || !activeTenantId) return null;
    if (!["image/png", "image/jpeg", "image/webp"].includes(file.type)) { toast.error("Use PNG, JPG ou WebP."); return null; }
    if (file.size > 5 * 1024 * 1024) { toast.error("A imagem passa de 5 MB."); return null; }
    try {
      const seguro = file.name.normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-zA-Z0-9._-]+/g, "_").slice(-60);
      const path = `${activeTenantId}/lp/${id}/${Date.now()}-${seguro}`;
      const { error } = await supabase.storage.from("products").upload(path, file, { contentType: file.type });
      if (error) throw error;
      return supabase.storage.from("products").getPublicUrl(path).data.publicUrl;
    } catch (e: any) { toast.error(`Não foi possível enviar a imagem: ${e?.message || "erro"}`); return null; }
  };

  const salvar = async () => {
    if (!html.trim()) { toast.error("Crie ou envie a página antes de publicar."); return; }
    if (!(await capta(html))) { toast.error("A página principal precisa de um formulário (<form>) ou de um botão que leve a uma página sua com formulário."); setAba("editar"); setAlvo("pagina"); return; }
    if (html.length > HTML_LP_MAX || obrigado.length > HTML_LP_MAX) { toast.error("O HTML passa de 300 KB."); return; }
    // Endereço que não mudou já é desta página: não depende da conferência para salvar.
    if (slug && slug !== normalizarConteudoLP(pagina?.conteudo).slug && estadoSlug !== "livre") { toast.error(estadoSlug === "conferindo" ? "Aguarde a conferência do endereço." : "Escolha outro endereço para a página."); return; }
    if (videoUrl.trim() && !/^https:\/\//i.test(videoUrl.trim())) { toast.error("O link do vídeo precisa começar com https://"); return; }
    if (pdfUrl.trim() && !/^https:\/\//i.test(pdfUrl.trim())) { toast.error("O link do PDF precisa começar com https://"); return; }
    if (whatsapp.trim() && !whatsappValido(whatsapp)) { toast.error("Confira o WhatsApp: informe o DDD e o número, por exemplo (63) 99999-0000."); return; }
    setSalvando(true);
    const quebradas = await imagensQueNaoAbrem([html, obrigado]);
    if (quebradas.length) {
      setSalvando(false);
      const nomes = quebradas.map((u) => u.split("?")[0].split("/").pop() || u).join(", ");
      toast.error(`Não salvei: ${quebradas.length === 1 ? "uma imagem não abre" : `${quebradas.length} imagens não abrem`} (${nomes}). Em "Editar página", use "Trocar" para enviar o arquivo.`, { duration: 12_000 });
      setAba("editar");
      return;
    }
    const ok = await onSalvar({ id, nome: nome.trim() || tituloDoHtml(html) || "Landing page", conteudo: normalizarConteudoLP({ ...CONTEUDO_LP_PADRAO, ...normalizarConteudoLP(pagina?.conteudo), titulo: tituloDoHtml(html) || nome.trim() || CONTEUDO_LP_PADRAO.titulo, html, htmlObrigado: obrigado, slug, empresaSlug, formSistema: normalizarConteudoLP(pagina?.conteudo).formSistema, favicon: favicon.trim(), videoUrl: videoUrl.trim(), pdfUrl: pdfUrl.trim(), whatsapp: whatsappValido(whatsapp), funilId, funilEtapa, webhookToken, eventos }) });
    setSalvando(false);
    if (ok) onClose();
  };

  return (
    <Modal isOpen={isOpen} onClose={() => void fechar()} maxWidth={aba === "editar" ? "max-w-7xl" : "max-w-3xl"} title={pagina ? "Editar página" : "Nova página com IA ou HTML"}
      description="A página fica no ar em um link do sistema, conta visitas e cliques e cada formulário enviado vira lead em Vendas."
      footer={<div className="flex items-center justify-between gap-2 w-full">{pagina ? <a href={`${window.location.origin}/p/${id}?previa=1`} target="_blank" rel="noreferrer" title="Modo de teste: não conta visita, clique nem lead" className="text-xs font-bold text-blue-400 hover:underline">Ver prévia (não conta visita)</a> : <span />}<div className="flex gap-2"><Button variant="ghost" onClick={() => void fechar()}>Cancelar</Button><Button onClick={salvar} disabled={salvando || !!enviando || !html}>{salvando && <Loader2 className="w-4 h-4 mr-2 animate-spin" />}{pagina ? "Salvar" : "Publicar página"}</Button></div></div>}>
      <div className="space-y-4">
        {html && (
          <div className="flex gap-1 p-1 rounded-xl border border-white/10 bg-white/[0.03] w-fit max-w-full overflow-x-auto">
            {([["editar", "Editar página"], ["config", "Vídeo, PDF e endereço"], ["origem", "Trocar arquivo ou IA"]] as const).map(([k, t]) => (
              <button key={k} type="button" onClick={() => setAba(k)} aria-pressed={aba === k} className={`px-3 h-9 rounded-lg text-xs font-bold whitespace-nowrap ${aba === k ? "bg-blue-600 text-white" : "text-slate-400 hover:bg-white/5"}`}>{t}</button>
            ))}
          </div>
        )}

        {html && aba === "editar" && (
          <div className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex gap-2">
                {([["pagina", "Página principal"], ["obrigado", "Página de obrigado"]] as const).map(([k, t]) => (
                  <button key={k} type="button" onClick={() => setAlvo(k)} aria-pressed={alvo === k} className={`px-3 h-9 rounded-lg text-xs font-bold border ${alvo === k ? "border-orange-500 bg-orange-500/15 text-[var(--color-text-primary)]" : "border-white/10 text-slate-400"}`}>{t}</button>
                ))}
              </div>
              {mudou && <button type="button" onClick={() => { setHtml(salvo.current.html); setObrigado(salvo.current.obrigado); }} className="text-xs font-bold text-orange-400 hover:underline">Desfazer mudanças</button>}
            </div>
            <div className="grid lg:grid-cols-2 gap-3">
              <div className="min-w-0">
                <div className="flex items-center justify-between gap-2">
                  <p className={rotulo}>{codigo ? "Código da página" : "Partes da página"}</p>
                  <button type="button" onClick={() => setCodigo(!codigo)} className="text-[10px] font-bold text-slate-500 hover:underline">{codigo ? "Voltar aos campos" : "Ver código (avançado)"}</button>
                </div>
                {codigo ? (
                  <textarea value={atual} onChange={(e) => setAtual(e.target.value)} spellCheck={false} wrap="off" aria-label="HTML da página"
                    className={campoInput + " mt-1 h-[52vh] !font-mono !text-[11px] leading-relaxed resize-y"} />
                ) : (
                  <div className="mt-1 h-[52vh] overflow-y-auto rounded-xl border border-white/10 p-3">
                    {atual
                      ? <EditorDePartes key={alvo} html={atual} onChange={setAtual} semFormulario={!!formulario && alvo === "pagina"} enviarImagem={enviarImagemDaPagina} />
                      : <p className="text-xs text-slate-400">Esta página ainda não tem página de obrigado. Envie um arquivo ou peça para a IA na aba "Trocar arquivo ou IA".</p>}
                  </div>
                )}
              </div>
              <div className="min-w-0">
                <p className={rotulo}>Como está ficando</p>
                <iframe title="Prévia da página" srcDoc={montarDocumento(alvo === "pagina" ? previa.html : previa.obrigado, { videoUrl, pdfUrl, whatsapp: whatsappValido(whatsapp), formulario: alvo === "pagina" ? formulario : null })} sandbox="allow-scripts" className="mt-1 w-full h-[52vh] rounded-xl border border-white/10 bg-white" />
              </div>
            </div>
            {formulario && alvo === "pagina" && <p className="text-[11px] text-slate-500">As perguntas do formulário são editadas em Marketing › Formulários.</p>}
            <div className="flex gap-2">
              <input className={campoInput} value={ajuste} onChange={(e) => setAjuste(e.target.value)} maxLength={2000} placeholder="Ou peça para a IA: ex. deixe o botão maior e troque o título por…" onKeyDown={(e) => { if (e.key === "Enter" && ajuste.trim().length > 3 && !gerando && atual) void gerar(true); }} />
              <Button type="button" variant="outline" onClick={() => void gerar(true)} disabled={gerando || !atual || ajuste.trim().length < 4}>{gerando ? <Loader2 className="w-4 h-4 animate-spin" /> : <Wand2 className="w-4 h-4 mr-1.5" />}Ajustar</Button>
            </div>
          </div>
        )}

        <div className={!html || aba === "config" ? "space-y-4" : "hidden"}>
        <div><label className={rotulo}>Nome interno (só você vê)</label><input className={campoInput + " mt-1"} value={nome} onChange={(e) => { setNome(e.target.value); if (slugAuto) setSlug(gerarSlug(e.target.value)); }} maxLength={120} placeholder="Ex.: Convenção — captação do PDF" /></div>
        <EnderecoPagina slug={slug} setSlug={(s) => { setSlug(s); setSlugAuto(false); }} idPagina={id} empresa={empresaSlug} onEmpresa={setEmpresaSlug} onEstado={setEstadoSlug} />
        </div>

        {html && aba === "config" && (
          <div className="grid sm:grid-cols-2 gap-3">
            <div>
              <label className={rotulo}>Vídeo (YouTube, Vimeo, Drive ou arquivo)</label>
              <input ref={arqVideo} type="file" accept={REGRA_MIDIA.video.tipos.join(",")} className="hidden" onChange={(e) => { void enviarMidia(e.target.files?.[0], "video"); e.target.value = ""; }} />
              <div className="mt-1 flex items-center gap-2">
                <input className={campoInput} value={videoUrl} onChange={(e) => setVideoUrl(e.target.value)} maxLength={600} placeholder="https://www.youtube.com/watch?v=..." />
                <Button type="button" variant="outline" size="sm" disabled={!!enviando} onClick={() => arqVideo.current?.click()}>{enviando === "video" ? <Loader2 className="w-4 h-4 animate-spin" /> : <FileUp className="w-4 h-4 mr-1.5" />}Enviar</Button>
              </div>
            </div>
            <div>
              <label className={rotulo}>PDF para baixar (página de obrigado)</label>
              <input ref={arqPdf} type="file" accept={REGRA_MIDIA.pdf.tipos.join(",")} className="hidden" onChange={(e) => { void enviarMidia(e.target.files?.[0], "pdf"); e.target.value = ""; }} />
              <div className="mt-1 flex items-center gap-2">
                <input className={campoInput} value={pdfUrl} onChange={(e) => setPdfUrl(e.target.value)} maxLength={600} placeholder="https://... ou envie o arquivo" />
                <Button type="button" variant="outline" size="sm" disabled={!!enviando} onClick={() => arqPdf.current?.click()}>{enviando === "pdf" ? <Loader2 className="w-4 h-4 animate-spin" /> : <FileUp className="w-4 h-4 mr-1.5" />}Enviar</Button>
              </div>
            </div>
            <div className="sm:col-span-2">
              <label className={rotulo}>WhatsApp de contato (entra em todos os botões de WhatsApp da página)</label>
              <input className={campoInput + " mt-1"} value={whatsapp} onChange={(e) => setWhatsapp(e.target.value)} maxLength={20} inputMode="tel" placeholder="(63) 99999-0000" />
              <p className="mt-1 text-xs text-white/50">Sem número, os botões de WhatsApp da página ficam escondidos.</p>
            </div>
            <FunilDosLeads funilId={funilId} etapa={funilEtapa} onChange={(f, e) => { setFunilId(f); setFunilEtapa(e); }} />
            <EventosDePagamento idPagina={id} token={webhookToken} eventos={eventos} onToken={setWebhookToken} onEventos={setEventos} />
            <div className="sm:col-span-2">
              <label className={rotulo}>Ícone da aba do navegador (logo do cliente)</label>
              <input ref={arqIcone} type="file" accept="image/png,image/jpeg,image/webp" className="hidden" onChange={(e) => { const f = e.target.files?.[0]; if (f) void enviarIcone(f); }} />
              <div className="mt-1 flex items-center gap-2">
                {(favicon || faviconDoHtml(html)) ? <img src={favicon || faviconDoHtml(html)} alt="" className="h-8 w-8 rounded object-contain bg-white border border-white/10" /> : <div className="h-8 w-8 rounded border border-dashed border-white/15" />}
                <input className={campoInput} value={favicon} onChange={(e) => setFavicon(e.target.value)} maxLength={600} placeholder={faviconDoHtml(html) ? "Usando o ícone que a página já declara (cole um link para trocar)" : "https://… ou envie a logo"} />
                <Button type="button" variant="outline" size="sm" disabled={enviandoIcone} onClick={() => arqIcone.current?.click()}>{enviandoIcone ? <Loader2 className="w-4 h-4 animate-spin" /> : <ImagePlus className="w-4 h-4 mr-1.5" />}Enviar</Button>
              </div>
            </div>
            <p className="sm:col-span-2 text-[11px] text-slate-500">Entram sozinhos no espaço do vídeo e no botão de download da página. Pode deixar vazio e preencher depois.</p>
          </div>
        )}

        {(!html || aba === "origem") && (
          <>
        <div className="flex gap-2">
          {([["ia", "Criar com IA", Sparkles], ["arquivo", "Enviar arquivo HTML", FileUp]] as const).map(([k, t, Ic]) => (
            <button key={k} type="button" onClick={() => setModo(k)} aria-pressed={modo === k} className={`px-3 h-9 rounded-lg text-xs font-bold inline-flex items-center gap-1.5 border ${modo === k ? "bg-blue-600 border-blue-600 text-white" : "border-white/10 text-slate-300 hover:bg-white/5"}`}><Ic className="w-3.5 h-3.5" />{t}</button>
          ))}
        </div>

        {!pagina && onModeloPronto && <button type="button" onClick={onModeloPronto} className="text-xs font-bold text-blue-400 hover:underline">Prefere começar de um modelo simples já pronto? Usar modelo pronto</button>}

        {modo === "ia" ? (
          <div className="space-y-2">
            <label className={rotulo}>Descreva a página</label>
            <textarea className={campoInput + " mt-1"} rows={5} value={pedido} onChange={(e) => setPedido(e.target.value)} maxLength={4000}
              placeholder="Ex.: Página para captar leads de empresários que querem o PDF de como fazer a convenção de fim de ano. Fundo escuro com laranja, vídeo no topo, formulário com nome, WhatsApp e nome da empresa." />
            <Button type="button" onClick={() => void gerar(false)} disabled={gerando || pedido.trim().length < 15}>{gerando ? <Loader2 className="w-4 h-4 mr-2 animate-spin" /> : <Sparkles className="w-4 h-4 mr-2" />}{html ? "Gerar de novo" : "Criar página"}</Button>
            <p className="text-[11px] text-slate-500">A IA não inventa depoimentos nem números: o que não estiver na descrição fica de fora. Confira tudo antes de publicar.</p>
          </div>
        ) : (
          <div className="grid sm:grid-cols-2 gap-3">
            <div>
              <label className={rotulo}>Página principal (.html) *</label>
              <input ref={arqPagina} type="file" accept=".html,.htm,text/html" className="hidden" onChange={(e) => { void importar(e.target.files?.[0], "pagina"); e.target.value = ""; }} />
              <Button type="button" variant="outline" className="mt-1 w-full" onClick={() => arqPagina.current?.click()}><FileUp className="w-4 h-4 mr-2" />{html ? "Trocar arquivo" : "Escolher arquivo"}</Button>
            </div>
            <div>
              <label className={rotulo}>Página de obrigado (.html, opcional)</label>
              <input ref={arqObrigado} type="file" accept=".html,.htm,text/html" className="hidden" onChange={(e) => { void importar(e.target.files?.[0], "obrigado"); e.target.value = ""; }} />
              <Button type="button" variant="outline" className="mt-1 w-full" onClick={() => arqObrigado.current?.click()}><FileUp className="w-4 h-4 mr-2" />{obrigado ? "Trocar arquivo" : "Escolher arquivo"}</Button>
            </div>
            <p className="sm:col-span-2 text-[11px] text-slate-500">O formulário da página precisa ter os campos com os nomes <b>nome</b>, <b>whatsapp</b> e/ou <b>email</b>. Os outros campos vão para a nota do lead. A página roda isolada: ela não acessa o sistema.</p>
          </div>
        )}

          </>
        )}
      </div>
    </Modal>
  );
}

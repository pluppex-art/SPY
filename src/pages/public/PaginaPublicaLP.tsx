import { useEffect, useRef, useState } from "react";
import { videoParaIncorporar } from "../../lib/slugLP";
import { useParams } from "react-router-dom";
import { CheckCircle2, Loader2, XCircle } from "lucide-react";
import { cn } from "../../lib/utils";
import { type ConteudoLP, urlDepoisDoEnvio } from "../../lib/paginaLP";
import { type CampoForm } from "../../lib/formularioCampos";
import { faviconDoHtml, montarDocumento, tituloDoHtml } from "../../lib/paginaHtml";
import { definirFavicon } from "../../lib/theme";

type Cfg = ConteudoLP & { irPara?: Record<string, string>; id: string; nome: string; empresa: string; formulario?: { campos: CampoForm[]; passoAPasso: boolean } | null };

const INPUT = "w-full h-12 px-4 rounded-xl text-base border border-[#D9DCE5] bg-[#ffffff] text-[#14162B] outline-none focus:border-[#14162B] focus:ring-2 focus:ring-[#14162B]/10";

/** Parâmetros da campanha que trouxe a pessoa (UTM e identificadores de anúncio), para o CRM saber de onde o lead veio. */
function lerUtm(): Record<string, string> {
  const q = new URLSearchParams(typeof location !== "undefined" ? location.search : "");
  const out: Record<string, string> = {};
  for (const k of ["utm_source", "utm_medium", "utm_campaign", "utm_content", "utm_term", "gclid", "fbclid"]) { const v = q.get(k); if (v) out[k] = v.slice(0, 100); }
  try {
    const e = JSON.parse(sessionStorage.getItem("spy_lp_entrada") || "null");
    if (e?.id && e?.nome) { out.pagina_entrada = String(e.nome).slice(0, 120); out.pagina_entrada_id = String(e.id).slice(0, 40); }
  } catch { /* sem sessão */ }
  return out;
}

async function api(caminho: string, init?: RequestInit) {
  const r = await fetch(caminho, init);
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(j?.error || "Não foi possível concluir. Tente novamente.");
  return j;
}

/** Landing page criada no sistema (/p/:id): conta visita e clique, e cada envio vira lead no CRM da empresa. */
export default function PaginaPublicaLP({ chave }: { chave?: string } = {}) {
  const { id: idDaUrl = "" } = useParams();
  const busca = (chave || idDaUrl).toLowerCase();
  // Modo prévia (?previa=1): quem monta a página confere como ela fica sem mexer em visitas, cliques, envios nem leads.
  const previa = typeof location !== "undefined" && new URLSearchParams(location.search).get("previa") === "1";
  const [cfg, setCfg] = useState<Cfg | null>(null);
  const [falha, setFalha] = useState<string | null>(null);
  const [resp, setResp] = useState<Record<string, string>>({});
  const [enviando, setEnviando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const [feito, setFeito] = useState(false);
  const [isca, setIsca] = useState("");
  const formRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    let contar = "0";
    if (previa) { api(`/api/public/lp/${encodeURIComponent(busca)}?contar=0&previa=1`).then(setCfg).catch((e) => setFalha(e.message)); return; }
    try { const k = `spy_lpv_${busca}`; if (!sessionStorage.getItem(k)) { sessionStorage.setItem(k, "1"); contar = "1"; } } catch { contar = "1"; }
    // De onde a pessoa veio (link com utm ou o site anterior), para a lista de visitas.
    const q = new URLSearchParams(location.search), de = new URLSearchParams();
    for (const k of ["utm_source", "utm_campaign"]) { const v = q.get(k); if (v) de.set(k, v); }
    try { const h = document.referrer ? new URL(document.referrer).hostname : ""; if (h && h !== location.hostname) de.set("ref", h); } catch { /* sem referência */ }
    api(`/api/public/lp/${encodeURIComponent(busca)}?contar=${contar}&${de}`).then(setCfg).catch((e) => setFalha(e.message));
  }, [busca, previa]);
  useEffect(() => { if (cfg) document.title = cfg.titulo; }, [cfg]);
  // A primeira página aberta na sessão é por onde a pessoa entrou no site: vai junto com o formulário para o lead saber (VSL, principal…).
  useEffect(() => {
    if (!cfg || previa) return;
    try { if (!sessionStorage.getItem("spy_lp_entrada")) sessionStorage.setItem("spy_lp_entrada", JSON.stringify({ id: cfg.id, nome: cfg.nome })); } catch { /* sem sessão */ }
  }, [cfg, previa]);
  // Ícone da aba = logo do cliente (campo da página ou o declarado no HTML); nunca o do SPY numa página de cliente.
  useEffect(() => { if (cfg) definirFavicon(cfg.favicon || (cfg.html ? faviconDoHtml(cfg.html) : "")); }, [cfg]);

  if (falha) return <Fundo><div className="text-center py-24"><XCircle className="w-12 h-12 mx-auto text-[#B5B8C7] mb-3" /><p className="font-bold text-[#14162B]">{falha}</p></div></Fundo>;
  if (!cfg) return <Fundo><div className="flex justify-center py-32"><Loader2 className="w-8 h-8 animate-spin text-[#8A8CA0]" /></div></Fundo>;

  const id = cfg.id;
  const faixa = previa ? <FaixaPrevia /> : null;
  if (cfg.html) return <>{faixa}<PaginaHtml id={id} cfg={cfg} previa={previa} /></>;

  const cor = cfg.cor;
  const irParaForm = () => {
    // conta o clique no botão de chamada para ação (mesma contagem do script de rastreio)
    if (!previa) { try { navigator.sendBeacon?.("/api/public/lp-track", new Blob([JSON.stringify({ id, tipo: "click", url: location.href })], { type: "text/plain" })); } catch { /* sem beacon */ } }
    formRef.current?.scrollIntoView({ behavior: "smooth", block: "center" });
  };

  const enviar = async (e: React.FormEvent) => {
    e.preventDefault();
    setErro(null);
    const falta = cfg.campos.find((c) => c.obrigatorio && !(resp[c.id] ?? "").trim());
    if (falta) { setErro(`Preencha: ${falta.label}.`); return; }
    setEnviando(true);
    try { await api(`/api/public/lp/${encodeURIComponent(id)}/submit`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ ...resp, website: isca, utm: lerUtm(), previa }) }); setFeito(true); }
    catch (er: any) { setErro(er.message); }
    setEnviando(false);
  };

  const campo = (c: CampoForm) => (
    <div key={c.id}>
      <label className="block text-sm font-bold text-[#14162B] mb-1.5" htmlFor={`lp-${c.id}`}>{c.label}{c.obrigatorio && <span style={{ color: cor }}> *</span>}</label>
      {c.tipo === "longo" ? <textarea id={`lp-${c.id}`} rows={3} value={resp[c.id] ?? ""} maxLength={2000} onChange={(e) => setResp({ ...resp, [c.id]: e.target.value })} className={cn(INPUT, "h-auto py-3")} />
        : c.tipo === "opcoes" ? <div className="flex flex-wrap gap-2">{(c.opcoes ?? []).map((o) => <button key={o} type="button" aria-pressed={resp[c.id] === o} onClick={() => setResp({ ...resp, [c.id]: o })} className="px-4 h-11 rounded-xl border text-sm font-semibold" style={resp[c.id] === o ? { background: cor, borderColor: cor, color: "#ffffff" } : { background: "#ffffff", borderColor: "#D9DCE5", color: "#14162B" }}>{o}</button>)}</div>
        : <input id={`lp-${c.id}`} value={resp[c.id] ?? ""} maxLength={300} onChange={(e) => setResp({ ...resp, [c.id]: e.target.value })} className={INPUT} type={c.tipo === "email" ? "email" : "text"} inputMode={c.tipo === "telefone" ? "tel" : c.tipo === "numero" ? "decimal" : undefined}
            autoComplete={c.tipo === "email" ? "email" : c.tipo === "telefone" ? "tel" : c.id === "nome" ? "name" : "off"} placeholder={c.tipo === "telefone" ? "(00) 00000-0000" : undefined} />}
    </div>
  );

  return (
    <Fundo>
      {faixa}
      <div className="h-1.5" style={{ background: cor }} />
      <main className="max-w-5xl mx-auto px-4 py-10 md:py-16">
        <div className="grid md:grid-cols-2 gap-10 items-start">
          <section>
            {cfg.empresa && <p className="text-[11px] font-bold tracking-[0.18em] uppercase" style={{ color: cor }}>{cfg.empresa}</p>}
            <h1 className="text-[34px] md:text-5xl font-black leading-[1.05] mt-2 text-[#14162B]">{cfg.titulo}</h1>
            {cfg.subtitulo && <p className="text-lg text-[#4B4E63] mt-4">{cfg.subtitulo}</p>}
            {cfg.bullets.length > 0 && <ul className="mt-6 space-y-2.5">{cfg.bullets.map((b) => <li key={b} className="flex items-start gap-2.5 text-[#14162B]"><CheckCircle2 className="w-5 h-5 mt-0.5 shrink-0" style={{ color: cor }} /><span>{b}</span></li>)}</ul>}
            {cfg.imagem && <img src={cfg.imagem} alt="" loading="lazy" className="mt-8 rounded-2xl w-full max-h-[360px] object-cover border border-[#E4E6EE]" />}
            <button type="button" onClick={irParaForm} className="md:hidden mt-8 w-full h-12 rounded-xl font-extrabold" style={{ background: cor, color: "#ffffff" }}>{cfg.cta}</button>
          </section>
          <section ref={formRef} className="rounded-2xl bg-[#ffffff] border border-[#E4E6EE] p-5 md:p-6 shadow-sm md:sticky md:top-6">
            {feito ? (
              <div className="text-center py-8"><CheckCircle2 className="w-12 h-12 mx-auto mb-3 text-emerald-600" /><p className="text-xl font-black text-[#14162B]">Pronto!</p><p className="text-[#4B4E63] mt-2">{cfg.mensagemSucesso}</p></div>
            ) : (
              <form onSubmit={enviar} className="space-y-4">
                {cfg.campos.map(campo)}
                <input tabIndex={-1} autoComplete="off" aria-hidden="true" value={isca} onChange={(e) => setIsca(e.target.value)} name="website" style={{ position: "absolute", left: "-9999px", width: 1, height: 1, opacity: 0 }} />
                {erro && <p className="text-sm text-[#D6303B]" role="alert">{erro}</p>}
                <button type="submit" disabled={enviando} className="w-full h-12 rounded-xl font-extrabold disabled:opacity-50 flex items-center justify-center gap-2" style={{ background: cor, color: "#ffffff" }}>{enviando && <Loader2 className="w-4 h-4 animate-spin" />}{cfg.cta}</button>
                <p className="text-[11px] text-[#8A8CA0] text-center">Seus dados são usados apenas para entrarmos em contato.</p>
              </form>
            )}
          </section>
        </div>
        {cfg.rodape && <p className="text-xs text-[#8A8CA0] text-center mt-14">{cfg.rodape}</p>}
      </main>
    </Fundo>
  );
}

const Fundo = ({ children }: { children: React.ReactNode }) => <div className="min-h-dvh" style={{ background: "#F6F7FB", color: "#14162B", colorScheme: "light" }}>{children}</div>;

/** Página em HTML próprio (IA ou importada): roda isolada num iframe; o envio do formulário passa por aqui e vira lead. */
function PaginaHtml({ id, cfg, previa }: { id: string; cfg: Cfg; previa: boolean }) {
  const [tela, setTela] = useState<"inicio" | "obrigado">("inicio");
  const frame = useRef<HTMLIFrameElement>(null);
  const [verVideo, setVerVideo] = useState(false);
  // O endereço do player sai da configuração da página, nunca da mensagem que vem do HTML isolado.
  const video = videoParaIncorporar(cfg.videoUrl || "");
  const html = tela === "obrigado" && cfg.htmlObrigado ? cfg.htmlObrigado : cfg.html;
  const doc = montarDocumento(html, { videoUrl: cfg.videoUrl, pdfUrl: cfg.pdfUrl, whatsapp: cfg.whatsapp, formulario: tela === "inicio" ? cfg.formulario : null });
  useEffect(() => { document.title = tituloDoHtml(cfg.html) || cfg.titulo; }, [cfg]);

  useEffect(() => {
    const responder = (o: Record<string, unknown>) => frame.current?.contentWindow?.postMessage({ spyLP: 1, ...o }, "*");
    const ouvir = async (ev: MessageEvent) => {
      if (ev.source !== frame.current?.contentWindow || ev.data?.spyLP !== 1) return;
      const m = ev.data;
      if (m.tipo === "clique") { if (!previa) try { navigator.sendBeacon?.("/api/public/lp-track", new Blob([JSON.stringify({ id, tipo: "click", url: location.href })], { type: "text/plain" })); } catch { /* sem beacon */ } }
      else if (m.tipo === "inicio") setTela("inicio");
      // Link para outra página da mesma empresa ("/nome-da-pagina"): o iframe isolado não navega sozinho, então a página-mãe vai.
      else if (m.tipo === "ir") {
        if (typeof m.href === "string" && /^\/[a-z0-9][a-z0-9-]{1,38}[a-z0-9]\/?$/.test(m.href)) {
          const destino = previa ? cfg.irPara?.[m.href.replace(/\//g, "")] : "";
          if (previa) { if (destino && /^[0-9a-f-]{36}$/.test(destino)) location.assign(`/p/${destino}?previa=1`); }
          else location.assign(m.href + location.search);
        }
      }
      else if (m.tipo === "video") setVerVideo(true);
      else if (m.tipo === "envio") {
        try {
          await api(`/api/public/lp/${encodeURIComponent(id)}/submit`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ ...(m.dados && typeof m.dados === "object" ? m.dados : {}), utm: lerUtm(), previa }) });
          if (cfg.irAposEnvio) location.assign(urlDepoisDoEnvio(cfg.irAposEnvio, m.dados ?? {}, location.search));
          else if (cfg.htmlObrigado) { setTela("obrigado"); window.scrollTo(0, 0); }
          else responder({ tipo: "erro", mensagem: cfg.mensagemSucesso });
        } catch (e: any) { responder({ tipo: "erro", mensagem: e.message }); }
      }
    };
    window.addEventListener("message", ouvir);
    return () => window.removeEventListener("message", ouvir);
  }, [id, cfg, previa]);

  return (
    <>
      <iframe ref={frame} key={tela} title={cfg.titulo} srcDoc={doc} allow="autoplay" sandbox="allow-scripts allow-forms allow-popups allow-popups-to-escape-sandbox" className="block w-full border-0" style={{ height: "100dvh", background: "#fff" }} />
      {/* YouTube, Vimeo e Drive não tocam dentro do iframe isolado: o player abre aqui, por cima da página. */}
      {verVideo && video?.tipo === "iframe" && (
        <div role="dialog" aria-modal="true" aria-label="Vídeo" onClick={() => setVerVideo(false)} className="fixed inset-0 z-50 flex items-center justify-center bg-black/90 p-4">
          <button type="button" autoFocus onClick={() => setVerVideo(false)} className="absolute right-4 top-4 h-10 px-4 rounded-full bg-white/15 text-sm font-bold text-white">Fechar</button>
          <div className="w-full max-w-4xl aspect-video" onClick={(e) => e.stopPropagation()}>
            <iframe title="Vídeo" src={video.tipo === "iframe" && /youtube|vimeo/.test(video.src) ? `${video.src}?autoplay=1` : video.src} allow="autoplay; encrypted-media; fullscreen; picture-in-picture" allowFullScreen referrerPolicy="strict-origin-when-cross-origin" className="h-full w-full border-0 rounded-lg" />
          </div>
        </div>
      )}
    </>
  );
}

/** Aviso fixo no modo prévia: deixa claro que nada do que acontece aqui é contado. */
function FaixaPrevia() {
  return <div role="status" className="fixed bottom-3 left-1/2 -translate-x-1/2 z-[2147483000] pointer-events-none px-3.5 py-1.5 rounded-full text-[12px] font-bold shadow-lg" style={{ background: "#14162B", color: "#ffffff", border: "1px solid #ffffff33" }}>Modo prévia: visitas, cliques e envios não são contados</div>;
}

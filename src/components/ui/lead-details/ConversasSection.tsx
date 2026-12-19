import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { AI_OUTSIDE_AURORA_ENABLED } from "../../../lib/featureFlags";
import { useLeadPessoas } from "./useLeadPessoas";
import { MessageSquareOff, RefreshCw, Loader2, Smartphone, FileText, Mic, Film, FileDown, Send } from "lucide-react";
import { Button } from "../button";
import { EmptyState } from "../empty-state";
import { supabase } from "../../../lib/supabase";
import { useData } from "../../../contexts/DataContext";
import { apiFetch } from "../../../lib/apiClient";
import { cn } from "../../../lib/utils";

/** Leva a área rolável mais próxima até o fim, só na vertical (scrollIntoView também rola os lados e desloca o Chat inteiro). */
function rolarAoFim(fim: HTMLElement | null, suave = false) {
  let el: HTMLElement | null = fim?.parentElement ?? null;
  while (el && !(el.scrollHeight > el.clientHeight && /(auto|scroll)/.test(getComputedStyle(el).overflowY))) el = el.parentElement;
  if (el) el.scrollTo({ top: el.scrollHeight, behavior: suave ? "smooth" : "auto" });
}

interface ConversasSectionProps {
  lead: any;
  /** Dentro do Chat: sem margens e sem altura própria — a área da conversa é quem rola. */
  embed?: boolean;
  /** Muda quando chega mensagem nova no Chat: recarrega a conversa em silêncio, sem piscar. */
  sinal?: number;
}

interface Msg {
  id: string;
  contact_id: string;
  whatsapp_instance_id: string | null;
  text: string | null;
  sender: "contact" | "human" | string;
  created_at: string;
  /** Preenchido quando a mensagem vem do WAHA (nome do vendedor dono da sessão). */
  vendedor?: string;
  /** Mídia da mensagem (só vem do WAHA): o arquivo é baixado sob demanda pelo servidor. */
  mediaType?: "audio" | "image" | "video" | "document";
  session?: string;
  chat?: string;
  /** Nome da pessoa do card dona do número (só vem do WAHA, quando o card tem mais de uma pessoa). */
  contato?: string;
}

const PAGE = 300;
const digits = (v: unknown) => String(v ?? "").replace(/\D/g, "");
/** Final do id da mensagem do WhatsApp ("true_5511…@lid_3EB0ABC" → "3EB0ABC"): o prefixo muda entre WAHA e banco, o final não. */
const finalDoId = (id: string | null | undefined) => String(id ?? "").split("_").pop() || "";
const SO_AUDIO = /^\[Áudio\]\s*/i;

/** Áudio sem o arquivo (só a transcrição ficou salva): mostra como no WhatsApp, com botão para abrir/fechar o texto. */
function AudioSoTexto({ texto, doVendedor }: { texto: string; doVendedor: boolean }) {
  const [aberto, setAberto] = useState(false);
  const btn = cn("inline-flex items-center gap-1.5 rounded-lg px-2 py-1 text-[11px] font-bold cursor-pointer border",
    doVendedor ? "border-white/40 bg-white/15 hover:bg-white/25 text-white" : "border-[var(--color-border-default)] bg-[var(--color-surface-sunken)] hover:bg-[var(--color-surface-elevated)] text-[var(--color-text-primary)]");
  return (
    <div className="space-y-1.5 min-w-[220px]">
      <p className="flex items-center gap-1.5 text-[11px] font-bold opacity-80"><Mic className="w-3.5 h-3.5" /> Mensagem de voz <span className="font-normal opacity-70">· arquivo indisponível</span></p>
      <button type="button" className={btn} onClick={() => setAberto((v) => !v)} aria-expanded={aberto}>
        <FileText className="w-3.5 h-3.5" /> {aberto ? "Ocultar transcrição" : "Transcrever"}
      </button>
      {aberto && <p className="text-xs italic whitespace-pre-wrap break-words border-l-2 border-current/40 pl-2 opacity-90">“{texto}”</p>}
    </div>
  );
}

const diaLabel = (iso: string) => {
  const d = new Date(iso);
  const hoje = new Date();
  const ontem = new Date();
  ontem.setDate(hoje.getDate() - 1);
  if (d.toDateString() === hoje.toDateString()) return "Hoje";
  if (d.toDateString() === ontem.toDateString()) return "Ontem";
  return d.toLocaleDateString("pt-BR", { day: "2-digit", month: "long", year: "numeric" });
};
const hora = (iso: string) => new Date(iso).toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" });

const midiaUrl = (leadId: string, m: Msg) =>
  `/api/leads/${encodeURIComponent(leadId)}/conversa-whatsapp/midia?session=${encodeURIComponent(m.session || "")}&chat=${encodeURIComponent(m.chat || "")}&messageId=${encodeURIComponent(m.id)}`;

/** Baixa a mídia (com o token do usuário) e devolve uma URL local pra <img>/<audio>. */
function useMidia(leadId: string, m: Msg, auto: boolean) {
  const [url, setUrl] = useState<string | null>(null);
  const [estado, setEstado] = useState<"idle" | "carregando" | "erro">("idle");
  const carregar = useCallback(async () => {
    if (url || estado === "carregando") return;
    setEstado("carregando");
    // Queda de rede do navegador (ERR_NETWORK_CHANGED / Failed to fetch) é passageira: tenta de novo até 3 vezes.
    // Resposta HTTP de erro (404 mídia expirada, 403...) não adianta repetir.
    for (let tentativa = 0; tentativa < 3; tentativa++) {
      try {
        const r = await apiFetch(midiaUrl(leadId, m));
        if (!r.ok) { setEstado("erro"); return; }
        setUrl(URL.createObjectURL(await r.blob()));
        setEstado("idle");
        return;
      } catch {
        await new Promise((ok) => setTimeout(ok, 1000 * (tentativa + 1)));
      }
    }
    setEstado("erro");
  }, [leadId, m, url, estado]);
  useEffect(() => () => { if (url) URL.revokeObjectURL(url); }, [url]);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!auto || !ref.current) return;
    const io = new IntersectionObserver((e) => { if (e[0].isIntersecting) { carregar(); io.disconnect(); } }, { rootMargin: "200px" });
    io.observe(ref.current);
    return () => io.disconnect();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [auto]);
  return { url, estado, carregar, ref };
}

/** Imagem, áudio (com transcrição por IA sob demanda), vídeo e documento de uma mensagem do WhatsApp. */
function MidiaMensagem({ leadId, m, doVendedor, salva }: { leadId: string; m: Msg; doVendedor: boolean; salva?: string }) {
  const { url, estado, carregar, ref } = useMidia(leadId, m, m.mediaType === "image" || m.mediaType === "audio");
  const [texto, setTexto] = useState<string | null>(null);
  const [transcrevendo, setTranscrevendo] = useState(false);
  const [erroT, setErroT] = useState("");
  const [aberta, setAberta] = useState(false);
  const btn = cn("inline-flex items-center gap-1.5 rounded-lg px-2 py-1 text-[11px] font-bold cursor-pointer border",
    doVendedor ? "border-white/40 bg-white/15 hover:bg-white/25 text-white" : "border-[var(--color-border-default)] bg-[var(--color-surface-sunken)] hover:bg-[var(--color-surface-elevated)] text-[var(--color-text-primary)]");

  const transcrever = async () => {
    setTranscrevendo(true); setErroT("");
    try {
      const r = await apiFetch(`/api/leads/${encodeURIComponent(leadId)}/conversa-whatsapp/transcrever`, {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ session: m.session, chat: m.chat, messageId: m.id }),
      });
      const j = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(j.error || `HTTP ${r.status}`);
      setTexto(j.texto);
    } catch (e: any) { setErroT(e?.message || "Falha ao transcrever."); }
    finally { setTranscrevendo(false); }
  };

  // Áudio: assim que o arquivo entra na tela e carrega, a IA "escuta" e transcreve sozinha (cache evita refazer).
  useEffect(() => {
    if (AI_OUTSIDE_AURORA_ENABLED && m.mediaType === "audio" && url && texto === null && !transcrevendo && !erroT) transcrever();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [url]);

  if (m.mediaType === "image") {
    return (
      <div ref={ref} className="mb-1">
        {url ? (
          <a href={url} target="_blank" rel="noreferrer"><img loading="lazy" decoding="async" src={url} alt="Imagem da conversa" className="rounded-xl max-h-64 max-w-full object-cover" /></a>
        ) : (
          <div className="h-24 w-40 rounded-xl bg-black/10 flex items-center justify-center text-[10px] opacity-70">
            {estado === "erro" ? <button type="button" className={btn} onClick={carregar}>Imagem indisponível · tentar de novo</button> : <Loader2 className="w-4 h-4 animate-spin" />}
          </div>
        )}
      </div>
    );
  }
  if (m.mediaType === "audio") {
    return (
      <div ref={ref} className="mb-1 space-y-1.5 min-w-[220px]">
        {url ? <audio controls src={url} className="h-9 w-full max-w-[260px]" /> : (
          <button type="button" className={btn} onClick={carregar} disabled={estado === "carregando"}>
            {estado === "carregando" ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Mic className="w-3.5 h-3.5" />} {estado === "erro" ? "Áudio indisponível · tentar de novo" : "Ouvir áudio"}
          </button>
        )}
        {salva ? (
          // Transcrição já salva pelo sistema: o botão só abre e fecha o texto (sem custo de IA).
          <>
            <button type="button" className={btn} onClick={() => setAberta((v) => !v)} aria-expanded={aberta}>
              <FileText className="w-3.5 h-3.5" /> {aberta ? "Ocultar transcrição" : "Transcrever"}
            </button>
            {aberta && <p className="text-xs italic whitespace-pre-wrap break-words border-l-2 border-current/40 pl-2 opacity-90">“{salva}”</p>}
          </>
        ) : !AI_OUTSIDE_AURORA_ENABLED ? null : texto === null ? (
          transcrevendo ? (
            <p className="text-[11px] italic opacity-80 flex items-center gap-1.5"><Loader2 className="w-3.5 h-3.5 animate-spin" /> Transcrevendo áudio…</p>
          ) : (url || erroT) && (
            <button type="button" className={btn} onClick={transcrever}>
              <FileText className="w-3.5 h-3.5" /> {erroT ? "Tentar transcrever de novo" : "Transcrever"}
            </button>
          )
        ) : (
          <p className="text-xs italic whitespace-pre-wrap break-words border-l-2 border-current/40 pl-2 opacity-90">“{texto}”</p>
        )}
        {erroT && <p className="text-[10px] opacity-80">{erroT}</p>}
      </div>
    );
  }
  return (
    <div className="mb-1">
      {url ? (
        <a href={url} target="_blank" rel="noreferrer" className={btn}><FileDown className="w-3.5 h-3.5" /> Abrir {m.mediaType === "video" ? "vídeo" : "arquivo"}</a>
      ) : (
        <button type="button" className={btn} onClick={carregar} disabled={estado === "carregando"}>
          {estado === "carregando" ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : m.mediaType === "video" ? <Film className="w-3.5 h-3.5" /> : <FileDown className="w-3.5 h-3.5" />}
          {estado === "erro" ? "Indisponível · tentar de novo" : m.mediaType === "video" ? "Carregar vídeo" : "Carregar arquivo"}
        </button>
      )}
    </div>
  );
}

/**
 * Visualização (somente leitura) da conversa de WhatsApp entre o vendedor e o
 * cliente. As mensagens vêm de chat_messages (gravadas pelo webhook da
 * instância); o vínculo com o lead é pelo telefone — só os últimos 8 dígitos
 * contam, porque o número é guardado com formatos diferentes ("+55639294-0613",
 * "5561995215212"). A visibilidade é a mesma do resto do sistema (RLS por tenant).
 */
export function ConversasSection({ lead, embed = false, sinal }: ConversasSectionProps) {
  const { colaboradores } = useData() as any;
  const [msgs, setMsgs] = useState<Msg[]>([]);
  const [instancias, setInstancias] = useState<Record<string, { name: string; colaboradorId: string | null }>>({});
  const [loading, setLoading] = useState(true);
  const [temMais, setTemMais] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  // "waha" = lido ao vivo do WAHA (completo, inclui o que o vendedor manda pelo celular); "banco" = só o que o webhook gravou.
  // Por que o WAHA não devolveu nada (mostrado quando também não há nada salvo no banco).
  const [motivoWaha, setMotivoWaha] = useState<string>("");
  // Avisos quando o WAHA respondeu, mas a lista pode estar incompleta (sessão lenta, limite de 300 por conversa).
  const [avisoWaha, setAvisoWaha] = useState<string>("");
  // Só vira true quando o WhatsApp ao vivo FALHOU de forma passageira (vale tentar de novo); "não configurado" não é assunto do usuário.
  const [falhouAoVivo, setFalhouAoVivo] = useState(false);
  // Transcrições de áudio salvas pelo sistema, por final do id da mensagem (chave estável entre WAHA e banco).
  const [transcricoes, setTranscricoes] = useState<Record<string, string>>({});
  // Filtro "com quem o cliente conversou": "todas" ou o nome do agente (vendedor, Júlia/SDR, CS...).
  const [filtro, setFiltro] = useState<string>("todas");
  const [fonte, setFonte] = useState<"waha" | "banco">("banco");
  const fimRef = useRef<HTMLDivElement>(null);
  const primeiraCarga = useRef(true);
  // Pessoas do negócio (sócios, diretor...): o seletor "Pessoa" escolhe de quem mostrar a conversa.
  const pessoas = useLeadPessoas(lead, lead?.name);
  const [pessoaFiltro, setPessoaFiltro] = useState<string>("todas");
  useEffect(() => { setPessoaFiltro("todas"); }, [lead?.id]);

  // Mini chat: responder o cliente daqui, sem sair do card. Desligado por padrão; a escolha fica guardada neste navegador.
  const [responderLigado, setResponderLigado] = useState<boolean>(() => { try { return localStorage.getItem("conversas_responder") === "1"; } catch { return false; } });
  const [rascunho, setRascunho] = useState("");
  const [enviando, setEnviando] = useState(false);
  const [erroEnvio, setErroEnvio] = useState("");
  const alternarResponder = () => {
    const novo = !responderLigado;
    setResponderLigado(novo);
    try { localStorage.setItem("conversas_responder", novo ? "1" : "0"); } catch { /* sem armazenamento: vale só nesta tela */ }
  };

  const fone = digits(lead?.phone_digits || lead?.phone);
  const chave = fone.length >= 8 ? fone.slice(-8) : "";

  const carregar = useCallback(async (antesDe?: string) => {
    if (!supabase || !chave) { setLoading(false); return; }
    setLoading(true);
    setErro(null);
    try {
      // 1) WAHA ao vivo (o webhook não grava o que o vendedor envia pelo celular, então o banco é incompleto).
      if (!antesDe) { setMotivoWaha(""); setAvisoWaha(""); setFalhouAoVivo(false); }
      if (!antesDe && lead?.id) {
        try {
          const r = await apiFetch(`/api/leads/${encodeURIComponent(lead.id)}/conversa-whatsapp`);
          if (!r.ok) {
            setFalhouAoVivo(true);
            setMotivoWaha("Não foi possível consultar o WhatsApp agora.");
          } else {
            const j = await r.json();
            if (j.source === "none") {
              setMotivoWaha(
                j.reason === "sem_sessao_conectada" ? "Nenhum WhatsApp conectado nesta empresa."
                : j.reason === "sem_telefone" ? "Lead sem telefone válido." : "")
            } else if (j.source === "waha" && (!j.messages || j.messages.length === 0)) {
              setMotivoWaha("");
            }
            if (j.source === "waha" && Array.isArray(j.messages) && j.messages.length > 0) {
              setFonte("waha");
              setTemMais(false);
              const lentas: string[] = Array.isArray(j.sessoes_lentas) ? j.sessoes_lentas : [];
              const partes: string[] = [];
              if (lentas.length > 0) partes.push(`A sessão de ${lentas.join(", ")} demorou a responder, então parte da conversa pode não ter vindo.`);
              if (j.limite_300) partes.push("Mostrando as últimas 300 mensagens de cada conversa; as mais antigas não aparecem aqui.");
              setAvisoWaha(partes.join(" "));
              const idsAudio: string[] = j.messages.filter((m: any) => m.mediaType === "audio").map((m: any) => finalDoId(m.id)).filter(Boolean).slice(-60);
              if (idsAudio.length > 0 && lead?.tenant_id) {
                supabase.from("chat_messages").select("wa_message_id, text").eq("tenant_id", lead.tenant_id)
                  .or(idsAudio.map((h) => `wa_message_id.ilike.%${h}`).join(",")).like("text", "[Áudio]%").limit(100)
                  .then(({ data }: any) => {
                    const mapa: Record<string, string> = {};
                    (data || []).forEach((r: any) => { const t = String(r.text || "").replace(SO_AUDIO, "").trim(); if (t) mapa[finalDoId(r.wa_message_id)] = t; });
                    setTranscricoes(mapa);
                  });
              }
              setMsgs(j.messages.map((m: any) => ({ id: m.id, contact_id: "", whatsapp_instance_id: null, text: m.text, sender: m.fromMe ? "human" : "contact", created_at: m.created_at, vendedor: m.vendedor, mediaType: m.mediaType, session: m.session, chat: m.chat, contato: m.contato })));
              return;
            }
          }
        } catch { /* sem WAHA: cai no banco */ }
      }
      setFonte("banco");
      // Pré-filtro no banco pelos 4 últimos dígitos (contíguos em qualquer formatação) e
      // conferência exata dos 8 últimos no cliente.
      // Sempre filtra pelo tenant do lead: master/parceiro enxergam vários tenants pela RLS e o mesmo telefone
      // pode existir em outra empresa. Sem tenant conhecido, não mostra nada em vez de arriscar misturar.
      const tenantId = lead?.tenant_id;
      if (!tenantId) { setMsgs([]); setTemMais(false); return; }
      // Outras pessoas do card (lead_contatos): o WhatsApp delas entra na mesma conversa.
      const { data: extras } = await supabase.from("lead_contatos").select("nome, phone_digits").eq("lead_id", lead.id);
      const donoPorChave = new Map<string, string>();
      if (chave) donoPorChave.set(chave, lead?.name || "Contato principal");
      (extras || []).forEach((e: any) => { const k = digits(e.phone_digits).slice(-8); if (k.length >= 8) donoPorChave.set(k, e.nome || "Sem nome"); });
      const chaves = [...new Set([chave, ...(extras || []).map((e: any) => digits(e.phone_digits)).filter((d: string) => d.length >= 8).map((d: string) => d.slice(-8))])].slice(0, 5);
      const { data: contatos, error: eC } = await supabase
        .from("chat_contacts")
        .select("id, phone")
        .eq("tenant_id", tenantId)
        .or(chaves.map((k) => `phone.ilike.%${k.slice(-4)}%`).join(","))
        .limit(200);
      if (eC) throw eC;
      const ids = (contatos || []).filter((c: any) => chaves.includes(digits(c.phone).slice(-8))).map((c: any) => c.id);
      const nomePorContato = new Map<string, string>((contatos || []).map((c: any) => [c.id, donoPorChave.get(digits(c.phone).slice(-8)) || ""]));
      if (ids.length === 0) { setMsgs([]); setTemMais(false); return; }

      let q = supabase
        .from("chat_messages")
        .select("id, contact_id, whatsapp_instance_id, text, sender, created_at")
        .eq("tenant_id", tenantId)
        .in("contact_id", ids)
        .order("created_at", { ascending: false })
        .limit(PAGE + 1);
      if (antesDe) q = q.lt("created_at", antesDe);
      const { data, error } = await q;
      if (error) throw error;
      const lote = (data || []) as Msg[];
      setTemMais(lote.length > PAGE);
      const pagina = lote.slice(0, PAGE).reverse().map((m) => ({ ...m, contato: nomePorContato.get(m.contact_id) || undefined }));
      setMsgs((prev) => (antesDe ? [...pagina, ...prev] : pagina));

      const instIds = [...new Set(pagina.map((m) => m.whatsapp_instance_id).filter(Boolean))] as string[];
      if (instIds.length > 0) {
        const { data: inst } = await supabase.from("whatsapp_instances").select("id, name, colaborador_id").eq("tenant_id", tenantId).in("id", instIds);
        setInstancias((prev) => {
          const next = { ...prev };
          (inst || []).forEach((i: any) => { next[i.id] = { name: i.name, colaboradorId: i.colaborador_id ?? null }; });
          return next;
        });
      }
    } catch (e: any) {
      setErro(e?.message || "Não foi possível carregar as conversas.");
    } finally {
      setLoading(false);
    }
  }, [chave, lead?.id]);

  useEffect(() => {
    primeiraCarga.current = true;
    setMsgs([]);
    setFiltro("todas");
    carregar();
  }, [carregar]);

  // Mensagem nova no Chat: recarrega sem limpar a tela.
  const primeiroSinal = useRef(true);
  useEffect(() => {
    if (primeiroSinal.current) { primeiroSinal.current = false; return; }
    carregar();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sinal]);

  const totalAnterior = useRef(0);
  useEffect(() => {
    if (primeiraCarga.current && msgs.length > 0) {
      rolarAoFim(fimRef.current);
      primeiraCarga.current = false;
    } else if (embed && msgs.length > totalAnterior.current && totalAnterior.current > 0) {
      // Mensagem nova: acompanha o fim só se a pessoa estava perto dele.
      let el: HTMLElement | null = fimRef.current?.parentElement ?? null;
      while (el && !(el.scrollHeight > el.clientHeight && /(auto|scroll)/.test(getComputedStyle(el).overflowY))) el = el.parentElement;
      if (el && el.scrollHeight - el.scrollTop - el.clientHeight < 360) rolarAoFim(fimRef.current, true);
    }
    totalAnterior.current = msgs.length;
  }, [msgs]);

  const nomeDoVendedor = (instId: string | null, direto?: string) => {
    if (direto) return direto;
    const inst = instId ? instancias[instId] : null;
    const colab = inst?.colaboradorId ? (colaboradores || []).find((c: any) => c.id === inst.colaboradorId) : null;
    return colab?.nome || inst?.name || lead?.seller || "Vendedor";
  };

  const vendedores = useMemo(
    () => [...new Set(msgs.filter((m) => m.sender !== "contact").map((m) => nomeDoVendedor(m.whatsapp_instance_id, m.vendedor)))],
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [msgs, instancias, colaboradores],
  );

  // Cada conversa pertence a um agente (sessão do WhatsApp): o vendedor, a Júlia (SDR), o CS...
  const agentes = useMemo(() => {
    const mapa = new Map<string, number>();
    msgs.forEach((m) => { const a = nomeDoVendedor(m.whatsapp_instance_id, m.vendedor); mapa.set(a, (mapa.get(a) ?? 0) + 1); });
    return [...mapa.entries()].map(([nome, total]) => ({ nome, total })).sort((a, b) => b.total - a.total);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [msgs, instancias, colaboradores]);
  // O seletor de pessoa aparece quando o card tem mais de uma pessoa; o rótulo "quem falou" só quando se vê todas juntas.
  const nomesPessoas = [...new Set(pessoas.map((p) => p.nome))];
  const temVariasPessoas = nomesPessoas.length > 1;
  const variasPessoas = temVariasPessoas && pessoaFiltro === "todas";
  const porPessoa = pessoaFiltro === "todas" ? msgs : msgs.filter((m) => m.contato === pessoaFiltro);
  const visiveis = filtro === "todas" ? porPessoa : porPessoa.filter((m) => nomeDoVendedor(m.whatsapp_instance_id, m.vendedor) === filtro);

  /** Acha (ou cria) o contato do chat desse telefone: o envio do sistema trabalha em cima dele. */
  const acharContato = async (): Promise<string | null> => {
    const tenantId = lead?.tenant_id;
    if (!supabase || !tenantId || !chave) return null;
    const { data } = await supabase.from("chat_contacts").select("id, phone").eq("tenant_id", tenantId).ilike("phone", `%${chave.slice(-4)}%`).limit(50);
    const achado = (data || []).find((c: any) => digits(c.phone).slice(-8) === chave);
    if (achado) return achado.id as string;
    const completo = fone.length <= 11 ? `55${fone}` : fone;
    const r = await apiFetch(`/api/whatsapp/contacts?tenantId=${encodeURIComponent(tenantId)}`, {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name: lead?.name || "Contato", phone: `+${completo}` }),
    });
    if (!r.ok) return null;
    const j = await r.json().catch(() => null);
    return j?.id ?? null;
  };

  const enviar = async () => {
    const texto = rascunho.trim();
    if (!texto || enviando) return;
    setEnviando(true); setErroEnvio("");
    try {
      const contatoId = await acharContato();
      if (!contatoId) throw new Error("Não foi possível preparar o contato para enviar.");
      const r = await apiFetch(`/api/whatsapp/messages/send?tenantId=${encodeURIComponent(lead.tenant_id)}`, {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ contactId: contatoId, text: texto }),
      });
      if (!r.ok) {
        const j = await r.json().catch(() => ({}));
        throw new Error(j?.error || "Não foi possível enviar a mensagem.");
      }
      setRascunho("");
      setMsgs((prev) => [...prev, { id: `env-${Date.now()}`, contact_id: contatoId, whatsapp_instance_id: null, text: texto, sender: "human", created_at: new Date().toISOString(), vendedor: "Você", contato: lead?.name }]);
      setTimeout(() => rolarAoFim(fimRef.current, true), 50);
      setTimeout(() => carregar(), 2500);
    } catch (e: any) {
      setErroEnvio(e?.message || "Não foi possível enviar a mensagem.");
    } finally {
      setEnviando(false);
    }
  };

  if (!chave) {
    return (
      <div className="px-5 py-4">
        <EmptyState icon={MessageSquareOff} title="Lead sem telefone" description="Cadastre o telefone do lead para ver as conversas de WhatsApp." className="h-60" />
      </div>
    );
  }

  let diaAtual = "";
  let rotuloAnterior = "";
  return (
    <div className={cn("animate-in fade-in duration-200", embed ? "space-y-3" : "px-5 py-4 h-full flex flex-col gap-3 min-h-0")}>
      <div className="flex items-start justify-between gap-2 shrink-0">
        <div className="min-w-0 space-y-1">
          <h4 className="text-[10px] font-black uppercase tracking-wider text-[var(--color-primary-blue)]">Conversas · WhatsApp</h4>
          <p className="text-[11px] text-[var(--color-text-muted)] flex items-center gap-1 min-w-0">
            <Smartphone className="w-3 h-3 shrink-0" />
            <span className="truncate">{vendedores.length > 0 ? `Vendedor: ${vendedores.join(", ")}` : "Somente leitura"}</span>
            {msgs.length > 0 && <span className="text-[var(--color-text-faint)] shrink-0">· {msgs.length}{temMais ? "+" : ""} mensagens</span>}
          </p>
          <span className={cn("inline-flex items-center rounded-full border px-2 py-0.5 text-[10px] font-bold",
            fonte === "waha" ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-400" : "border-amber-500/30 bg-amber-500/10 text-amber-700 dark:text-amber-400")}>
            {fonte === "waha" ? "WhatsApp ao vivo" : "Só o histórico salvo"}
          </span>
        </div>
        <div className="flex flex-col items-end gap-2 shrink-0">
          <Button variant="outline" size="sm" className="h-8 gap-1.5 text-[11px] font-bold" onClick={() => carregar()} disabled={loading}>
            {loading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <RefreshCw className="w-3.5 h-3.5" />} Atualizar
          </Button>
          {!embed && (
            <button type="button" role="switch" aria-checked={responderLigado} onClick={alternarResponder}
              className="inline-flex items-center gap-2 text-[11px] font-bold text-[var(--color-text-muted)] cursor-pointer">
              Responder por aqui
              <span className={cn("relative h-5 w-9 rounded-full transition-colors", responderLigado ? "bg-emerald-500" : "bg-[var(--color-border-default)]")}>
                <span className={cn("absolute top-0.5 h-4 w-4 rounded-full bg-white shadow transition-all", responderLigado ? "left-[18px]" : "left-0.5")} />
              </span>
            </button>
          )}
        </div>
      </div>

      {fonte === "banco" && msgs.length > 0 && falhouAoVivo && (
        <p role="status" className="shrink-0 rounded-lg border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-[11px] leading-snug text-amber-800 dark:text-amber-300">
          {motivoWaha} Mostrando só as mensagens salvas; o que foi enviado pelo celular pode faltar. Toque em Atualizar para tentar de novo.
        </p>
      )}
      {fonte === "waha" && avisoWaha && (
        <p role="status" className="shrink-0 rounded-lg border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-[11px] leading-snug text-amber-800 dark:text-amber-300">{avisoWaha}</p>
      )}

      {temVariasPessoas && (
        <label className="flex items-center gap-2 text-[10px] font-black uppercase tracking-wider text-[var(--color-text-muted)] shrink-0">
          Pessoa
          <select
            value={pessoaFiltro}
            onChange={(e) => setPessoaFiltro(e.target.value)}
            aria-label="Ver a conversa de qual pessoa"
            className="bg-[var(--color-surface-elevated)] border border-[var(--color-border-default)] rounded-lg px-2 py-1 text-xs normal-case tracking-normal font-semibold text-[var(--color-text-primary)]"
          >
            <option value="todas">Todas as pessoas ({msgs.length})</option>
            {pessoas.map((p) => (
              <option key={p.id} value={p.nome}>{p.nome}{p.papel ? ` · ${p.papel}` : p.principal ? " · principal" : ""} ({msgs.filter((m) => m.contato === p.nome).length})</option>
            ))}
          </select>
        </label>
      )}

      {agentes.length > 1 && (
        <div className="flex flex-wrap gap-1.5 shrink-0">
          {[{ nome: "todas", total: msgs.length }, ...agentes].map((a) => (
            <button
              key={a.nome}
              type="button"
              onClick={() => setFiltro(a.nome)}
              className={cn(
                "text-[10px] font-bold px-2.5 py-1 rounded-full border transition-all cursor-pointer",
                filtro === a.nome
                  ? "bg-[var(--color-primary-blue)] text-white border-[var(--color-primary-blue)] shadow-sm"
                  : "bg-[var(--color-surface-sunken)] text-[var(--color-text-muted)] border-[var(--color-border-subtle)] hover:text-[var(--color-text-primary)]",
              )}
            >
              {a.nome === "todas" ? "Todas" : a.nome} <span className="opacity-70">· {a.total}</span>
            </button>
          ))}
        </div>
      )}

      {erro ? (
        <EmptyState icon={MessageSquareOff} title="Erro ao carregar" description={erro} className="h-60" />
      ) : loading && msgs.length === 0 ? (
        <div className="h-60 flex items-center justify-center text-xs text-[var(--color-text-muted)]">
          <Loader2 className="w-4 h-4 animate-spin mr-2" /> Carregando conversas…
        </div>
      ) : msgs.length === 0 ? (
        <EmptyState icon={MessageSquareOff} title="Nenhuma conversa encontrada" description={motivoWaha || "Não há mensagens de WhatsApp registradas com o telefone deste lead."} className="h-60" />
      ) : visiveis.length === 0 ? (
        <EmptyState icon={MessageSquareOff} title="Sem mensagens nesta seleção" description={pessoaFiltro !== "todas" ? `Não há conversa de WhatsApp com ${pessoaFiltro}. Escolha outra pessoa ou "Todas as pessoas".` : "Nenhuma mensagem para este filtro."} className="h-60" />
      ) : (
        <div className={cn(!embed && "flex-1 min-h-[220px] overflow-y-auto overscroll-contain", "bg-[var(--color-surface-sunken)] border border-[var(--color-border-subtle)] rounded-[var(--radius-control)] p-3.5 space-y-2")}>
          {temMais && (
            <div className="flex justify-center">
              <Button variant="outline" size="sm" className="h-7 text-[10px] font-bold" disabled={loading} onClick={() => carregar(msgs[0]?.created_at)}>
                Carregar mensagens anteriores
              </Button>
            </div>
          )}
          {visiveis.map((m) => {
            const dia = diaLabel(m.created_at);
            const separador = dia !== diaAtual;
            diaAtual = dia;
            const doVendedor = m.sender !== "contact";
            // Uma linha só de quem falou (ex.: "Gustavo → Rafael"), repetida apenas quando muda — bolhas seguidas ficam limpas.
            const nomeVend = nomeDoVendedor(m.whatsapp_instance_id, m.vendedor);
            const rotulo = [
              doVendedor ? nomeVend : (filtro === "todas" && agentes.length > 1 ? `via ${nomeVend}` : ""),
              variasPessoas && m.contato ? `${doVendedor ? "para " : ""}${m.contato}` : "",
            ].filter(Boolean).join(doVendedor ? " · " : " · ");
            const grupo = `${doVendedor}|${rotulo}`;
            const mostrarRotulo = !!rotulo && (separador || grupo !== rotuloAnterior);
            rotuloAnterior = grupo;
            return (
              <div key={m.id}>
                {separador && (
                  <div className="flex justify-center my-2">
                    <span className="text-[10px] font-bold uppercase tracking-wider text-[var(--color-text-muted)] bg-[var(--color-surface-elevated)] border border-[var(--color-border-subtle)] px-2.5 py-0.5 rounded-full">{dia}</span>
                  </div>
                )}
                <div className={cn("flex", doVendedor ? "justify-end" : "justify-start")}>
                  <div
                    className={cn(
                      "px-3 py-2 rounded-2xl text-[13px] max-w-[88%] leading-relaxed",
                      doVendedor
                        ? "bg-[var(--color-primary-blue)] text-white rounded-tr-none"
                        : "bg-[var(--color-surface-elevated)] border border-[var(--color-border-default)] text-[var(--color-text-primary)] rounded-tl-none shadow-sm",
                    )}
                  >
                    {mostrarRotulo && (
                      <p className="text-[9px] font-black uppercase tracking-wider opacity-70 mb-0.5 break-words">{rotulo}</p>
                    )}
                    {m.mediaType && lead?.id && <MidiaMensagem leadId={lead.id} m={m} doVendedor={doVendedor} salva={m.mediaType === "audio" ? transcricoes[finalDoId(m.id)] : undefined} />}
                    {!m.mediaType && m.text && SO_AUDIO.test(m.text)
                      ? <AudioSoTexto texto={m.text.replace(SO_AUDIO, "")} doVendedor={doVendedor} />
                      : (m.text || !m.mediaType) && <p className="whitespace-pre-wrap break-words">{m.text || <em className="opacity-60">[mensagem sem texto]</em>}</p>}
                    <span className="text-[9px] opacity-60 block mt-1 text-right">{hora(m.created_at)}</span>
                  </div>
                </div>
              </div>
            );
          })}
          <div ref={fimRef} />
        </div>
      )}

      {!embed && responderLigado && (
        <div className="shrink-0 space-y-1.5 border-t border-[var(--color-border-subtle)] pt-3">
          {erroEnvio && <p role="alert" className="text-[11px] font-semibold text-red-600 dark:text-red-400">{erroEnvio}</p>}
          <div className="flex items-end gap-2">
            <textarea
              value={rascunho}
              onChange={(e) => { setRascunho(e.target.value); setErroEnvio(""); }}
              onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); enviar(); } }}
              rows={2}
              placeholder="Escreva a mensagem para o cliente…"
              aria-label="Mensagem para o cliente"
              className="flex-1 resize-none rounded-xl border border-[var(--color-border-default)] bg-[var(--color-surface-elevated)] px-3 py-2 text-[13px] text-[var(--color-text-primary)] outline-none focus:border-[var(--color-primary-blue)]"
            />
            <Button size="sm" className="h-10 gap-1.5 font-bold" onClick={enviar} disabled={enviando || !rascunho.trim()}>
              {enviando ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />} Enviar
            </Button>
          </div>
          <p className="text-[10px] text-[var(--color-text-faint)]">Enter envia, Shift+Enter pula linha. Sai pelo WhatsApp conectado da empresa.</p>
        </div>
      )}
    </div>
  );
}

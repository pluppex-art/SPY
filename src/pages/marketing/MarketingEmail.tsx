import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { Link } from "react-router-dom";
import { Mail, Plus, Loader2, AlertTriangle, CheckCircle2, RefreshCw } from "lucide-react";
import { toast } from "sonner";
import { PageContainer } from "../../components/PageContainer";
import { Button } from "../../components/ui/button";
import { Card } from "../../components/ui/card";
import { Modal } from "../../components/ui/modal";
import { SequenciasEmail } from "./SequenciasEmail";
import { csvEngajamento } from "../../lib/csvEngajamento";
import { abrirConteudo, conteudoVazio, corpoDoConteudo, ehHtml, MAX_HTML, MAX_TEXTO } from "../../lib/emailHtml";
import { cartoesIniciais, lerModelo } from "../../lib/emailCartoes";
import { enviarImagemDeEmail } from "../../lib/imagemEmail";
import { EditorConteudoEmail, type FormatoEmail } from "./components/EditorConteudoEmail";
import { PreviaEmail } from "./components/PreviaEmail";
import { FiltrosDoPublico } from "./components/FiltrosDoPublico";
import { ListaDeDestinatarios } from "./components/ListaDeDestinatarios";
import { PuxarDoRadar, type ContatoDoRadar } from "./components/PuxarDoRadar";
import { CampanhasEmail, type Campanha as Campaign } from "./components/CampanhasEmail";
import { DestinatariosDaCampanha } from "./components/DestinatariosDaCampanha";
import { ReenviarCampanha } from "./components/ReenviarCampanha";
import { OpcaoDeContagem } from "./components/OpcaoDeContagem";
import { confirmDialog } from "../../components/ui/confirm-dialog";
import { HelpTip } from "../../components/ui/help-tip";
import { useData } from "../../contexts/DataContext";
import { apiFetch } from "../../lib/apiClient";
import { useAuth } from "../../contexts/AuthContext";
import { lerContatosDoArquivo } from "../../lib/arquivoDeContatos";
import { parseManualText } from "../../lib/importer";
import { Paperclip } from "lucide-react";

// Disparo de e-mail em massa: monta o público a partir dos leads da empresa (por origem/status), cria a campanha
// e envia em lotes com progresso. Sai pelo SMTP da empresa (Integrações → SMTP) ou, sem ele, pelo da plataforma.

interface Option { value: string; count: number }
interface Options { sources: Option[]; statuses: Option[]; canais?: Option[]; campanhas?: Option[]; sender: { kind: "tenant" | "platform"; from?: string } }
interface Preview { total: number; jaNaCampanha?: number; semEmail: number; descadastrados: number; repetidos: number; excluidos?: number; sample: { name: string; email: string }[] }


/** Bloco numerado do formulário da campanha. */
function Etapa({ numero, titulo, ajuda, children }: { numero: number; titulo: string; ajuda?: string; children: ReactNode }) {
  return (
    <section data-etapa={numero} className="space-y-3 scroll-mt-2">
      <h4 className="flex items-center gap-2 text-sm font-black text-[var(--color-text-primary)]">
        <span className="grid place-items-center w-6 h-6 rounded-full bg-[var(--color-primary-blue)] text-[11px] !text-white">{numero}</span>
        {titulo}{ajuda && <HelpTip label={titulo}>{ajuda}</HelpTip>}
      </h4>
      {children}
    </section>
  );
}

/** O navegador lança TypeError quando a conexão cai no meio do pedido (ex.: ERR_NETWORK_CHANGED). */
const semRede = (e: unknown) => e instanceof TypeError;

const json = async (r: Response) => { const b = await r.json().catch(() => ({})); if (!r.ok) throw new Error(b?.error || "Falha na requisição."); return b; };

export default function MarketingEmail() {
  // Empresa ATIVA (master/parceiro troca de empresa na barra): toda chamada leva o tenantId. Sem isso o servidor
  // cai na empresa do próprio usuário e a tela mostraria leads/campanhas de outra empresa.
  const { activeTenantId, activeTenantName } = useAuth();
  const { appSettings, saveAppSetting } = useData();
  const modelos: { id: string; nome: string; assunto: string; corpo: string }[] = Array.isArray(appSettings?.email_modelos) ? appSettings.email_modelos : [];
  const [modeloId, setModeloId] = useState("");
  /** Nome digitado ao salvar um modelo novo (nulo = a caixa do nome está fechada). */
  const [nomeDoModelo, setNomeDoModelo] = useState<string | null>(null);
  const [seqAberto, setSeqAberto] = useState(false);
  const [subjectB, setSubjectB] = useState("");
  const exportar = async (c: Campaign) => {
    try {
      const { linhas } = await apiFetchTenant(`/api/email-campaigns/${c.id}/engajamento`).then(json);
      const url = URL.createObjectURL(new Blob(["\ufeff" + csvEngajamento(linhas)], { type: "text/csv;charset=utf-8" }));
      const a = document.createElement("a"); a.href = url; a.download = `${c.name.replace(/[^\w\-]+/g, "_").slice(0, 50) || "campanha"}.csv`; a.click(); URL.revokeObjectURL(url);
    } catch (e: any) { toast.error(e.message); }
  };
  const [reenvio, setReenvio] = useState<Campaign | null>(null);
  const [vendo, setVendo] = useState<Campaign | null>(null);
  /** Campanha aberta no formulário para edição (nulo = campanha nova). */
  const [editando, setEditando] = useState<Campaign | null>(null);
  const [salvando, setSalvando] = useState(false);
  const [rastrear, setRastrear] = useState(true);
  const [descAberto, setDescAberto] = useState(false);
  const [descItens, setDescItens] = useState<{ email: string; created_at: string; motivo?: string | null }[] | null>(null);
  const [descNovo, setDescNovo] = useState("");
  const apiFetchTenant = (path: string, init?: RequestInit) => {
    if (!activeTenantId) return Promise.reject(new Error("Empresa não identificada."));
    return apiFetch(`${path}${path.includes("?") ? "&" : "?"}tenantId=${encodeURIComponent(activeTenantId)}`, init);
  };
  const [campaigns, setCampaigns] = useState<Campaign[]>([]);
  const [options, setOptions] = useState<Options | null>(null);
  const [loading, setLoading] = useState(true);
  const [running, setRunning] = useState<string | null>(null);
  const [check, setCheck] = useState<{ kind: string; host?: string; port?: number; encryption?: string; fromDomain?: string; verified: boolean; error?: string } | null>(null);
  const [checking, setChecking] = useState(false);
  const verifySender = async () => {
    setChecking(true);
    try { setCheck(await apiFetchTenant("/api/email-campaigns/sender-check").then(json)); } catch (e: any) { toast.error(e.message); } finally { setChecking(false); }
  };
  const stopRef = useRef(false);

  const [open, setOpen] = useState(false);
  const [name, setName] = useState("");
  const [subject, setSubject] = useState("");
  const [body, setBody] = useState("");
  const [bodyHtml, setBodyHtml] = useState("");
  const [formato, setFormato] = useState<FormatoEmail>("modelo");
  const [cartoes, setCartoes] = useState(cartoesIniciais);
  // A logo aparece por padrão no texto; no HTML do cliente, só quando pedida.
  const [logoNo, setLogoNo] = useState(() => conteudoVazio().logo);
  const abrirCorpo = (v: string) => {
    const c = abrirConteudo(v);
    setFormato(c.formato); setBody(c.texto); setBodyHtml(c.html); setCartoes(c.cartoes);
    setLogoNo((p) => ({ ...p, [c.formato]: c.logo[c.formato] }));
  };
  const corDaTela = () => getComputedStyle(document.documentElement).getPropertyValue("--color-primary-blue").trim();
  const marca = { nome: activeTenantName || "Sua empresa", cor: corDaTela(), logo: appSettings?.empresa_dados?.logoUrl ?? null };
  /** O que realmente vai no e-mail, conforme o formato escolhido. */
  const corpo = corpoDoConteudo({ formato, texto: body, html: bodyHtml, cartoes, logo: logoNo }, marca);
  const [sources, setSources] = useState<string[]>([]);
  const [canais, setCanais] = useState<string[]>([]);
  const [campanhas, setCampanhas] = useState<string[]>([]);
  const [statuses, setStatuses] = useState<string[]>([]);
  const [inclLeads, setInclLeads] = useState(false);
  const [inclClientes, setInclClientes] = useState(false);
  const [inclContatos, setInclContatos] = useState(false);
  const [inclEquipe, setInclEquipe] = useState(false);
  const [manual, setManual] = useState<{ email: string; name: string }[]>([]);
  const [manualText, setManualText] = useState("");
  const [fileName, setFileName] = useState("");
  const [excluir, setExcluir] = useState<string[]>([]);
  const [showList, setShowList] = useState(false);
  // Empresas puxadas do Radar ficam à parte: digitar ou carregar arquivo não apaga.
  const [doRadar, setDoRadar] = useState<ContatoDoRadar[]>([]);
  const audience = { leads: inclLeads, clientes: inclClientes, contatos: inclContatos, equipe: inclEquipe, sources, statuses, canais, campanhas, manual: [...manual, ...doRadar], excluir };
  const temCadastros = inclLeads || inclClientes || inclContatos || inclEquipe;
  /** Na edição nada vem marcado: só há gente a acrescentar depois que a pessoa escolhe uma fonte ou uma lista. */
  const temAcrescimo = temCadastros || manual.length > 0 || doRadar.length > 0;

  const onManualText = (t: string) => { setManualText(t); setFileName(""); setManual(parseManualText(t)); };
  const [lendoArquivo, setLendoArquivo] = useState(false);
  const onArquivo = async (file?: File | null) => {
    if (!file || lendoArquivo) return;
    const empresa = activeTenantId;
    setLendoArquivo(true);
    try {
      const { pessoas, porIA } = await lerContatosDoArquivo(file, async (arquivo) =>
        (await apiFetchTenant("/api/email-campaigns/ler-contatos", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(arquivo) }).then(json)).contatos || []);
      if (tenantRef.current !== empresa) return; // trocou de empresa durante a leitura: a lista não passa para a outra
      if (!pessoas.length) { toast.error("Não encontrei nenhum e-mail nesse arquivo."); return; }
      setManual(pessoas); setManualText(""); setFileName(`${file.name} · ${pessoas.length} e-mail(s)${porIA ? " lidos por IA: confira em “Ver e retirar destinatários”" : ""}`);
    } catch (e: any) { toast.error(e?.message || "Não consegui ler o arquivo."); }
    finally { setLendoArquivo(false); }
  };
  const [preview, setPreview] = useState<Preview | null>(null);
  const [previewing, setPreviewing] = useState(false);
  const [creating, setCreating] = useState(false);
  const [agendarPara, setAgendarPara] = useState("");
  const [agendarHora, setAgendarHora] = useState("09:00");
  // Horário de Brasília, como o servidor interpreta.
  const horarioPassou = !!agendarPara && !!agendarHora && Date.parse(`${agendarPara}T${agendarHora}:00-03:00`) < Date.now() - 60_000;

  const tenantRef = useRef(activeTenantId);
  tenantRef.current = activeTenantId;
  const load = useCallback(async () => {
    const t = activeTenantId;
    try {
      const [c, o] = await Promise.all([apiFetchTenant("/api/email-campaigns").then(json), apiFetchTenant("/api/email-campaigns/audience-options").then(json)]);
      if (tenantRef.current !== t) return; // trocou de empresa no meio: descarta a resposta da anterior
      setCampaigns(c.campaigns || []); setOptions(o);
    } catch (e: any) { if (tenantRef.current === t) toast.error(e.message); } finally { if (tenantRef.current === t) setLoading(false); }
  }, [activeTenantId]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    setCampaigns([]); setOptions(null); setCheck(null); setPreview(null); setLoading(true);
    setExcluir([]); setManual([]); setDoRadar([]); setManualText(""); setFileName(""); setSources([]); setStatuses([]); setCanais([]); setCampanhas([]);
    setOpen(false); setReenvio(null); setVendo(null); setEditando(null);
    // O que estava sendo escrito é de uma empresa: não passa para outra.
    setName(""); setSubject(""); setSubjectB(""); setBody(""); setBodyHtml(""); setFormato("modelo"); setCartoes(cartoesIniciais()); setModeloId(""); setNomeDoModelo(null); setAgendarPara(""); setAgendarHora("09:00"); setLogoNo(conteudoVazio().logo);
    if (activeTenantId) void load();
  }, [activeTenantId]); // eslint-disable-line react-hooks/exhaustive-deps

  // Prévia do público ao mudar os filtros.
  useEffect(() => {
    if (!open) return;
    if (editando && !temAcrescimo) { setPreview(null); setPreviewing(false); return; }
    setPreviewing(true);
    let vale = true; // resposta de uma escolha anterior é descartada
    const t = setTimeout(() => {
      apiFetchTenant("/api/email-campaigns/audience-preview", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ audience, ...(editando ? { campanhaId: editando.id } : {}) }) })
        .then(json).then((p) => { if (vale) setPreview(p); }).catch(() => { if (vale) setPreview(null); }).finally(() => { if (vale) setPreviewing(false); });
    }, 350);
    return () => { vale = false; clearTimeout(t); };
  }, [open, editando, activeTenantId, sources, statuses, canais, campanhas, inclLeads, inclClientes, inclContatos, inclEquipe, manual, doRadar, excluir]); // eslint-disable-line react-hooks/exhaustive-deps


  const create = async () => {
    setCreating(true);
    try {
      const r = await apiFetchTenant("/api/email-campaigns", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ name, subject, body: corpo, audience, rastrear, ...(subjectB.trim() ? { subjectB: subjectB.trim() } : {}), ...(agendarPara ? { agendarPara, agendarHora } : {}) }) }).then(json);
      toast.success(agendarPara ? `Campanha agendada para ${agendarPara.split("-").reverse().join("/")} às ${agendarHora} (${r.total} destinatário(s)). Envie um teste para você antes.` : `Campanha criada com ${r.total} destinatário(s). Envie um teste para você antes de disparar.`);
      setOpen(false); limparFormulario();
      await load();
    } catch (e: any) { toast.error(e.message); } finally { setCreating(false); }
  };

  const limparFormulario = () => {
    setEditando(null); setName(""); setSubject(""); setSubjectB(""); setBody(""); setBodyHtml(""); setFormato("modelo"); setCartoes(cartoesIniciais()); setLogoNo(conteudoVazio().logo); setModeloId(""); setNomeDoModelo(null); setAgendarPara(""); setAgendarHora("09:00"); setRastrear(true);
    setSources([]); setStatuses([]); setCanais([]); setCampanhas([]); setManual([]); setDoRadar([]); setManualText(""); setFileName(""); setExcluir([]); setShowList(false); setPreview(null);
    setInclLeads(false); setInclClientes(false); setInclContatos(false); setInclEquipe(false);
  };
  const novaCampanha = () => { if (editando) limparFormulario(); setOpen(true); };
  const fecharFormulario = () => { setOpen(false); if (editando) limparFormulario(); };
  const formulario = useRef<HTMLDivElement>(null);
  const editar = async (c: Campaign, irParaPessoas = false) => {
    try {
      const r = await apiFetchTenant(`/api/email-campaigns/${c.id}`).then(json);
      limparFormulario(); setInclLeads(false); setEditando(c); setName(r.name); setSubject(r.subject); setSubjectB(r.subjectB || ""); abrirCorpo(r.body); setRastrear(r.rastrear !== false);
      setReenvio(null); setVendo(null); setOpen(true);
      if (irParaPessoas) setTimeout(() => formulario.current?.querySelector('[data-etapa="3"]')?.scrollIntoView({ block: "start", behavior: "smooth" }), 350);
    } catch (e: any) { toast.error(e.message); }
  };
  const novos = editando && temAcrescimo ? preview?.total ?? 0 : 0;
  const contandoNovos = !!editando && temAcrescimo && (previewing || lendoArquivo);
  const jaTerminou = editando?.status === "done" || editando?.status === "cancelled";
  const salvarEdicao = async (depois: "nada" | "reenviar" | "enviarNovos") => {
    if (!editando) return;
    if (depois === "enviarNovos") {
      if (running) { toast.error("Espere o envio atual terminar (ou pause)."); return; }
      if (!(await confirmDialog({ title: "Enviar para as pessoas novas?", description: `"${subject.trim()}" vai para ${novos} pessoa(s) acrescentada(s) agora. Quem já recebeu não recebe de novo.`, confirmLabel: "Enviar agora" }))) return;
    }
    setSalvando(true);
    try {
      await apiFetchTenant(`/api/email-campaigns/${editando.id}`, { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ name, subject, body: corpo, subjectB: subjectB.trim(), rastrear }) }).then(json);
      const atualizada = { ...editando, name: name.trim(), subject: subject.trim(), subject_b: subjectB.trim() || null, sem_rastreio: !rastrear };
      let entraram = 0;
      if (novos > 0) {
        try { entraram = (await apiFetchTenant(`/api/email-campaigns/${editando.id}/destinatarios`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ audience }) }).then(json)).adicionados; }
        catch (e: any) { // o formulário fica aberto, com a escolha, para tentar de novo
          toast.error(`O texto foi salvo, mas as pessoas não entraram: ${semRede(e) ? "a conexão caiu" : e.message}`, { duration: 12000 });
          void load(); return;
        }
      }
      toast.success(!entraram ? "Campanha atualizada." : depois === "enviarNovos" ? `${entraram} pessoa(s) acrescentada(s). Enviando…` : editando.agendada_para && editando.status === "ready" ? `${entraram} pessoa(s) acrescentada(s) ao envio agendado.` : `${entraram} pessoa(s) acrescentada(s). Elas recebem quando você clicar em Disparar.`);
      setOpen(false); limparFormulario(); await load();
      if (depois === "reenviar") setReenvio(atualizada);
      if (depois === "enviarNovos") void run({ ...atualizada, status: "ready" });
    } catch (e: any) { toast.error(e.message); } finally { setSalvando(false); }
  };

  const test = async (c: Campaign) => {
    const aviso = toast.loading("Enviando o teste…");
    try {
      const r = await apiFetchTenant(`/api/email-campaigns/${c.id}/test`, { method: "POST" }).then(json);
      toast.success(`Teste enviado para ${r.to}.`, { id: aviso, duration: 15000, description: `O servidor de e-mail aceitou a mensagem. Não chegou em alguns minutos? Procure no spam e na aba Promoções${options?.sender.from ? ` e veja se voltou uma recusa para ${options.sender.from}` : ""}.` });
    } catch (e: any) { toast.error(e.message, { id: aviso }); }
  };

  /** Reenvia a própria campanha para o grupo ou as pessoas escolhidas. */
  const reenviarNaCampanha = async (c: Campaign, corpoPedido: { quem: string; emails?: string[]; subject?: string; rastrear?: boolean }) => {
    if (running) { toast.error("Espere o envio atual terminar (ou pause)."); return false; }
    try {
      const r = await apiFetchTenant(`/api/email-campaigns/${c.id}/reenviar`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(corpoPedido) }).then(json);
      toast.success(`${r.requeued} envio(s) na fila.`);
      setCampaigns((prev) => prev.map((x) => (x.id === c.id ? { ...x, status: "sending", agendada_para: null } : x)));
      void run({ ...c, status: "sending" });
      return true;
    } catch (e: any) {
      if (!semRede(e)) { toast.error(e.message); return false; }
      // O pedido pode ter chegado antes de a conexão cair: não incentive um segundo reenvio.
      toast.warning("A conexão caiu durante o reenvio. Antes de tentar de novo, veja se a campanha aparece como Enviando: se sim, já está na fila.", { duration: 15000 });
      void load();
      return false;
    }
  };
  const reenviarSelecionados = async (c: Campaign, emails: string[]) => {
    if (!(await confirmDialog({ title: "Reenviar?", description: emails.length === 1 ? `"${c.subject}" vai de novo para ${emails[0]}.` : `"${c.subject}" vai de novo para ${emails.length} pessoas.`, confirmLabel: "Reenviar" }))) return false;
    return reenviarNaCampanha(c, { quem: "selecionados", emails });
  };
  const excluirCampanhas = async (lista: Campaign[]) => {
    const uma = lista.length === 1;
    if (!(await confirmDialog({ title: uma ? "Excluir campanha?" : `Excluir ${lista.length} campanhas?`, description: `${uma ? `"${lista[0].name}" sai` : "Elas saem"} da lista e o que ainda não foi enviado não será enviado. Quem já recebeu não é afetado.`, confirmLabel: "Excluir", variant: "danger" }))) return false;
    let falhou = 0;
    for (const c of lista) {
      try { await apiFetchTenant(`/api/email-campaigns/${c.id}`, { method: "DELETE" }).then(json); setCampaigns((prev) => prev.filter((x) => x.id !== c.id)); }
      catch (e: any) { falhou++; toast.error(`${c.name}: ${e.message}`); }
    }
    if (lista.length > falhou) toast.success(lista.length - falhou === 1 ? "Campanha excluída." : `${lista.length - falhou} campanhas excluídas.`);
    await load();
    return falhou === 0;
  };

  const run = async (c: Campaign) => {
    stopRef.current = false; setRunning(c.id);
    try {
      for (let quedas = 0; ;) {
        let r: any;
        try { r = await apiFetchTenant(`/api/email-campaigns/${c.id}/send-batch`, { method: "POST" }).then(json); quedas = 0; }
        catch (e) { // conexão caiu: pedir de novo é seguro (o servidor nunca pega a mesma pessoa duas vezes)
          if (!semRede(e) || stopRef.current || ++quedas > 4) throw e;
          await new Promise((ok) => setTimeout(ok, 2000 * quedas));
          continue;
        }
        setCampaigns((prev) => prev.map((x) => (x.id === c.id ? { ...x, sent: r.sent, failed: r.failed, status: r.status } : x)));
        if (r.cota) { toast.warning(r.cota.porHora ? `Ritmo de ${r.cota.porHora} e-mails por hora atingido. O restante sai sozinho na próxima hora.` : `Limite de ${r.cota.limite} e-mails em 24h atingido${r.cota.proprio ? "" : " (SMTP da plataforma — cadastre o seu em Integrações → SMTP para enviar mais)"}. O restante sai sozinho quando liberar.`, { duration: 12000 }); break; }
        if (r.done) { toast.success(`Envio concluído: ${r.sent} enviado(s), ${r.failed} falha(s).`); break; }
        if (stopRef.current) { toast.info("Envio pausado. Você pode retomar quando quiser."); break; }
        if (r.aguardando) { toast.info(`${r.pending} envio(s) na espera. Saem sozinhos, não precisa manter a página aberta.`, { duration: 12000 }); break; }
      }
    } catch (e: any) {
      if (semRede(e)) toast.warning("A conexão caiu. O que está na fila continua saindo sozinho em até 5 minutos.", { duration: 12000 });
      else toast.error(`${e.message} — o envio pode ser retomado.`);
    }
    finally { setRunning(null); void load(); }
  };

  const send = async (c: Campaign) => {
    // Campanha reaberta para receber gente nova: o total inclui quem já recebeu, e só a fila sai.
    const paraQuem = c.reaberta ? "só para quem está na fila (as pessoas acrescentadas). Quem já recebeu não recebe de novo" : `para ${c.total} pessoa(s)`;
    if (!(await confirmDialog({ title: "Disparar campanha?", description: `Vai enviar "${c.subject}" ${paraQuem}. Pode fechar a página: o que faltar continua saindo sozinho.`, confirmLabel: "Enviar agora" }))) return;
    void run(c);
  };

  const pausar = (c: Campaign) => {
    stopRef.current = true; // fica gravado também no servidor, para a rotina automática não continuar o envio
    void apiFetchTenant(`/api/email-campaigns/${c.id}/pausar`, { method: "POST" }).then(json).catch((e: any) => toast.error(`Não foi possível pausar: ${e.message}`));
  };

  const cancel = async (c: Campaign) => {
    if (!(await confirmDialog({ title: "Cancelar campanha?", description: "Quem ainda não recebeu não receberá. O que já foi enviado não volta.", confirmLabel: "Cancelar campanha", variant: "danger" } as any))) return;
    stopRef.current = true;
    try { await apiFetchTenant(`/api/email-campaigns/${c.id}/cancel`, { method: "POST" }).then(json); await load(); } catch (e: any) { toast.error(e.message); }
  };

  const abrirDescadastros = async () => {
    setDescAberto(true); setDescItens(null);
    try { setDescItens((await apiFetchTenant("/api/email-campaigns/descadastros").then(json)).itens); } catch (e: any) { toast.error(e.message); setDescItens([]); }
  };
  const bloquearEmail = async () => {
    try {
      await apiFetchTenant("/api/email-campaigns/descadastros", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ email: descNovo }) }).then(json);
      toast.success("E-mail bloqueado: não receberá mais campanhas."); setDescNovo("");
      setDescItens((await apiFetchTenant("/api/email-campaigns/descadastros").then(json)).itens);
    } catch (e: any) { toast.error(e.message); }
  };
  const exportarDescadastros = () => {
    const csv = ["E-mail;Data;Motivo", ...(descItens || []).map((d) => `${d.email};${new Date(d.created_at).toLocaleDateString("pt-BR")};${d.motivo === "invalido" ? "Endereço inexistente" : "Descadastro"}`)].join("\r\n");
    const url = URL.createObjectURL(new Blob(["\ufeff" + csv], { type: "text/csv;charset=utf-8" }));
    const a = document.createElement("a"); a.href = url; a.download = "descadastrados.csv"; a.click(); URL.revokeObjectURL(url);
  };

  const usarModelo = (id: string) => {
    setModeloId(id);
    const m = modelos.find((x) => x.id === id);
    if (m) { setSubject(m.assunto); abrirCorpo(m.corpo); if (!name.trim()) setName(m.nome); }
  };
  const modeloAberto = modelos.find((x) => x.id === modeloId);
  /** Grava o assunto e o conteúdo atuais: por cima do modelo informado ou como um modelo novo com esse nome. */
  const gravarModelo = async (id: string, nome: string) => {
    if (!subject.trim() || !corpo.trim()) { toast.error("Preencha o assunto e o conteúdo antes de salvar o modelo."); return false; }
    if (corpo.length > (ehHtml(corpo) ? MAX_HTML : MAX_TEXTO)) { toast.error("O conteúdo passou do tamanho máximo."); return false; }
    const novo = { id, nome, assunto: subject.trim().slice(0, 200), corpo: corpo.trim() };
    const lista = modelos.some((x) => x.id === id) ? modelos.map((x) => (x.id === id ? novo : x)) : [...modelos, novo];
    if (lista.length > 30) { toast.error("O limite é de 30 modelos. Exclua um que não usa mais."); return false; }
    // Os modelos carregam junto com as configurações da empresa: o conjunto tem um teto.
    if (JSON.stringify(lista).length > 1_500_000) { toast.error("Os modelos salvos ficaram grandes demais. Exclua algum que não usa mais antes de salvar este."); return false; }
    await saveAppSetting("email_modelos", lista);
    setModeloId(id);
    return true;
  };
  const atualizarModelo = async () => {
    const m = modeloAberto;
    if (!m || !(await confirmDialog({ title: "Atualizar modelo?", description: `O modelo “${m.nome}” passa a ter o assunto e o conteúdo que estão na tela. As campanhas já criadas não mudam.`, confirmLabel: "Atualizar" }))) return;
    if (await gravarModelo(m.id, m.nome)) toast.success(`Modelo “${m.nome}” atualizado.`);
  };
  const salvarModeloNovo = async () => {
    const nome = (nomeDoModelo || "").trim().slice(0, 60);
    if (!nome) { toast.error("Dê um nome ao modelo."); return; }
    if (modelos.some((x) => x.nome.toLowerCase() === nome.toLowerCase())) { toast.error("Já existe um modelo com esse nome. Use outro, ou escolha-o na lista e clique em “Atualizar”."); return; }
    if (await gravarModelo(crypto.randomUUID(), nome)) { setNomeDoModelo(null); toast.success(`Modelo “${nome}” salvo.`); }
  };
  const abrirNomeDoModelo = () => setNomeDoModelo((modeloAberto ? `${modeloAberto.nome} (novo)` : name.trim() || subject.trim()).slice(0, 60));
  const excluirModelo = async () => {
    const m = modelos.find((x) => x.id === modeloId);
    if (!m || !(await confirmDialog({ title: "Excluir modelo?", description: `O modelo “${m.nome}” será removido. As campanhas já criadas não mudam.`, confirmLabel: "Excluir", variant: "danger" }))) return;
    await saveAppSetting("email_modelos", modelos.filter((x) => x.id !== modeloId));
    setModeloId("");
  };
  const duplicar = async (c: Campaign) => {
    try {
      const r = await apiFetchTenant(`/api/email-campaigns/${c.id}`).then(json);
      limparFormulario(); setName(`${r.name} (cópia)`.slice(0, 120)); setSubject(r.subject); abrirCorpo(r.body); setRastrear(r.rastrear !== false); setOpen(true);
    } catch (e: any) { toast.error(e.message); }
  };

  const canCreate = name.trim() && subject.trim() && corpo.trim() && (preview?.total ?? 0) > 0 && !(agendarPara && (!agendarHora || horarioPassou)) && !creating && !previewing && !lendoArquivo;
  const falta = [!name.trim() && "nome", !subject.trim() && "assunto", !corpo.trim() && "conteúdo", !(preview?.total ?? 0) && "público", !!agendarPara && (!agendarHora || horarioPassou) && "um horário que ainda não passou"].filter(Boolean) as string[];

  return (
    <PageContainer
      title="E-mail em massa"
      description="Envie um e-mail para leads, clientes, contatos, equipe ou uma lista própria (colada ou de um arquivo) — com ou sem cadastro no sistema — com descadastro automático."
      actions={<div className="flex flex-wrap justify-end gap-2"><Button variant="outline" onClick={() => setSeqAberto(true)} className="h-9 px-3 text-xs">Automáticos (gatilhos)</Button><Button variant="outline" onClick={() => void abrirDescadastros()} className="h-9 px-3 text-xs">Descadastrados</Button><Button variant="outline" onClick={() => void load()} className="h-9 px-3 text-xs gap-1.5"><RefreshCw className="w-3.5 h-3.5" /></Button><Button onClick={novaCampanha} className="h-9 px-4 text-xs font-bold gap-1.5"><Plus className="w-3.5 h-3.5" /> Nova campanha</Button></div>}
    >
      <div className="space-y-4 max-w-[1500px]">
        {options && (
          <Card className="p-4 flex items-start gap-3 text-xs">
            {options.sender.kind === "tenant"
              ? <CheckCircle2 className="w-4 h-4 mt-0.5 text-[var(--color-success)] shrink-0" />
              : <AlertTriangle className="w-4 h-4 mt-0.5 text-[var(--color-warning)] shrink-0" />}
            <div className="text-[var(--color-text-muted)]">
              {options.sender.kind === "tenant"
                ? <>Os e-mails saem do seu SMTP (<b className="text-[var(--color-text-primary)]">{options.sender.from}</b>).</>
                : <>Você ainda não configurou o seu SMTP: os e-mails sairiam pelo remetente da <b className="text-[var(--color-text-primary)]">plataforma SPY</b>. Para listas grandes, o ideal é enviar do domínio da sua empresa — configure em <Link to="/app/configuracoes/integracoes/smtp" className="font-bold text-[var(--color-primary-blue)]">Integrações › SMTP</Link>.</>}
              <div className="mt-2 flex flex-wrap items-center gap-2">
                <Button variant="outline" onClick={() => void verifySender()} disabled={checking} className="h-7 px-2.5 text-[11px] gap-1.5">{checking && <Loader2 className="w-3 h-3 animate-spin" />} Verificar conexão do remetente</Button>
                {check && (check.verified
                  ? <span className="font-bold text-[var(--color-success)]">Conexão OK · {check.host}:{check.port} ({check.encryption}) · domínio {check.fromDomain}</span>
                  : <span className="font-bold text-[var(--color-danger)]">Falhou{check.host ? ` em ${check.host}:${check.port}` : ""}: {check.error}</span>)}
              </div>
            </div>
          </Card>
        )}

        {loading ? <div className="py-16 text-center text-sm text-[var(--color-text-faint)]">Carregando…</div>
          : campaigns.length === 0 ? (
            <Card className="p-10 text-center space-y-2"><Mail className="w-9 h-9 mx-auto text-[var(--color-primary-blue)]" /><p className="text-sm font-bold text-[var(--color-text-primary)]">Nenhuma campanha ainda</p><p className="text-xs text-[var(--color-text-muted)]">Crie a primeira: escolha o público, escreva a mensagem e dispare.</p></Card>
          ) : (
            <CampanhasEmail key={activeTenantId ?? ""} campanhas={campaigns} enviando={running} acoes={{
              disparar: (c) => void send(c), retomar: (c) => void run(c), pausar: (c) => pausar(c),
              reenviar: setReenvio, destinatarios: setVendo, testar: (c) => void test(c), editar: (c) => void editar(c),
              duplicar: (c) => void duplicar(c), exportar: (c) => void exportar(c), cancelar: (c) => void cancel(c), excluir: excluirCampanhas,
            }} />
          )}
      </div>

      <DestinatariosDaCampanha campanha={vendo} api={apiFetchTenant} remetente={options?.sender.from ?? null} onFechar={() => setVendo(null)} onReenviar={reenviarSelecionados} onAdicionar={(c) => void editar(c, true)} />
      <ReenviarCampanha campanha={reenvio} onFechar={() => setReenvio(null)} onEditar={(c) => void editar(c)}
        onConfirmar={(c, quem, mudancas) => reenviarNaCampanha(c, { quem, ...mudancas })} />

      {/* A chave recomeça o formulário ao trocar de empresa: nada de uma passa para outra. */}
      <SequenciasEmail key={activeTenantId ?? ""} open={seqAberto} onClose={() => setSeqAberto(false)} api={apiFetchTenant} marca={marca}
        enviarImagem={(arquivo) => enviarImagemDeEmail(activeTenantId || "", arquivo)} />
      <Modal isOpen={descAberto} onClose={() => setDescAberto(false)} title="Descadastrados" description="Quem pediu para sair nunca mais recebe campanhas: o sistema pula essas pessoas em qualquer envio. Esta lista não pode ser desfeita por aqui." maxWidth="max-w-lg">
        <div className="space-y-3">
          <div className="flex gap-2">
            <input value={descNovo} onChange={(e) => setDescNovo(e.target.value)} placeholder="Bloquear um e-mail à mão" className="flex-1 h-9 px-2 rounded-lg text-xs border border-[var(--color-border-default)] bg-[var(--color-surface)] text-[var(--color-text-primary)]" />
            <Button onClick={() => void bloquearEmail()} disabled={!descNovo.trim()} className="h-9 px-3 text-xs">Bloquear</Button>
          </div>
          {descItens === null ? <Loader2 className="w-4 h-4 animate-spin" /> : descItens.length === 0 ? <p className="text-xs text-[var(--color-text-muted)]">Ninguém se descadastrou ainda.</p> : (<>
            <div className="flex items-center justify-between text-xs"><b className="text-[var(--color-text-primary)]">{descItens.length.toLocaleString("pt-BR")} pessoa(s)</b><Button variant="outline" onClick={exportarDescadastros} className="h-8 px-3 text-xs">Exportar planilha</Button></div>
            <ul className="max-h-72 overflow-auto divide-y divide-[var(--color-border-default)] text-xs">{descItens.slice(0, 300).map((d) => <li key={d.email} className="flex justify-between py-1.5"><span className="text-[var(--color-text-primary)] break-all">{d.email}{d.motivo === "invalido" && <span className="ml-2 text-[10px] text-[var(--color-text-faint)]">(endereço inexistente)</span>}</span><span className="text-[var(--color-text-muted)] shrink-0 ml-3">{new Date(d.created_at).toLocaleDateString("pt-BR")}</span></li>)}</ul>
            {descItens.length > 300 && <p className="text-[11px] text-[var(--color-text-muted)]">Mostrando os 300 mais recentes. A planilha tem todos.</p>}
          </>)}
        </div>
      </Modal>

      <Modal isOpen={open} onClose={() => !creating && !salvando && fecharFormulario()} closeOnBackdrop={false} title={editando ? "Editar campanha" : "Nova campanha de e-mail"} maxWidth="max-w-6xl"
        footer={editando ? <>
          <span className="mr-auto text-[11px] text-[var(--color-text-faint)]">
            {contandoNovos ? "Contando as pessoas novas…"
              : novos > 0 ? (jaTerminou ? "Quem já recebeu não recebe de novo." : editando.agendada_para ? "As pessoas novas entram no envio agendado." : "As pessoas novas entram na lista e saem quando você disparar.")
                : temAcrescimo ? "Ninguém novo para acrescentar." : "Dá para acrescentar pessoas no passo 3. A alteração vale no próximo envio."}
          </span>
          <Button variant="outline" onClick={fecharFormulario} disabled={salvando} className="h-9 px-4 text-xs">Cancelar</Button>
          {jaTerminou && !temAcrescimo && <Button variant="outline" onClick={() => void salvarEdicao("reenviar")} disabled={salvando || !name.trim() || !subject.trim() || !corpo.trim()} className="h-9 px-4 text-xs font-bold">Salvar e reenviar</Button>}
          <Button variant={jaTerminou && novos > 0 ? "outline" : undefined} onClick={() => void salvarEdicao("nada")} disabled={salvando || contandoNovos || !name.trim() || !subject.trim() || !corpo.trim()} className="h-9 px-5 text-xs font-bold gap-1.5">{salvando && <Loader2 className="w-3.5 h-3.5 animate-spin" />} {novos > 0 ? `Salvar e adicionar ${novos}` : "Salvar alterações"}</Button>
          {jaTerminou && novos > 0 && <Button onClick={() => void salvarEdicao("enviarNovos")} disabled={salvando || contandoNovos || !!running || !name.trim() || !subject.trim() || !corpo.trim()} className="h-9 px-5 text-xs font-bold">Salvar e enviar para {novos}</Button>}
        </> : <>
          {!canCreate && !creating && falta.length > 0 && <span className="mr-auto text-[11px] text-[var(--color-text-faint)]">Para criar, falta: {falta.join(", ")}.</span>}
          <label className="flex items-center gap-2 text-[11px] font-bold text-[var(--color-text-muted)]" >Enviar em
            <input type="date" value={agendarPara} min={new Date(Date.now() - 3 * 3600_000).toISOString().slice(0, 10)} onChange={(e) => setAgendarPara(e.target.value)} className="h-9 px-2 rounded-lg text-xs border border-[var(--color-border-default)] bg-[var(--color-surface)] text-[var(--color-text-primary)]" />
            às
            <input type="time" step={300} aria-label="Horário do envio (Brasília)" value={agendarHora} disabled={!agendarPara} onChange={(e) => setAgendarHora(e.target.value)} className="h-9 px-2 rounded-lg text-xs border border-[var(--color-border-default)] bg-[var(--color-surface)] text-[var(--color-text-primary)] disabled:opacity-50" />
            <HelpTip label="Agendamento">Deixe a data em branco para disparar você mesmo quando quiser. Com data e hora (de Brasília), a campanha sai sozinha em até 5 minutos depois do horário, mesmo com o sistema fechado. Você ainda pode enviar antes pelo botão.</HelpTip>
          </label>
          <Button variant="outline" onClick={fecharFormulario} disabled={creating} className="h-9 px-4 text-xs">Cancelar</Button>
          <Button onClick={() => void create()} disabled={!canCreate} className="h-9 px-5 text-xs font-bold gap-1.5">{creating && <Loader2 className="w-3.5 h-3.5 animate-spin" />} {agendarPara ? "Agendar campanha" : "Criar campanha"}</Button>
        </>}>
        <div ref={formulario} className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,440px)] items-start">
          <div className="space-y-5 min-w-0">
          <Etapa numero={1} titulo="Campanha">
            <div className="grid sm:grid-cols-2 gap-3">
              <label className="flex flex-col gap-1 text-[11px] font-bold text-[var(--color-text-muted)]">Nome (só para você)
                <input value={name} onChange={(e) => setName(e.target.value)} maxLength={120} placeholder="Ex.: Aviso Treinão 14/11" className="h-9 px-3 rounded-xl text-xs font-medium border border-[var(--color-border-default)] bg-[var(--color-surface)] text-[var(--color-text-primary)]" /></label>
              <label className="flex flex-col gap-1 text-[11px] font-bold text-[var(--color-text-muted)]">Assunto
                <input value={subject} onChange={(e) => setSubject(e.target.value)} maxLength={200} placeholder="Ex.: {{primeiro_nome}}, sua vaga está confirmada" className="h-9 px-3 rounded-xl text-xs font-medium border border-[var(--color-border-default)] bg-[var(--color-surface)] text-[var(--color-text-primary)]" /></label>
            </div>
            <label className="flex flex-col gap-1 text-[11px] font-bold text-[var(--color-text-muted)]">Assunto B (opcional, teste A/B)
              <input value={subjectB} onChange={(e) => setSubjectB(e.target.value)} maxLength={200} placeholder="Preencha para testar outro assunto: metade recebe o A e metade o B" className="h-9 px-3 rounded-xl text-xs font-medium border border-[var(--color-border-default)] bg-[var(--color-surface)] text-[var(--color-text-primary)]" /></label>
            <OpcaoDeContagem ligada={rastrear} onMudar={setRastrear} />
          </Etapa>

          <Etapa numero={2} titulo="Conteúdo">
            <div className="flex flex-wrap items-center gap-2 rounded-xl border border-[var(--color-border-subtle)] bg-[var(--color-surface-sunken)] p-2.5 text-[11px] font-bold text-[var(--color-text-muted)]">
              <span>Modelos salvos</span>
              <select aria-label="Modelo salvo" value={modeloId} onChange={(e) => usarModelo(e.target.value)} className="h-8 flex-1 min-w-[160px] px-2 rounded-lg text-xs font-medium border border-[var(--color-border-default)] bg-[var(--color-surface)] text-[var(--color-text-primary)]">
                <option value="">{modelos.length ? "Escolher um modelo salvo…" : "Nenhum modelo salvo ainda"}</option>
                {modelos.map((m) => <option key={m.id} value={m.id}>{m.nome}{lerModelo(m.corpo) ? " · modelo SPY" : ehHtml(m.corpo) ? " · HTML" : " · texto"}</option>)}
              </select>
              {modeloAberto && <Button type="button" variant="outline" onClick={() => void atualizarModelo()} disabled={!subject.trim() || !corpo.trim()} className="h-8 px-3 text-xs">Atualizar este</Button>}
              <Button type="button" variant="outline" onClick={abrirNomeDoModelo} disabled={!subject.trim() || !corpo.trim()} title="Guarda o assunto e o conteúdo para reaproveitar" className="h-8 px-3 text-xs">Salvar como novo</Button>
              {modeloAberto && <Button type="button" variant="ghost" onClick={() => void excluirModelo()} className="h-8 px-2 text-xs text-[var(--color-danger)]">Excluir</Button>}
              {nomeDoModelo !== null && (
                <div className="flex w-full flex-wrap items-center gap-2">
                  <input autoFocus aria-label="Nome do novo modelo" value={nomeDoModelo} onChange={(e) => setNomeDoModelo(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); void salvarModeloNovo(); } }} maxLength={60} placeholder="Nome do modelo" className="h-8 flex-1 min-w-[160px] px-2 rounded-lg text-xs font-medium border border-[var(--color-border-default)] bg-[var(--color-surface)] text-[var(--color-text-primary)]" />
                  <Button type="button" onClick={() => void salvarModeloNovo()} className="h-8 px-3 text-xs font-bold">Salvar</Button>
                  <Button type="button" variant="ghost" onClick={() => setNomeDoModelo(null)} className="h-8 px-2 text-xs">Cancelar</Button>
                </div>
              )}
            </div>
            <EditorConteudoEmail key={activeTenantId ?? ""} formato={formato} onFormato={setFormato} texto={body} onTexto={setBody} html={bodyHtml} onHtml={setBodyHtml} cartoes={cartoes} onCartoes={setCartoes} assunto={subject} marca={marca}
              mostrarLogo={logoNo[formato]} onMostrarLogo={(v) => setLogoNo((p) => ({ ...p, [formato]: v }))} enviarImagem={(arquivo) => enviarImagemDeEmail(activeTenantId || "", arquivo)} />
          </Etapa>

          <Etapa numero={3} titulo={editando ? "Adicionar pessoas" : "Quem recebe"} ajuda="Pode ser gente que está no sistema ou não: marque as fontes e/ou use uma lista própria.">
            {editando && <p className="text-[11px] text-[var(--color-text-muted)]">A campanha já tem <b className="text-[var(--color-text-primary)]">{editando.total.toLocaleString("pt-BR")}</b> pessoa(s), e elas continuam. Marque uma fonte ou use a lista própria só para acrescentar: quem já está nela não entra de novo.</p>}
            <div className="flex flex-wrap gap-x-4 gap-y-1.5 text-xs text-[var(--color-text-primary)]">
              {([["Leads", inclLeads, setInclLeads], ["Clientes", inclClientes, setInclClientes], ["Contatos das empresas", inclContatos, setInclContatos], ["Equipe (usuários do sistema)", inclEquipe, setInclEquipe]] as const).map(([l, v, set]) => (
                <label key={l} className="inline-flex items-center gap-1.5 cursor-pointer"><input type="checkbox" checked={v} onChange={(e) => set(e.target.checked)} /> {l}</label>))}
            </div>
            {inclLeads && <p className="text-[11px] text-[var(--color-text-muted)]">Leads: sem nada marcado, entram todos com e-mail. Marque para filtrar.</p>}
            {inclLeads && options && (
              <FiltrosDoPublico grupos={[
                { titulo: "Origem", opcoes: options.sources, marcados: sources, onMarcados: setSources, vazio: "(sem origem)" },
                { titulo: "Status", opcoes: options.statuses, marcados: statuses, onMarcados: setStatuses },
                { titulo: "Canal", opcoes: options.canais ?? [], marcados: canais, onMarcados: setCanais },
                { titulo: "Campanha", opcoes: options.campanhas ?? [], marcados: campanhas, onMarcados: setCampanhas },
              ]} />
            )}
            <div className="space-y-1.5 p-3 rounded-xl border border-dashed border-[var(--color-border-default)]">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] font-bold text-[var(--color-text-muted)]">Lista própria (não precisa estar no sistema)</span>
                <label className="inline-flex items-center gap-1.5 text-[11px] font-bold text-[var(--color-primary-blue)] cursor-pointer aria-disabled:opacity-60 aria-disabled:cursor-wait" aria-disabled={lendoArquivo}>
                  {lendoArquivo ? <><Loader2 className="w-3.5 h-3.5 animate-spin" /> Lendo o arquivo…</> : <><Paperclip className="w-3.5 h-3.5" /> Carregar arquivo</>}
                  <input type="file" className="hidden" disabled={lendoArquivo} onChange={(e) => { void onArquivo(e.target.files?.[0]); e.target.value = ""; }} /></label>
              </div>
              <textarea value={manualText} onChange={(e) => onManualText(e.target.value)} rows={3} placeholder={"Cole e-mails, um por linha. Pode ser:\nana@email.com\nBruno Alves, bruno@email.com"} className="w-full px-2 py-1.5 rounded-lg text-xs border border-[var(--color-border-default)] bg-[var(--color-surface)] text-[var(--color-text-primary)] resize-y" />
              {(fileName || manual.length > 0) && <p className="text-[11px] text-[var(--color-text-muted)]">{fileName || `${manual.length} e-mail(s) colado(s)`}</p>}
              <p className="text-[11px] text-[var(--color-text-muted)]">Vale planilha, PDF, documento, texto ou foto: entram os e-mails encontrados. Em planilha, a coluna "Nome" também é aproveitada.</p>
            </div>
            <PuxarDoRadar key={activeTenantId ?? ""} api={apiFetchTenant} jaNaLista={doRadar.map((c) => c.email)} onAdicionar={(novos) => { setDoRadar((antes) => [...antes, ...novos]); toast.success(`${novos.length} empresa(s) do Radar na lista.`); }} />
            {doRadar.length > 0 && (
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1 rounded-xl bg-[var(--color-primary-blue)]/10 p-2.5 text-[11px] text-[var(--color-text-primary)]">
                <b>{doRadar.length} e-mail(s) do Radar na lista</b>
                {temCadastros && <button type="button" onClick={() => { setInclLeads(false); setInclClientes(false); setInclContatos(false); setInclEquipe(false); }} className="bg-transparent border-0 p-0 font-bold text-[var(--color-primary-blue)] cursor-pointer">Enviar só para a lista própria (desmarcar os cadastros)</button>}
                <button type="button" onClick={() => setDoRadar([])} className="ml-auto bg-transparent border-0 p-0 font-bold text-[var(--color-danger)] cursor-pointer">Retirar os do Radar</button>
              </div>
            )}
            <div className="p-3 rounded-xl bg-[var(--color-surface-sunken)] border border-[var(--color-border-subtle)] text-xs text-[var(--color-text-muted)]">
              {/* Enquanto recalcula, a lista continua na tela (não some nem volta ao topo a cada retirada). */}
              {editando && !temAcrescimo ? "Ninguém para acrescentar ainda."
                : previewing && !preview ? <span className="inline-flex items-center gap-1.5"><Loader2 className="w-3.5 h-3.5 animate-spin" /> Calculando…</span>
                : preview ? <><b className="text-[var(--color-text-primary)] text-sm">{preview.total.toLocaleString("pt-BR")}</b> {editando ? "pessoa(s) nova(s)" : "destinatário(s)"}{previewing && <Loader2 className="inline w-3.5 h-3.5 ml-1 align-text-bottom animate-spin" />}{preview.repetidos + preview.descadastrados + preview.semEmail > 0 && <> · fora da lista: {preview.repetidos} repetido(s), {preview.descadastrados} descadastrado(s), {preview.semEmail} com e-mail inválido</>}
                  {!!preview.jaNaCampanha && <> · {preview.jaNaCampanha} já na campanha</>}
                  {!!preview.excluidos && <> · {preview.excluidos} retirado(s) por você</>}
                  {(preview.sample.length > 0 || excluir.length > 0) && (
                    <div className="mt-1.5">
                      <button type="button" onClick={() => setShowList((v) => !v)} className="font-bold text-[var(--color-primary-blue)] bg-transparent border-none cursor-pointer p-0">{showList ? "Ocultar lista" : "Ver e retirar destinatários"}</button>
                      {excluir.length > 0 && <button type="button" onClick={() => setExcluir([])} className="ml-3 font-bold text-[var(--color-text-muted)] bg-transparent border-none cursor-pointer p-0">Desfazer retiradas ({excluir.length})</button>}
                      {showList && <ListaDeDestinatarios itens={preview.sample.filter((s) => !excluir.includes(s.email))} onRetirar={(emails) => setExcluir((p) => [...new Set([...p, ...emails])])} />}
                      {showList && preview.total > preview.sample.length && <p className="mt-1">Mostrando os {preview.sample.length} primeiros de {preview.total}. Ao retirar, os próximos aparecem.</p>}
                    </div>)}</>
                  : "Não foi possível calcular o público."}
            </div>
          </Etapa>
          </div>
          <div className="lg:sticky lg:top-0 min-w-0">
            <PreviaEmail assunto={subject} corpo={corpo} api={apiFetchTenant} />
          </div>
        </div>
      </Modal>
    </PageContainer>
  );
}

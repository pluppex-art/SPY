import { LandingPageEditorModal } from "./components/LandingPages/LandingPageEditorModal";
import { enderecoDaPagina } from "../../lib/slugLP";
import { camposDoHtml, linksDaCasa, temFormulario } from "../../lib/paginaHtml";
import { normalizarCampos } from "../../lib/formularioCampos";
import { LandingPageHtmlModal } from "./components/LandingPages/LandingPageHtmlModal";
import { formatBRL } from "../../lib/dinheiro";
import { friendlyError } from "../../lib/friendlyError";
import { useState, useMemo, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { PageContainer } from "../../components/PageContainer";
import { Card } from "../../components/ui/card";
import { chaveDeOrigem, leadsDeOrigens, origemDaPagina } from "../../lib/origemLead";
import { isLeadWon } from "../../lib/leadStatus";
import { Globe, Plus, Link as LinkIcon, Pencil, ExternalLink, BarChart3, MousePointer2, TrendingUp, DollarSign, Award } from "lucide-react";
import { Button } from "../../components/ui/button";
import { motion } from "motion/react";
import { toast } from "sonner";
import { useData } from "../../contexts/DataContext";
import { useAuth } from "../../contexts/AuthContext";
import { PLUPPEX_TENANT_ID, supabase } from "../../lib/supabase";
import { confirmDialog } from "../../components/ui/confirm-dialog";
import { Modal } from "../../components/ui/modal";
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  Legend,
  CartesianGrid,
} from "recharts";
import { KpiFilterCard, FilterBar, FilterSearch, FilterChips } from "../../components/ui/kpi-filter-card";
import { LandingPageCard } from "./components/LandingPages/LandingPageCard";
import { PessoasDaPaginaModal } from "./components/LandingPages/PessoasDaPaginaModal";
import { LandingPageCreateModal } from "./components/LandingPages/LandingPageCreateModal";
import { LandingPageTrackingModal } from "./components/LandingPages/LandingPageTrackingModal";

const PREVIEW_URL = "https://escolaempreendamais.pluppex.com.br";

export default function MarketingLandingPages() {
  const navigate = useNavigate();
  const { activeTenantId } = useAuth();
  const {
    marketingLandingPages: rawPages,
    setMarketingLandingPages,
    addMarketingLandingPage,
    updateMarketingLandingPage,
    deleteMarketingLandingPage,
    clienteBase,
    leads,
    marketingForms,
    addMarketingForm,
    updateMarketingForm,
    deleteMarketingForm,
  } = useData();

  const [verPessoas, setVerPessoas] = useState<{ pagina: any; aba: "leads" | "visitas" } | null>(null);
  const [isTrackingModalOpen, setIsTrackingModalOpen] = useState(false);
  const [isCreateModalOpen, setIsCreateModalOpen] = useState(false);
  const [isConnectModalOpen, setIsConnectModalOpen] = useState(false);

  const [selectedPage, setSelectedPage] = useState<any>(null);
  const [newName, setNewName] = useState("");
  const [newSlug, setNewSlug] = useState("");
  const [editId, setEditId] = useState<string | null>(null);
  const [editorAberto, setEditorAberto] = useState(false);
  const [paginaEditor, setPaginaEditor] = useState<any | null>(null);
  const [htmlAberto, setHtmlAberto] = useState(false);
  const [pixelId, setPixelId] = useState("");
  const [gtagId, setGtagId] = useState("");

  // Connect External Client Landing Page Form
  const [clientLPName, setClientLPName] = useState("");
  const [clientLPDomain, setClientLPDomain] = useState("");
  const [clientSelected, setClientSelected] = useState("");
  const [copiedScript, setCopiedScript] = useState(false);

  // Filtros da lista (o card KPIs & Filtros)
  const [busca, setBusca] = useState("");
  const [statusFiltro, setStatusFiltro] = useState("");

  // Métricas reais da página — antes, qualquer valor "falsy" (incluindo um
  // 0 genuíno) era substituído por um número inventado (`1240 + idx*780`
  // etc.), fazendo toda landing page sem tráfego real mostrar estatísticas
  // fabricadas em vez de zero.
  // Leads reais de cada página (a mesma regra da tela de Formulários): quem preencheu o formulário dela. `entradas` = quem
  // abriu esta página primeiro no site (ex.: a VSL ou a principal) e preencheu o formulário em outra.
  // Mesma função da tela de Formulários (leadsDeOrigens): o número do cartão e o do formulário não têm como divergir.
  const [leadsDasPaginas, setLeadsDasPaginas] = useState<Map<string, number> | null>(null);
  const [entradasDasPaginas, setEntradasDasPaginas] = useState<Map<string, number>>(new Map());
  const listaDasPaginas = (rawPages || []).map((p: any) => `${p.id}\u0001${p.name}`).join("\u0002");
  useEffect(() => {
    if (!supabase || !activeTenantId || !listaDasPaginas) { setLeadsDasPaginas(new Map()); return; }
    let vivo = true;
    const origens = listaDasPaginas.split("\u0002").map((x) => { const [id, nome] = x.split("\u0001"); return { id, ...origemDaPagina(id, nome) }; });
    leadsDeOrigens(supabase, activeTenantId, origens).then((m) => { if (vivo) setLeadsDasPaginas(new Map(origens.map((o) => [o.id, m.get(o.chave)?.length ?? 0]))); }).catch(() => { if (vivo) setLeadsDasPaginas(new Map()); });
    // Quem abriu esta página primeiro no site (ex.: a VSL) e preencheu o formulário em outra.
    supabase.from("leads").select("e:customFields->>pagina_entrada_id").eq("tenant_id", activeTenantId).is("deleted_at", null).not("customFields->>pagina_entrada_id", "is", null).limit(5000)
      .then(({ data }: any) => { if (!vivo) return; const m = new Map<string, number>(); for (const r of data || []) m.set(r.e, (m.get(r.e) ?? 0) + 1); setEntradasDasPaginas(m); });
    return () => { vivo = false; };
  }, [listaDasPaginas, activeTenantId, leads?.length]);

  const pages = useMemo(() => {
    const base = (rawPages || []).map((p: any) => {
      const views = p.views ?? 0;
      const clicks = p.clicks ?? 0;
      // Contagem real de leads; antes de carregar, cai no contador antigo da página.
      const conversions = leadsDasPaginas === null ? (p.conversions ?? 0) : (leadsDasPaginas.get(p.id) ?? 0);
      const entradas = entradasDasPaginas.get(p.id) ?? 0;
      const salesVal = Number(p.revenue ?? 0) || 0;
      return { ...p, views, clicks, conversions, envios: p.conversions ?? 0, entradas, salesVal };
    });
    // Página sem formulário (principal, VSL…): os leads dela são os que vieram por ela e, enquanto não há essa marca, os da página com formulário para onde ela leva.
    const comForm = (p: any) => temFormulario(String(p.conteudo?.html ?? "")) || p.conteudo?.formSistema === true;
    // As páginas escondidas da lista (inscrição, garantia…) entram na conta dos destinos; só não aparecem como cartão.
    return base.filter((p: any) => p.conteudo?.oculta !== true).map((p: any) => {
      let destinos: { id: string; name: string }[] = [];
      if (!comForm(p)) {
        const links = new Set(linksDaCasa(String(p.conteudo?.html ?? "")));
        destinos = base.filter((q: any) => q.id !== p.id && comForm(q) && q.conteudo?.slug && links.has(String(q.conteudo.slug).toLowerCase())).map((q: any) => ({ id: q.id, name: q.name }));
      }
      const via = destinos.reduce((t, d) => t + (base.find((q: any) => q.id === d.id)?.conversions ?? 0), 0);
      const exibidos = comForm(p) ? p.conversions : destinos.length ? Math.max(via, p.entradas) : p.entradas;
      const nota = comForm(p) ? "" : !destinos.length ? (p.entradas > 0 ? "vieram por aqui" : "") : via > 0 ? `pela ${destinos.map((d) => d.name.split("—").pop()!.trim().toLowerCase()).join(" e ")}` : "";
      return { ...p, destinos, leadsExibidos: exibidos, leadsNota: nota, conversion_rate: p.views > 0 ? parseFloat(((exibidos / p.views) * 100).toFixed(1)) : 0 };
    });
  }, [rawPages, leadsDasPaginas, entradasDasPaginas]);

  // Ranking: qual LP está vendendo mais
  const topSellingLP = useMemo(() => {
    if (pages.length === 0) return null;
    return [...pages].filter((p: any) => p.status === "published").sort((a, b) => (b.salesVal || 0) - (a.salesVal || 0))[0] ?? null;
  }, [pages]);

  const pagesFiltradas = useMemo(() => {
    const q = busca.trim().toLowerCase();
    return pages.filter((p: any) =>
      (!statusFiltro || p.status === statusFiltro) &&
      (!q || [p.name, p.url].some((v: string) => (v || "").toLowerCase().includes(q))),
    );
  }, [pages, busca, statusFiltro]);

  // Aggregate stats (refletem a lista filtrada)
  const noAr = useMemo(() => pagesFiltradas.filter((p: any) => p.status === "published"), [pagesFiltradas]);
  const totalViews = useMemo(() => noAr.reduce((acc: number, p: any) => acc + (p.views || 0), 0), [noAr]);
  const totalClicks = useMemo(() => noAr.reduce((acc: number, p: any) => acc + (p.clicks || 0), 0), [noAr]);
  const totalConversions = useMemo(() => noAr.reduce((acc: number, p: any) => acc + (p.conversions || 0), 0), [noAr]);
  const totalSalesVal = useMemo(() => noAr.reduce((acc: number, p: any) => acc + (p.salesVal || 0), 0), [noAr]);

  // Chart data
  // Lead = quem preencheu o formulário da página. Venda = lead dessa página que chegou em "Ganho" (o `leads` do contexto já vale a etapa).
  const chartData = useMemo(() => {
    return pages.filter((p: any) => p.status === "published").slice(0, 6).map((p) => {
      const chave = chaveDeOrigem({ pagina: p.id });
      const origem = `Landing page: ${p.name}`;
      const vendas = (leads || []).filter((l: any) => (l.customFields?.[chave] != null || l.source === origem) && isLeadWon(l.status)).length;
      return {
        name: p.name.length > 15 ? p.name.slice(0, 15) + "..." : p.name,
        Visitas: p.views || 0,
        Cliques: p.clicks || 0,
        Leads: p.conversions || 0,
        Vendas: vendas,
      };
    });
  }, [pages, leads]);

  const toggleStatus = async (id: string) => {
    const page = pages.find((p) => p.id === id);
    if (!page) return;
    const newStatus = page.status === "published" ? "draft" : "published";
    await updateMarketingLandingPage(id, { status: newStatus });
    toast.success(`${newStatus === "published" ? "Página no ar." : "Página fora do ar (rascunho)."}`);
  };

  const openTrackingModal = (page: any) => {
    setSelectedPage(page);
    setPixelId(page.meta_pixel_id || "");
    setGtagId(page.google_analytics_id || "");
    setIsTrackingModalOpen(true);
  };

  const normalizarUrl = (v: string) => v.trim().replace(/^https?:\/\//i, "").replace(/\/+$/, "");
  const urlValida = (v: string) => /^[a-z0-9]([a-z0-9-]*[a-z0-9])?(\.[a-z0-9]([a-z0-9-]*[a-z0-9])?)+(\/\S*)?$/i.test(v);

  const handleCreatePage = async (e: { preventDefault(): void }) => {
    e.preventDefault();
    const url = normalizarUrl(newSlug);
    if (!newName.trim() || !url) {
      toast.error("Preencha o nome e o endereço da página.");
      return;
    }
    if (!urlValida(url)) {
      toast.error("Informe o endereço completo da página, como www.seusite.com.br/promocao.");
      return;
    }
    // Métricas nascem zeradas: só crescem com visitas e conversões reais (script de rastreio da página).
    if (editId) {
      await updateMarketingLandingPage(editId, { name: newName.trim(), url, meta_pixel_id: pixelId.trim() || null, google_analytics_id: gtagId.trim() || null });
      toast.success("Página atualizada.");
      setIsCreateModalOpen(false); setEditId(null); setNewName(""); setNewSlug(""); setPixelId(""); setGtagId("");
      return;
    }
    const criada: any = await addMarketingLandingPage({
      name: newName.trim(),
      url,
      status: "published",
      views: 0,
      clicks: 0,
      conversions: 0,
      revenue: 0,
      conversion_rate: 0,
      meta_pixel_id: pixelId.trim() || null,
      google_analytics_id: gtagId.trim() || null,
    });
    if (!criada) return; // o erro já foi mostrado e nada ficou salvo
    toast.success("Página cadastrada. Abra “Rastreamento” nela para copiar o script que conta as visitas.");
    setIsCreateModalOpen(false);
    setNewName("");
    setNewSlug("");
    setPixelId("");
    setGtagId("");
  };

  const handleConnectClientLP = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!clientLPName.trim() || !clientLPDomain.trim()) {
      toast.error("Preencha o nome e o domínio/URL da página.");
      return;
    }
    const cleanUrl = normalizarUrl(clientLPDomain);
    if (!urlValida(cleanUrl)) {
      toast.error("Informe um endereço válido, como www.cliente.com.br/oferta.");
      return;
    }
    const criada: any = await addMarketingLandingPage({
      name: `[Cliente] ${clientLPName.trim()}`,
      url: cleanUrl,
      status: "published",
      views: 0,
      clicks: 0,
      conversions: 0,
      revenue: 0,
      conversion_rate: 0,
      is_external: true,
      client_name: clientSelected || null,
    });
    if (!criada) return;
    toast.success(`Página do cliente "${clientLPName.trim()}" conectada. Copie o script em “Rastreamento” para contar as visitas.`);
    setIsConnectModalOpen(false);
    setClientLPName("");
    setClientLPDomain("");
    setClientSelected("");
  };

  /** Toda página com formulário de captação aparece também em Marketing › Formulários (os leads já chegam com a mesma origem). */
  const sincronizarFormulario = async (id: string, nome: string, conteudo: any, endereco: string) => {
    const temForm = conteudo.html ? /<form[\s>]/i.test(conteudo.html) : (conteudo.campos?.length ?? 0) > 0;
    const formId = `lp_${id}`;
    const existe = (marketingForms || []).some((f: any) => f.id === formId);
    if (!temForm) { if (existe) await deleteMarketingForm(formId); return; }
    const camposReais = normalizarCampos(conteudo.html ? camposDoHtml(conteudo.html) : conteudo.campos);
    // Se o formulário é controlado pelo sistema, os campos e o formato são os editados em Formulários: aqui só o nome/endereço acompanham a página.
    const dados: any = conteudo.formSistema ? { name: `Formulário — ${nome}`, description: `Formulário da landing page "${nome}".`, preview_url: `https://${endereco}`, source: `Landing page: ${nome}`, active: true } : { campos: camposReais, name: `Formulário — ${nome}`, description: `Formulário da landing page "${nome}".`, preview_url: `https://${endereco}`, source: `Landing page: ${nome}`, active: true, hospedado: false };
    if (existe) await updateMarketingForm(formId, dados);
    else await addMarketingForm({ id: formId, ...dados, layout_mode: "scroll" });
  };

  /** Cria ou atualiza uma landing page hospedada no sistema (link próprio, conteúdo editável). */
  const salvarPaginaHospedada = async ({ id, nome, conteudo }: { id: string; nome: string; conteudo: any }): Promise<boolean> => {
    if (paginaEditor) {
      const endereco = (conteudo.slug && conteudo.empresaSlug) ? enderecoDaPagina(conteudo.empresaSlug, conteudo.slug) : `${window.location.host}/p/${id}`;
      const { error } = supabase ? await supabase.from("marketing_landing_pages").update({ name: nome, conteudo, url: endereco }).eq("id", id) : { error: { message: "sem conexão" } as any };
      if (error) { toast.error(/conteudo|hospedada/i.test(error.message) ? "O banco ainda não tem as colunas das páginas próprias (migração 20261128). Peça para a equipe técnica aplicar." : `Não foi possível salvar: ${friendlyError(error)}`); return false; }
      setMarketingLandingPages((rawPages || []).map((p: any) => (p.id === id ? { ...p, name: nome, conteudo, url: endereco } : p)));
      await sincronizarFormulario(id, nome, conteudo, endereco);
      toast.success("Página atualizada.");
      return true;
    }
    const criada: any = await addMarketingLandingPage({
      id, name: nome, url: (conteudo.slug && conteudo.empresaSlug) ? enderecoDaPagina(conteudo.empresaSlug, conteudo.slug) : `${window.location.host}/p/${id}`, status: "published", views: 0, clicks: 0, conversions: 0, revenue: 0, conversion_rate: 0, hospedada: true, conteudo,
    });
    if (!criada) return false;
    await sincronizarFormulario(id, nome, conteudo, (conteudo.slug && conteudo.empresaSlug) ? enderecoDaPagina(conteudo.empresaSlug, conteudo.slug) : `${window.location.host}/p/${id}`);
    toast.success("Página criada e no ar. Copie o link e divulgue.");
    return true;
  };

  const handleDeletePage = async (id: string) => {
    const page = pages.find((p: any) => p.id === id);
    if (
      !(await confirmDialog({
        title: "Excluir landing page",
        description: `Excluir a página "${page?.name || "selecionada"}"? Essa ação não pode ser desfeita.`,
      }))
    )
      return;
    deleteMarketingLandingPage(id);
    if ((marketingForms || []).some((f: any) => f.id === `lp_${id}`)) void deleteMarketingForm(`lp_${id}`);
    toast.success("Página excluída com sucesso.");
  };

  const handleSaveTracking = async () => {
    if (!selectedPage) return;
    await updateMarketingLandingPage(selectedPage.id, {
      meta_pixel_id: pixelId,
      google_analytics_id: gtagId,
    });
    setIsTrackingModalOpen(false);
  };


  return (
    <PageContainer
      title="Landing Pages"
      subtitle="Suas páginas de captura: visitas, cliques, leads e vendas de cada uma, e qual delas vende mais."
      actions={
        <div className="flex items-center gap-2 flex-wrap">
          <Button
            onClick={() => { setPaginaEditor(null); setHtmlAberto(true); }}
            className="bg-[#2563EB] hover:bg-blue-600 text-white font-black text-xs gap-1.5 h-10 px-5 rounded-xl shadow-md shadow-blue-600/20 cursor-pointer"
          >
            <Plus className="w-4 h-4" /> Criar página
          </Button>

          <Button
            onClick={() => { setEditId(null); setNewName(""); setNewSlug(""); setPixelId(""); setGtagId(""); setIsCreateModalOpen(true); }}
            variant="outline"
            className="font-black text-xs gap-1.5 h-10 px-5 rounded-xl cursor-pointer"
          >
            <LinkIcon className="w-4 h-4" /> Conectar página existente
          </Button>
        </div>
      }
    >
      <div className="space-y-6 pb-20">
        <KpiFilterCard
          id="marketingLandingPages"
          kpis={[
            { label: "Visitas (páginas no ar)", value: totalViews.toLocaleString("pt-BR"), icon: Globe, tone: "info" },
            { label: "Cliques (páginas no ar)", value: totalClicks.toLocaleString("pt-BR"), icon: MousePointer2, tone: "accent" },
            { label: "Leads (páginas no ar)", value: totalConversions.toLocaleString("pt-BR"), icon: TrendingUp, tone: "success" },
            { label: "Vendas Geradas", value: formatBRL(totalSalesVal), icon: DollarSign, tone: "warning" },
          ]}
          activeCount={(busca.trim() ? 1 : 0) + (statusFiltro ? 1 : 0)}
          onClear={() => { setBusca(""); setStatusFiltro(""); }}
        >
          <FilterBar>
            <FilterSearch value={busca} onChange={setBusca} placeholder="Buscar página por nome ou URL..." />
            <FilterChips value={statusFiltro} onChange={setStatusFiltro} options={[{ value: "published", label: "Publicadas" }, { value: "draft", label: "Rascunhos" }]} />
          </FilterBar>
        </KpiFilterCard>

        {/* ── PAINEL DE GRÁFICOS E RANKING DA LP QUE MAIS VENDE ── */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          {/* Gráfico Comparativo de Desempenho */}
          <Card className="lg:col-span-2 p-5 shadow-sm space-y-4">
            <div className="flex items-center justify-between border-b border-[var(--color-border-default)] pb-3">
              <div className="flex items-center gap-2">
                <BarChart3 className="w-4 h-4 text-[var(--color-primary-blue)]" />
                <h4 className="text-xs font-black uppercase text-[var(--color-text-primary)] tracking-wider">
                  Comparativo de Performance por Landing Page
                </h4>
              </div>
              <span className="text-[10px] text-[var(--color-text-muted)] font-mono">Visitas, cliques, leads e vendas (lead em Ganho)</span>
            </div>

            <div className="h-64 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={chartData} margin={{ top: 10, right: 10, left: -20, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="var(--color-border-subtle, rgba(128,128,128,.2))" />
                  <XAxis dataKey="name" stroke="var(--color-text-muted)" fontSize={11} tickLine={false} />
                  <YAxis stroke="var(--color-text-muted)" fontSize={11} tickLine={false} />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: "var(--color-surface-elevated)",
                      border: "1px solid var(--color-border-default)",
                      borderRadius: "8px",
                      fontSize: "11px",
                    }}
                  />
                  <Legend wrapperStyle={{ fontSize: "11px", paddingTop: "10px" }} />
                  <Bar dataKey="Visitas" fill="#3b82f6" radius={[4, 4, 0, 0]} />
                  <Bar dataKey="Cliques" fill="#8b5cf6" radius={[4, 4, 0, 0]} />
                  <Bar dataKey="Leads" fill="#f59e0b" radius={[4, 4, 0, 0]} />
                  <Bar dataKey="Vendas" fill="#10b981" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </Card>

          {/* Card: Landing Page Campeã de Vendas */}
          <Card className="p-5 bg-emerald-500/5 border border-emerald-500/30 shadow-md flex flex-col justify-between space-y-4">
            <div>
              <div className="flex items-center justify-between pb-3 border-b border-[var(--color-border-default)]">
                <span className="flex items-center gap-1.5 text-xs font-black uppercase tracking-wider text-emerald-500">
                  <Award className="w-4 h-4 text-emerald-500" /> LP Campeã de Vendas
                </span>
                <span className="text-[9px] font-black uppercase tracking-wider bg-emerald-500/10 text-emerald-500 px-2 py-0.5 rounded-full border border-emerald-500/30">
                  #1 em Conversão
                </span>
              </div>

              {topSellingLP ? (
                <div className="space-y-3 pt-3">
                  <div>
                    <h5 className="text-base font-black text-[var(--color-text-primary)]">{topSellingLP.name}</h5>
                    <p className="text-xs text-[var(--color-primary-blue)] font-mono truncate">{topSellingLP.url}</p>
                  </div>

                  <div className="grid grid-cols-2 gap-2 pt-2">
                    <div className="p-2.5 rounded-xl bg-[var(--color-surface-sunken)] border border-[var(--color-border-default)]">
                      <span className="text-[9px] text-[var(--color-text-muted)] uppercase font-bold block">Faturamento Gerado</span>
                      <span className="text-sm font-black font-mono text-emerald-500">
                        R$ {(topSellingLP.salesVal || 0).toLocaleString("pt-BR", { minimumFractionDigits: 2 })}
                      </span>
                    </div>

                    <div className="p-2.5 rounded-xl bg-[var(--color-surface-sunken)] border border-[var(--color-border-default)]">
                      <span className="text-[9px] text-[var(--color-text-muted)] uppercase font-bold block">Taxa de Conversão</span>
                      <span className="text-sm font-black font-mono text-[var(--color-text-primary)]">
                        {topSellingLP.conversion_rate}%
                      </span>
                    </div>
                  </div>

                  <div className="p-2.5 rounded-xl bg-[var(--color-surface-sunken)] border border-[var(--color-border-default)] text-xs text-[var(--color-text-muted)]">
                    Total de <strong>{topSellingLP.conversions}</strong> clientes convertidos a partir de{" "}
                    <strong>{topSellingLP.clicks}</strong> cliques registrados.
                  </div>
                </div>
              ) : (
                <p className="text-xs text-[var(--color-text-muted)] pt-4">Nenhuma landing page com vendas registradas ainda.</p>
              )}
            </div>

            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => setIsConnectModalOpen(true)}
              className="w-full text-xs font-bold gap-1.5 border-emerald-500/30 text-emerald-600 hover:bg-emerald-500/10"
            >
              <LinkIcon className="w-3.5 h-3.5" /> Conectar Mais Páginas
            </Button>
          </Card>
        </div>

        {/* ── LP OFICIAL E-EMPREENDA+ (achado M1, auditoria 2026-09-21: é um
            funil específico da Pluppex, não uma feature nativa do SPY —
            antes aparecia fixo pra todo tenant, mostrando 0 dados/quebrando
            ao editar pra quem não é a própria Pluppex) ── */}
        {activeTenantId === PLUPPEX_TENANT_ID && (
        <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }}>
          <Card className="p-5 bg-orange-500/5 border border-orange-500/20 hover:border-orange-500/40 transition-all flex flex-col lg:flex-row lg:items-center justify-between gap-6">
            <div className="flex items-start gap-4 flex-1">
              <div className="p-3 rounded-2xl bg-orange-500/10 border border-orange-500/20 text-orange-500 shrink-0">
                <Globe className="w-6 h-6" />
              </div>
              <div className="flex-1">
                <div className="flex items-center gap-3 mb-1">
                  <h4 className="font-bold text-[var(--color-text-primary)] text-base">E-EMPREENDA+ (Oficial)</h4>
                  <span className="text-[9px] font-black text-emerald-500 bg-emerald-500/10 border border-emerald-500/20 px-2 py-0.5 rounded-full uppercase">
                    Online
                  </span>
                  <span className="text-[9px] font-black text-orange-500 bg-orange-500/10 border border-orange-500/20 px-2 py-0.5 rounded-full uppercase">
                    Conectado
                  </span>
                </div>
                <a
                  href={PREVIEW_URL}
                  target="_blank"
                  rel="noreferrer"
                  className="text-xs text-[var(--color-primary-blue)] hover:opacity-80 hover:underline flex items-center gap-1"
                >
                  <LinkIcon className="w-3 h-3" /> {PREVIEW_URL.replace("https://", "")}
                </a>
              </div>
            </div>
            <div className="flex justify-end gap-2 shrink-0">
              <Button
                variant="ghost"
                size="icon"
                asChild
                className="hover:bg-[var(--color-surface-sunken)] text-[var(--color-text-muted)] hover:text-[var(--color-text-primary)]"
                title="Abrir site"
              >
                <a href={PREVIEW_URL} target="_blank" rel="noreferrer">
                  <ExternalLink className="w-4 h-4" />
                </a>
              </Button>
              <Button
                onClick={() => navigate("/app/marketing/landing-pages/eempreenda")}
                className="bg-orange-500 hover:bg-orange-600 text-white gap-2 font-bold text-xs uppercase tracking-wider px-5 rounded-xl h-9 cursor-pointer"
              >
                <Pencil className="w-3.5 h-3.5" /> Editar Conteúdo
              </Button>
            </div>
          </Card>
        </motion.div>
        )}

        {/* ── LISTA DE LANDING PAGES ── */}
        <div className="flex justify-between items-center pt-4">
          <h3 className="text-base font-black text-[var(--color-text-primary)]">Todas as Páginas ({pagesFiltradas.length})</h3>
        </div>

        <div className="grid grid-cols-1 gap-4">
          {pagesFiltradas.map((page: any, index: number) => (
            <LandingPageCard
              onVerPessoas={(pg, aba) => setVerPessoas({ pagina: pg, aba })}
              key={page.id}
              page={page}
              index={index}
              onToggleStatus={toggleStatus}
              onOpenTracking={openTrackingModal}
              onEdit={(p) => {
                if ((p as any).hospedada) { setPaginaEditor(p); if ((p as any).conteudo?.html) setHtmlAberto(true); else setEditorAberto(true); return; }
                setEditId(p.id);
                setNewName(p.name);
                setNewSlug(p.url || "");
                setPixelId(p.meta_pixel_id || "");
                setGtagId(p.google_analytics_id || "");
                setIsCreateModalOpen(true);
              }}
              onDelete={handleDeletePage}
            />
          ))}
        </div>
      </div>

      {/* ── MODAL: CONECTAR LANDING PAGE DO CLIENTE ── */}
      <Modal
        isOpen={isConnectModalOpen}
        onClose={() => setIsConnectModalOpen(false)}
        title="Conectar Landing Page do Cliente"
        maxWidth="max-w-lg"
      >
        <form onSubmit={handleConnectClientLP} className="space-y-4">
          <p className="text-xs text-[var(--color-text-muted)] leading-relaxed">
            Conecte a página externa do cliente para monitorar visualizações, cliques e receber leads diretamente em Vendas.
          </p>

          <div>
            <label className="text-[10px] font-bold text-[var(--color-text-muted)] uppercase tracking-wider block mb-1">
              Nome da Landing Page / Campanha *
            </label>
            <input
              type="text"
              required
              value={clientLPName}
              onChange={(e) => setClientLPName(e.target.value)}
              placeholder="Ex: Lançamento Mentoria Dr. Silva"
              className="w-full bg-[var(--color-surface-sunken)] border border-[var(--color-border-default)] rounded-xl px-3 py-2 text-xs text-[var(--color-text-primary)] focus:outline-none focus:border-emerald-500"
            />
          </div>

          <div>
            <label className="text-[10px] font-bold text-[var(--color-text-muted)] uppercase tracking-wider block mb-1">
              URL / Domínio da Página *
            </label>
            <input
              type="text"
              required
              value={clientLPDomain}
              onChange={(e) => setClientLPDomain(e.target.value)}
              placeholder="Ex: www.drsilva.com.br/mentoria"
              className="w-full bg-[var(--color-surface-sunken)] border border-[var(--color-border-default)] rounded-xl px-3 py-2 text-xs text-[var(--color-text-primary)] font-mono focus:outline-none focus:border-emerald-500"
            />
          </div>

          <div>
            <label className="text-[10px] font-bold text-[var(--color-text-muted)] uppercase tracking-wider block mb-1">
              Vincular a um Cliente de Vendas (Opcional)
            </label>
            <select
              value={clientSelected}
              onChange={(e) => setClientSelected(e.target.value)}
              className="w-full bg-[var(--color-surface-sunken)] border border-[var(--color-border-default)] rounded-xl px-3 py-2 text-xs text-[var(--color-text-primary)] focus:outline-none"
            >
              <option value="">Selecione o cliente...</option>
              {(clienteBase || []).map((c: any) => (
                <option key={c.id} value={c.name || c.nome}>
                  {c.name || c.nome}
                </option>
              ))}
            </select>
          </div>

          <p className="text-[11px] text-[var(--color-text-muted)]">
            Depois de conectar, abra <b>Rastreamento</b> na página para copiar o script que o cliente cola no site dele e que passa a contar visitas, cliques e contatos de verdade.
          </p>

          <div className="flex justify-end gap-2 pt-2 border-t border-[var(--color-border-default)]">
            <Button type="button" variant="outline" onClick={() => setIsConnectModalOpen(false)} className="h-9 text-xs font-bold">
              Cancelar
            </Button>
            <Button type="submit" className="h-9 px-5 text-xs font-bold bg-emerald-600 hover:bg-emerald-500 text-white shadow-xs">
              Conectar Página
            </Button>
          </div>
        </form>
      </Modal>

      <LandingPageHtmlModal isOpen={htmlAberto} onClose={() => setHtmlAberto(false)} pagina={paginaEditor} onSalvar={salvarPaginaHospedada} onModeloPronto={() => { setHtmlAberto(false); setPaginaEditor(null); setEditorAberto(true); }} />
      <LandingPageEditorModal isOpen={editorAberto} onClose={() => setEditorAberto(false)} pagina={paginaEditor} onSalvar={salvarPaginaHospedada} />

      {/* Modais Originais */}
      <LandingPageCreateModal
        isOpen={isCreateModalOpen}
        onPaginaDeCliente={editId ? undefined : () => { setIsCreateModalOpen(false); setIsConnectModalOpen(true); }}
        onClose={() => setIsCreateModalOpen(false)}
        newName={newName}
        setNewName={setNewName}
        newSlug={newSlug}
        setNewSlug={setNewSlug}
        pixelId={pixelId}
        setPixelId={setPixelId}
        gtagId={gtagId}
        setGtagId={setGtagId}
        onSubmit={handleCreatePage}
      />
      <LandingPageTrackingModal
        isOpen={isTrackingModalOpen}
        onClose={() => setIsTrackingModalOpen(false)}
        selectedPage={selectedPage}
        pixelId={pixelId}
        setPixelId={setPixelId}
        gtagId={gtagId}
        setGtagId={setGtagId}
        onSave={handleSaveTracking}
      />
      <PessoasDaPaginaModal pagina={verPessoas?.pagina ?? null} abaInicial={verPessoas?.aba ?? "leads"} tenantId={activeTenantId || ""} onClose={() => setVerPessoas(null)} />
    </PageContainer>
  );
}

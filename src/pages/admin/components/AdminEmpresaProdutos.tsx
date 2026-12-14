/**
 * Admin › Empresas › Produtos e acessos › Por empresa: tudo o que uma empresa tem, num lugar só.
 * Mostra o estado real (a chave ausente conta como desligada, igual ao app) e grava só o que foi mudado.
 */
import { useState, useEffect, useRef } from "react";
import { EyeOff, Lock, LockOpen } from "lucide-react";
import { Card } from "../../../components/ui/card";
import { useAuth } from "../../../contexts/AuthContext";
import { useData } from "../../../contexts/DataContext";
import { toast } from "sonner";
import { chavePagina, paginaOculta, paginasDoModulo } from "../../../lib/paginasOcultas";
import { chamarAgentes } from "../../../lib/agentesApi";
import { modulosDeAgenteLigados } from "../../../lib/modulosDeAgente";
import { SOBRE_O_MODULO } from "../../../lib/catalogoSpy";
import { PRODUTOS_E_TRAVAS, aplicarAcesso, bloqueioIncompleto, chaveCadeado, marcarCadeado, telasParaMarcar } from "../../../lib/travas";

type Item = { chaves: string[]; nome: string; texto: string; sku?: string };
const produto = (sku: string, ...chaves: string[]): Item => ({ sku, chaves, nome: SOBRE_O_MODULO[sku][0], texto: SOBRE_O_MODULO[sku][1] });
const base = (chave: string, nome: string, texto: string): Item => ({ chaves: [chave], nome, texto });

export const GRUPOS: { titulo: string; itens: Item[] }[] = [
  { titulo: "Base do sistema", itens: [
    base("crm", "Vendas e funil", "Leads, funil comercial e rodízio."),
    base("produtividade", "Tarefas e produtividade", "Quadro de tarefas e retomadas."),
    base("catalogo", "Catálogo de produtos", "Produtos, serviços, estoque e preços."),
    base("dev", "Engenharia e sprints", "Backlog e releases."),
  ] },
  { titulo: "Agentes de IA", itens: [
    produto("SPY-ADD-USUARIO", "agente_secreto"), produto("SPY-ADD-AURORA", "aurora"), produto("SPY-ADD-RADAR", "radar", "radar_grupos"),
    produto("SPY-ADD-INTERNO", "agente_interno"), produto("SPY-ADD-JULIA", "julia"), produto("SPY-ADD-CLOSER", "closer"), produto("SPY-ADD-CS", "cs"),
  ] },
  { titulo: "Módulos", itens: [
    produto("SPY-MOD-FINANCEIRO", "financeiro"), produto("SPY-MOD-MARKETING", "marketing"), produto("SPY-MOD-ENGAJAMENTO", "engajamento"),
    produto("SPY-MOD-AGENDAMENTO", "agendamento"), produto("SPY-MOD-BI", "bi"), produto("SPY-MOD-RH", "rh"), produto("SPY-MOD-CHATBOT", "chatbot"),
  ] },
  { titulo: "Segmentos", itens: [
    produto("SPY-MOD-IMOBILIARIA", "imobiliaria"), produto("SPY-MOD-AUTOMOTIVO", "concessionaria", "automotivo"), produto("SPY-MOD-VAREJO", "varejo"),
    produto("SPY-MOD-SOLAR", "solar"), produto("SPY-MOD-CLINICA", "clinica"), produto("SPY-MOD-EDUCACAO", "educacao"),
  ] },
];
const ITENS = GRUPOS.flatMap((g) => g.itens);
/** Telas que o bloqueio precisa marcar como ocultas para não abrirem. */
const telasSemTrava = (i: Item): string[] => (i.sku ? telasParaMarcar(i.sku) : paginasDoModulo(i.chaves[0]).map((p) => p.path));
const ligado = (mods: Record<string, unknown>, i: Item) => i.chaves.some((c) => mods[c] === true);
type Estado = "liberado" | "cadeado" | "escondido";
/** Sem produto vendido (base do sistema) não há cadeado: desligado é sempre escondido. */
const estadoDe = (mods: Record<string, unknown>, i: Item): Estado => ligado(mods, i) ? "liberado" : i.sku && mods[chaveCadeado(i.sku)] === true ? "cadeado" : "escondido";
const SELO: Record<Estado, { nome: string; cor: string; Icone: typeof Lock }> = {
  liberado: { nome: "Liberado", cor: "bg-emerald-500/15 text-emerald-600", Icone: LockOpen },
  cadeado: { nome: "Bloqueado", cor: "bg-rose-500/10 text-rose-600", Icone: Lock },
  escondido: { nome: "Escondido", cor: "bg-slate-500/15 text-[var(--color-text-muted)]", Icone: EyeOff },
};

function Chave({ on }: { on: boolean }) {
  return (
    <span aria-hidden="true" className={`shrink-0 w-9 h-5 rounded-full p-0.5 flex items-center ${on ? "bg-[var(--color-primary-blue)] justify-end" : "bg-slate-300 dark:bg-slate-700 justify-start"}`}>
      <span className="w-4 h-4 rounded-full bg-white" />
    </span>
  );
}

export function AdminEmpresaProdutos({ initialTenant, onTenantChange }: { initialTenant?: string; onTenantChange?: (name: string) => void }) {
  const { user, login, allTenantModules, updateTenantModules, getTenantModules, activeTenantName, tenantIdMap } = useAuth();
  // Empresa aberta na barra superior: é dela o menu lateral que o operador está vendo.
  const empresaAberta = activeTenantName || user?.tenantName || "";
  const { setSidebarModules } = useData();

  const [selectedTenant, setSelectedTenant] = useState<string>(initialTenant || empresaAberta);
  const [activeModules, setActiveModules] = useState<Record<string, boolean>>({});
  const [simulationRole, setSimulationRole] = useState("Administrador / Sócio");
  const [filtro, setFiltro] = useState<"todos" | Estado>("todos");
  const [expandido, setExpandido] = useState<string | null>(null);
  const empresas = Object.keys(allTenantModules).sort((a, b) => a.localeCompare(b, "pt-BR"));

  const selecionar = (name: string) => { setSelectedTenant(name); setExpandido(null); onTenantChange?.(name); };

  // Trocar a empresa na barra superior leva a tela junto.
  const empresaAbertaAnterior = useRef(empresaAberta);
  useEffect(() => {
    if (empresaAbertaAnterior.current === empresaAberta) return;
    empresaAbertaAnterior.current = empresaAberta;
    if (empresaAberta) selecionar(empresaAberta);
  }, [empresaAberta]);

  useEffect(() => {
    setActiveModules({ ...(getTenantModules(selectedTenant) as any) });
  }, [selectedTenant, allTenantModules]);

  const gravar = async (updated: Record<string, boolean>, sucesso: string) => {
    const anterior = activeModules;
    setActiveModules(updated);
    const ok = await updateTenantModules(selectedTenant, updated as any);
    if (!ok) {
      setActiveModules(anterior);
      toast.error(`Não foi possível alterar ${selectedTenant}. Nada foi gravado.`);
      return;
    }
    if (selectedTenant === empresaAberta) setSidebarModules(updated);
    toast.success(sucesso);
  };

  const mudarAcesso = (item: Item, novo: Estado) => {
    const pergunta = {
      liberado: `Liberar ${item.nome} para ${selectedTenant}?`,
      cadeado: `Mostrar ${item.nome} com cadeado para ${selectedTenant}? As pessoas dessa empresa veem a oferta, sem poder usar.`,
      escondido: `Esconder ${item.nome} de ${selectedTenant}? Some do menu e das telas dessa empresa.`,
    }[novo];
    if (!window.confirm(pergunta)) return;
    const base = aplicarAcesso(activeModules, item.chaves, telasSemTrava(item), novo === "liberado");
    const feito = { liberado: "liberado", cadeado: "bloqueado com cadeado", escondido: "escondido" }[novo];
    void gravar(item.sku ? marcarCadeado(base, item.sku, novo === "cadeado") : base, `${item.nome} ${feito} para ${selectedTenant}.`);
  };

  // Liga/desliga UMA página do módulo para a empresa (chave `pg:<rota>` = false quando oculta).
  const handleTogglePagina = async (path: string, nome: string) => {
    const ocultar = !paginaOculta(activeModules, path);
    const updated: Record<string, boolean> = { ...activeModules };
    if (ocultar) updated[chavePagina(path)] = false; else delete updated[chavePagina(path)];
    await gravar(updated, `Página "${nome}" ${ocultar ? "oculta" : "visível"} para ${selectedTenant}.`);
  };

  const applyPreset = async (presetName: string) => {
    let preset: Record<string, boolean>;
    let mensagem = "";
    switch (presetName) {
      case "ALL_ACTIVE":
        preset = { crm: true, educacao: true, produtividade: true, financeiro: true, catalogo: true, engajamento: true, rh: true, bi: true, clinica: true, marketing: true, dev: true, imobiliaria: true, concessionaria: true, varejo: true, solar: true, aurora: true };
        mensagem = "Preset Aplicado: Ecossistema Global (Todos os Módulos Ativos)";
        break;
      case "SDR_CLOSER":
        preset = { crm: true, educacao: false, produtividade: true, financeiro: false, catalogo: false, engajamento: true, rh: false, bi: true, clinica: false, marketing: true, dev: false, imobiliaria: false, concessionaria: false, varejo: false, solar: false, aurora: true };
        mensagem = "Preset Aplicado: Agência SDR & Closers";
        break;
      case "EDUCACAO":
        preset = { crm: true, educacao: true, produtividade: true, financeiro: true, catalogo: false, engajamento: true, rh: true, bi: true, clinica: false, marketing: true, dev: false, imobiliaria: false, concessionaria: false, varejo: false, solar: false, aurora: true };
        mensagem = "Preset Aplicado: Escola & Acadêmico";
        break;
      case "CLINICA":
        preset = { crm: true, educacao: false, produtividade: true, financeiro: true, catalogo: false, engajamento: true, rh: true, bi: true, clinica: true, marketing: false, dev: false, imobiliaria: false, concessionaria: false, varejo: false, solar: false, aurora: true };
        mensagem = "Preset Aplicado: Clínica & Saúde Integrada";
        break;
      case "IMOBILIARIA":
        preset = { crm: true, educacao: false, produtividade: true, financeiro: true, catalogo: false, engajamento: true, rh: true, bi: true, clinica: false, marketing: true, dev: false, imobiliaria: true, concessionaria: false, varejo: false, solar: false, aurora: true };
        mensagem = "Preset Aplicado: Imobiliária";
        break;
      case "CONCESSIONARIA":
        preset = { crm: true, educacao: false, produtividade: true, financeiro: true, catalogo: false, engajamento: true, rh: true, bi: true, clinica: false, marketing: true, dev: false, imobiliaria: false, concessionaria: true, varejo: false, solar: false, aurora: true };
        mensagem = "Preset Aplicado: Concessionária";
        break;
      case "VAREJO":
        preset = { crm: true, educacao: false, produtividade: true, financeiro: true, catalogo: true, engajamento: true, rh: true, bi: true, clinica: false, marketing: true, dev: false, imobiliaria: false, concessionaria: false, varejo: true, solar: false, aurora: true };
        mensagem = "Preset Aplicado: Varejo & Lojas";
        break;
      case "SOLAR":
        preset = { crm: true, educacao: false, produtividade: true, financeiro: true, catalogo: false, engajamento: true, rh: true, bi: true, clinica: false, marketing: false, dev: false, imobiliaria: false, concessionaria: false, varejo: false, solar: true, aurora: true };
        mensagem = "Preset Aplicado: Energia Solar";
        break;
      default:
        return;
    }
    if (preset.concessionaria !== undefined) preset.automotivo = preset.concessionaria;
    if (!window.confirm(`Aplicar o pacote em ${selectedTenant}? Ele liga e desliga vários produtos de uma vez e pode criar agentes no n8n.`)) return;
    // O pacote só redefine o que ele conhece: o resto continua como estava.
    await gravar({ ...activeModules, ...preset }, `${mensagem} em ${selectedTenant}`);
  };

  // Cria os fluxos que faltam no n8n (cadastro antigo, falha anterior ou módulo escolhido pelo próprio cliente).
  const [criandoAgentes, setCriandoAgentes] = useState(false);
  const idSelecionado = tenantIdMap[Object.keys(tenantIdMap).find(k => k.toLowerCase() === selectedTenant.toLowerCase()) || ""];
  const temModuloDeAgente = modulosDeAgenteLigados(getTenantModules(selectedTenant) as any).length > 0;
  const handleCriarAgentes = async () => {
    if (!idSelecionado) return;
    setCriandoAgentes(true);
    try {
      const r = await chamarAgentes(idSelecionado);
      if (r.status === "acionado") toast.success(`Pedido enviado: o n8n cria só os agentes que faltam para ${selectedTenant}.`);
      else if (r.status === "aguarde") toast.info(`Houve um pedido há pouco. Tente de novo em ${r.segundos} segundos.`);
      else if (r.status === "ignorado") toast.info(`Nada a criar: ${r.motivo}.`);
      else toast.error(r.motivo || "Não foi possível criar os agentes.");
    } catch (e: any) {
      toast.error(e?.message || "Não foi possível criar os agentes.");
    } finally {
      setCriandoAgentes(false);
    }
  };

  const handleSwitchRole = (role: string) => {
    setSimulationRole(role);
    if (user) login({ ...user, role });
    toast.info(`Simulação ativada para o perfil: ${role}`);
  };

  const ativos = ITENS.filter((i) => ligado(activeModules, i)).length;
  const quantos = (e: Estado) => ITENS.filter((i) => estadoDe(activeModules, i) === e).length;
  const painel = "bg-[var(--color-surface-elevated)] border border-[var(--color-border-default)] rounded-2xl";

  const filtros: [typeof filtro, string][] = [["todos", `Todos (${ITENS.length})`], ["liberado", `Liberados (${ativos})`], ["cadeado", `Bloqueados (${quantos("cadeado")})`], ["escondido", `Escondidos (${quantos("escondido")})`]];

  return (
    <div className="space-y-5">
      <Card className="p-4 space-y-3">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <label className="block w-full sm:w-96">
            <span className="block text-[11px] font-black uppercase tracking-wider text-[var(--color-text-muted)] mb-1">Empresa</span>
            <select value={selectedTenant} onChange={(e) => selecionar(e.target.value)} className="w-full h-11 px-3 rounded-xl text-sm font-bold cursor-pointer bg-[var(--color-surface)] border border-[var(--color-border-default)] text-[var(--color-text-primary)]">
              {empresas.map((nome) => <option key={nome} value={nome}>{nome}</option>)}
            </select>
          </label>
          {user?.isMaster && idSelecionado && temModuloDeAgente && (
            <button type="button" onClick={handleCriarAgentes} disabled={criandoAgentes} title="Cria no n8n os agentes dos módulos ligados que ainda não existem. Não duplica e não envia mensagem ao cliente." className="h-11 px-3.5 rounded-xl border border-[var(--color-primary-blue)]/30 bg-[var(--color-primary-blue)]/10 text-xs font-black text-[var(--color-primary-blue)] disabled:opacity-50 cursor-pointer">
              {criandoAgentes ? "Enviando..." : "Criar agentes que faltam"}
            </button>
          )}
        </div>
        <div role="group" aria-label="Mostrar" className="flex flex-wrap gap-1.5">
          {filtros.map(([id, nome]) => (
            <button key={id} type="button" aria-pressed={filtro === id} onClick={() => setFiltro(id)} className={`h-8 px-3 rounded-lg border text-[11px] font-bold cursor-pointer ${filtro === id ? "bg-[var(--color-primary-blue)] border-[var(--color-primary-blue)] !text-white" : "bg-transparent border-[var(--color-border-default)] text-[var(--color-text-muted)]"}`}>{nome}</button>
          ))}
        </div>
        <p className="text-[11px] text-[var(--color-text-muted)] m-0"><strong>Escondido</strong> some para a empresa (é o padrão do que ela não contratou). <strong>Bloqueado</strong> aparece com cadeado e a oferta de compra. Para ver como o cliente vê, troque a empresa na barra superior: o que está escondido ou bloqueado passa a valer para você também. Na sua própria empresa nada é bloqueado. A mudança é gravada na hora, e quem já está com o sistema aberto precisa recarregar a página.</p>
        {selectedTenant !== empresaAberta && empresaAberta && (
          <p className="text-[11px] font-bold text-amber-600 m-0">O menu lateral que você vê é o de {empresaAberta}, não o desta empresa.</p>
        )}
      </Card>

      {GRUPOS.map((g) => {
        const itens = g.itens.filter((i) => filtro === "todos" || estadoDe(activeModules, i) === filtro);
        if (itens.length === 0) return null;
        return (
          <section key={g.titulo} className="space-y-2">
            <h4 className="m-0 text-[11px] font-black uppercase tracking-wider text-[var(--color-text-muted)]">{g.titulo}</h4>
            <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-3 items-start">
              {itens.map((item) => {
                const id = item.chaves[0];
                const on = ligado(activeModules, item);
                const estado = estadoDe(activeModules, item);
                const { nome: selo, cor, Icone } = SELO[estado];
                const paginas = paginasDoModulo(id);
                const visiveis = paginas.filter((pg) => !paginaOculta(activeModules, pg.path)).length;
                const telas = telasSemTrava(item);
                // Produto sem tela marcada para trancar sozinha: o chat, Equipe e RH e a base do sistema.
                const aberta = !on && (!item.sku || item.sku === "SPY-MOD-ENGAJAMENTO" || item.sku === "SPY-MOD-RH") && bloqueioIncompleto(activeModules, telas);
                const semTela = PRODUTOS_E_TRAVAS.find((p) => p.sku === item.sku)?.trava === "nenhuma";
                return (
                  <article key={id} className={`${painel} p-4 flex flex-col gap-3 ${on ? "" : "!bg-[var(--color-surface-sunken)]"}`}>
                    <div className="flex items-start justify-between gap-2">
                      <h5 className="m-0 text-sm font-bold text-[var(--color-text-primary)]">{item.nome}</h5>
                      <span className={`shrink-0 inline-flex items-center gap-1 px-2 py-1 rounded-full text-[10px] font-black uppercase ${cor}`}>
                        <Icone className="w-3 h-3" aria-hidden="true" />{selo}
                      </span>
                    </div>
                    <p className="m-0 text-[11px] text-[var(--color-text-muted)] flex-1">{item.texto}</p>
                    {aberta && <p className="m-0 text-[11px] font-bold text-amber-600">Incompleto: parte ainda aparece para a empresa.</p>}
                    {semTela && <p className="m-0 text-[11px] text-[var(--color-text-muted)]">Sem tela no sistema: aqui só fica o registro do que foi contratado.</p>}
                    <div className="flex flex-wrap items-center gap-2">
                      {estado !== "liberado" && (
                        <button type="button" disabled={!selectedTenant} onClick={() => mudarAcesso(item, "liberado")} className="h-9 px-4 rounded-lg border text-xs font-black cursor-pointer bg-[var(--color-primary-blue)] border-[var(--color-primary-blue)] !text-white hover:opacity-90">Liberar</button>
                      )}
                      {estado !== "cadeado" && item.sku && !semTela && (
                        <button type="button" disabled={!selectedTenant} onClick={() => mudarAcesso(item, "cadeado")} className="h-9 px-3 rounded-lg border border-rose-500/40 text-xs font-black text-rose-600 hover:bg-rose-500/10 cursor-pointer">{on ? "Bloquear" : "Mostrar com cadeado"}</button>
                      )}
                      {estado !== "escondido" && (
                        <button type="button" disabled={!selectedTenant} onClick={() => mudarAcesso(item, "escondido")} className="h-9 px-3 rounded-lg border border-[var(--color-border-default)] text-xs font-black text-[var(--color-text-muted)] hover:bg-[var(--color-surface-sunken)] cursor-pointer">Esconder</button>
                      )}
                      {aberta && (
                        <button type="button" onClick={() => mudarAcesso(item, estado)} className="h-9 px-3 rounded-lg border border-amber-500/40 text-xs font-black text-amber-600 cursor-pointer">Aplicar de vez</button>
                      )}
                      {on && paginas.length > 1 && (
                        <button type="button" aria-expanded={expandido === id} onClick={() => setExpandido(expandido === id ? null : id)} className="ml-auto text-[11px] font-bold text-[var(--color-primary-blue)] hover:underline cursor-pointer">
                          Páginas ({visiveis} de {paginas.length})
                        </button>
                      )}
                    </div>
                    {on && expandido === id && (
                      <ul className="m-0 p-0 list-none space-y-1">
                        {paginas.map((pg) => {
                          const visivel = !paginaOculta(activeModules, pg.path);
                          return (
                            <li key={pg.path}>
                              <button type="button" role="switch" aria-checked={visivel} onClick={() => handleTogglePagina(pg.path, pg.name)} className="w-full flex items-center justify-between gap-2 px-2 py-1.5 rounded-lg bg-[var(--color-surface-sunken)] text-left cursor-pointer">
                                <span className={`text-[11px] font-semibold truncate ${visivel ? "text-[var(--color-text-primary)]" : "text-[var(--color-text-muted)] line-through"}`}>{pg.name}</span>
                                <Chave on={visivel} />
                              </button>
                            </li>
                          );
                        })}
                      </ul>
                    )}
                  </article>
                );
              })}
            </div>
          </section>
        );
      })}

      {/* Como esta empresa vende: com ou sem proposta, contrato e ordem de serviço. Desligar esconde a página, os botões e o acesso. */}
      <Card className="p-4 space-y-3">
        <div>
          <span className="text-[10px] font-black uppercase tracking-wider text-[var(--color-primary-blue)]">Como {selectedTenant || "a empresa"} vende</span>
          <p className="text-xs text-[var(--color-text-muted)] mt-1 max-w-3xl">
            Empresa que vende rápido não precisa de proposta nem contrato: desligue e o negócio vai direto para <strong>Ganho</strong>, já lançando a conta a receber no financeiro.
            Ligue de novo quando quiser; nada é apagado.
          </p>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          {[
            { path: "/app/crm/propostas", nome: "Propostas comerciais", desc: "Página de propostas e os botões “Criar Proposta” / “Vender”." },
            { path: "/app/crm/contratos", nome: "Contratos", desc: "Página de contratos (nascem das propostas aceitas)." },
            { path: "/app/ordens-servico", nome: "Ordens de serviço", desc: "Página e fluxo de ordens de serviço." },
          ].map((r) => {
            const ligado = !paginaOculta(activeModules, r.path);
            return (
              <button
                key={r.path}
                type="button"
                role="switch"
                aria-checked={ligado}
                disabled={!selectedTenant}
                onClick={() => handleTogglePagina(r.path, r.nome)}
                className={`p-3.5 rounded-2xl border text-left flex items-start justify-between gap-3 transition-all ${
                  ligado
                    ? "bg-[var(--color-surface)] border-[var(--color-primary-blue)]/50 ring-1 ring-[var(--color-primary-blue)]/20"
                    : "bg-[var(--color-surface-sunken)] border-[var(--color-border-subtle)] opacity-75"
                }`}
              >
                <span className="min-w-0">
                  <span className="block text-sm font-bold text-[var(--color-text-primary)]">{r.nome}</span>
                  <span className="block text-[11px] text-[var(--color-text-muted)] mt-0.5 leading-snug">{r.desc}</span>
                </span>
                <span className={`shrink-0 mt-0.5 px-2 py-1 rounded-full text-[10px] font-black uppercase tracking-wider ${ligado ? "bg-emerald-500/15 text-emerald-600" : "bg-[var(--color-border-subtle)] text-[var(--color-text-muted)]"}`}>
                  {ligado ? "Ligado" : "Desligado"}
                </span>
              </button>
            );
          })}
        </div>
      </Card>

        <details className={`${painel} p-4`}>
          <summary className="text-xs font-black text-[var(--color-text-primary)] cursor-pointer">Pacotes prontos (liga vários de uma vez)</summary>
          <div className="mt-3">
          <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-4 gap-2">
            {[
              { id: "ALL_ACTIVE", label: "Geral Full", sub: "Todos Ativos", icon: "🌐", color: "hover:border-[var(--color-primary-blue)]" },
              { id: "SDR_CLOSER", label: "SDR & Closers", sub: "Funil Comercial", icon: "⚡", color: "hover:border-cyan-500" },
              { id: "IMOBILIARIA", label: "Imobiliária", sub: "Imóveis & Leads", icon: "🏢", color: "hover:border-purple-500" },
              { id: "SOLAR", label: "Energia Solar", sub: "Fotovoltaico", icon: "☀️", color: "hover:border-amber-500" },
              { id: "CLINICA", label: "Saúde / Clínica", sub: "Prontuários EHR", icon: "🩺", color: "hover:border-teal-500" },
              { id: "EDUCACAO", label: "Educação / Cursos", sub: "Turmas & Aulas", icon: "🎓", color: "hover:border-indigo-500" },
              { id: "CONCESSIONARIA", label: "Concessionária", sub: "Estoque Veículos", icon: "🚗", color: "hover:border-orange-500" },
              { id: "VAREJO", label: "Varejo & PDV", sub: "Lojas & Estoque", icon: "🛍️", color: "hover:border-lime-500" },
            ].map(p => (
              <button
                key={p.id}
                type="button"
                onClick={() => applyPreset(p.id)}
                className={`p-2.5 rounded-xl border border-[var(--color-border-default)] bg-[var(--color-surface-sunken)] hover:bg-[var(--color-surface)] text-left transition-all flex flex-col items-center text-center cursor-pointer group shadow-2xs ${p.color}`}
              >
                <span className="text-base mb-1 group-hover:scale-110 transition-transform">{p.icon}</span>
                <span className="text-[11px] font-bold text-[var(--color-text-primary)] leading-tight">{p.label}</span>
                <span className="text-[9px] text-[var(--color-text-muted)] mt-0.5">{p.sub}</span>
              </button>
            ))}
          </div>
          </div>
        </details>

        <details className={`${painel} p-4`}>
          <summary className="text-xs font-black text-[var(--color-text-primary)] cursor-pointer">Simular o menu por cargo</summary>
          <p className="text-[11px] text-[var(--color-text-muted)]">Muda o cargo desta sua sessão para você ver o menu lateral de cada perfil.</p>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          {[
            { role: "Administrador / Sócio", desc: "Acesso irrestrito a configurações globais, finanças, módulos e auditoria." },
            { role: "SDR / Pré-Vendas", desc: "Focado em triagem de leads, contatos rápidos e agendamento de reuniões." },
            { role: "Médico / Clínico Closer", desc: "Acesso a prontuários EHR, telemedicina, exames e agenda de pacientes." },
            { role: "Professor / Mentor", desc: "Acesso restrito ao módulo acadêmico, turmas, aulas e certificados." },
          ].map(r => {
            const isSelected = simulationRole === r.role;
            return (
              <button
                key={r.role}
                type="button"
                onClick={() => handleSwitchRole(r.role)}
                className={`p-3.5 rounded-2xl border text-left transition-all flex flex-col justify-between gap-2 cursor-pointer ${
                  isSelected
                    ? "bg-[var(--color-primary-blue)]/10 border-[var(--color-primary-blue)] text-[var(--color-text-primary)] font-bold shadow-xs"
                    : "bg-[var(--color-surface-sunken)] border-[var(--color-border-default)] text-[var(--color-text-muted)] hover:text-[var(--color-text-primary)] hover:bg-[var(--color-surface)]"
                }`}
              >
                <div className="flex items-center justify-between w-full">
                  <span className="font-bold text-xs text-[var(--color-text-primary)]">{r.role}</span>
                  <span
                    className={`w-3.5 h-3.5 rounded-full border flex items-center justify-center ${
                      isSelected ? "border-[var(--color-primary-blue)] bg-[var(--color-primary-blue)]" : "border-slate-400"
                    }`}
                  >
                    {isSelected && <span className="w-1.5 h-1.5 rounded-full bg-white" />}
                  </span>
                </div>
                <span className="text-[10px] text-[var(--color-text-muted)] leading-relaxed">
                  {r.desc}
                </span>
              </button>
            );
          })}
        </div>

        </details>
    </div>
  );
}

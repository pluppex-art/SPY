import { useMemo, useState } from "react";
import { toast } from "sonner";
import { Copy, MessageCircle, Pencil, Plus, Save, UserPlus, Users, CheckCircle2, Clock, Link as LinkIcon, User, Phone, Mail, QrCode, DollarSign } from "lucide-react";
import { PageContainer } from "../../components/PageContainer";
import { Card } from "../../components/ui/card";
import { Button } from "../../components/ui/button";
import { Modal } from "../../components/ui/modal";
import { KpiFilterCard, FilterBar, FilterSearch, FilterSelect } from "../../components/ui/kpi-filter-card";
import { Field, ModalFooter, ModalTitle, inputCls, selectCls } from "../finance/components/ModalKit";
import { Exibicao, SeletorDeModo, useModo } from "../../components/ui/exibicao";
import { LeadDetailsModal } from "../../components/ui/LeadDetailsModal";
import { useData } from "../../contexts/DataContext";
import { useAuth } from "../../contexts/AuthContext";
import { supabase } from "../../lib/supabase";
import { formatPhone, normalizeText } from "../../lib/utils";
import { useIndicacoes } from "../../lib/useIndicacoes";
import { buscarContatos, gerarCodigo, linkDoIndicador, situacaoDaVenda, type Parceiro } from "../../lib/indicacoes";

const dataBR = (d?: string | null) => (d ? d.slice(0, 10).split("-").reverse().join("/") : "—");
const COR_SITUACAO: Record<string, string> = { "Virou cliente": "bg-success/10 text-success", "Em negociação": "bg-warning/10 text-warning", "Não fechou": "bg-danger/10 text-danger", "Sem lead": "bg-[var(--color-surface-sunken)] text-[var(--color-text-muted)]" };
const VAZIO = { name: "", phone: "", email: "", pix_key: "", commission_type: "fixo" as Parceiro["commission_type"], commission_rate: "", vendedor: "" };

/** Vendas › Parcerias e Indicações: o vendedor cadastra o parceiro, envia o link e acompanha quem foi indicado. */
export default function IndicacoesVendas() {
  const { parceiros, indicacoes, leads, leadPorId, carregando, erro, recarregar, tenantId, restritoPorCargo, sellerRestricted } = useIndicacoes();
  const { colaboradores, appSettings, clienteBase } = useData() as any;
  const { user } = useAuth();
  const [aba, setAba] = useState<"parceiros" | "indicacoes">("parceiros");
  const [busca, setBusca] = useState("");
  const [vendedor, setVendedor] = useState("");
  const [editando, setEditando] = useState<Parceiro | "novo" | null>(null);
  const [form, setForm] = useState(VAZIO);
  const [salvando, setSalvando] = useState(false);
  const [indicando, setIndicando] = useState<Parceiro | null>(null);
  const [indicado, setIndicado] = useState({ nome: "", telefone: "", email: "", empresa: "" });
  const [modo, setModo] = useModo("crm-indicacoes-parceiros", "card");

  const [sugerindo, setSugerindo] = useState(false);
  const [leadAberto, setLeadAberto] = useState<string | null>(null);
  // Vendedor restrito aos próprios dados só vê sugestões dos leads dele (a base de clientes é da empresa toda).
  const sugestoes = useMemo(() => (indicando && sugerindo ? buscarContatos(sellerRestricted ? [] : clienteBase, leads, indicado.nome) : []), [indicando, sugerindo, sellerRestricted, clienteBase, leads, indicado.nome]);

  const nomesEquipe = useMemo(() => {
    const nomes = ((colaboradores || []) as any[]).filter((c) => (c.status || "Ativo") === "Ativo").map((c) => c.nome as string);
    if (user?.name && !nomes.includes(user.name)) nomes.push(user.name);
    return nomes.filter(Boolean).sort((a, b) => a.localeCompare(b, "pt-BR"));
  }, [colaboradores, user?.name]);
  const vendedores = useMemo(() => [...new Set(parceiros.map((p) => p.vendedor_nome).filter(Boolean) as string[])].sort(), [parceiros]);

  const q = normalizeText(busca);
  const parceirosFiltrados = parceiros.filter((p) => (!vendedor || p.vendedor_nome === vendedor) && (!q || normalizeText(`${p.name} ${p.phone || ""} ${p.email || ""}`).includes(q)));
  const indicacoesFiltradas = indicacoes.filter((i) => (!vendedor || i.vendedor_nome === vendedor) && (!q || normalizeText(`${i.referred_name} ${i.referrer_name} ${i.referred_contact || ""}`).includes(q)));
  const situacao = (leadId?: string | null) => situacaoDaVenda(leadId ? leadPorId.get(leadId) : undefined);
  const viraram = indicacoes.filter((i) => situacao(i.lead_id) === "Virou cliente").length;

  const abrir = (p: Parceiro | "novo") => {
    const padrao = Number(appSettings?.indicacao_comissao_padrao) || 0;
    setForm(p === "novo"
      ? { ...VAZIO, vendedor: user?.name || "", commission_rate: padrao ? String(padrao) : "" }
      : { name: p.name, phone: p.phone || "", email: p.email || "", pix_key: p.pix_key || "", commission_type: p.commission_type, commission_rate: String(p.commission_rate ?? ""), vendedor: p.vendedor_nome || "" });
    setEditando(p);
  };

  const salvar = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!supabase || !tenantId || !editando) return;
    const taxa = Number(String(form.commission_rate || "0").replace(",", "."));
    if (!form.name.trim()) { toast.error("Informe o nome do parceiro."); return; }
    if (!Number.isFinite(taxa) || taxa < 0 || (form.commission_type === "percentual" && taxa > 100)) { toast.error("Informe uma comissão válida."); return; }
    const nomeVendedor = restritoPorCargo ? (editando === "novo" ? user?.name : editando.vendedor_nome) : form.vendedor;
    const colab = ((colaboradores || []) as any[]).find((c) => c.nome === nomeVendedor);
    const vendedorId = colab?.user_id || (nomeVendedor && nomeVendedor === user?.name ? user?.id : null) || null;
    const dados = {
      name: form.name.trim(), phone: form.phone.trim() || null, email: form.email.trim() || null, pix_key: form.pix_key.trim() || null,
      commission_type: form.commission_type, commission_rate: taxa, vendedor_nome: nomeVendedor || null, vendedor_id: vendedorId,
    };
    setSalvando(true);
    const r = editando === "novo"
      ? await supabase.from("afiliados").insert({ ...dados, tenant_id: tenantId, code: gerarCodigo(form.name), status: "Ativo" }).select("id")
      : await supabase.from("afiliados").update(dados).eq("id", editando.id).select("id");
    setSalvando(false);
    if (r.error || !r.data?.length) { toast.error("Não foi possível salvar o parceiro."); return; }
    toast.success(editando === "novo" ? "Parceiro cadastrado. Copie o link e envie para ele." : "Parceiro atualizado.");
    setEditando(null);
    void recarregar();
  };

  const alternarStatus = async (p: Parceiro) => {
    const status = p.status === "Ativo" ? "Inativo" : "Ativo";
    const r = await supabase!.from("afiliados").update({ status }).eq("id", p.id).select("id");
    if (r.error || !r.data?.length) { toast.error("Não foi possível alterar."); return; }
    toast.success(status === "Ativo" ? "Link reativado." : "Link desativado. As indicações já feitas continuam registradas.");
    void recarregar();
  };

  const link = (p: Parceiro) => linkDoIndicador(window.location.origin, p.code);
  const copiar = async (p: Parceiro) => {
    try { await navigator.clipboard.writeText(link(p)); toast.success("Link copiado."); } catch { toast.error("Não foi possível copiar."); }
  };
  const enviarWhatsApp = (p: Parceiro) => {
    const d = (p.phone || "").replace(/\D/g, "");
    const texto = `Olá, ${p.name.split(" ")[0]}! Este é o seu link de indicação: ${link(p)}\nÉ só enviar para quem você quiser indicar.`;
    window.open(`https://wa.me/${d ? (d.length <= 11 ? `55${d}` : d) : ""}?text=${encodeURIComponent(texto)}`, "_blank", "noopener");
  };

  const registrar = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!indicando) return;
    setSalvando(true);
    try {
      // Mesma porta do link: cria (ou acha) o lead do vendedor e registra a indicação.
      const r = await fetch(`/api/public/indicacao/${encodeURIComponent(indicando.code)}`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(indicado) });
      const j = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(j?.error || "Não foi possível registrar.");
      toast.success("Indicação registrada e lead enviado para o funil.");
      setIndicando(null);
      setIndicado({ nome: "", telefone: "", email: "", empresa: "" });
      void recarregar();
    } catch (err: any) { toast.error(err.message); }
    setSalvando(false);
  };

  const comissao = (p: Parceiro) => (p.commission_type === "percentual" ? `${Number(p.commission_rate)}% da venda` : Number(p.commission_rate).toLocaleString("pt-BR", { style: "currency", currency: "BRL" }));
  const botao = "p-2 rounded-lg border border-[var(--color-border-subtle)] bg-[var(--color-surface-sunken)] text-[var(--color-text-muted)] hover:text-[var(--color-primary-blue)] cursor-pointer";

  return (
    <PageContainer
      title="Parcerias e Indicações"
      description="Cadastre quem indica, envie o link dele e acompanhe cada pessoa indicada até a venda."
      actions={<Button onClick={() => abrir("novo")} className="h-9 px-4 text-xs font-black gap-1.5"><UserPlus className="w-4 h-4" /> Novo parceiro</Button>}
    >
      <div className="space-y-4">
        <KpiFilterCard
          id="crmIndicacoes"
          kpis={[
            { label: "Parceiros ativos", value: parceiros.filter((p) => p.status === "Ativo").length, icon: Users, tone: "primary" },
            { label: "Pessoas indicadas", value: indicacoes.length, icon: UserPlus, tone: "info" },
            { label: "Em negociação", value: indicacoes.filter((i) => situacao(i.lead_id) === "Em negociação").length, icon: Clock, tone: "warning" },
            { label: "Viraram cliente", value: viraram, icon: CheckCircle2, tone: "success" },
          ]}
          activeCount={(busca ? 1 : 0) + (vendedor ? 1 : 0)}
          onClear={() => { setBusca(""); setVendedor(""); }}
        >
          <FilterBar>
            <FilterSearch value={busca} onChange={setBusca} placeholder="Buscar por parceiro, indicado ou contato..." />
            {!sellerRestricted && <FilterSelect icon={User} value={vendedor} onChange={setVendedor} options={vendedores} allLabel="Todos os vendedores" />}
          </FilterBar>
        </KpiFilterCard>

        <div role="tablist" className="flex gap-1 border-b border-[var(--color-border-subtle)]">
          {([["parceiros", `Parceiros (${parceirosFiltrados.length})`], ["indicacoes", `Pessoas indicadas (${indicacoesFiltradas.length})`]] as const).map(([k, rotulo]) => (
            <button key={k} role="tab" aria-selected={aba === k} type="button" onClick={() => setAba(k)} className={`px-3 py-2 text-xs font-bold border-b-2 -mb-px cursor-pointer bg-transparent ${aba === k ? "border-[var(--color-primary-blue)] text-[var(--color-primary-blue)]" : "border-transparent text-[var(--color-text-muted)]"}`}>{rotulo}</button>
          ))}
        </div>

        {erro && <p role="alert" className="text-xs text-danger">{erro}</p>}
        {carregando ? <Card className="p-10 text-center text-xs text-[var(--color-text-muted)]">Carregando...</Card> : aba === "parceiros" ? (
          parceirosFiltrados.length === 0 ? (
            <Card className="p-10 text-center space-y-3">
              <p className="text-sm font-bold">{parceiros.length ? "Nenhum parceiro com esse filtro." : "Nenhum parceiro ainda."}</p>
              {!parceiros.length && <p className="text-xs text-[var(--color-text-muted)]">1. Cadastre quem vai indicar. 2. Envie o link dele. 3. Quem preencher entra no seu funil.</p>}
            </Card>
          ) : (<>
            <div className="flex justify-end"><SeletorDeModo value={modo} onChange={setModo} /></div>
            {modo === "lista" ? (
              <Card className="overflow-x-auto p-0">
                <table className="w-full text-xs text-left">
                  <thead className="bg-[var(--color-surface-sunken)] text-[var(--color-text-muted)] uppercase text-[10px] tracking-wider">
                    <tr><th className="p-3">Parceiro</th><th className="p-3">Vendedor</th><th className="p-3">Comissão</th><th className="p-3">Indicados</th><th className="p-3">Viraram cliente</th><th className="p-3 text-right">Ações</th></tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--color-border-subtle)]">
                    {parceirosFiltrados.map((p) => {
                      const dele = indicacoes.filter((i) => i.affiliate_id === p.id);
                      return (
                        <tr key={p.id} className={p.status === "Inativo" ? "opacity-60" : ""}>
                          <td className="p-3"><b>{p.name}</b><br /><span className="text-[var(--color-text-muted)]">{p.phone || p.email || ""}</span></td>
                          <td className="p-3">{p.vendedor_nome || "não definido"}</td>
                          <td className="p-3 whitespace-nowrap">{comissao(p)}</td>
                          <td className="p-3 font-mono">{dele.length}</td>
                          <td className="p-3 font-mono">{dele.filter((i) => situacao(i.lead_id) === "Virou cliente").length}</td>
                          <td className="p-3">
                            <div className="flex items-center justify-end gap-1.5">
                              {p.status === "Ativo" ? (<>
                                <button type="button" className={botao} onClick={() => copiar(p)} aria-label="Copiar link" title="Copiar link"><Copy className="w-3.5 h-3.5" /></button>
                                <button type="button" className={botao} onClick={() => enviarWhatsApp(p)} aria-label="Enviar link por WhatsApp" title="Enviar por WhatsApp"><MessageCircle className="w-3.5 h-3.5" /></button>
                                <button type="button" className={botao} onClick={() => setIndicando(p)} aria-label="Registrar indicado" title="Registrar indicado"><Plus className="w-3.5 h-3.5" /></button>
                              </>) : null}
                              <button type="button" className={botao} onClick={() => abrir(p)} aria-label={`Editar ${p.name}`} title="Editar"><Pencil className="w-3.5 h-3.5" /></button>
                              <button type="button" onClick={() => alternarStatus(p)} className="text-[11px] font-bold text-[var(--color-text-muted)] hover:text-danger cursor-pointer bg-transparent border-none whitespace-nowrap">{p.status === "Ativo" ? "Desativar link" : "Reativar link"}</button>
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </Card>
            ) : (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
              {parceirosFiltrados.map((p) => {
                const dele = indicacoes.filter((i) => i.affiliate_id === p.id);
                return (
                  <Card key={p.id} className={`p-4 space-y-3 ${p.status === "Inativo" ? "opacity-60" : ""}`}>
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <p className="font-black text-sm truncate">{p.name}</p>
                        <p className="text-[11px] text-[var(--color-text-muted)]">Vendedor: {p.vendedor_nome || "não definido"} · Comissão: {comissao(p)}</p>
                        <p className="text-[11px] text-[var(--color-text-muted)]">{dele.length} indicado(s) · {dele.filter((i) => situacao(i.lead_id) === "Virou cliente").length} virou cliente</p>
                      </div>
                      <button type="button" className={botao} onClick={() => abrir(p)} aria-label={`Editar ${p.name}`}><Pencil className="w-3.5 h-3.5" /></button>
                    </div>
                    {p.status === "Ativo" ? (<>
                      <div className="flex items-center gap-2">
                        <input readOnly value={link(p)} aria-label="Link de indicação" onFocus={(e) => e.currentTarget.select()} className={`${inputCls()} font-mono flex-1 min-w-0`} />
                        <button type="button" className={botao} onClick={() => copiar(p)} aria-label="Copiar link" title="Copiar link"><Copy className="w-4 h-4" /></button>
                        <button type="button" className={botao} onClick={() => enviarWhatsApp(p)} aria-label="Enviar link por WhatsApp" title="Enviar por WhatsApp"><MessageCircle className="w-4 h-4" /></button>
                      </div>
                      <div className="flex items-center justify-between gap-2">
                        <Button variant="outline" onClick={() => setIndicando(p)} className="h-8 px-3 text-xs font-bold gap-1.5"><Plus className="w-3.5 h-3.5" /> Registrar indicado</Button>
                        <button type="button" onClick={() => alternarStatus(p)} className="text-[11px] font-bold text-[var(--color-text-muted)] hover:text-danger cursor-pointer bg-transparent border-none">Desativar link</button>
                      </div>
                    </>) : (
                      <Button variant="outline" onClick={() => alternarStatus(p)} className="h-8 px-3 text-xs font-bold">Reativar link</Button>
                    )}
                  </Card>
                );
              })}
            </div>
            )}
          </>)
        ) : (
          <Card className="overflow-x-auto p-0">
            {indicacoesFiltradas.length === 0 ? <p className="p-10 text-center text-xs text-[var(--color-text-muted)]">Nenhuma pessoa indicada ainda.</p> : (
              <Exibicao id="crm-indicacoes-indicados" natural="lista"><table className="w-full text-xs text-left">
                <thead className="bg-[var(--color-surface-sunken)] text-[var(--color-text-muted)] uppercase text-[10px] tracking-wider">
                  <tr><th className="p-3">Indicado</th><th className="p-3">Quem indicou</th><th className="p-3">Vendedor</th><th className="p-3">Data</th><th className="p-3">Venda</th><th className="p-3">Comissão</th></tr>
                </thead>
                <tbody className="divide-y divide-[var(--color-border-subtle)]">
                  {indicacoesFiltradas.map((i) => (
                    <tr key={i.id}>
                      <td className="p-3">{i.lead_id && leadPorId.has(i.lead_id)
                        ? <button type="button" onClick={() => setLeadAberto(i.lead_id!)} title="Abrir os detalhes do lead" className="font-bold bg-transparent border-0 p-0 cursor-pointer text-left text-[var(--color-primary-blue)] hover:underline">{i.referred_name}</button>
                        : <b>{i.referred_name}</b>}<br /><span className="text-[var(--color-text-muted)]">{i.referred_contact || ""}</span></td>
                      <td className="p-3">{i.referrer_name}</td>
                      <td className="p-3">{i.vendedor_nome || "—"}</td>
                      <td className="p-3 font-mono">{dataBR(i.date_indicated)}</td>
                      <td className="p-3"><span className={`px-2 py-1 rounded-full text-[10px] font-bold whitespace-nowrap ${COR_SITUACAO[situacao(i.lead_id)]}`}>{situacao(i.lead_id)}</span></td>
                      <td className="p-3 text-[var(--color-text-muted)]">{i.status}</td>
                    </tr>
                  ))}
                </tbody>
              </table></Exibicao>
            )}
          </Card>
        )}
      </div>

      {leadAberto && leadPorId.has(leadAberto) && <LeadDetailsModal isOpen onClose={() => setLeadAberto(null)} lead={leadPorId.get(leadAberto)} />}

      <Modal isOpen={editando !== null} onClose={() => !salvando && setEditando(null)} maxWidth="max-w-xl"
        title={<ModalTitle icon={UserPlus} title={editando === "novo" ? "Novo parceiro" : "Editar parceiro"} subtitle="Quem indica clientes. Ele ganha um link só dele." />}>
        <form onSubmit={salvar} className="space-y-4" noValidate>
          <Field label="Nome do parceiro" icon={User} required><input autoFocus className={inputCls()} value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} maxLength={120} /></Field>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <Field label="WhatsApp" icon={Phone}><input className={inputCls()} inputMode="tel" value={form.phone} onChange={(e) => setForm({ ...form, phone: formatPhone(e.target.value) })} /></Field>
            <Field label="E-mail" icon={Mail}><input className={inputCls()} type="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} /></Field>
            <Field label="Tipo de comissão" icon={DollarSign}>
              <select className={selectCls()} value={form.commission_type} onChange={(e) => setForm({ ...form, commission_type: e.target.value as Parceiro["commission_type"] })}>
                <option value="fixo">Valor fixo (R$)</option><option value="percentual">Percentual da venda (%)</option>
              </select>
            </Field>
            <Field label={form.commission_type === "fixo" ? "Valor por indicação (R$)" : "Percentual (%)"} icon={DollarSign}><input className={inputCls()} type="number" min="0" step="0.01" value={form.commission_rate} onChange={(e) => setForm({ ...form, commission_rate: e.target.value })} /></Field>
          </div>
          <Field label="Chave Pix" icon={QrCode} hint="Usada pelo financeiro para pagar a comissão."><input className={inputCls()} value={form.pix_key} onChange={(e) => setForm({ ...form, pix_key: e.target.value })} /></Field>
          {!restritoPorCargo && (
            <Field label="Vendedor responsável" icon={LinkIcon} hint="Os leads indicados por este parceiro ficam com este vendedor.">
              <select className={selectCls()} value={form.vendedor} onChange={(e) => setForm({ ...form, vendedor: e.target.value })}>
                <option value="">Não definido</option>
                {form.vendedor && !nomesEquipe.includes(form.vendedor) && <option value={form.vendedor}>{form.vendedor}</option>}
                {nomesEquipe.map((n) => <option key={n} value={n}>{n}</option>)}
              </select>
            </Field>
          )}
          <ModalFooter onCancel={() => setEditando(null)} saving={salvando} submitLabel="Salvar parceiro" submitIcon={Save} />
        </form>
      </Modal>

      <Modal isOpen={indicando !== null} onClose={() => !salvando && setIndicando(null)} maxWidth="max-w-xl"
        title={<ModalTitle icon={Plus} title="Registrar indicado" subtitle={indicando ? `Indicado por ${indicando.name}` : ""} />}>
        <form onSubmit={registrar} className="space-y-4">
          <div>
            <Field label="Nome" icon={User} required hint="digite ou escolha quem já está no SPY">
              <input autoFocus required autoComplete="off" className={inputCls()} value={indicado.nome}
                onChange={(e) => { setIndicado({ ...indicado, nome: e.target.value }); setSugerindo(true); }}
                onBlur={() => setSugerindo(false)}
                onKeyDown={(e) => { if (e.key === "Escape" && sugestoes.length) { e.stopPropagation(); setSugerindo(false); } }} />
            </Field>
            {sugestoes.length > 0 && (
              <ul aria-label="Já estão no SPY" onMouseDown={(e) => e.preventDefault()} className="mt-1 max-h-56 overflow-y-auto list-none p-1 rounded-lg border border-[var(--color-border-default)] bg-[var(--color-surface)] shadow-md">
                {sugestoes.map((c) => (
                  <li key={c.chave}>
                    <button type="button" onMouseDown={(e) => e.preventDefault()}
                      onClick={() => { setIndicado({ nome: c.nome, telefone: c.telefone ? formatPhone(c.telefone) : "", email: c.email, empresa: c.empresa }); setSugerindo(false); }}
                      className="w-full text-left rounded-md px-3 py-2 bg-transparent border-none cursor-pointer hover:bg-[var(--color-surface-sunken)]">
                      <span className="flex items-center justify-between gap-2"><b className="text-xs truncate">{c.nome}</b><span className="shrink-0 text-[10px] font-bold uppercase text-[var(--color-primary-blue)]">{c.tipo}</span></span>
                      <span className="block text-[11px] text-[var(--color-text-muted)] truncate">{[c.telefone && formatPhone(c.telefone), c.email, c.empresa].filter(Boolean).join(" · ") || "Sem contato cadastrado"}</span>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <Field label="WhatsApp com DDD" icon={Phone} required><input required className={inputCls()} inputMode="tel" value={indicado.telefone} onChange={(e) => setIndicado({ ...indicado, telefone: formatPhone(e.target.value) })} /></Field>
            <Field label="E-mail" icon={Mail}><input className={inputCls()} type="email" value={indicado.email} onChange={(e) => setIndicado({ ...indicado, email: e.target.value })} /></Field>
          </div>
          <Field label="Empresa" icon={Users}><input className={inputCls()} value={indicado.empresa} onChange={(e) => setIndicado({ ...indicado, empresa: e.target.value })} /></Field>
          <ModalFooter onCancel={() => setIndicando(null)} saving={salvando} submitLabel="Registrar" submitIcon={Save} />
        </form>
      </Modal>
    </PageContainer>
  );
}

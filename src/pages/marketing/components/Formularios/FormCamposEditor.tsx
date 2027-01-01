import { useEffect, useState } from "react";
import { Save, Copy, Check } from "lucide-react";
import { useCopiado } from "../../../../hooks/useCopiado";
import { IconeTroca } from "../../../../components/ui/IconeTroca";
import { CamposLista } from "./CamposLista";
import { toast } from "sonner";
import { useData } from "../../../../contexts/DataContext";
import { supabase } from "../../../../lib/supabase";
import { friendlyError } from "../../../../lib/friendlyError";
import { CAMPOS_PADRAO, normalizarCampos, type CampoForm } from "../../../../lib/formularioCampos";

import { campoInput as input } from "./CamposLista";

interface Props { formId: string; link: string; camposIniciais: CampoForm[]; mensagemInicial: string; passoAPassoInicial: boolean;
  /** Formulário de uma landing page: salvar passa a valer no lugar do formulário que veio no HTML. */
  idPagina?: string; controlado?: boolean }

/** Editor dos campos de um formulário hospedado no sistema (nome, tipo, obrigatório, opções, mensagem final). */
export function FormCamposEditor({ formId, link, camposIniciais, mensagemInicial, passoAPassoInicial, idPagina, controlado }: Props) {
  const [copiado, marcarCopiado] = useCopiado();
  const { marketingForms, setMarketingForms, marketingLandingPages, setMarketingLandingPages } = useData();
  const [campos, setCampos] = useState<CampoForm[]>(camposIniciais.length ? camposIniciais : CAMPOS_PADRAO);
  const [mensagem, setMensagem] = useState(mensagemInicial);
  const [passoAPasso, setPassoAPasso] = useState(passoAPassoInicial);
  const [salvando, setSalvando] = useState(false);
  // Botão do formulário de uma página: fica no conteúdo da página. "atual" é o texto que veio no HTML.
  const [botao, setBotao] = useState({ texto: "", cor: "", nota: "" });
  const [atualNaPagina, setAtualNaPagina] = useState("");
  const [lido, setLido] = useState(!idPagina);

  useEffect(() => {
    if (!idPagina || !supabase) return;
    let vivo = true;
    supabase.from("marketing_landing_pages").select("conteudo").eq("id", idPagina).maybeSingle().then(({ data }) => {
      if (!vivo || !data) return;
      const c = (data.conteudo || {}) as any;
      setBotao({ texto: c.botaoTexto || "", cor: c.botaoCor || "", nota: c.botaoNota || "" });
      const doc = new DOMParser().parseFromString(String(c.html || ""), "text/html");
      const b = doc.querySelector("form button[type=submit], form button:not([type]), form input[type=submit]");
      setAtualNaPagina((b?.getAttribute("value") || b?.textContent || "").trim());
      setLido(true);
    });
    return () => { vivo = false; };
  }, [idPagina]);


  const salvar = async () => {
    const limpos = normalizarCampos(campos.map((c) => ({ ...c, opcoes: c.tipo === "opcoes" ? c.opcoes : undefined })));
    if (limpos.length !== campos.length) { toast.error("Revise os campos: todos precisam de um título, e “Escolha uma opção” precisa de pelo menos 2 opções."); return; }
    const temContato = limpos.some((c) => c.tipo === "telefone" || c.tipo === "email");
    if (!temContato) { toast.error("Inclua pelo menos um campo de WhatsApp/telefone ou de e-mail, senão o lead chega sem contato."); return; }
    if (!limpos.some((c) => c.id === "nome" || (c.tipo === "texto" && /nome/i.test(c.label)))) { toast.error("Inclua um campo de nome (com a palavra “nome” no título)."); return; }
    if (!lido) { toast.error("Ainda estou lendo a página. Tente de novo em instantes."); return; }
    setSalvando(true);
    const patch = { ...(idPagina ? { hospedado: true } : {}), campos: limpos, mensagem_sucesso: mensagem.trim() || null, layout_mode: passoAPasso ? "passo_a_passo" : "scroll" };
    const { error } = supabase ? await supabase.from("marketing_forms").update(patch).eq("id", formId) : { error: { message: "sem conexão" } as any };
    if (!error && idPagina && supabase) {
      // Avisa a página para usar estas perguntas.
      const { data: atual, error: e1 } = await supabase.from("marketing_landing_pages").select("conteudo").eq("id", idPagina).maybeSingle();
      const conteudo = { ...(atual?.conteudo || {}), formSistema: true, botaoTexto: botao.texto.trim(), botaoCor: botao.cor, botaoNota: botao.nota.trim() };
      const { error: e2 } = atual ? await supabase.from("marketing_landing_pages").update({ conteudo }).eq("id", idPagina) : { error: e1 };
      if (!atual || e2) { setSalvando(false); toast.error(`As perguntas foram salvas, mas a página não foi atualizada: ${e2?.message || e1?.message || "página não encontrada"}`); return; }
      setMarketingLandingPages((marketingLandingPages || []).map((p: any) => (p.id === idPagina ? { ...p, conteudo } : p)));
    }
    setSalvando(false);
    if (error) { toast.error(/campos|mensagem_sucesso|hospedado/i.test(error.message) ? "O banco ainda não tem as colunas dos formulários próprios (migração 20261127). Peça para a equipe técnica aplicar." : `Não foi possível salvar: ${friendlyError(error)}`); return; }
    setMarketingForms((marketingForms || []).map((f: any) => (f.id === formId ? { ...f, ...patch } : f)));
    toast.success(idPagina ? "Formulário salvo. A página já mostra a nova versão." : "Formulário atualizado. O link já mostra a nova versão.");
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2 rounded-xl border border-[var(--color-border-default)] bg-[var(--color-surface-sunken)] p-3">
        <span className="text-[11px] text-[var(--color-text-muted)]">Link para divulgar:</span>
        <code className="text-[11px] text-orange-300 break-all">{link}</code>
        <button type="button" onClick={() => navigator.clipboard.writeText(link).then(() => { marcarCopiado(); toast.success("Link copiado."); })} className="text-[11px] font-bold text-[var(--color-text-muted)] hover:text-[var(--color-text-primary)] flex items-center gap-1"><IconeTroca trocado={copiado} antes={<Copy className="w-3.5 h-3.5" />} depois={<Check className="w-3.5 h-3.5" />} />Copiar</button>
      </div>

      {idPagina && !controlado && <p className="text-xs text-[var(--color-text-muted)] rounded-xl border border-orange-500/30 bg-orange-500/5 p-3">Hoje a página usa o formulário que veio dentro dela. Ao <b>salvar</b>, passa a usar estas perguntas, este botão e este formato.</p>}

      <CamposLista campos={campos} setCampos={setCampos} />

      {idPagina && (
        <div className="rounded-xl border border-[var(--color-border-default)] bg-[var(--color-surface-sunken)] p-3 space-y-3">
          <div className="grid sm:grid-cols-[1fr_auto] gap-3">
            <div><label className="text-[10px] font-bold text-[var(--color-text-muted)] uppercase tracking-wider">Texto do botão</label><input className={input + " mt-1"} value={botao.texto} maxLength={60} onChange={(e) => setBotao({ ...botao, texto: e.target.value })} placeholder={atualNaPagina || "Enviar"} /></div>
            <div><label className="text-[10px] font-bold text-[var(--color-text-muted)] uppercase tracking-wider">Cor do botão</label>
              <div className="flex items-center gap-2 mt-1 h-9">
                <input type="color" value={botao.cor || "#22c55e"} onChange={(e) => setBotao({ ...botao, cor: e.target.value })} aria-label="Cor do botão" className="h-9 w-14 rounded-lg border border-[var(--color-border-default)] bg-transparent cursor-pointer" />
                {botao.cor ? <button type="button" onClick={() => setBotao({ ...botao, cor: "" })} className="text-[11px] font-bold text-orange-500 hover:underline">Usar a da página</button> : <span className="text-[11px] text-[var(--color-text-muted)]">A da página</span>}
              </div>
            </div>
          </div>
          <div><label className="text-[10px] font-bold text-[var(--color-text-muted)] uppercase tracking-wider">Texto abaixo do botão</label><input className={input + " mt-1"} value={botao.nota} maxLength={200} onChange={(e) => setBotao({ ...botao, nota: e.target.value })} placeholder="Deixe vazio para manter o que a página já tem" /></div>
        </div>
      )}

      <div className="grid sm:grid-cols-2 gap-3">
        <div><label className="text-[10px] font-bold text-[var(--color-text-muted)] uppercase tracking-wider">Mensagem depois de enviar</label><input className={input + " mt-1"} value={mensagem} maxLength={300} onChange={(e) => setMensagem(e.target.value)} placeholder="Recebemos suas informações! Em breve entraremos em contato." /></div>
        <div><label className="text-[10px] font-bold text-[var(--color-text-muted)] uppercase tracking-wider">Formato</label>
          <div className="grid grid-cols-2 gap-2 mt-1">
            {[["Passo a passo", true], ["Tudo na mesma página", false]].map(([n, v]) => <button key={String(n)} type="button" onClick={() => setPassoAPasso(v as boolean)} className={`h-9 rounded-lg border text-[11px] font-bold ${passoAPasso === v ? "border-orange-500 bg-orange-500/15 text-[var(--color-text-primary)]" : "border-[var(--color-border-default)] text-[var(--color-text-muted)]"}`}>{n as string}</button>)}
          </div>
        </div>
      </div>

      <div className="flex justify-end"><button type="button" onClick={salvar} disabled={salvando} className="px-5 h-10 rounded-xl bg-orange-600 hover:bg-orange-500 text-white text-[11px] font-black uppercase tracking-wider flex items-center gap-2 disabled:opacity-50"><Save className="w-4 h-4" />{salvando ? "Salvando…" : "Salvar formulário"}</button></div>
    </div>
  );
}

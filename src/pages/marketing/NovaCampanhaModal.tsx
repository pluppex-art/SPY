import { useEffect, useMemo, useRef, useState } from "react";
import { Check, ImagePlus, Loader2, ShieldCheck } from "lucide-react";
import { toast } from "sonner";
import { Modal } from "../../components/ui/modal";
import { Button } from "../../components/ui/button";
import { Input } from "../../components/ui/input";
import { FormField } from "../../components/ui/form-field";
import { useAuth } from "../../contexts/AuthContext";
import { apiFetch } from "../../lib/apiClient";
import { BOTOES_SPY, OBJETIVOS_SPY, validarForm, type FormCampanha } from "../../lib/metaCampanha";

const PASSOS = ["Objetivo e orçamento", "Público", "Anúncio", "Revisar"] as const;
const VAZIO: FormCampanha = { nome: "", objetivo: "trafego", orcamentoDiario: 30, inicio: "", fim: "", idadeMin: 18, idadeMax: 65, genero: "todos", paginaId: "", texto: "", titulo: "", descricao: "", link: "", botao: "LEARN_MORE" };
const select = "flex h-10 w-full rounded-[var(--radius-control)] border border-[var(--color-border-default)] bg-[var(--color-surface-elevated)] px-3 text-sm text-[var(--color-text-primary)] cursor-pointer";

/** Reduz a foto para caber no envio (até 1600 px, JPEG): o servidor recusa arquivos grandes e a Meta não precisa de mais. */
async function reduzirImagem(arquivo: File): Promise<{ base64: string; previa: string }> {
  const url = URL.createObjectURL(arquivo);
  try {
    const img = await new Promise<HTMLImageElement>((ok, erro) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => erro(new Error("Não consegui abrir a imagem.")); i.src = url; });
    const k = Math.min(1, 1600 / Math.max(img.width, img.height));
    const c = document.createElement("canvas"); c.width = Math.round(img.width * k); c.height = Math.round(img.height * k);
    const ctx = c.getContext("2d"); if (!ctx) throw new Error("Não consegui preparar a imagem.");
    ctx.fillStyle = "#fff"; ctx.fillRect(0, 0, c.width, c.height); ctx.drawImage(img, 0, 0, c.width, c.height);
    const previa = c.toDataURL("image/jpeg", 0.85);
    return { base64: previa.split(",")[1] || "", previa };
  } finally { URL.revokeObjectURL(url); }
}

/** Assistente para criar uma campanha do Meta Ads sem sair do SPY. Ela nasce PAUSADA: só gasta quando você liga. */
export function NovaCampanhaModal({ isOpen, onClose, onCriada }: { isOpen: boolean; onClose: () => void; onCriada: () => void }) {
  const { activeTenantId } = useAuth();
  const [passo, setPasso] = useState(0);
  const [f, setF] = useState<FormCampanha>(VAZIO);
  const [paginas, setPaginas] = useState<{ id: string; nome: string }[] | null>(null);
  const [erroPaginas, setErroPaginas] = useState("");
  const [temPixel, setTemPixel] = useState(false);
  const [imagem, setImagem] = useState<{ base64: string; previa: string } | null>(null);
  const [criando, setCriando] = useState(false);
  const [erro, setErro] = useState("");
  const arquivo = useRef<HTMLInputElement>(null);
  const chavePagina = `spy_meta_pagina:${activeTenantId}`;

  useEffect(() => {
    if (!isOpen || !activeTenantId) return;
    setPasso(0); setErro(""); setErroPaginas(""); setImagem(null);
    setF({ ...VAZIO, paginaId: localStorage.getItem(chavePagina) || "" });
    setPaginas(null);
    void (async () => {
      try {
        const r = await apiFetch(`/api/marketing/meta-paginas?tenantId=${encodeURIComponent(activeTenantId)}`);
        const j = await r.json().catch(() => ({}));
        if (!r.ok) { setErroPaginas(j?.error || "Não foi possível buscar as páginas do Facebook."); setPaginas([]); return; }
        setPaginas(j.paginas || []); setTemPixel(!!j.temPixel);
        setF((x) => (j.paginas?.some((p: any) => p.id === x.paginaId) ? x : { ...x, paginaId: j.paginas?.length === 1 ? j.paginas[0].id : "" }));
      } catch { setErroPaginas("Não foi possível buscar as páginas do Facebook."); setPaginas([]); }
    })();
  }, [isOpen, activeTenantId, chavePagina]);

  const faltas = useMemo(() => { const e = validarForm(f, { temPixel }); if (!imagem) e.push("Escolha a imagem do anúncio."); return e; }, [f, temPixel, imagem]);
  const set = <K extends keyof FormCampanha>(k: K, v: FormCampanha[K]) => setF((x) => ({ ...x, [k]: v }));
  const objetivo = OBJETIVOS_SPY.find((o) => o.id === f.objetivo);
  const nomePagina = paginas?.find((p) => p.id === f.paginaId)?.nome || "";

  const escolherImagem = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const a = e.target.files?.[0]; e.target.value = ""; if (!a) return;
    if (!/^image\/(jpeg|png|webp)$/.test(a.type)) return toast.error("Use uma imagem JPG, PNG ou WebP.");
    try { setImagem(await reduzirImagem(a)); } catch (x: any) { toast.error(x?.message || "Não consegui abrir a imagem."); }
  };

  const criar = async () => {
    if (faltas.length || !imagem || !activeTenantId) return;
    setCriando(true); setErro("");
    try {
      const r = await apiFetch(`/api/marketing/meta-criar?tenantId=${encodeURIComponent(activeTenantId)}`, {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ campanha: { ...f, orcamentoDiario: Number(f.orcamentoDiario), idadeMin: Number(f.idadeMin), idadeMax: Number(f.idadeMax) }, imagemBase64: imagem.base64 }),
      });
      const j = await r.json().catch(() => ({}));
      if (!r.ok || !j.ok) { setErro(j?.error || "Não foi possível criar a campanha."); return; }
      localStorage.setItem(chavePagina, f.paginaId);
      toast.success("Campanha criada e PAUSADA. Revise e ligue quando quiser.");
      onCriada(); onClose();
    } catch { setErro("Não foi possível falar com o servidor. Tente de novo."); }
    finally { setCriando(false); }
  };

  return (
    <Modal isOpen={isOpen} onClose={() => { if (!criando) onClose(); }} closeOnBackdrop={false} maxWidth="max-w-2xl" title="Nova campanha no Meta Ads" description="Ela nasce pausada: nada é gasto até você ligar.">
      <ol className="flex flex-wrap gap-1.5 m-0 p-0 list-none mb-5">
        {PASSOS.map((n, i) => (
          <li key={n}><button type="button" onClick={() => setPasso(i)} aria-current={i === passo ? "step" : undefined} className={`h-8 px-3 rounded-full text-[11px] font-bold border cursor-pointer ${i === passo ? "bg-[var(--color-primary-blue)] border-transparent !text-white" : "border-[var(--color-border-default)] text-[var(--color-text-muted)]"}`}>{i + 1}. {n}</button></li>
        ))}
      </ol>

      {passo === 0 && (
        <div className="space-y-4">
          <FormField label="Nome da campanha" required><Input value={f.nome} onChange={(e) => set("nome", e.target.value)} placeholder="Ex.: Promoção de verão" maxLength={200} /></FormField>
          <fieldset className="space-y-2 border-0 p-0 m-0"><legend className="text-sm font-medium mb-1.5">Objetivo</legend>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
              {OBJETIVOS_SPY.map((o) => (
                <button key={o.id} type="button" aria-pressed={f.objetivo === o.id} onClick={() => set("objetivo", o.id)} className={`p-3 rounded-xl border text-left cursor-pointer ${f.objetivo === o.id ? "border-[var(--color-primary-blue)] bg-[var(--color-primary-blue)]/10" : "border-[var(--color-border-default)]"}`}>
                  <span className="block text-xs font-black">{o.nome}</span><span className="block text-[11px] text-[var(--color-text-muted)] mt-0.5">{o.texto}</span>
                  {o.precisaPixel && !temPixel && paginas && <span className="block text-[10px] font-bold text-amber-600 mt-1">Precisa do Pixel em Integrações</span>}
                </button>))}
            </div>
          </fieldset>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <FormField label="Orçamento por dia" required hint="Quanto no máximo o Meta gasta por dia com esta campanha. O Meta tem um valor mínimo."><Input type="number" min={1} step="1" value={f.orcamentoDiario} onChange={(e) => set("orcamentoDiario", Number(e.target.value))} /></FormField>
            <FormField label="Começa em" hint="Vazio = quando você ligar a campanha."><Input type="date" value={f.inicio} onChange={(e) => set("inicio", e.target.value)} /></FormField>
            <FormField label="Termina em" hint="Vazio = sem data para acabar."><Input type="date" value={f.fim} onChange={(e) => set("fim", e.target.value)} /></FormField>
          </div>
        </div>
      )}

      {passo === 1 && (
        <div className="space-y-4">
          <p className="text-xs text-[var(--color-text-muted)] m-0">Público no Brasil. Para interesses e cidades específicas, ajuste depois no Gerenciador de Anúncios.</p>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <FormField label="Idade mínima"><Input type="number" min={18} max={65} value={f.idadeMin} onChange={(e) => set("idadeMin", Number(e.target.value))} /></FormField>
            <FormField label="Idade máxima"><Input type="number" min={18} max={65} value={f.idadeMax} onChange={(e) => set("idadeMax", Number(e.target.value))} /></FormField>
            <FormField label="Gênero"><select className={select} value={f.genero} onChange={(e) => set("genero", e.target.value as FormCampanha["genero"])}><option value="todos">Todos</option><option value="homens">Homens</option><option value="mulheres">Mulheres</option></select></FormField>
          </div>
        </div>
      )}

      {passo === 2 && (
        <div className="space-y-4">
          <FormField label="Página do Facebook" required hint="É a página que aparece como autora do anúncio.">
            {paginas === null ? <p className="text-xs text-[var(--color-text-muted)] m-0 flex items-center gap-2"><Loader2 className="w-3.5 h-3.5 animate-spin" /> Buscando suas páginas...</p>
              : erroPaginas ? <p role="alert" className="text-xs text-danger m-0">{erroPaginas}</p>
              : paginas.length === 0 ? <p className="text-xs text-danger m-0">Nenhuma página liberada para esta conta de anúncios. Dê acesso a uma página ao usuário do token no Gerenciador de Negócios.</p>
              : <select className={select} value={f.paginaId} onChange={(e) => set("paginaId", e.target.value)}><option value="">Escolha a página…</option>{paginas.map((p) => <option key={p.id} value={p.id}>{p.nome}</option>)}</select>}
          </FormField>
          <FormField label="Imagem" required hint="JPG, PNG ou WebP. O ideal é quadrada (1080×1080) ou 1,91:1.">
            <div className="flex items-center gap-3">
              {imagem ? <img src={imagem.previa} alt="Prévia do anúncio" className="w-24 h-24 rounded-xl object-cover border border-[var(--color-border-default)]" /> : <div className="w-24 h-24 rounded-xl border border-dashed border-[var(--color-border-default)] grid place-items-center text-[var(--color-text-faint)]"><ImagePlus className="w-6 h-6" /></div>}
              <Button type="button" variant="outline" onClick={() => arquivo.current?.click()} className="h-9 text-xs">{imagem ? "Trocar imagem" : "Escolher imagem"}</Button>
              <input ref={arquivo} type="file" accept="image/jpeg,image/png,image/webp" className="hidden" onChange={escolherImagem} />
            </div>
          </FormField>
          <FormField label="Texto do anúncio" required><textarea value={f.texto} onChange={(e) => set("texto", e.target.value)} rows={3} maxLength={2000} placeholder="O que a pessoa vê acima da imagem" className="w-full rounded-[var(--radius-control)] border border-[var(--color-border-default)] bg-[var(--color-surface-elevated)] p-3 text-sm text-[var(--color-text-primary)]" /></FormField>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <FormField label="Título" required hint="Aparece em destaque abaixo da imagem. O ideal é até 40 letras."><Input value={f.titulo} onChange={(e) => set("titulo", e.target.value)} maxLength={100} /></FormField>
            <FormField label="Descrição (opcional)"><Input value={f.descricao} onChange={(e) => set("descricao", e.target.value)} maxLength={200} /></FormField>
            <FormField label="Endereço de destino" required hint="Para onde a pessoa vai ao clicar. Precisa começar com https://"><Input value={f.link} onChange={(e) => set("link", e.target.value)} placeholder="https://" inputMode="url" /></FormField>
            <FormField label="Botão"><select className={select} value={f.botao} onChange={(e) => set("botao", e.target.value)}>{Object.entries(BOTOES_SPY).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></FormField>
          </div>
        </div>
      )}

      {passo === 3 && (
        <div className="space-y-4">
          <dl className="grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-2 text-xs m-0">
            {([["Campanha", f.nome], ["Objetivo", objetivo?.nome], ["Orçamento por dia", Number(f.orcamentoDiario).toLocaleString("pt-BR", { style: "currency", currency: "BRL" })],
              ["Período", `${f.inicio ? f.inicio.split("-").reverse().join("/") : "ao ligar"} até ${f.fim ? f.fim.split("-").reverse().join("/") : "sem fim"}`],
              ["Público", `Brasil · ${f.idadeMin} a ${f.idadeMax} anos · ${f.genero}`], ["Página", nomePagina || "—"], ["Título", f.titulo], ["Destino", f.link], ["Botão", BOTOES_SPY[f.botao]]] as [string, string | undefined][]).map(([k, v]) => (
              <div key={k} className="min-w-0"><dt className="text-[10px] font-black uppercase tracking-wider text-[var(--color-text-faint)]">{k}</dt><dd className="m-0 font-bold text-[var(--color-text-primary)] break-words">{v || "—"}</dd></div>))}
          </dl>
          {imagem && <img src={imagem.previa} alt="Imagem do anúncio" className="w-32 h-32 rounded-xl object-cover border border-[var(--color-border-default)]" />}
          <p className="flex items-start gap-2 text-[11px] text-[var(--color-text-muted)] m-0 p-3 rounded-xl bg-[var(--color-surface-sunken)]"><ShieldCheck className="w-4 h-4 shrink-0 text-emerald-600" aria-hidden="true" /> A campanha, o conjunto e o anúncio são criados <b>pausados</b>. O Meta ainda analisa o anúncio antes de ele rodar. Para ligar, use o botão na lista de campanhas.</p>
          {faltas.length > 0 && <div role="alert" className="text-xs text-danger space-y-0.5"><b>Falta corrigir:</b>{faltas.map((m) => <p key={m} className="m-0">• {m}</p>)}</div>}
          {erro && <p role="alert" className="text-xs font-bold text-danger m-0 break-words">{erro}</p>}
        </div>
      )}

      <div className="flex items-center justify-between gap-2 mt-6 pt-4 border-t border-[var(--color-border-default)]">
        <Button type="button" variant="outline" onClick={() => (passo === 0 ? onClose() : setPasso(passo - 1))} disabled={criando} className="h-9 text-xs">{passo === 0 ? "Cancelar" : "Voltar"}</Button>
        {passo < PASSOS.length - 1
          ? <Button type="button" onClick={() => setPasso(passo + 1)} className="h-9 text-xs font-bold">Continuar</Button>
          : <Button type="button" onClick={() => void criar()} disabled={criando || faltas.length > 0} className="h-9 text-xs font-bold gap-1.5">{criando ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Check className="w-3.5 h-3.5" />} Criar campanha pausada</Button>}
      </div>
    </Modal>
  );
}

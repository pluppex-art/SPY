/** Link pessoal de cadastro: a equipe informa o cliente que já pagou e ele só cria a senha em /primeiro-acesso. */
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { Copy, Link2, MessageCircle } from "lucide-react";
import { Card } from "../../../../components/ui/card";
import { Button } from "../../../../components/ui/button";
import { call, campo, emReais, rotulo } from "./comum";
import type { PlanoDoPainel } from "./EditorDePlanos";

export type ClienteDoLink = { nome: string; empresa: string; email: string; telefone: string };
const VAZIO: ClienteDoLink = { nome: "", empresa: "", email: "", telefone: "" };

export const copiarLink = (url: string) => navigator.clipboard.writeText(url).then(() => toast.success("Link copiado."), () => toast.error("Não foi possível copiar."));
export const linkNoWhatsApp = (c: { nome: string; telefone: string }, url: string) => {
  const d = c.telefone.replace(/\D/g, "");
  const texto = `Olá, ${c.nome.split(" ")[0]}! Falta só criar o seu acesso ao SPY. Abra o link, escolha a sua senha e entre: ${url}\nO link é só seu e vale por 7 dias.`;
  return `https://wa.me/${d.length <= 11 ? `55${d}` : d}?text=${encodeURIComponent(texto)}`;
};

export function LinkDeCadastro({ planos, inicial, aoCriar }: { planos: PlanoDoPainel[]; inicial: ClienteDoLink | null; aoCriar: () => void }) {
  const ativos = planos.filter((p) => p.active);
  const [dados, setDados] = useState<ClienteDoLink>(VAZIO);
  const [planCode, setPlanCode] = useState("");
  const [valor, setValor] = useState("");
  const [ocupado, setOcupado] = useState(false);
  const [feito, setFeito] = useState<{ url: string; nome: string; telefone: string } | null>(null);
  useEffect(() => { if (inicial) { setDados(inicial); setFeito(null); } }, [inicial]);

  const escolherPlano = (code: string) => { setPlanCode(code); const p = ativos.find((x) => x.code === code); setValor(p ? emReais(p.price_cents) : ""); };
  const gerar = async (e: React.FormEvent) => {
    e.preventDefault(); if (ocupado) return;
    setOcupado(true);
    try {
      const valorCents = Math.round(Number(valor.replace(/\./g, "").replace(",", ".")) * 100);
      const r = await call<{ url: string }>("POST", "/api/checkout/admin/link-cadastro", { ...dados, planCode, valorCents });
      setFeito({ url: r.url, nome: dados.nome, telefone: dados.telefone });
      setDados(VAZIO); setPlanCode(""); setValor("");
      aoCriar();
    } catch (x: any) { toast.error(x.message); }
    finally { setOcupado(false); }
  };
  const texto = (k: keyof ClienteDoLink, nome: string, tipo = "text") => (
    <label className={rotulo}>{nome}
      <input required type={tipo} className={`${campo} mt-1`} value={dados[k]} onChange={(e) => setDados((d) => ({ ...d, [k]: e.target.value }))} /></label>
  );

  const linkGeral = `${window.location.origin}/primeiro-acesso`;
  const textoGeral = `Olá! Para criar o seu acesso ao SPY, abra o link, digite o e-mail da sua compra e siga o passo a passo (você recebe um link por e-mail para escolher a sua senha): ${linkGeral}`;
  return (
    <>
    <Card className="p-5 space-y-3">
      <div>
        <h3 className="font-black text-sm">Link geral de acesso (depois do checkout)</h3>
        <p className="text-xs text-[var(--color-text-muted)] m-0">O mesmo link para qualquer cliente que já pagou. Ele digita o e-mail da compra, recebe o link pessoal por e-mail, escolhe a senha e o sistema da empresa é criado. Quem não tem compra aguardando acesso não entra.</p>
      </div>
      <p className="text-xs break-all font-mono m-0 rounded-xl border border-[var(--color-border-default)] bg-[var(--color-surface-sunken)] p-3">{linkGeral}</p>
      <div className="flex gap-2 flex-wrap items-center">
        <Button size="sm" variant="outline" onClick={() => void copiarLink(linkGeral)}><Copy className="w-3.5 h-3.5 mr-1" /> Copiar link</Button>
        <a href={`https://wa.me/?text=${encodeURIComponent(textoGeral)}`} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-xs font-bold text-[var(--color-primary-blue)]"><MessageCircle className="w-3.5 h-3.5" /> Mandar no WhatsApp</a>
      </div>
    </Card>
    <Card className="p-5 space-y-3" id="link-de-cadastro">
      <div>
        <h3 className="font-black text-sm">Link de cadastro para cliente</h3>
        <p className="text-xs text-[var(--color-text-muted)] m-0">Para quem já pagou (ou fechou com o comercial). O cliente só cria a senha; a empresa nasce com o plano escolhido. Gere apenas depois de conferir o pagamento.</p>
      </div>
      <form onSubmit={gerar} className="grid gap-3 sm:grid-cols-3">
        {texto("nome", "Nome do cliente")}
        {texto("empresa", "Empresa")}
        {texto("email", "E-mail (será o login)", "email")}
        {texto("telefone", "WhatsApp com DDD", "tel")}
        <label className={rotulo}>Plano
          <select required className={`${campo} mt-1`} value={planCode} onChange={(e) => escolherPlano(e.target.value)}>
            <option value="">Escolha…</option>
            {ativos.map((p) => <option key={p.code} value={p.code}>{p.name}</option>)}
          </select></label>
        <label className={rotulo}>Valor pago, R$
          <input required inputMode="decimal" className={`${campo} mt-1`} value={valor} onChange={(e) => setValor(e.target.value)} /></label>
        <div className="sm:col-span-3"><Button size="sm" type="submit" disabled={ocupado}><Link2 className="w-3.5 h-3.5 mr-1" /> {ocupado ? "Gerando…" : "Gerar link"}</Button></div>
      </form>
      {feito && (
        <div role="status" className="rounded-xl border border-[var(--color-border-default)] bg-[var(--color-surface-sunken)] p-3 space-y-2">
          <p className="text-xs font-bold m-0">Link de {feito.nome} pronto:</p>
          <p className="text-xs break-all font-mono m-0">{feito.url}</p>
          <div className="flex gap-2 flex-wrap">
            <Button size="sm" variant="outline" onClick={() => void copiarLink(feito.url)}><Copy className="w-3.5 h-3.5 mr-1" /> Copiar</Button>
            <a href={linkNoWhatsApp(feito, feito.url)} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-xs font-bold text-[var(--color-primary-blue)]"><MessageCircle className="w-3.5 h-3.5" /> Mandar no WhatsApp</a>
          </div>
        </div>
      )}
    </Card>
    </>
  );
}

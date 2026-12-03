import { useEffect, useState } from "react";
import { useParams, useSearchParams } from "react-router-dom";
import { CheckCircle2, Loader2, Send, XCircle } from "lucide-react";
import { formatPhone } from "../../lib/utils";

const INPUT = "w-full h-12 px-4 rounded-xl text-base border border-[#D9DCE5] bg-[#ffffff] text-[#14162B] outline-none focus:border-[#2563EB] focus:ring-2 focus:ring-[#2563EB]/15";

async function api(caminho: string, init?: RequestInit) {
  const r = await fetch(caminho, init);
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(j?.error || "Não foi possível concluir. Tente novamente.");
  return j;
}

const Tela = ({ children }: { children: React.ReactNode }) => (
  <div className="min-h-screen bg-[#F5F6FA] text-[#14162B] px-4 py-10"><div className="mx-auto max-w-md">{children}</div></div>
);

/** Página aberta pelo link do parceiro: a pessoa indicada deixa o contato. */
export default function IndicacaoPublica() {
  const { code: daRota } = useParams();
  const [q] = useSearchParams();
  const code = daRota || q.get("ref") || "";
  const [cfg, setCfg] = useState<{ empresa: string; indicador: string } | null>(null);
  const [falha, setFalha] = useState<string | null>(null);
  const [f, setF] = useState({ nome: "", telefone: "", email: "", empresa: "", website: "" });
  const [enviando, setEnviando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const [feito, setFeito] = useState(false);

  useEffect(() => {
    if (!code) { setFalha("Este link de indicação está incompleto."); return; }
    api(`/api/public/indicacao/${encodeURIComponent(code)}`).then(setCfg).catch((e) => setFalha(e.message));
  }, [code]);

  const enviar = async (e: React.FormEvent) => {
    e.preventDefault();
    setErro(null);
    setEnviando(true);
    try {
      await api(`/api/public/indicacao/${encodeURIComponent(code)}`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(f) });
      setFeito(true);
    } catch (e: any) { setErro(e.message); }
    setEnviando(false);
  };

  if (falha) return <Tela><div className="text-center py-20"><XCircle className="w-12 h-12 mx-auto text-[#B5B8C7] mb-3" /><p className="font-bold">{falha}</p></div></Tela>;
  if (!cfg) return <Tela><div className="flex justify-center py-24"><Loader2 className="w-8 h-8 animate-spin text-[#8A8CA0]" /></div></Tela>;
  if (feito) return <Tela><div className="text-center py-16"><CheckCircle2 className="w-14 h-14 mx-auto text-emerald-600 mb-4" /><h1 className="text-2xl font-black">Pronto!</h1><p className="text-[#5B5E73] mt-2">Recebemos seu contato. Em breve falamos com você.</p></div></Tela>;

  return (
    <Tela>
      <header className="mb-6">
        {cfg.empresa && <p className="text-[11px] font-bold tracking-[0.18em] uppercase text-[#2563EB]">{cfg.empresa}</p>}
        <h1 className="text-3xl font-black leading-tight mt-1">{cfg.indicador} indicou você</h1>
        <p className="text-[#5B5E73] mt-2">Deixe seu contato que a nossa equipe fala com você.</p>
      </header>
      <form onSubmit={enviar} className="rounded-2xl bg-[#ffffff] border border-[#E4E6EE] p-5 space-y-4">
        <input className={INPUT} required maxLength={200} autoComplete="name" placeholder="Seu nome" aria-label="Seu nome" value={f.nome} onChange={(e) => setF({ ...f, nome: e.target.value })} />
        <input className={INPUT} required inputMode="tel" autoComplete="tel" placeholder="WhatsApp com DDD" aria-label="WhatsApp com DDD" value={f.telefone} onChange={(e) => setF({ ...f, telefone: formatPhone(e.target.value) })} />
        <input className={INPUT} type="email" maxLength={200} autoComplete="email" placeholder="E-mail (opcional)" aria-label="E-mail" value={f.email} onChange={(e) => setF({ ...f, email: e.target.value })} />
        <input className={INPUT} maxLength={200} placeholder="Empresa (opcional)" aria-label="Empresa" value={f.empresa} onChange={(e) => setF({ ...f, empresa: e.target.value })} />
        <input tabIndex={-1} autoComplete="off" aria-hidden="true" name="website" value={f.website} onChange={(e) => setF({ ...f, website: e.target.value })} style={{ position: "absolute", left: "-9999px", width: 1, height: 1, opacity: 0 }} />
        {erro && <p className="text-sm text-[#D6303B]" role="alert">{erro}</p>}
        <button type="submit" disabled={enviando} className="w-full h-12 rounded-xl bg-[#2563EB] text-[#ffffff] font-bold flex items-center justify-center gap-2 disabled:opacity-60 cursor-pointer">
          {enviando ? <Loader2 className="w-5 h-5 animate-spin" /> : <Send className="w-4 h-4" />} Enviar meu contato
        </button>
        <p className="text-[11px] text-[#8A8CA0] text-center">Seus dados são usados só para este contato. <a href="/privacidade" className="underline">Privacidade</a></p>
      </form>
    </Tela>
  );
}

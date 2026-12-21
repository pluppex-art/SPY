import { useEffect, useState } from "react";
import { useParams } from "react-router-dom";
import { CheckCircle2, Loader2, Phone, PhoneCall, XCircle } from "lucide-react";
import { formatPhone } from "../../lib/utils";

const INPUT = "w-full h-12 px-4 rounded-xl text-base border border-[#D9DCE5] bg-[#ffffff] text-[#14162B] outline-none focus:border-[#2563EB] focus:ring-2 focus:ring-[#2563EB]/20";

async function api(caminho: string, init?: RequestInit) {
  const r = await fetch(caminho, init);
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(j?.error || "Não foi possível concluir. Tente novamente.");
  return j;
}

const Tela = ({ children }: { children: React.ReactNode }) => (
  <div className="min-h-screen bg-[#F5F6FA] text-[#14162B] px-4 py-10"><div className="mx-auto max-w-md">{children}</div></div>
);

/** "+5511987654321" → "(11) 98765-4321" para mostrar; o link tel: continua com o número completo. */
const mostrar = (e164: string) => {
  const d = e164.replace(/\D/g, "").replace(/^55/, "");
  return d.length === 11 ? `(${d.slice(0, 2)}) ${d.slice(2, 7)}-${d.slice(7)}` : d.length === 10 ? `(${d.slice(0, 2)}) ${d.slice(2, 6)}-${d.slice(6)}` : e164;
};

/** Página aberta pelo link da empresa: ligar agora pelo celular ou pedir que a empresa ligue de volta. */
export default function LigarParaEmpresa() {
  const { slug = "" } = useParams();
  const [cfg, setCfg] = useState<{ empresa: string; telefone: string; mensagem: string; podePedirLigacao: boolean } | null>(null);
  const [falha, setFalha] = useState<string | null>(null);
  const [f, setF] = useState({ nome: "", telefone: "", website: "" });
  const [enviando, setEnviando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const [feito, setFeito] = useState<null | "ligando" | "pedido">(null);

  useEffect(() => {
    api(`/api/public/ligar/${encodeURIComponent(slug)}`).then(setCfg).catch((e) => setFalha(e.message));
  }, [slug]);

  const enviar = async (e: React.FormEvent) => {
    e.preventDefault();
    setErro(null);
    setEnviando(true);
    try {
      const r = await api(`/api/public/ligar/${encodeURIComponent(slug)}`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(f) });
      setFeito(r?.ligando ? "ligando" : "pedido");
    } catch (e: any) { setErro(e.message); }
    setEnviando(false);
  };

  if (falha) return <Tela><div className="text-center py-20"><XCircle className="w-12 h-12 mx-auto text-[#B5B8C7] mb-3" /><p className="font-bold">{falha}</p></div></Tela>;
  if (!cfg) return <Tela><div className="flex justify-center py-24"><Loader2 className="w-8 h-8 animate-spin text-[#8A8CA0]" /></div></Tela>;
  if (feito) return (
    <Tela><div className="text-center py-16">
      <CheckCircle2 className="w-14 h-14 mx-auto text-emerald-600 mb-4" />
      <h1 className="text-2xl font-black">{feito === "ligando" ? "Já estamos ligando!" : "Pedido recebido!"}</h1>
      <p className="text-[#5B5E73] mt-2">{feito === "ligando" ? "Atenda o telefone nos próximos instantes." : "Você já pediu uma ligação há pouco. Aguarde: nossa equipe fala com você."}</p>
    </div></Tela>
  );

  return (
    <Tela>
      <header className="mb-6">
        {cfg.empresa && <p className="text-[11px] font-bold tracking-[0.18em] uppercase text-[#2563EB]">{cfg.empresa}</p>}
        <h1 className="text-3xl font-black leading-tight mt-1">Fale com a gente</h1>
        <p className="text-[#5B5E73] mt-2">{cfg.mensagem || "Escolha como prefere conversar."}</p>
      </header>

      <a href={`tel:${cfg.telefone}`} className="w-full h-14 rounded-xl bg-[#2563EB] text-[#ffffff] font-bold flex items-center justify-center gap-2 text-lg no-underline">
        <Phone className="w-5 h-5" /> Ligar agora · {mostrar(cfg.telefone)}
      </a>

      {cfg.podePedirLigacao && (
        <form onSubmit={enviar} className="rounded-2xl bg-[#ffffff] border border-[#E4E6EE] p-5 space-y-4 mt-6">
          <h2 className="font-black">Prefere que a gente ligue para você?</h2>
          <input className={INPUT} required maxLength={200} autoComplete="name" placeholder="Seu nome" aria-label="Seu nome" value={f.nome} onChange={(e) => setF({ ...f, nome: e.target.value })} />
          <input className={INPUT} required inputMode="tel" autoComplete="tel" placeholder="Seu telefone com DDD" aria-label="Seu telefone com DDD" value={f.telefone} onChange={(e) => setF({ ...f, telefone: formatPhone(e.target.value) })} />
          <input tabIndex={-1} autoComplete="off" aria-hidden="true" name="website" value={f.website} onChange={(e) => setF({ ...f, website: e.target.value })} style={{ position: "absolute", left: "-9999px", width: 1, height: 1, opacity: 0 }} />
          {erro && <p className="text-sm text-[#D6303B]" role="alert">{erro}</p>}
          <button type="submit" disabled={enviando} className="w-full h-12 rounded-xl border-2 border-[#2563EB] text-[#2563EB] font-bold flex items-center justify-center gap-2 disabled:opacity-60 cursor-pointer bg-[#ffffff]">
            {enviando ? <Loader2 className="w-5 h-5 animate-spin" /> : <PhoneCall className="w-4 h-4" />} Ligue para mim
          </button>
          <p className="text-[11px] text-[#8A8CA0] text-center">Usamos seus dados só para esta ligação. <a href="/privacidade" className="underline">Privacidade</a></p>
        </form>
      )}
    </Tela>
  );
}

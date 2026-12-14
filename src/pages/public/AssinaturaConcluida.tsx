import { useEffect, useState } from "react";
import { useParams } from "react-router-dom";
import { CheckCircle2 } from "lucide-react";

type Dados = { nome?: string; cor?: string | null; logo?: string | null; mensagem: string };
const GENERICO: Dados = { mensagem: "Recebemos a sua assinatura. Em breve você recebe a cópia do documento." };

/** Para onde o cliente vai depois de assinar. Sem login: mostra só a marca e a mensagem da empresa. */
export default function AssinaturaConcluida() {
  const { id } = useParams<{ id: string }>();
  const [dados, setDados] = useState<Dados | null>(null);

  useEffect(() => {
    fetch(`/api/assinaturas-obrigado/${encodeURIComponent(id ?? "")}`)
      .then((r) => (r.ok ? r.json() : GENERICO))
      .then(setDados)
      .catch(() => setDados(GENERICO));
  }, [id]);

  if (!dados) return <div className="min-h-dvh bg-slate-50" />;
  const cor = dados.cor || "#7A2BFF";

  return (
    <main className="min-h-dvh bg-slate-50 flex items-center justify-center px-4 py-10">
      <div className="w-full max-w-md rounded-3xl bg-white border border-slate-200 shadow-xl overflow-hidden text-center">
        <div className="h-2" style={{ backgroundColor: cor }} />
        <div className="p-8 space-y-4">
          {dados.logo ? <img src={dados.logo} alt={dados.nome ?? ""} className="h-14 max-w-[200px] mx-auto object-contain" /> : dados.nome && <p className="text-xs font-black uppercase tracking-wider" style={{ color: cor }}>{dados.nome}</p>}
          <CheckCircle2 className="w-16 h-16 mx-auto" style={{ color: cor }} />
          <h1 className="text-2xl font-black text-slate-900">Obrigado!</h1>
          <p className="text-sm leading-relaxed text-slate-600 whitespace-pre-line">{dados.mensagem}</p>
          <p className="text-xs text-slate-400">Você já pode fechar esta página.</p>
        </div>
      </div>
    </main>
  );
}

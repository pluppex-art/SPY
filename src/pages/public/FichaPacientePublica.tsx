// Página que o paciente abre pelo link, sem login: anamnese, checklist pré ou pós-operatório.
import { useEffect, useState } from "react";
import { useParams } from "react-router-dom";
import type { Pergunta, Respostas } from "../../lib/fichaPaciente";

interface Ficha { clinica: string; cor: string | null; paciente: string; titulo: string; respondida: boolean; itens: Pergunta[] }

const CAMPO = "w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-base text-slate-900 outline-none focus:border-slate-600";

export default function FichaPacientePublica() {
  const { token = "" } = useParams();
  const [ficha, setFicha] = useState<Ficha | null>(null);
  const [erro, setErro] = useState("");
  const [respostas, setRespostas] = useState<Respostas>({});
  const [consentimento, setConsentimento] = useState(false);
  const [enviando, setEnviando] = useState(false);
  const [feito, setFeito] = useState<{ urgente: boolean } | null>(null);

  useEffect(() => {
    fetch(`/api/public-ficha/${encodeURIComponent(token)}`)
      .then(async (r) => { const j = await r.json(); if (!r.ok) throw new Error(j.error); setFicha(j); })
      .catch((e) => setErro(e.message || "Não foi possível abrir a ficha."));
  }, [token]);

  const responder = (id: string, v: string | boolean | number) => setRespostas((a) => ({ ...a, [id]: v }));

  const enviar = async (e: React.FormEvent) => {
    e.preventDefault();
    setErro(""); setEnviando(true);
    try {
      const r = await fetch(`/api/public-ficha/${encodeURIComponent(token)}`, {
        method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ respostas, consentimento }),
      });
      const j = await r.json();
      if (!r.ok) throw new Error(j.error);
      setFeito({ urgente: !!j.urgente });
    } catch (x: any) { setErro(x.message || "Não foi possível enviar. Tente de novo."); }
    finally { setEnviando(false); }
  };

  const cor = ficha?.cor || "#1e293b";
  return (
    <main className="min-h-screen bg-slate-50 px-4 py-8 text-slate-900">
      <div className="mx-auto max-w-lg space-y-5">
        {!ficha && !erro && <p className="text-center text-slate-500">Carregando...</p>}
        {!ficha && erro && <p role="alert" className="rounded-xl bg-white p-6 text-center shadow-sm">{erro}</p>}
        {ficha && (
          <>
            <header className="text-center">
              <p className="text-sm font-semibold uppercase tracking-wide" style={{ color: cor }}>{ficha.clinica}</p>
              <h1 className="mt-1 text-2xl font-bold">{ficha.titulo}</h1>
              {ficha.paciente && <p className="text-slate-600">Olá, {ficha.paciente}!</p>}
            </header>
            {feito || ficha.respondida ? (
              <div className="rounded-xl bg-white p-6 text-center shadow-sm space-y-3">
                <p className="text-lg font-semibold">Ficha enviada. Obrigado!</p>
                {feito?.urgente && <p className="rounded-lg bg-rose-50 p-3 text-rose-800">A clínica foi avisada. Se estiver passando mal, não espere o retorno: ligue para o seu médico ou para o SAMU (192).</p>}
              </div>
            ) : (
              <form onSubmit={enviar} className="space-y-4">
                {ficha.itens.map((q) => (
                  <fieldset key={q.id} className="rounded-xl bg-white p-4 shadow-sm">
                    {q.tipo === "marcar" ? (
                      <label className="flex items-start gap-3">
                        <input type="checkbox" className="mt-1 h-5 w-5" checked={respostas[q.id] === true} onChange={(e) => responder(q.id, e.target.checked)} />
                        <span>{q.texto}</span>
                      </label>
                    ) : (
                      <>
                        <legend className="float-left mb-2 w-full font-medium">{q.texto}{q.obrigatoria && <span className="text-rose-600"> *</span>}</legend>
                        {q.tipo === "texto" && <input className={CAMPO} maxLength={200} aria-label={q.texto} value={String(respostas[q.id] ?? "")} onChange={(e) => responder(q.id, e.target.value)} />}
                        {q.tipo === "texto_longo" && <textarea className={CAMPO} rows={3} maxLength={2000} aria-label={q.texto} value={String(respostas[q.id] ?? "")} onChange={(e) => responder(q.id, e.target.value)} />}
                        {q.tipo === "sim_nao" && (
                          <div className="clear-left flex gap-3">
                            {(["sim", "nao"] as const).map((v) => (
                              <button key={v} type="button" aria-pressed={respostas[q.id] === v} onClick={() => responder(q.id, v)}
                                className="flex-1 rounded-lg border py-2.5 font-semibold"
                                style={respostas[q.id] === v ? { background: cor, borderColor: cor, color: "#fff" } : { borderColor: "#cbd5e1" }}>
                                {v === "sim" ? "Sim" : "Não"}
                              </button>
                            ))}
                          </div>
                        )}
                        {q.tipo === "nota" && (
                          <div className="clear-left grid grid-cols-6 gap-2">
                            {Array.from({ length: 11 }, (_, n) => (
                              <button key={n} type="button" aria-pressed={respostas[q.id] === n} onClick={() => responder(q.id, n)}
                                className="rounded-lg border py-2 font-semibold"
                                style={respostas[q.id] === n ? { background: cor, borderColor: cor, color: "#fff" } : { borderColor: "#cbd5e1" }}>
                                {n}
                              </button>
                            ))}
                          </div>
                        )}
                      </>
                    )}
                  </fieldset>
                ))}
                <label className="flex items-start gap-3 px-1 text-sm text-slate-600">
                  <input type="checkbox" className="mt-0.5 h-5 w-5" checked={consentimento} onChange={(e) => setConsentimento(e.target.checked)} />
                  <span>Autorizo {ficha.clinica || "a clínica"} a usar estas informações de saúde no meu atendimento.</span>
                </label>
                {erro && <p role="alert" className="rounded-lg bg-rose-50 p-3 text-sm text-rose-800">{erro}</p>}
                <button type="submit" disabled={enviando || !consentimento} className="w-full rounded-lg py-3 font-bold text-white disabled:opacity-50" style={{ background: cor }}>
                  {enviando ? "Enviando..." : "Enviar"}
                </button>
              </form>
            )}
          </>
        )}
      </div>
    </main>
  );
}

// Portal do paciente: entra com o WhatsApp e um código, vê consultas e fichas. Sem conta e sem senha.
// Depois do primeiro acesso dá para entrar com Face ID ou digital (passkey), ver server/portalPasskey.ts.
import { useCallback, useEffect, useState } from "react";
import { useParams } from "react-router-dom";
import { browserSupportsWebAuthn, platformAuthenticatorIsAvailable, startAuthentication, startRegistration } from "@simplewebauthn/browser";

interface Consulta { id: string; data: string; hora: string; tipo: string; profissional: string; confirmacao: string | null; podeResponder: boolean }
interface Ficha { titulo: string; paciente: string; respondidaEm: string | null; caminho: string | null }
interface Painel { nomes: string[]; consultas: Consulta[]; fichas: Ficha[] }

const CAMPO = "w-full rounded-lg border border-slate-300 bg-white px-3 py-3 text-base text-slate-900 outline-none focus:border-slate-600";
const dia = (d: string) => new Date(`${d}T12:00:00`).toLocaleDateString("pt-BR", { weekday: "long", day: "2-digit", month: "long" });

export default function PortalPaciente() {
  const { tenantId = "" } = useParams();
  const base = `/api/public-portal/${encodeURIComponent(tenantId)}`;
  const guardada = `portal-paciente:${tenantId}`;
  const [clinica, setClinica] = useState<{ clinica: string; cor: string | null } | null>(null);
  const [sessao, setSessao] = useState(() => sessionStorage.getItem(guardada) || "");
  const [painel, setPainel] = useState<Painel | null>(null);
  const [telefone, setTelefone] = useState("");
  const [codigo, setCodigo] = useState("");
  const [pedido, setPedido] = useState(false);
  const [aviso, setAviso] = useState("");
  const [erro, setErro] = useState("");
  const [ocupado, setOcupado] = useState(false);
  // "Este aparelho já ativou" fica só no aparelho; o botão de entrar com Face ID aparece a partir daí.
  const marca = `portal-face:${tenantId}`;
  const [temFace, setTemFace] = useState(false);
  const [ativado, setAtivado] = useState(() => localStorage.getItem(marca) === "1");
  useEffect(() => { if (browserSupportsWebAuthn()) platformAuthenticatorIsAvailable().then(setTemFace).catch(() => setTemFace(false)); }, []);
  const marcarFace = (sim: boolean) => { if (sim) localStorage.setItem(marca, "1"); else localStorage.removeItem(marca); setAtivado(sim); };

  const chamar = useCallback(async (url: string, corpo?: unknown) => {
    const r = await fetch(url, {
      method: corpo ? "POST" : "GET",
      headers: { "Content-Type": "application/json", ...(sessao ? { Authorization: `Bearer ${sessao}` } : {}) },
      body: corpo ? JSON.stringify(corpo) : undefined,
    });
    const j = await r.json().catch(() => ({}));
    if (r.status === 401 && sessao) { sessionStorage.removeItem(guardada); setSessao(""); setPainel(null); setPedido(false); }
    if (!r.ok) throw new Error(j.error || "Não foi possível concluir.");
    return j;
  }, [sessao, guardada]);

  useEffect(() => {
    fetch(base).then(async (r) => { const j = await r.json(); if (!r.ok) throw new Error(j.error); setClinica(j); }).catch((e) => setErro(e.message));
  }, [base]);
  const carregar = useCallback(() => chamar(`${base}/painel`).then(setPainel).catch((e) => setErro(e.message)), [base, chamar]);
  useEffect(() => { if (sessao) carregar(); }, [sessao, carregar]);

  const agir = async (fn: () => Promise<void>) => {
    setErro(""); setOcupado(true);
    try { await fn(); } catch (e: any) { setErro(e.message); } finally { setOcupado(false); }
  };

  const pedirCodigo = (e: React.FormEvent) => { e.preventDefault(); agir(async () => { setAviso((await chamar(`${base}/codigo`, { telefone })).mensagem); setPedido(true); setCodigo(""); }); };
  const entrar = (e: React.FormEvent) => {
    e.preventDefault();
    agir(async () => { const j = await chamar(`${base}/entrar`, { telefone, codigo }); sessionStorage.setItem(guardada, j.sessao); setAviso(""); setSessao(j.sessao); });
  };
  /** O paciente fechar a janela do Face ID não é erro para mostrar. */
  const desistiu = (e: any) => e?.name === "NotAllowedError" || e?.name === "AbortError";
  const entrarComFace = () => agir(async () => {
    const { opcoes, desafioId } = await chamar(`${base}/face/entrar`, {});
    let resposta;
    try { resposta = await startAuthentication({ optionsJSON: opcoes }); } catch (e) { if (desistiu(e)) return; throw new Error("Não deu para usar o Face ID. Entre com o código."); }
    const j = await chamar(`${base}/face/entrar/concluir`, { desafioId, resposta });
    sessionStorage.setItem(guardada, j.sessao); setAviso(""); setSessao(j.sessao);
  });
  const ativarFace = () => agir(async () => {
    const { opcoes, desafioId } = await chamar(`${base}/face/ativar`, {});
    let resposta;
    try { resposta = await startRegistration({ optionsJSON: opcoes }); } catch (e: any) {
      if (e?.name === "InvalidStateError") { marcarFace(true); setAviso("O Face ID já estava ativado neste aparelho."); return; }
      if (desistiu(e)) return;
      throw new Error("Não deu para ativar o Face ID neste aparelho.");
    }
    setAviso((await chamar(`${base}/face/ativar/concluir`, { desafioId, resposta })).mensagem);
    marcarFace(true);
  });
  const removerFace = () => {
    if (!window.confirm("Remover o Face ID de todos os seus aparelhos?")) return;
    agir(async () => { setAviso((await chamar(`${base}/face/remover`, {})).mensagem); marcarFace(false); });
  };
  const responder = (c: Consulta, resposta: "confirmar" | "cancelar") => {
    if (resposta === "cancelar" && !window.confirm("Avisar a clínica que você não vai a esta consulta?")) return;
    agir(async () => { setAviso((await chamar(`${base}/consultas/${c.id}`, { resposta })).mensagem); await carregar(); });
  };
  const sair = () => { sessionStorage.removeItem(guardada); setSessao(""); setPainel(null); setPedido(false); setTelefone(""); setAviso(""); };

  const cor = clinica?.cor || "#1e293b";
  const botao = "w-full rounded-lg py-3 font-bold text-white disabled:opacity-50";
  return (
    <main className="min-h-screen bg-slate-50 px-4 py-8 text-slate-900">
      <div className="mx-auto max-w-lg space-y-4">
        <header className="text-center">
          <p className="text-sm font-semibold uppercase tracking-wide" style={{ color: cor }}>{clinica?.clinica}</p>
          <h1 className="mt-1 text-2xl font-bold">{painel?.nomes.length ? `Olá, ${painel.nomes.join(" e ")}!` : "Portal do paciente"}</h1>
        </header>
        {aviso && <p role="status" className="rounded-lg bg-emerald-50 p-3 text-sm text-emerald-900">{aviso}</p>}
        {erro && <p role="alert" className="rounded-lg bg-rose-50 p-3 text-sm text-rose-800">{erro}</p>}

        {clinica && !sessao && (
          <div className="rounded-xl bg-white p-5 shadow-sm">
            {temFace && ativado && !pedido && (
              <div className="mb-4 border-b border-slate-200 pb-4">
                <button type="button" className={botao} style={{ background: cor }} disabled={ocupado} onClick={entrarComFace}>Entrar com Face ID ou digital</button>
              </div>
            )}
            {!pedido ? (
              <form onSubmit={pedirCodigo} className="space-y-3">
                <label className="block font-medium">Seu WhatsApp com DDD
                  <input className={`${CAMPO} mt-2`} type="tel" inputMode="tel" autoComplete="tel" placeholder="(11) 98765-4321" value={telefone} onChange={(e) => setTelefone(e.target.value)} />
                </label>
                <button type="submit" className={botao} style={{ background: cor }} disabled={ocupado}>{ocupado ? "Enviando..." : "Receber código"}</button>
              </form>
            ) : (
              <form onSubmit={entrar} className="space-y-3">
                <label className="block font-medium">Código de 6 números
                  <input className={`${CAMPO} mt-2 text-center tracking-[0.5em]`} inputMode="numeric" autoComplete="one-time-code" maxLength={6} value={codigo} onChange={(e) => setCodigo(e.target.value.replace(/\D/g, ""))} />
                </label>
                <button type="submit" className={botao} style={{ background: cor }} disabled={ocupado || codigo.length !== 6}>Entrar</button>
                <button type="button" className="w-full text-sm text-slate-600 underline" onClick={() => { setPedido(false); setAviso(""); setErro(""); }}>Pedir de novo</button>
              </form>
            )}
          </div>
        )}

        {sessao && painel && (
          <>
            <section className="space-y-3">
              <h2 className="text-sm font-bold uppercase tracking-wide text-slate-500">Suas consultas</h2>
              {painel.consultas.length === 0 && <p className="rounded-xl bg-white p-4 shadow-sm">Nenhuma consulta marcada.</p>}
              {painel.consultas.map((c) => (
                <article key={c.id} className="rounded-xl bg-white p-4 shadow-sm">
                  <p className="font-semibold first-letter:uppercase">{dia(c.data)}, {c.hora}</p>
                  <p className="text-sm text-slate-600">{c.tipo}{c.profissional ? ` · ${c.profissional}` : ""}</p>
                  {c.confirmacao === "confirmada" && <p className="mt-2 font-semibold text-emerald-700">✓ Presença confirmada</p>}
                  {c.confirmacao === "cancelada_paciente" && <p className="mt-2 font-semibold text-rose-700">Você avisou que não vai. A clínica vai falar com você.</p>}
                  {c.podeResponder && c.confirmacao !== "cancelada_paciente" && (
                    <div className="mt-3 space-y-2">
                      {c.confirmacao !== "confirmada" && <button className={botao} style={{ background: cor }} disabled={ocupado} onClick={() => responder(c, "confirmar")}>Confirmar presença</button>}
                      <button className="w-full text-sm text-slate-600 underline" disabled={ocupado} onClick={() => responder(c, "cancelar")}>Não vou poder ir</button>
                    </div>
                  )}
                </article>
              ))}
            </section>
            {painel.fichas.length > 0 && (
              <section className="space-y-3">
                <h2 className="text-sm font-bold uppercase tracking-wide text-slate-500">Suas fichas</h2>
                {painel.fichas.map((f, i) => (
                  <article key={i} className="flex items-center justify-between gap-3 rounded-xl bg-white p-4 shadow-sm">
                    <p>{f.titulo}{painel.nomes.length > 1 ? ` · ${f.paciente}` : ""}</p>
                    {f.caminho
                      ? <a href={f.caminho} className="rounded-lg px-4 py-2 text-sm font-bold !text-white" style={{ background: cor }}>Preencher</a>
                      : <span className="text-sm text-slate-500">Enviada</span>}
                  </article>
                ))}
              </section>
            )}
            {temFace && (ativado
              ? <button className="w-full text-sm text-slate-600 underline" disabled={ocupado} onClick={removerFace}>Remover o Face ID</button>
              : (
                <section className="rounded-xl bg-white p-4 shadow-sm">
                  <p className="mb-3 text-sm text-slate-600">Da próxima vez, entre sem código, usando o Face ID ou a digital. Ative só no seu próprio aparelho.</p>
                  <button className={botao} style={{ background: cor }} disabled={ocupado} onClick={ativarFace}>Ativar Face ID neste aparelho</button>
                </section>
              ))}
            <button className="w-full text-sm text-slate-600 underline" onClick={sair}>Sair</button>
          </>
        )}
      </div>
    </main>
  );
}

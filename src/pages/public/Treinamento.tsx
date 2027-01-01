/** Checkout do treinamento: SPY por um valor fixo, quatro campos, Pix (ou cartão com a equipe) e comprovante. */
import { useEffect, useState } from "react";
import QRCode from "qrcode";
import { Check, CheckCircle2, Copy, CreditCard, Loader2, Lock, QrCode, Upload } from "lucide-react";
import { IconeTroca } from "../../components/ui/IconeTroca";
import { formatBRLCentavos } from "../../lib/dinheiro";
import "../landing/landing.css";
import "../landing/landing-polish.css";
import "../vendas/vendas.css";
import "./checkout.css";

type Pedido = { token: string; status: string; totalCents: number; pixPayload: string };
const CHAVE = "spy_treinamento_pedido";
const guardar = (v: string) => { try { if (v) localStorage.setItem(CHAVE, v); else localStorage.removeItem(CHAVE); } catch { /* sem armazenamento */ } };
const guardado = () => { try { return localStorage.getItem(CHAVE) || ""; } catch { return ""; } };

async function api<T>(url: string, body?: unknown): Promise<T> {
  const res = await fetch(url, body === undefined ? undefined : { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
  const json = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(json?.error || "Algo deu errado. Tente novamente.");
  return json as T;
}
const maskFone = (v: string) => {
  const d = v.replace(/\D/g, "").slice(0, 11);
  if (d.length <= 10) return d.replace(/(\d{2})(\d)/, "($1) $2").replace(/(\d{4})(\d)/, "$1-$2");
  return d.replace(/(\d{2})(\d)/, "($1) $2").replace(/(\d{5})(\d)/, "$1-$2");
};

export default function Treinamento() {
  const [info, setInfo] = useState<{ aberto: boolean; valorCents: number } | null>(null);
  const [dados, setDados] = useState({ nome: "", email: "", empresa: "", telefone: "" });
  const [aceite, setAceite] = useState(false);
  const [pedido, setPedido] = useState<Pedido | null>(null);
  const [meio, setMeio] = useState<"pix" | "cartao">("pix");
  const [qr, setQr] = useState("");
  const [arquivo, setArquivo] = useState<File | null>(null);
  const [copiado, setCopiado] = useState(false);
  const [ocupado, setOcupado] = useState(false);
  const [erro, setErro] = useState("");

  useEffect(() => {
    document.title = "SPY — treinamento";
    api<{ aberto: boolean; valorCents: number }>("/api/evento/info").then(setInfo).catch((e) => setErro(e.message));
    const t = guardado();
    if (t) api<Pedido>(`/api/evento/pedido/${t}`).then((p) => { if (p.status === "pending" || p.status === "awaiting_confirmation") setPedido(p); else guardar(""); }).catch(() => guardar(""));
  }, []);
  useEffect(() => { if (pedido?.pixPayload) QRCode.toDataURL(pedido.pixPayload, { margin: 1, width: 480 }).then(setQr).catch(() => setQr("")); }, [pedido?.pixPayload]);

  const campo = (k: keyof typeof dados) => (e: React.ChangeEvent<HTMLInputElement>) => { setDados((d) => ({ ...d, [k]: k === "telefone" ? maskFone(e.target.value) : e.target.value })); setErro(""); };

  const continuar = async (e: React.FormEvent) => {
    e.preventDefault(); if (ocupado) return;
    setOcupado(true); setErro("");
    try { const p = await api<Pedido>("/api/evento/pedido", { ...dados, consentimento: aceite }); guardar(p.token); setPedido(p); window.scrollTo({ top: 0 }); }
    catch (x: any) { setErro(x.message); }
    finally { setOcupado(false); }
  };
  const enviar = async () => {
    if (!pedido || !arquivo) return;
    setOcupado(true); setErro("");
    try {
      const data = await new Promise<string>((ok, no) => { const fr = new FileReader(); fr.onload = () => ok(String(fr.result).split(",")[1] || ""); fr.onerror = () => no(new Error("Não foi possível ler o arquivo.")); fr.readAsDataURL(arquivo); });
      const r = await api<{ status: string }>(`/api/evento/pedido/${pedido.token}/comprovante`, { comprovante: { type: arquivo.type, data } });
      setPedido({ ...pedido, status: r.status }); window.scrollTo({ top: 0 });
    } catch (x: any) { setErro(x.message); }
    finally { setOcupado(false); }
  };
  const outraPessoa = () => { guardar(""); setPedido(null); setArquivo(null); setDados({ nome: "", email: "", empresa: "", telefone: "" }); setAceite(false); setErro(""); };

  const enviado = !!pedido && pedido.status !== "pending";
  const valor = formatBRLCentavos(pedido?.totalCents ?? info?.valorCents ?? 0);
  const alerta = erro ? <p className="ck-erro" role="alert">{erro}</p> : null;

  return (
    <div className="sp-root sv ck ck-claro">
      <header className="sp-header ck-topo">
        <div className="sp-wrap ck-topo__barra">
          <span className="sp-brand"><img src="/logo-spy-inteligencia-comercial.svg" alt="SPY · Inteligência Comercial" width={175} height={64} /></span>
          <span className="ck-seguro"><Lock size={16} aria-hidden="true" /> Pagamento seguro</span>
        </div>
      </header>
      <main>
        <div className="ck-abertura"><div className="sp-wrap">
          <h1>{enviado ? "Comprovante recebido" : "Garanta o seu SPY"}</h1>
          <p>{enviado ? "Falta só criar o seu acesso." : "Condição especial do treinamento: sem taxa de implantação."}</p>
        </div></div>
        <div className="sp-wrap ck-corpo">
          {!info && !erro && <p className="ck-aviso"><Loader2 className="ck-gira" size={20} aria-hidden="true" /> Carregando…</p>}
          {info && !info.aberto && !pedido && <p className="ck-aviso">As inscrições do treinamento já encerraram. Fale com a nossa equipe.</p>}
          {enviado && (
            <section className="ck-obrigado" aria-live="polite">
              <div className="ck-obrigado__selo"><Check size={44} aria-hidden="true" /></div>
              <h2>Obrigado! O comprovante chegou.</h2>
              <p>Enviamos o link para o seu e-mail. Se quiser, crie o acesso agora mesmo.</p>
              <div className="ck-botoes">
                <a className="sp-btn sp-btn--primary" href={`/primeiro-acesso?pedido=${pedido!.token}`}>Criar o meu acesso</a>
                <button type="button" className="sp-btn sp-btn--outline" onClick={outraPessoa}>Inscrever outra pessoa</button>
              </div>
            </section>
          )}
          {!enviado && (pedido || info?.aberto) && (
            <div className="ck-grade">
              <div className="ck-cartao">
                {!pedido ? (
                  <form onSubmit={continuar}>
                    <h2>1. Seus dados</h2>
                    <div className="ck-campos">
                      <label className="ck-inteiro">Nome completo<input required autoComplete="name" value={dados.nome} onChange={campo("nome")} /></label>
                      <label className="ck-inteiro">E-mail<input required type="email" autoComplete="email" value={dados.email} onChange={campo("email")} /></label>
                      <label>Empresa<input required autoComplete="organization" value={dados.empresa} onChange={campo("empresa")} /></label>
                      <label>Telefone (WhatsApp)<input required inputMode="tel" autoComplete="tel" placeholder="(11) 99999-9999" value={dados.telefone} onChange={campo("telefone")} /></label>
                    </div>
                    <label className="ck-aceite">
                      <input type="checkbox" checked={aceite} onChange={(e) => { setAceite(e.target.checked); setErro(""); }} />
                      <span>Li e concordo com os <a href="/termos" target="_blank" rel="noopener noreferrer">Termos de Uso</a> e a <a href="/privacidade" target="_blank" rel="noopener noreferrer">Política de Privacidade</a>.</span>
                    </label>
                    {alerta}
                    <button type="submit" className="sp-btn sp-btn--primary ck-largo" disabled={ocupado || !aceite}>{ocupado ? <Loader2 className="ck-gira" size={18} aria-hidden="true" /> : null} Ir para o pagamento</button>
                  </form>
                ) : (
                  <div className="ck-centro">
                    <h2>2. Pagamento</h2>
                    <p className="ck-valor">{valor}</p>
                    <div className="ck-ciclo" role="radiogroup" aria-label="Forma de pagamento">
                      <button type="button" role="radio" aria-checked={meio === "pix"} onClick={() => setMeio("pix")}><QrCode size={16} aria-hidden="true" /> Pix</button>
                      <button type="button" role="radio" aria-checked={meio === "cartao"} onClick={() => setMeio("cartao")}><CreditCard size={16} aria-hidden="true" /> Cartão</button>
                    </div>
                    {meio === "pix" ? (
                      <>
                        {qr && <img src={qr} alt="QR Code do Pix" width={240} height={240} className="ck-qr" />}
                        <p className="ck-nota">Pague pelo QR Code ou pelo código abaixo e anexe o comprovante.</p>
                        <div className="ck-copia">
                          <input readOnly aria-label="Pix copia e cola" value={pedido.pixPayload} onFocus={(e) => e.target.select()} />
                          <button type="button" className="sp-btn sp-btn--outline" onClick={() => { void navigator.clipboard.writeText(pedido.pixPayload).then(() => setCopiado(true)).catch(() => setErro("Selecione o código e copie manualmente.")); }}><IconeTroca trocado={copiado} antes={<Copy size={18} aria-hidden="true" />} depois={<Check size={18} aria-hidden="true" />} /> {copiado ? "Copiado" : "Copiar"}</button>
                        </div>
                      </>
                    ) : <p className="ck-nota">Chame uma pessoa da nossa equipe aqui no treinamento para passar o cartão. Depois, anexe o comprovante abaixo.</p>}
                    <label className="ck-envio" htmlFor="tr-comp">
                      <Upload size={22} aria-hidden="true" /><strong>Anexar comprovante</strong><span>{arquivo ? arquivo.name : "Foto ou PDF, até 3 MB"}</span>
                      <input id="tr-comp" type="file" accept="image/jpeg,image/png,image/webp,application/pdf"
                        onChange={(e) => { const f = e.target.files?.[0] ?? null; setErro(f && f.size > 3 * 1024 * 1024 ? "O comprovante precisa ter até 3 MB." : ""); setArquivo(f && f.size <= 3 * 1024 * 1024 ? f : null); }} />
                    </label>
                    <button type="button" className="sp-btn sp-btn--primary ck-largo" disabled={ocupado || !arquivo} onClick={() => void enviar()}>{ocupado ? <Loader2 className="ck-gira" size={18} aria-hidden="true" /> : <CheckCircle2 size={18} aria-hidden="true" />} Enviar comprovante</button>
                    {alerta}
                    <button type="button" className="sp-link" onClick={outraPessoa}>Voltar e corrigir os dados</button>
                  </div>
                )}
              </div>
              <aside className="ck-cartao ck-resumo" aria-label="Seu pedido">
                <div className="ck-resumo__topo">
                  <span className="ck-selo"><img src="/spy-icon.png" alt="" width={56} height={56} /></span>
                  <div><span>Seu pedido</span><h2>SPY</h2></div>
                </div>
                <dl className="ck-contas">
                  <div><dt>Implantação</dt><dd>Grátis</dd></div>
                  <div><dt>Total</dt><dd>{valor}</dd></div>
                </dl>
              </aside>
            </div>
          )}
          {!info && alerta}
        </div>
      </main>
    </div>
  );
}

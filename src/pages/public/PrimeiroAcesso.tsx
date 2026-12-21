/** Primeiro acesso de quem comprou no treinamento ou recebeu o link de cadastro da equipe: e-mail da compra travado (cadeado) e senha duas vezes; cria a empresa e entra. */
import { useEffect, useState } from "react";
import { ArrowRight, Eye, EyeOff, Loader2, Lock, Mail } from "lucide-react";
import { AgenteDoLogin } from "../auth/components/AgenteDoLogin";
import { FieldInput } from "../auth/components/LoginForm";
import { AuthLayout, hexAlpha } from "../auth/components/AuthLayout";
import { supabase } from "../../lib/supabase";
import { LOGIN_DEFAULT_COLOR } from "../../lib/theme";

export default function PrimeiroAcesso() {
  const [token] = useState(() => new URLSearchParams(window.location.search).get("pedido") || "");
  const [estado, setEstado] = useState<"carregando" | "formulario" | "aviso" | "pedirEmail">("carregando");
  const [emailDigitado, setEmailDigitado] = useState("");
  const [enviado, setEnviado] = useState("");
  const [aviso, setAviso] = useState("");
  const [email, setEmail] = useState("");
  const [senha, setSenha] = useState("");
  const [repetida, setRepetida] = useState("");
  const [ver, setVer] = useState(false);
  const [ocupado, setOcupado] = useState(false);
  const [erro, setErro] = useState("");
  const [campo, setCampo] = useState<"email" | "senha" | null>(null); // onde a pessoa está digitando, para o agente reagir
  const cor = LOGIN_DEFAULT_COLOR;

  useEffect(() => {
    document.title = "SPY — primeiro acesso";
    const avisar = (t: string) => { setAviso(t); setEstado("aviso"); };
    if (!token) { setEstado("pedirEmail"); return; }
    fetch(`/api/evento/pedido/${encodeURIComponent(token)}`).then(async (r) => {
      const j = await r.json().catch(() => ({}));
      if (!r.ok) return avisar(j.error || "Link inválido.");
      if (j.acessoCriado || j.status === "paid") return avisar("O seu acesso já foi criado. Entre pela tela de login; se não lembrar a senha, use “Esqueci a senha”.");
      if (j.status === "canceled") return avisar("Este link foi cancelado. Fale com a nossa equipe.");
      if (j.status !== "awaiting_confirmation") return avisar("Envie o comprovante antes de criar o acesso.");
      setEmail(j.email || ""); setEstado("formulario");
    }).catch(() => avisar("Sem conexão. Atualize a página."));
  }, [token]);

  const criar = async (e: React.FormEvent) => {
    e.preventDefault(); if (ocupado) return;
    setErro("");
    if (senha.length < 8) return setErro("A senha precisa ter pelo menos 8 caracteres.");
    if (senha !== repetida) return setErro("As senhas não coincidem.");
    setOcupado(true);
    try {
      const r = await fetch(`/api/evento/pedido/${encodeURIComponent(token)}/acesso`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ senha }) });
      const j = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(j.error || "Não foi possível criar o acesso. Tente de novo.");
      const login = await supabase?.auth.signInWithPassword({ email: j.email, password: senha });
      window.location.assign(login && !login.error ? "/app/dashboard" : "/login");
    } catch (x: any) { setErro(x.message); setOcupado(false); }
  };

  const pedirLink = async (e: React.FormEvent) => {
    e.preventDefault(); if (ocupado) return;
    setErro(""); setOcupado(true);
    try {
      const r = await fetch("/api/evento/reenviar-acesso", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ email: emailDigitado }) });
      const j = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(r.status === 429 ? "Muitas tentativas. Aguarde alguns minutos." : j.error || "Não foi possível enviar. Tente de novo.");
      setEnviado(j.mensagem || "Link enviado.");
    } catch (x: any) { setErro(x.message); }
    finally { setOcupado(false); }
  };

  const olho = (
    <button type="button" onClick={() => setVer((v) => !v)} onMouseDown={(e) => e.preventDefault()} className="absolute right-3 top-1/2 -translate-y-1/2 p-0.5" style={{ color: "#64748B" }} aria-label={ver ? "Ocultar senha" : "Mostrar senha"}>
      {ver ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
    </button>
  );
  const rotulo = (para: string, texto: string) => <label htmlFor={para} className="text-xs font-semibold" style={{ color: "#94A3B8" }}>{texto}</label>;

  return (
    <AuthLayout primaryColor={cor} title="Crie o seu acesso" subtitle="Escolha a senha que você vai usar no SPY.">
      {estado === "carregando" && <Loader2 className="w-5 h-5 animate-spin mx-auto" style={{ color: cor }} />}
      {estado === "pedirEmail" && (enviado ? (
        <div className="space-y-4">
          <p className="text-sm" style={{ color: "#94A3B8" }}>{enviado}</p>
          <a href="/login" className="block text-xs text-center" style={{ color: "#64748B" }}>Ir para o login →</a>
        </div>
      ) : (
        <form onSubmit={pedirLink} className="space-y-5">
          <div className="space-y-1.5">{rotulo("pa-email-compra", "E-mail usado na compra")}<FieldInput id="pa-email-compra" type="email" value={emailDigitado} onChange={setEmailDigitado} placeholder="voce@empresa.com" icon={Mail} primaryColor={cor} autoComplete="email" />
            <p className="text-[11px]" style={{ color: "#64748B" }}>Enviamos para este e-mail o link para você escolher a sua senha e criar o seu sistema.</p></div>
          {erro && <div className="text-xs rounded-xl px-4 py-3" role="alert" style={{ background: "rgba(244,63,94,0.1)", border: "1px solid rgba(244,63,94,0.2)", color: "#FB7185" }}>⚠ {erro}</div>}
          <button type="submit" disabled={ocupado} className="w-full py-3 rounded-xl text-sm font-semibold flex items-center justify-center gap-2 disabled:opacity-60" style={{ background: `linear-gradient(135deg, ${cor} 0%, ${hexAlpha(cor, 0.85)} 100%)`, color: "#fff" }}>
            {ocupado ? <><Loader2 className="w-4 h-4 animate-spin" /> Enviando…</> : <>Receber o link de acesso <ArrowRight className="w-4 h-4" /></>}
          </button>
          <a href="/login" className="block text-xs text-center" style={{ color: "#64748B" }}>Já tenho acesso → entrar</a>
        </form>
      ))}
      {estado === "aviso" && (
        <div className="space-y-4">
          <p className="text-sm" style={{ color: "#94A3B8" }}>{aviso}</p>
          <a href="/login" className="block text-xs text-center" style={{ color: "#64748B" }}>Ir para o login →</a>
        </div>
      )}
      {estado === "formulario" && (
        <form onSubmit={criar} className="space-y-5"
          onFocus={(e) => setCampo(e.target.id === "pa-email" ? "email" : e.target.id.startsWith("pa-senha") ? "senha" : null)}
          onBlur={() => setCampo(null)}>
          <AgenteDoLogin cor={cor} campo={campo} letras={email.length} entrando={ocupado} erro={!!erro} />
          <div className="space-y-1.5">{rotulo("pa-email", "Seu e-mail de acesso")}<FieldInput id="pa-email" type="email" value={email} onChange={() => {}} readOnly placeholder="" icon={Mail} primaryColor={cor} autoComplete="username"
            rightSlot={<Lock className="absolute right-3 top-1/2 -translate-y-1/2 w-4 h-4" style={{ color: "#64748B" }} aria-hidden="true" />} />
            <p className="text-[11px]" style={{ color: "#64748B" }}>É o e-mail da compra e não pode ser trocado.</p></div>
          <div className="space-y-1.5">{rotulo("pa-senha", "Senha (mínimo de 8 caracteres)")}<FieldInput id="pa-senha" type={ver ? "text" : "password"} value={senha} onChange={setSenha} placeholder="••••••••" icon={Lock} primaryColor={cor} autoComplete="new-password" rightSlot={olho} /></div>
          <div className="space-y-1.5">{rotulo("pa-senha2", "Repita a senha")}<FieldInput id="pa-senha2" type={ver ? "text" : "password"} value={repetida} onChange={setRepetida} placeholder="••••••••" icon={Lock} primaryColor={cor} autoComplete="new-password" /></div>
          {erro && <div className="text-xs rounded-xl px-4 py-3" role="alert" style={{ background: "rgba(244,63,94,0.1)", border: "1px solid rgba(244,63,94,0.2)", color: "#FB7185" }}>⚠ {erro}</div>}
          <button type="submit" disabled={ocupado} className="w-full py-3 rounded-xl text-sm font-semibold flex items-center justify-center gap-2 disabled:opacity-60" style={{ background: `linear-gradient(135deg, ${cor} 0%, ${hexAlpha(cor, 0.85)} 100%)`, color: "#fff" }}>
            {ocupado ? <><Loader2 className="w-4 h-4 animate-spin" /> Criando o seu sistema…</> : <>Criar acesso e entrar <ArrowRight className="w-4 h-4" /></>}
          </button>
        </form>
      )}
    </AuthLayout>
  );
}

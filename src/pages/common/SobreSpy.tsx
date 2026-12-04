/**
 * Página "Sobre": a história e o posicionamento do produto, na linguagem definida pela marca (v3, 30/11/2026).
 * Só entra aqui o que é para qualquer usuário ler; decisões e pendências internas ficam fora.
 */
import { Link } from "react-router-dom";
import { ArrowRight, BellRing, Check, ChevronRight, ClipboardList, Eye, MessageCircle, MessageCircleOff, RefreshCw, Store, UserRound, X, type LucideIcon } from "lucide-react";
import { PageContainer } from "../../components/PageContainer";
import { Logo } from "../../components/ui/Logo";

const cartao = "rounded-[var(--radius-panel)] border border-[var(--color-border-default)] bg-[var(--color-surface-elevated)]";
const icone = "w-10 h-10 shrink-0 rounded-xl bg-[var(--color-primary-blue)]/10 text-[var(--color-primary-blue)] flex items-center justify-center";
const rotulo = "text-[11px] font-black uppercase tracking-[0.2em] text-[var(--color-primary-blue)]";
const titulo = "mt-1 text-xl md:text-2xl font-black tracking-tight text-[var(--color-text-primary)]";
const corpo = "text-sm leading-relaxed text-[var(--color-text-muted)]";

const PROBLEMAS: { icon: LucideIcon; titulo: string; texto: string }[] = [
  { icon: ClipboardList, titulo: "Os dados não entram", texto: "Na correria, o vendedor não preenche o sistema. A empresa fica sem saber o que foi conversado, orçado e perdido." },
  { icon: MessageCircleOff, titulo: "A venda se perde na repescagem", texto: "O cliente pede orçamento, não fecha na hora, e ninguém volta a falar com ele." },
];

const COMO_FUNCIONA: { icon: LucideIcon; titulo: string; texto: string }[] = [
  { icon: MessageCircle, titulo: "Capta", texto: "Acompanha as conversas de venda no WhatsApp do vendedor e preenche o sistema sozinho." },
  { icon: ClipboardList, titulo: "Organiza", texto: "Junta os dados organizados de um CRM com a análise da inteligência artificial e entrega relatórios para a empresa." },
  { icon: BellRing, titulo: "Lembra", texto: "Cria as tarefas de retorno e avisa o vendedor na hora de chamar o cliente que pediu orçamento." },
];

const ETAPAS: { nome: string; texto: string; foco?: boolean }[] = [
  { nome: "Novo lead", texto: "O cliente chamou." },
  { nome: "Orçamento", texto: "Recebeu o preço." },
  { nome: "Repescagem", texto: "Ainda não decidiu. É hora de voltar.", foco: true },
  { nome: "Ganho ou perdido", texto: "A conversa tem um desfecho." },
];

const GANHOS: { icon: LucideIcon; quem: string; texto: string }[] = [
  { icon: Eye, quem: "Para o dono ou gestor", texto: "Todas as vendas organizadas e medidas, sem depender de ninguém digitar." },
  { icon: UserRound, quem: "Para o vendedor", texto: "Não preenche sistema e sabe quem precisa chamar hoje. Sobra tempo para vender." },
];

export default function SobreSpy() {
  return (
    <PageContainer title="Sobre o SPY" description="Por que ele existe, para quem é e como funciona.">
      <div className="max-w-5xl mx-auto space-y-10 md:space-y-14 pb-12">
        {/* Abertura */}
        <section className="rounded-[var(--radius-panel-lg)] border border-[var(--color-primary-blue)]/25 bg-[var(--color-surface-elevated)] bg-gradient-to-br from-[var(--color-primary-blue)]/12 via-transparent to-transparent p-6 md:p-12 text-center">
          <div className="flex justify-center"><Logo variant="full" assinatura size={56} /></div>
          <p className={`${rotulo} mt-6`}>SPY · Inteligência Comercial</p>
          <h2 className="mt-3 text-3xl md:text-5xl font-black tracking-tight leading-[1.1] text-[var(--color-text-primary)] text-balance">
            Venda até 30% mais. <span className="text-[var(--color-primary-blue)]">Sem preencher sistema.</span>
          </h2>
          <p className="mt-4 text-base md:text-lg font-bold text-[var(--color-text-primary)]">O CRM do varejo que se preenche sozinho.</p>
          <p className={`${corpo} mx-auto mt-4 max-w-2xl`}>
            O CRM tradicional cuida do cliente. O SPY cuida do vendedor, para que o vendedor cuide do cliente.
          </p>
          <p className="mt-3 text-[11px] text-[var(--color-text-faint)]">SPY se lê "espái".</p>
        </section>

        {/* História */}
        <section className="grid gap-5 md:grid-cols-[minmax(0,260px)_minmax(0,1fr)] md:gap-10">
          <div>
            <p className={rotulo}>A história</p>
            <h3 className={titulo}>Toda venda esquecida já estava quase fechada</h3>
          </div>
          <div className="space-y-4 text-sm md:text-[15px] leading-relaxed text-[var(--color-text-muted)]">
            <p>Todo dia, uma loja perde vendas que já estavam quase fechadas. O cliente chama no WhatsApp, pede orçamento, diz que vai pensar, e ninguém volta a falar com ele. Não é descuido do vendedor: na correria do varejo, não dá para lembrar de todo mundo.</p>
            <p>O CRM tradicional não resolve, porque foi feito para a venda consultiva e depende de alguém parar para preencher. No varejo, ninguém para.</p>
            <p>Por isso o SPY parte de outra ideia: <strong className="text-[var(--color-text-primary)]">cuidar do vendedor, para que o vendedor cuide do cliente</strong>. Ele acompanha as conversas de venda no WhatsApp, anota tudo pelo vendedor e avisa a hora certa de retomar cada orçamento.</p>
            <p>O dono enxerga a operação inteira, sem depender de ninguém digitar. O vendedor só vende.</p>
          </div>
        </section>

        {/* Para quem é e o problema */}
        <section className="space-y-4">
          <div className={`${cartao} p-5 flex items-start gap-4`}>
            <span className={icone}><Store className="w-5 h-5" /></span>
            <div>
              <p className={rotulo}>Para quem é</p>
              <p className="mt-1 text-sm leading-relaxed text-[var(--color-text-primary)]">Varejo de venda rápida: lojas em que a venda é dinâmica, acontece pelo WhatsApp e o vendedor não tem tempo de preencher sistema.</p>
            </div>
          </div>
          <div className="grid gap-4 md:grid-cols-2">
            {PROBLEMAS.map((p) => (
              <div key={p.titulo} className={`${cartao} p-5 flex items-start gap-4`}>
                <span className="w-10 h-10 shrink-0 rounded-xl bg-[var(--color-warning)]/15 text-[var(--color-warning)] flex items-center justify-center"><p.icon className="w-5 h-5" /></span>
                <div>
                  <h4 className="text-sm font-black text-[var(--color-text-primary)]">{p.titulo}</h4>
                  <p className={`${corpo} mt-1`}>{p.texto}</p>
                </div>
              </div>
            ))}
          </div>
        </section>

        {/* Como funciona */}
        <section>
          <p className={rotulo}>Como funciona</p>
          <h3 className={titulo}>Registra, organiza e lembra sozinho</h3>
          <ol className="mt-5 grid gap-4 md:grid-cols-3 list-none p-0 m-0">
            {COMO_FUNCIONA.map((c, i) => (
              <li key={c.titulo} className={`${cartao} p-5`}>
                <div className="flex items-center justify-between">
                  <span className={icone}><c.icon className="w-5 h-5" /></span>
                  <span aria-hidden="true" className="text-3xl font-black text-[var(--color-text-faint)] opacity-40">{i + 1}</span>
                </div>
                <h4 className="mt-4 text-base font-black text-[var(--color-text-primary)]">{c.titulo}</h4>
                <p className={`${corpo} mt-1`}>{c.texto}</p>
              </li>
            ))}
          </ol>
        </section>

        {/* As quatro etapas */}
        <section>
          <p className={rotulo}>O método</p>
          <h3 className={titulo}>As quatro etapas da venda rápida</h3>
          <ol className="mt-5 flex flex-col lg:flex-row lg:items-stretch gap-2 list-none p-0 m-0">
            {ETAPAS.map((e, i) => (
              <li key={e.nome} className="flex flex-col lg:flex-row lg:flex-1 items-center gap-2">
                <div className={`w-full h-full rounded-[var(--radius-panel)] border p-4 ${e.foco ? "border-[var(--color-primary-blue)] bg-[var(--color-primary-blue)] !text-white" : "border-[var(--color-border-default)] bg-[var(--color-surface-elevated)]"}`}>
                  <p className={`text-[10px] font-black uppercase tracking-widest ${e.foco ? "!text-white/80" : "text-[var(--color-text-faint)]"}`}>Etapa {i + 1}</p>
                  <p className={`mt-1 flex items-center gap-1.5 text-sm font-black ${e.foco ? "!text-white" : "text-[var(--color-text-primary)]"}`}>
                    {e.foco && <RefreshCw className="w-4 h-4" />} {e.nome}
                  </p>
                  <p className={`mt-1 text-xs leading-relaxed ${e.foco ? "!text-white/90" : "text-[var(--color-text-muted)]"}`}>{e.texto}</p>
                </div>
                {i < ETAPAS.length - 1 && <ChevronRight aria-hidden="true" className="w-4 h-4 shrink-0 text-[var(--color-text-faint)] rotate-90 lg:rotate-0" />}
              </li>
            ))}
          </ol>
          <p className={`${corpo} mt-4`}>
            <strong className="text-[var(--color-text-primary)]">A maioria das vendas se perde na repescagem.</strong> Esse aprendizado vem de mais de dez anos de experiência em varejo, e é ali que o SPY age.
          </p>
        </section>

        {/* O que cada um ganha */}
        <section>
          <p className={rotulo}>O que cada um ganha</p>
          <h3 className={titulo}>O que o vendedor conversa hoje vira a venda de amanhã</h3>
          <div className="mt-5 grid gap-4 md:grid-cols-2">
            {GANHOS.map((g) => (
              <div key={g.quem} className={`${cartao} p-5 flex items-start gap-4`}>
                <span className={icone}><g.icon className="w-5 h-5" /></span>
                <div>
                  <h4 className="text-sm font-black text-[var(--color-text-primary)]">{g.quem}</h4>
                  <p className={`${corpo} mt-1`}>{g.texto}</p>
                </div>
              </div>
            ))}
          </div>
        </section>

        {/* O que é e o que não é */}
        <section>
          <p className={rotulo}>Sem confusão</p>
          <h3 className={titulo}>O que o SPY é e o que não é</h3>
          <div className="mt-5 grid gap-4 md:grid-cols-2">
            <div className={`${cartao} p-5`}>
              <h4 className="text-sm font-black text-[var(--color-text-primary)]">Ele é</h4>
              <ul className="mt-3 space-y-3 list-none p-0 m-0">
                {["Autônomo para captar os dados, organizar e lembrar.", "Um aliado do vendedor, que trabalha para a empresa cuidando de quem vende."].map((t) => (
                  <li key={t} className="flex items-start gap-2.5 text-sm leading-relaxed text-[var(--color-text-primary)]"><Check className="w-4 h-4 mt-0.5 shrink-0 text-[var(--color-success)]" /> {t}</li>
                ))}
              </ul>
            </div>
            <div className={`${cartao} p-5`}>
              <h4 className="text-sm font-black text-[var(--color-text-primary)]">Ele não é</h4>
              <ul className="mt-3 space-y-3 list-none p-0 m-0">
                {["Um robô que vende no lugar do vendedor. Quem vende é o vendedor.", "Uma ferramenta para vigiar o vendedor ou o cliente."].map((t) => (
                  <li key={t} className="flex items-start gap-2.5 text-sm leading-relaxed text-[var(--color-text-primary)]"><X className="w-4 h-4 mt-0.5 shrink-0 text-[var(--color-danger)]" /> {t}</li>
                ))}
              </ul>
            </div>
          </div>
        </section>

        {/* Marca e nomes */}
        <section className={`${cartao} p-6 md:p-8 grid gap-6 md:grid-cols-[auto_minmax(0,1fr)] items-center`}>
          <div className="flex justify-center"><Logo variant="icon" size={112} /></div>
          <div className="space-y-4">
            <div>
              <p className={rotulo}>A nossa marca</p>
              <h3 className={titulo}>O assessor secreto na mira</h3>
            </div>
            <dl className="grid gap-3 sm:grid-cols-3 m-0">
              {[["A mira", "Foco em cada orçamento: nenhum cliente fica esquecido."], ["O anel", "Fechado e completo: nenhuma venda fica para trás."], ["O agente", "Chapéu, olhos alegres e sorriso discreto: um aliado do vendedor, não um vigia."]].map(([t, d]) => (
                <div key={t}>
                  <dt className="text-sm font-black text-[var(--color-text-primary)]">{t}</dt>
                  <dd className="m-0 mt-1 text-xs leading-relaxed text-[var(--color-text-muted)]">{d}</dd>
                </div>
              ))}
            </dl>
            <p className="text-xs leading-relaxed text-[var(--color-text-muted)] border-t border-[var(--color-border-subtle)] pt-4">
              <strong className="text-[var(--color-text-primary)]">Aurora</strong> é a assistente de IA que trabalha dentro do SPY. O produto é assinado pela <strong className="text-[var(--color-text-primary)]">Negócios Fora da Curva</strong>.
            </p>
          </div>
        </section>

        {/* Fechamento */}
        <section className="rounded-[var(--radius-panel-lg)] bg-[var(--color-primary-blue)] p-6 md:p-10 text-center">
          <h3 className="text-xl md:text-3xl font-black tracking-tight leading-snug !text-white text-balance">Nunca mais perca uma venda por esquecer de ligar de volta.</h3>
          <p className="mx-auto mt-3 max-w-xl text-sm leading-relaxed !text-white/90">Cuidamos do seu vendedor, para ele cuidar do seu cliente.</p>
          <Link to="/app/dashboard" className="mt-6 inline-flex items-center gap-2 rounded-[var(--radius-control)] bg-white px-5 py-2.5 text-xs font-black !text-[var(--color-primary-blue)] no-underline">
            Ir para o painel <ArrowRight className="w-4 h-4" />
          </Link>
        </section>
      </div>
    </PageContainer>
  );
}

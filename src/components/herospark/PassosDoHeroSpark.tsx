import { useState } from "react";
import { Check, Copy } from "lucide-react";
import { IconeTroca } from "../ui/IconeTroca";
import { toast } from "sonner";
import { Card } from "../ui/card";
import { EVENTOS_HEROSPARK, corpoDoWebhook, type EventoHeroSpark } from "../../lib/herospark";

function Copiar({ rotulo, valor, segredo, soBotao }: { rotulo: string; valor: string; segredo?: boolean; soBotao?: boolean }) {
  const [feito, setFeito] = useState(false);
  const [visivel, setVisivel] = useState(!segredo);
  const copiar = async () => {
    try { await navigator.clipboard.writeText(valor); setFeito(true); setTimeout(() => setFeito(false), 2000); }
    catch { setVisivel(true); toast.error("Não foi possível copiar. Selecione e copie o texto."); }
  };
  const botao = (
    <button type="button" className="inline-flex items-center gap-1 rounded-lg border border-[var(--color-border-default)] px-2.5 py-1.5 text-xs font-bold cursor-pointer" onClick={() => void copiar()}>
      <IconeTroca trocado={feito} antes={<Copy className="w-3.5 h-3.5" />} depois={<Check className="w-3.5 h-3.5" />} /> {feito ? "Copiado" : soBotao ? rotulo : "Copiar"}
    </button>
  );
  if (soBotao) return botao;
  return (
    <div>
      <span className="block text-xs font-semibold text-[var(--color-text-muted)]">{rotulo}</span>
      <div className="mt-1 flex items-center gap-2">
        <input readOnly aria-label={rotulo} type={visivel ? "text" : "password"} value={valor} onFocus={(e) => e.target.select()}
          className="min-w-0 flex-1 rounded-lg border border-[var(--color-border-default)] bg-[var(--color-surface)] px-2.5 py-1.5 font-mono text-xs text-[var(--color-text-primary)]" />
        {segredo && <button type="button" className="text-xs font-semibold text-[var(--color-primary-blue)] cursor-pointer" onClick={() => setVisivel((v) => !v)}>{visivel ? "Esconder" : "Mostrar"}</button>}
        {botao}
      </div>
    </div>
  );
}

/** O que preencher na HeroSpark (Automações › Gerar um Webhook), uma automação por gatilho. */
export function PassosDoHeroSpark({ endereco, cabecalho, token }: { endereco: string; cabecalho: string; token: string }) {
  const [evento, setEvento] = useState<EventoHeroSpark>("pagamento_confirmado");
  const escolhido = EVENTOS_HEROSPARK.find((e) => e.id === evento)!;
  return (
    <Card className="p-5 space-y-4">
      <h3 className="font-black text-sm">O que preencher na HeroSpark</h3>
      <p className="text-xs text-[var(--color-text-muted)]">Em <strong>Automações</strong>, crie uma automação <strong>Gerar um Webhook</strong> para cada gatilho que quiser receber. Deixe o método como POST.</p>
      <Copiar rotulo="URL" valor={endereco} />
      <div className="grid gap-3 sm:grid-cols-2">
        <Copiar rotulo="Header 1 — nome" valor="Content-Type" />
        <Copiar rotulo="Header 1 — valor" valor="application/json" />
        <Copiar rotulo="Header 2 — nome" valor={cabecalho} />
        <Copiar rotulo="Header 2 — valor (senha)" valor={token} segredo />
      </div>
      <label className="block text-xs font-semibold text-[var(--color-text-muted)]">Gatilho
        <select className="mt-1 w-full rounded-lg border border-[var(--color-border-default)] bg-[var(--color-surface)] px-2.5 py-1.5 text-xs text-[var(--color-text-primary)]" value={evento} onChange={(e) => setEvento(e.target.value as EventoHeroSpark)}>
          {EVENTOS_HEROSPARK.map((e) => <option key={e.id} value={e.id}>{e.gatilho}</option>)}
        </select>
      </label>
      <p className="text-xs text-[var(--color-text-muted)]">{escolhido.faz} Cada gatilho tem o próprio texto no campo <strong>Body</strong>:</p>
      <pre className="max-h-64 overflow-auto rounded-lg border border-[var(--color-border-default)] bg-[var(--color-surface)] p-3 text-[11px] leading-relaxed">{corpoDoWebhook(evento)}</pre>
      <Copiar key={evento} rotulo="Copiar o Body inteiro" valor={corpoDoWebhook(evento)} soBotao />
      <p className="text-[11px] text-[var(--color-text-muted)]">Depois ative a automação, salve e use “Testar automação”. Em “Histórico” a HeroSpark mostra a resposta de cada envio: 200 é certo.</p>
    </Card>
  );
}

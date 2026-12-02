import * as React from "react";
import { Toaster, toast, type ExternalToast, type ToasterProps } from "sonner";
import { AvisoCard } from "../components/ui/AvisoCard";
import type { EstadoAgente } from "../components/ui/Agente";

// Padroniza TODOS os avisos rápidos do sistema (salvou, deu erro, enviando…) no mesmo cartão dos pop-ups, com o Agente
// Secreto. As telas continuam chamando `toast.success(...)` do sonner: a troca é feita aqui, num lugar só, uma vez, em
// main.tsx. Assim, tela nova já nasce no padrão. Quem precisar de um cartão próprio usa `toast.custom` (intacto).

type Tipo = "success" | "error" | "warning" | "info" | "loading" | "message";

export const AVISO_POR_TIPO: Record<Tipo, { estado: EstadoAgente; cor?: string; duracao?: number }> = {
  success: { estado: "venda", duracao: 4500 },
  error: { estado: "erro", duracao: 9000 },
  warning: { estado: "alerta", duracao: 7000 },
  info: { estado: "piscadinha", duracao: 5500 },
  message: { estado: "parceiro", duracao: 5500 },
  loading: { estado: "pensando" }, // fica até o resultado chegar
};

type Conteudo = React.ReactNode | (() => React.ReactNode);
const conteudo = (c: Conteudo) => (typeof c === "function" ? c() : c);

/** `action`/`cancel` do sonner no formato { label, onClick }. */
function botao(b: unknown): { rotulo: React.ReactNode; clicar: (e: React.MouseEvent<HTMLButtonElement>) => void } | null {
  if (!b || typeof b !== "object" || !("label" in b)) return null;
  const { label, onClick } = b as { label: React.ReactNode; onClick?: (e: React.MouseEvent<HTMLButtonElement>) => void };
  return { rotulo: label, clicar: (e) => onClick?.(e) };
}

function mostrar(tipo: Tipo, mensagem: Conteudo, opcoes: ExternalToast = {}, estado?: EstadoAgente) {
  const { description, duration, action, cancel, id, ...resto } = opcoes;
  const aviso = estado ? { ...AVISO_POR_TIPO[tipo], estado } : AVISO_POR_TIPO[tipo];
  const carregando = tipo === "loading";
  const principal = botao(action);
  const segundo = botao(cancel);
  return toast.custom(
    (chave) => {
      const fechar = () => { toast.dismiss(chave); };
      return (
        <AvisoCard
          estado={aviso.estado}
          titulo={conteudo(mensagem)}
          descricao={conteudo(description as Conteudo)}
          onAbrir={principal ? (e) => { principal.clicar(e); if (!e.defaultPrevented) fechar(); } : undefined}
          rotuloAcao={principal?.rotulo}
          rotuloSecundario={segundo?.rotulo}
          onSecundario={segundo ? (e) => { segundo.clicar(e); fechar(); } : undefined}
          onFechar={carregando ? undefined : fechar}
          duracao={carregando ? undefined : duration ?? aviso.duracao}
        />
      );
    },
    {
      ...resto,
      // chave ausente precisa ficar de fora: `id: undefined` faria o sonner trocar o número do aviso
      ...(id === undefined ? {} : { id }),
      // o `type` mantém o "carregando" sem cronômetro até virar sucesso ou erro
      ...({ type: tipo === "message" ? "normal" : tipo } as object),
      ...(carregando && duration === undefined ? {} : { duration: duration ?? aviso.duracao }),
    },
  );
}

/** Aviso de sucesso com a expressão do Assessor Secreto de um acontecimento (proposta enviada, reunião marcada, meta batida…). */
export function avisar(estado: EstadoAgente, mensagem: Conteudo, opcoes?: ExternalToast) {
  return mostrar("success", mensagem, opcoes, estado);
}

let instalado = false;

export function instalarAvisos() {
  if (instalado) return;
  instalado = true;
  const por = (tipo: Tipo) => (mensagem: Conteudo, opcoes?: ExternalToast) => mostrar(tipo, mensagem, opcoes);
  Object.assign(toast, {
    success: por("success"),
    error: por("error"),
    warning: por("warning"),
    info: por("info"),
    message: por("message"),
    loading: por("loading"),
    promise(promessa: unknown, textos: Record<string, any> = {}) {
      const id = textos.loading === undefined ? undefined : mostrar("loading", textos.loading);
      const resultado = Promise.resolve(typeof promessa === "function" ? (promessa as () => unknown)() : promessa);
      const terminar = (tipo: "success" | "error", dado: unknown) => {
        const m = textos[tipo];
        if (m === undefined) { if (id !== undefined) toast.dismiss(id); return; }
        mostrar(tipo, typeof m === "function" ? m(dado) : m, id === undefined ? {} : { id });
      };
      resultado.then((v) => terminar("success", v), (e) => terminar("error", e)).finally(() => textos.finally?.());
      return { unwrap: () => resultado };
    },
  });
}

/** A pilha de avisos na tela: um embaixo do outro, sem se esconder. */
export function PilhaDeAvisos({ position, ...props }: ToasterProps) {
  const celular = typeof window !== "undefined" && window.matchMedia("(max-width: 639px)").matches;
  return (
    <Toaster
      {...props}
      position={position ?? (celular ? "top-center" : "top-right")}
      expand
      visibleToasts={celular ? 2 : 3}
      gap={12}
      style={{ "--width": "400px" } as React.CSSProperties}
    />
  );
}

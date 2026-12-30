import { HelpTip } from "./help-tip";
import React, { useEffect, useId, useRef } from "react";
import { createPortal } from "react-dom";
import { X } from "lucide-react";
import { cn } from "../../lib/utils";
import { abrirJanela, ehJanelaDeCima, fecharJanela } from "../../lib/pilhaDeJanelas";

// Rolagem do fundo antes da primeira janela abrir (restaurada quando a última fecha).
let rolagemAntes = "";

interface ModalProps {
  isOpen: boolean;
  onClose: () => void;
  title?: string | React.ReactNode;
  description?: string | React.ReactNode;
  children: React.ReactNode;
  footer?: React.ReactNode;
  maxWidth?: string;
  className?: string;
  position?: "center" | "right";
  noPadding?: boolean;
  /** "dark" (padrão, inalterado) = fundo escuro tradicional de modal central.
   * "light" = painel lateral que deixa a tela de fundo (ex.: Pipeline) visível
   * e reconhecível atrás — pra telas onde o conteúdo por trás continua sendo
   * o contexto principal (ver LeadDetailsModal.tsx). Puramente visual, não
   * muda nenhum comportamento (ESC/clique-fora ainda fecham do mesmo jeito). */
  overlay?: "dark" | "light";
  /** false = clicar fora do painel NÃO fecha (decisões que exigem escolha explícita). ESC continua fechando. Padrão: true. */
  closeOnBackdrop?: boolean;
  /** Nome da janela para leitor de tela quando ela não tem `title` (ex.: banner próprio). */
  ariaLabel?: string;
}

export function Modal({
  isOpen,
  onClose,
  title,
  description,
  children,
  footer,
  maxWidth = "max-w-md",
  className,
  position = "center",
  noPadding = false,
  overlay = "dark",
  closeOnBackdrop = true,
  ariaLabel,
}: ModalProps) {
  const dialogRef = useRef<HTMLDivElement>(null);
  const idJanela = useId();

  // Teclado: ao abrir, o foco entra no painel; Tab/Shift+Tab ficam dentro dele; ao fechar, o foco volta a quem abriu.
  useEffect(() => {
    if (!isOpen) return;
    const anterior = document.activeElement as HTMLElement | null;
    const FOCAVEIS = 'a[href],button:not([disabled]),input:not([disabled]):not([type="hidden"]),select:not([disabled]),textarea:not([disabled]),[tabindex]:not([tabindex="-1"])';
    const t = window.setTimeout(() => {
      const el = dialogRef.current;
      if (el && !el.contains(document.activeElement)) (el.querySelector<HTMLElement>(FOCAVEIS) ?? el).focus({ preventScroll: true });
    }, 0);
    const prender = (e: KeyboardEvent) => {
      const el = dialogRef.current;
      if (e.key !== "Tab" || !el || !el.contains(document.activeElement)) return;
      const itens = Array.from(el.querySelectorAll<HTMLElement>(FOCAVEIS)).filter((n) => n.offsetParent !== null);
      if (!itens.length) return;
      const primeiro = itens[0], ultimo = itens[itens.length - 1];
      if (e.shiftKey && document.activeElement === primeiro) { e.preventDefault(); ultimo.focus(); }
      else if (!e.shiftKey && document.activeElement === ultimo) { e.preventDefault(); primeiro.focus(); }
    };
    document.addEventListener("keydown", prender);
    return () => {
      window.clearTimeout(t);
      document.removeEventListener("keydown", prender);
      if (anterior && document.contains(anterior)) anterior.focus({ preventScroll: true });
    };
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen) return;

    // Evita dependência em `onClose` para reduzir recriações/limpezas em StrictMode.
    // Com duas janelas abertas, o Esc fecha só a de cima.
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape" && ehJanelaDeCima(idJanela)) onClose();
    };

    // A primeira janela trava a rolagem do fundo; ela só volta quando a última fecha.
    if (abrirJanela(idJanela)) rolagemAntes = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    document.body.classList.add("axis-modal-open");

    document.addEventListener("keydown", handleKeyDown);

    return () => {
      // Guard contra corrida onde o DOM/estado muda e o cleanup roda em momentos inesperados.
      // Garante que só tentamos restaurar o que ainda faz sentido.
      try {
        if (fecharJanela(idJanela)) {
          document.body.style.overflow = rolagemAntes;
          document.body.classList.remove("axis-modal-open");
        }
      } finally {
        document.removeEventListener("keydown", handleKeyDown);
      }
    };
  }, [isOpen]);

  if (!isOpen) return null;

  const titleId = title !== undefined && title !== null ? `${idJanela}-titulo` : undefined;

  return createPortal(
    <div
      className={`fixed inset-0 z-[100] flex ${
        position === "right"
          ? "justify-end"
          : "items-center justify-center p-4 sm:p-6"
      }`}
      role="presentation"
    >
      {/* Backdrop */}
      <div
        className={cn(
          "absolute inset-0 animate-in fade-in duration-200",
          overlay === "light" ? "bg-black/20" : "bg-black/60 backdrop-blur-sm"
        )}
        onMouseDown={(e) => {
          if (closeOnBackdrop && e.target === e.currentTarget) onClose();
        }}
      />

      {/* Dialog */}
      <div
        className={cn(
          "relative bg-[var(--color-surface-elevated)] overflow-hidden flex flex-col animate-in fade-in duration-200",
          overlay === "light" ? "shadow-2xl shadow-black/20 ring-1 ring-black/5" : "shadow-2xl shadow-black/30 ring-1 ring-black/5",
          maxWidth,
          position === "right"
            ? "w-full h-full border-l border-[var(--color-border-default)] sm:rounded-l-[var(--radius-panel-lg)] max-h-dvh slide-in-from-right-10"
            : "w-[calc(100vw-1.5rem)] sm:w-full border border-[var(--color-border-default)] rounded-[var(--radius-panel-lg)] max-h-[92dvh] sm:max-h-[90dvh] zoom-in-95 slide-in-from-bottom-2",
          className
        )}
        ref={dialogRef}
        tabIndex={-1}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        aria-label={titleId ? undefined : ariaLabel}
        onMouseDown={(e) => e.stopPropagation()}
      >
        {/* Header */}
        {title !== undefined && title !== null && (
          <div className="flex items-center justify-between gap-3 sm:gap-4 px-4 sm:px-6 py-4 sm:py-5 border-b border-[var(--color-border-default)] shrink-0">
            {typeof title === "string" ? (
              <div>
                <h3
                  id={titleId}
                  className="flex items-center gap-1.5 text-base font-black text-[var(--color-text-primary)] tracking-tight"
                >
                  {title}
                  {description && <HelpTip label={`Sobre ${title}`}>{description}</HelpTip>}
                </h3>
              </div>
            ) : (
              <div id={titleId} className="flex-1 min-w-0">
                {title}
                {description && <HelpTip label="Ajuda" className="mt-0.5">{description}</HelpTip>}
              </div>
            )}
            <button
              type="button"
              onClick={onClose}
              className="p-2.5 sm:p-2 bg-[var(--color-surface-sunken)] border border-[var(--color-border-subtle)] hover:bg-[var(--color-surface-elevated)] hover:border-[var(--color-border-default)] rounded-xl text-[var(--color-text-muted)] hover:text-[var(--color-text-primary)] transition-colors shrink-0"
              aria-label="Fechar"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        )}

        {/* Content */}
        <div
          className={`flex-1 min-h-0 w-full ${
            // noPadding indica que o conteúdo gerencia seu próprio layout interno
            // (cabeçalho/barra fixos com shrink-0 + área rolável com flex-1 overflow-y-auto),
            // então este container precisa ser flex-col — sem isso os filhos viram
            // fluxo normal de bloco e o overflow-hidden aqui corta o conteúdo em vez
            // de deixar a área interna rolar (era o caso do editor de contrato).
            noPadding ? "overflow-hidden flex flex-col" : "p-4 sm:p-6 overflow-y-auto overscroll-contain"
          }`}
        >
          {children}
        </div>

        {/* Footer */}
        {footer && (
          <div className="px-4 sm:px-6 py-3 sm:py-4 pb-[calc(0.75rem+env(safe-area-inset-bottom))] sm:pb-4 border-t border-[var(--color-border-default)] bg-[var(--color-surface-sunken)]/60 shrink-0 flex flex-wrap items-center justify-end gap-2 sm:gap-3 w-full">
            {footer}
          </div>
        )}
      </div>
    </div>,
    document.body
  );
}

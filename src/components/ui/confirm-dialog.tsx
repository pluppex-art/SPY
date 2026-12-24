import { useEffect, useState } from "react";
import { ConfirmModal } from "./modals/shared/ConfirmModal";
import { Modal } from "./modal";
import { Button } from "./button";
import { useLocalization } from "../../contexts/LocalizationContext";

interface ConfirmOptions {
  title?: string;
  description?: string;
  message?: string;
  confirmText?: string;
  confirmLabel?: string;
  cancelText?: string;
  /** "success" = ação positiva (verde). Padrão: "danger" (vermelho, exclusão). */
  variant?: "danger" | "success";
}

type ConfirmState = ConfirmOptions & { resolve: (value: boolean) => void };

let listener: ((state: ConfirmState) => void) | null = null;

// Confirmação global de ações destrutivas (excluir, remover, desligar etc), reaproveitando
// o mesmo ConfirmModal já usado em Contracts/AgendaCRM/Tarefas — sem precisar de um estado
// "xToDelete" + JSX próprio em cada tela. Uso: `if (await confirmDialog({ description: "..." })) { ...delete... }`
export function confirmDialog(options: ConfirmOptions = {}): Promise<boolean> {
  const normalized: ConfirmOptions = {
    ...options,
    description: options.description || options.message,
    confirmText: options.confirmText || options.confirmLabel,
  };
  return new Promise((resolve) => {
    if (!listener) {
      resolve(window.confirm(normalized.description || normalized.title || "Confirmar ação?"));
      return;
    }
    listener({ ...normalized, resolve });
  });
}

interface JustificativaOptions {
  title: string;
  description: string;
  confirmText?: string;
  /** Mínimo de caracteres (padrão 8). */
  minLength?: number;
}
type JustificativaState = JustificativaOptions & { resolve: (value: string | null) => void };
let listenerJustificativa: ((state: JustificativaState) => void) | null = null;

/** Pede um texto obrigatório (justificativa). Devolve o texto, ou null se cancelou. */
export function promptJustificativa(options: JustificativaOptions): Promise<string | null> {
  return new Promise((resolve) => {
    if (!listenerJustificativa) {
      const r = window.prompt(options.description);
      resolve(r && r.trim().length >= (options.minLength ?? 8) ? r.trim() : null);
      return;
    }
    listenerJustificativa({ ...options, resolve });
  });
}

function JustificativaHost() {
  const [state, setState] = useState<JustificativaState | null>(null);
  const [texto, setTexto] = useState("");
  const { t } = useLocalization();
  useEffect(() => {
    listenerJustificativa = (next) => { setTexto(""); setState(next); };
    return () => { listenerJustificativa = null; };
  }, []);
  const min = state?.minLength ?? 8;
  const valido = texto.trim().length >= min;
  const close = (r: string | null) => { state?.resolve(r); setState(null); };
  return (
    <Modal isOpen={!!state} onClose={() => close(null)} title={t(state?.title || "")} maxWidth="max-w-md" footer={null} closeOnBackdrop={false}>
      <div className="space-y-3 pt-1">
        <p className="text-sm text-[var(--color-text-muted)] leading-relaxed">{t(state?.description || "")}</p>
        <textarea
          autoFocus
          value={texto}
          onChange={(e) => setTexto(e.target.value)}
          rows={4}
          placeholder={t("Escreva a justificativa (fica registrada no negócio)")}
          className="w-full rounded-xl border border-[var(--color-border-default)] bg-[var(--color-surface-sunken)] p-3 text-sm text-[var(--color-text-primary)] outline-none focus:border-[var(--color-brand,#7c3aed)]"
        />
        <p className="text-[11px] text-[var(--color-text-muted)]">{valido ? " " : t(`Mínimo de ${min} caracteres.`)}</p>
        <div className="flex items-center gap-3 pt-3 border-t border-[var(--color-border-default)]">
          <Button type="button" variant="ghost" onClick={() => close(null)} className="flex-1 h-10 rounded-xl text-xs font-bold bg-[var(--color-surface-sunken)]">{t("Cancelar")}</Button>
          <Button type="button" disabled={!valido} onClick={() => close(texto.trim())} className="flex-1 h-10 rounded-xl text-xs font-bold bg-rose-600 hover:bg-rose-500 text-white disabled:opacity-40">{t(state?.confirmText || "Confirmar")}</Button>
        </div>
      </div>
    </Modal>
  );
}

export function ConfirmDialogHost() {
  const [state, setState] = useState<ConfirmState | null>(null);
  const { t } = useLocalization();

  useEffect(() => {
    listener = (next) => setState(next);
    return () => { listener = null; };
  }, []);

  const close = (result: boolean) => {
    state?.resolve(result);
    setState(null);
  };

  return (
    <>
    <JustificativaHost />
    <ConfirmModal
      isOpen={!!state}
      onClose={() => close(false)}
      onConfirm={() => close(true)}
      title={state?.title || t("Confirmar exclusão")}
      message={state?.description || t("Essa ação não pode ser desfeita.")}
      confirmText={state?.confirmText}
      cancelText={state?.cancelText}
      variant={state?.variant}
    />
    </>
  );
}

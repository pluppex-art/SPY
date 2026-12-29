import * as React from "react"
import { cn } from "../../lib/utils"

export interface InputProps
  extends React.InputHTMLAttributes<HTMLInputElement> {}

const Input = React.forwardRef<HTMLInputElement, InputProps>(
  ({ className, type, ...props }, ref) => {
    // Sem rótulo ligado ao campo, leitores de tela e testes não sabem o que ele é: o título ou o texto de exemplo viram o nome.
    const nomeAcessivel =
      props["aria-label"] || props["aria-labelledby"] || props.id
        ? undefined
        : props.title || props.placeholder || (type === "date" ? "Data" : type === "datetime-local" ? "Data e hora" : undefined)
    return (
      <input
        type={type}
        className={cn(
          "flex h-10 w-full rounded-[var(--radius-control)] border border-[var(--color-border-default)] bg-[var(--color-surface-elevated)] px-3 py-2 text-sm text-[var(--color-text-primary)] ring-offset-[var(--color-surface)] file:border-0 file:bg-transparent file:text-sm file:font-medium placeholder:text-[var(--color-text-faint)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-primary-blue)] focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50 transition-all",
          className
        )}
        ref={ref}
        aria-label={nomeAcessivel}
        {...props}
      />
    )
  }
)
Input.displayName = "Input"

export { Input }

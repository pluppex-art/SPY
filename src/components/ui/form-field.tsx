import * as React from "react"
import { cn } from "../../lib/utils"
import { HelpTip } from "./help-tip"

export interface FormFieldProps extends React.HTMLAttributes<HTMLDivElement> {
  label?: string
  htmlFor?: string
  required?: boolean
  hint?: string
  error?: string
}

/**
 * Wrapper padrão para campos de formulário (usar com react-hook-form: passar
 * `error={errors.campo?.message}`). Não substitui o Input/Select — só padroniza
 * label, indicador de obrigatório, hint e mensagem de erro ao redor deles.
 */
function FormField({ label, htmlFor, required, hint, error, className, children, ...props }: FormFieldProps) {
  const idGerado = React.useId()
  // Um único campo dentro: liga o rótulo a ele sozinho (id/htmlFor) e liga a mensagem de erro (aria-describedby),
  // sem precisar que cada tela lembre de passar o htmlFor.
  const unico = React.Children.count(children) === 1 && React.isValidElement(children) && children.type !== React.Fragment ? (children as React.ReactElement<any>) : null
  const idDoCampo = htmlFor || (unico?.props?.id as string | undefined) || (unico ? `ff-${idGerado}` : undefined)
  const idDoErro = error ? `${idDoCampo || `ff-${idGerado}`}-erro` : undefined
  const campo = unico
    ? React.cloneElement(unico, {
        id: idDoCampo,
        ...(error ? { "aria-invalid": true, "aria-describedby": [unico.props["aria-describedby"], idDoErro].filter(Boolean).join(" ") } : {}),
      })
    : children
  return (
    <div className={cn("space-y-1.5", className)} {...props}>
      {label && (
        <label htmlFor={idDoCampo} className="flex items-center gap-1 text-sm font-medium text-[var(--color-text-primary)]">
          {label}
          {required && <span className="text-danger">*</span>}
          {hint && !error && <HelpTip label={`Ajuda sobre ${label}`}>{hint}</HelpTip>}
        </label>
      )}
      {campo}
      {error ? (
        <p id={idDoErro} role="alert" className="text-xs text-danger">{error}</p>
      ) : null}
    </div>
  )
}

export { FormField }

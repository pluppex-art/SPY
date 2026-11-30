import * as React from "react"
import { cn } from "../../lib/utils"

function Skeleton({ className, ...props }: React.HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      className={cn(
        "esqueleto rounded-[var(--radius-control)] bg-[var(--color-surface-sunken)]",
        className
      )}
      {...props}
    />
  )
}

export { Skeleton }

import type { ReactNode } from 'react'
import { cn } from '@/lib/cn'

interface Props {
  title?: ReactNode
  /** What the title's figures are in, or one line about the panel. */
  note?: ReactNode
  actions?: ReactNode
  /** Where the panel's data came from; shown as its last line. */
  footer?: ReactNode
  /** Placement only. */
  className?: string
  children: ReactNode
}

/** A panel: header (title, note, actions), body, and a footer saying where its data is from. */
export function Panel({ title, note, actions, footer, className, children }: Props) {
  return (
    <section className={cn('panel-surface min-w-0', className)}>
      {(title || actions) && (
        <header className="flex min-h-row flex-wrap items-center gap-x-2 border-b border-border px-3 py-1">
          <h2 className="min-w-0 font-semibold">{title}</h2>
          {note && <span className="min-w-0 text-muted-foreground">{note}</span>}
          {actions && <div className="ml-auto flex shrink-0 items-center gap-1">{actions}</div>}
        </header>
      )}
      <div className="p-3">{children}</div>
      {footer && <footer className="panel-footer">{footer}</footer>}
    </section>
  )
}

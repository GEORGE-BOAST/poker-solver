import type { ReactNode } from 'react'
import { Button } from './button'
import { Icon } from './icon'

/** Nothing to show: what is the case, and what to do about it. `bare` is for inside a panel. */
export function EmptyState({ title, bare, children }: { title: string; bare?: boolean; children?: ReactNode }) {
  return (
    <div className={bare ? 'flex flex-col items-center gap-1 px-4 py-8 text-center' : 'panel-surface flex flex-col items-center gap-1 px-4 py-8 text-center'}>
      <p className="font-medium">{title}</p>
      {children && <p className="max-w-form text-muted-foreground">{children}</p>}
    </div>
  )
}

/** Something failed: what, and a way to try again. */
export function ErrorState({ message, onRetry }: { message: string; onRetry?: () => void }) {
  return (
    <div role="alert" className="panel-surface flex flex-col items-center gap-3 px-4 py-8 text-center">
      <p className="flex items-center gap-2 font-medium text-danger">
        <Icon name="alert" />
        {message}
      </p>
      {onRetry && (
        <Button onClick={onRetry}>
          <Icon name="retry" />
          Try again
        </Button>
      )}
    </div>
  )
}

/** A message about what just happened: a failure is announced at once. */
export function Alert({ tone, children }: { tone?: 'danger'; children: ReactNode }) {
  return tone === 'danger' ? (
    <p role="alert" className="flex items-start gap-2 rounded-panel border border-danger bg-danger-fill px-3 py-2">
      <span className="mt-0.5 text-danger">
        <Icon name="alert" />
      </span>
      <span>{children}</span>
    </p>
  ) : (
    <p role="status" className="rounded-panel border border-border bg-panel-raised px-3 py-2">
      {children}
    </p>
  )
}

/** The shape of what is loading, in place of a spinner. */
export function Skeleton({ rows = 3, label = 'Loading' }: { rows?: number; label?: string }) {
  return (
    <div role="status" aria-label={label} className="panel-surface space-y-2 p-3">
      {Array.from({ length: rows }, (_, i) => (
        <div key={i} className={i === 0 ? 'h-row w-1/2 rounded-panel bg-panel-raised' : 'h-row rounded-panel bg-panel-raised'} />
      ))}
    </div>
  )
}

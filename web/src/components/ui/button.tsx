import { useState, type ButtonHTMLAttributes, type ReactNode } from 'react'
import { cn } from '@/lib/cn'

type Variant = 'primary' | 'secondary' | 'ghost' | 'danger'

interface Props extends Omit<ButtonHTMLAttributes<HTMLButtonElement>, 'className'> {
  variant?: Variant
  /** `touch` is the tall size, for the main action of a screen used with a thumb. */
  size?: 'row' | 'touch'
  /** Holds a card or cards, not words: less padding at the sides. */
  tight?: boolean
  /** Placement only: margin, width, grid position. */
  className?: string
  children: ReactNode
}

/** One primary button per view; every other is secondary or ghost. */
export function Button({ variant = 'secondary', size = 'row', tight, className, type = 'button', children, ...rest }: Props) {
  return (
    <button
      type={type}
      className={cn(
        'button-shape disabled:text-muted-foreground',
        tight && 'px-1',
        size === 'touch' ? 'h-touch text-value' : 'h-row text-base',
        variant === 'primary' && 'ring-outside bg-accent text-accent-foreground hover:opacity-90 disabled:bg-panel-raised disabled:opacity-100',
        variant === 'danger' && 'ring-outside bg-danger text-danger-foreground hover:opacity-90',
        variant === 'secondary' && 'border border-border bg-panel text-foreground hover:bg-panel-raised',
        variant === 'ghost' && 'text-muted-foreground hover:bg-panel-raised hover:text-foreground',
        className,
      )}
      {...rest}
    >
      {children}
    </button>
  )
}

/** A button that is only an icon: square, ghost, and named for a screen reader. */
export function IconButton({ label, children, ...rest }: Omit<ButtonHTMLAttributes<HTMLButtonElement>, 'className' | 'aria-label'> & { label: string; children: ReactNode }) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      className="button-shape size-row px-0 text-muted-foreground hover:bg-panel-raised hover:text-foreground"
      {...rest}
    >
      {children}
    </button>
  )
}

/** A button that destroys something: it asks once, in place, before doing it. */
export function ConfirmButton({ label, confirmLabel, onConfirm }: { label: string; confirmLabel: string; onConfirm: () => void }) {
  const [asking, setAsking] = useState(false)
  if (!asking)
    return (
      <Button variant="ghost" onClick={() => setAsking(true)}>
        {label}
      </Button>
    )
  return (
    <>
      <Button variant="danger" onClick={() => { setAsking(false); onConfirm() }}>
        {confirmLabel}
      </Button>
      <Button variant="ghost" autoFocus onClick={() => setAsking(false)}>
        Keep it
      </Button>
    </>
  )
}

/**
 * One of the answers to a question, at touch height. Once an answer is given the buttons stay
 * in place: the chosen one is edged in the accent and the ones that no longer matter step back.
 */
export function ChoiceButton({ chosen, dimmed, locked, onClick, children }: { chosen: boolean; dimmed: boolean; locked: boolean; onClick: () => void; children: ReactNode }) {
  return (
    <button
      type="button"
      aria-disabled={locked}
      aria-pressed={chosen}
      onClick={onClick}
      className={cn(
        'button-shape h-touch justify-start border bg-panel text-value min-w-answer',
        chosen ? 'border-accent bg-panel-raised' : 'border-border',
        !locked && 'hover:bg-panel-raised',
        dimmed && 'text-muted-foreground',
      )}
    >
      {children}
    </button>
  )
}
